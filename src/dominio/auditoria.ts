// Histórico só-acréscimo com corrente de impressões digitais (DS6).
import type { Banco } from '../db/banco.ts';
import { jsonCanonico, sha256Hex, isoDe } from '../util.ts';

export const GENESE = '0'.repeat(64);

export type AtorTipo = 'agente' | 'dono' | 'hub' | 'anonimo';

export interface NovoEvento {
  atorTipo: AtorTipo;
  atorId?: string | null;
  projetoId?: string | null;
  acao: string;
  resultado: 'ok' | 'recusado' | 'erro';
  seguranca?: boolean;
  detalhe?: Record<string, unknown>;
}

export interface Evento {
  seq: number;
  criado_em: string;
  ator_tipo: AtorTipo;
  ator_id: string | null;
  projeto_id: string | null;
  acao: string;
  resultado: string;
  seguranca: number;
  detalhe: string;
  hash_anterior: string;
  hash: string;
}

export function hashDoEvento(e: Omit<Evento, 'hash'>): string {
  return sha256Hex(
    jsonCanonico({
      seq: e.seq,
      criado_em: e.criado_em,
      ator_tipo: e.ator_tipo,
      ator_id: e.ator_id,
      projeto_id: e.projeto_id,
      acao: e.acao,
      resultado: e.resultado,
      seguranca: e.seguranca,
      detalhe: e.detalhe,
      hash_anterior: e.hash_anterior,
    }),
  );
}

export interface Ponta {
  seq: number;
  hash: string;
}

export function ponta(banco: Banco): Ponta {
  const linha = banco.um<{ seq: number; hash: string }>('SELECT seq, hash FROM eventos ORDER BY seq DESC LIMIT 1');
  return linha ? { seq: Number(linha.seq), hash: linha.hash } : { seq: 0, hash: GENESE };
}

/** Grava um evento encadeado. Deve rodar dentro de transação quando acompanha outra escrita. */
export function registrar(banco: Banco, agora: number, ev: NovoEvento): Evento {
  return banco.transacao(() => {
    const p = ponta(banco);
    const base = {
      seq: p.seq + 1,
      criado_em: isoDe(agora),
      ator_tipo: ev.atorTipo,
      ator_id: ev.atorId ?? null,
      projeto_id: ev.projetoId ?? null,
      acao: ev.acao,
      resultado: ev.resultado,
      seguranca: ev.seguranca ? 1 : 0,
      detalhe: jsonCanonico(ev.detalhe ?? {}),
      hash_anterior: p.hash,
    };
    const hash = hashDoEvento(base);
    banco.executar(
      `INSERT INTO eventos (seq, criado_em, ator_tipo, ator_id, projeto_id, acao, resultado, seguranca, detalhe, hash_anterior, hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      base.seq, base.criado_em, base.ator_tipo, base.ator_id, base.projeto_id, base.acao, base.resultado,
      base.seguranca, base.detalhe, base.hash_anterior, hash,
    );
    return { ...base, hash };
  });
}

export interface ResultadoVerificacao {
  ok: boolean;
  total: number;
  ponta: Ponta;
  quebraEm?: number;
  motivo?: string;
  /** Impressão digital gravada no evento da quebra: é ela que o dono aceita ao reancorar. Ausente num buraco. */
  hashEncontrado?: string;
}

/** Verifica sequência sem buracos e a corrente inteira (DS6 regra 6). Aceita só quebras reancoradas com assinatura. */
export function verificarCorrente(banco: Banco): ResultadoVerificacao {
  const reancoradas = new Map<number, string>();
  for (const r of banco.todos<{ seq_quebra: number; hash_encontrado: string }>('SELECT seq_quebra, hash_encontrado FROM reancoragens')) {
    reancoradas.set(Number(r.seq_quebra), r.hash_encontrado);
  }
  let anterior = GENESE;
  let esperado = 1;
  let total = 0;
  let ultima: Ponta = { seq: 0, hash: GENESE };
  for (const e of banco.db.prepare('SELECT * FROM eventos ORDER BY seq').iterate() as Iterable<Evento>) {
    const seq = Number(e.seq);
    if (seq !== esperado) return { ok: false, total, ponta: ultima, quebraEm: esperado, motivo: 'buraco_na_sequencia' };
    const calculado = hashDoEvento({ ...e, seq });
    const encadeado = e.hash_anterior === anterior;
    if (!encadeado || calculado !== e.hash) {
      if (reancoradas.get(seq) !== e.hash) {
        return { ok: false, total, ponta: ultima, quebraEm: seq, motivo: encadeado ? 'evento_alterado' : 'corrente_rompida', hashEncontrado: e.hash };
      }
    }
    anterior = e.hash;
    ultima = { seq, hash: e.hash };
    esperado++;
    total++;
  }
  return { ok: true, total, ponta: ultima };
}

/** A âncora (seq, hash) existe na corrente atual, no mesmo número? (DS6 ressalva 2). */
export function ancoraExiste(banco: Banco, a: Ponta): boolean {
  if (a.seq === 0) return a.hash === GENESE;
  const linha = banco.um<{ hash: string }>('SELECT hash FROM eventos WHERE seq = ?', a.seq);
  return linha?.hash === a.hash;
}

/** Soma recusas repetidas por intervalo, para não inundar o histórico (DS6 regra 1). */
export class SomadorDeRecusas {
  private janelas = new Map<string, { inicio: number; extras: number; ev: NovoEvento }>();
  private readonly banco: Banco;
  private readonly janelaMs: number;

  constructor(banco: Banco, janelaMs: number) {
    this.banco = banco;
    this.janelaMs = janelaMs;
  }

  recusa(agora: number, ev: NovoEvento): void {
    const chave = `${ev.atorTipo}|${ev.atorId ?? ''}|${ev.projetoId ?? ''}|${ev.acao}|${String(ev.detalhe?.motivo ?? '')}`;
    const atual = this.janelas.get(chave);
    if (atual && agora - atual.inicio < this.janelaMs) {
      atual.extras++;
      return;
    }
    if (atual) this.descarregarUma(agora, atual);
    registrar(this.banco, agora, ev);
    this.janelas.set(chave, { inicio: agora, extras: 0, ev });
  }

  private descarregarUma(agora: number, j: { extras: number; ev: NovoEvento }): void {
    if (j.extras > 0) {
      registrar(this.banco, agora, { ...j.ev, acao: `${j.ev.acao}_somadas`, detalhe: { ...(j.ev.detalhe ?? {}), repeticoes: j.extras } });
    }
  }

  /** Grava os resumos das janelas vencidas (ou de todas, ao desligar). */
  descarregar(agora: number, tudo = false): void {
    for (const [chave, j] of this.janelas) {
      if (tudo || agora - j.inicio >= this.janelaMs) {
        this.descarregarUma(agora, j);
        this.janelas.delete(chave);
      }
    }
  }
}

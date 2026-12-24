// Composição do hub: banco, verificação ao iniciar, servidor HTTP e agendador (cópias, ensaio, alertas).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Banco } from './db/banco.ts';
import type { Migracao } from './db/schema.ts';
import { conferirContaDoServico, type Config } from './config.ts';
import { Coordenador, type Provedor } from './dominio/coordenador.ts';
import type { VozDeModelo } from './dominio/conversa.ts';
import { FilaDeFalas } from './dominio/fila-de-falas.ts';
import { UsoDasAssinaturas } from './dominio/uso.ts';
import { ConexoesDePastas } from './dominio/conexoes.ts';
import { criarContexto, criarAlerta, entrarSomenteLeitura, evento, type Contexto } from './dominio/contexto.ts';
import { verificarCorrente, ponta } from './dominio/auditoria.ts';
import { AVISO_VENCIMENTO_MS } from './dominio/agentes.ts';
import { recuperarSalas } from './dominio/salas.ts';
import type { Conducao } from './dominio/acoes.ts';
import { ServidorHttp } from './http/servidor.ts';
import { LogTecnico } from './http/borda.ts';
import { caminhos, conferirCopiaAnterior, ensaioDeRestauracao, fazerCopia, garantirChaveDeAssinatura } from './copias/copias.ts';
import { VERSAO_HUB } from './versao.ts';
import { isoDe } from './util.ts';

const HORA = 3600_000;

export type ProvedoresDaSala = Record<VozDeModelo, Provedor> & { pesquisa?: Provedor; arquivos?: Provedor };

export interface OpcoesHub {
  config: Config;
  agora?: () => number;
  /** Testes: sem agendador automático. */
  semAgendador?: boolean;
  /** Testes: sem trava de processo. */
  semTrava?: boolean;
  /** Testes: provedores falsos no lugar da fila do vigia. */
  provedoresDaSala?: ProvedoresDaSala;
  /** Testes: encurta a espera por notícia do vigia. */
  silencioDoVigiaMs?: number;
  /** Testes: passos de atualização do banco de mentira (F-20). */
  migracoes?: readonly Migracao[];
}

/** Tempo total de uma fala pelas assinaturas: os programas são lentos e a espera na fila conta junto. */
const TEMPO_FALA_ASSINATURA_MS = 600_000;

/** A sala fala pelas assinaturas: o hub só deixa o pedido na fila e o vigia busca. O hub não fala com provedor nenhum. */
function montarSala(ctx: Contexto, op: OpcoesHub): Conducao {
  const uso = new UsoDasAssinaturas(ctx.agora);
  const conexoes = new ConexoesDePastas(ctx);
  if (op.provedoresDaSala) {
    return { coordenador: new Coordenador(ctx, op.provedoresDaSala, { pesquisador: op.provedoresDaSala.pesquisa, leitor: op.provedoresDaSala.arquivos }), uso, conexoes };
  }
  const fila = new FilaDeFalas(op.silencioDoVigiaMs);
  const coordenador = new Coordenador(ctx, { openai: fila.provedor('codex'), claude: fila.provedor('claude') },
    { pesquisador: fila.provedor('claude', 'pesquisa'), leitor: fila.provedor('codex', 'arquivos'), tempoLimiteMs: TEMPO_FALA_ASSINATURA_MS });
  return { coordenador, fila, uso, conexoes };
}

/** Os limites só mudam no arquivo de configuração: ao ligar, o histórico registra o que mudou desde a última vez (P-8). */
function registrarLimites(ctx: Contexto): void {
  const atuais: Record<string, number> = { ...ctx.config.limites };
  ctx.banco.transacao(() => {
    const guardados = ctx.banco.meta('limites_vigentes');
    const anteriores: Record<string, number> | null = guardados ? JSON.parse(guardados) : null;
    const mudou = Object.keys({ ...anteriores, ...atuais }).filter((c) => anteriores?.[c] !== atuais[c]);
    if (!mudou.length) return;
    const recorte = (de: Record<string, number>) => Object.fromEntries(mudou.filter((c) => c in de).map((c) => [c, de[c]]));
    ctx.banco.definirMeta('limites_vigentes', JSON.stringify(atuais));
    evento(ctx, { atorTipo: 'hub', acao: anteriores ? 'limites_alterados' : 'limites_registrados', resultado: 'ok', seguranca: true,
      detalhe: { ...(anteriores ? { antes: recorte(anteriores) } : {}), depois: recorte(atuais) } });
  });
}

export class Hub {
  readonly ctx: Contexto;
  readonly servidor: ServidorHttp;
  private intervalo: NodeJS.Timeout | null = null;
  private readonly trava: string;
  private readonly semTrava: boolean;
  private parado = false;
  /** Condutor da sala de discussão (F-28). */
  readonly coordenador: Coordenador;

  private constructor(ctx: Contexto, servidor: ServidorHttp, trava: string, semTrava: boolean,
    sala: Conducao) {
    this.ctx = ctx;
    this.servidor = servidor;
    this.trava = trava;
    this.semTrava = semTrava;
    this.coordenador = sala.coordenador;
  }

  static async iniciar(op: OpcoesHub): Promise<{ hub: Hub; porta: number }> {
    const recusa = conferirContaDoServico(op.config);
    if (recusa) throw new Error(recusa);
    mkdirSync(op.config.pastaDados, { recursive: true });
    const trava = join(op.config.pastaDados, 'hub.trava');
    if (!op.semTrava) conferirTrava(trava);
    const banco = new Banco({ caminho: join(op.config.pastaDados, 'uah.db'), modo: op.config.modo, migracoes: op.migracoes,
      atualizar: { pastaRetratos: join(op.config.pastaDados, 'retratos'), agora: (op.agora ?? Date.now)() } });
    const ctx = criarContexto(banco, op.config, op.agora);
    const log = new LogTecnico(join(caminhos(ctx).logs, 'hub.log'));
    // DS6 regra 6: verifica a corrente ao iniciar; quebrada = somente leitura.
    const v = verificarCorrente(banco);
    if (!v.ok) entrarSomenteLeitura(ctx, `corrente do histórico quebrada no evento ${v.quebraEm} (${v.motivo})`);
    else conferirCopiaAnterior(ctx);
    garantirChaveDeAssinatura(ctx);
    registrarLimites(ctx);
    // F-28: sala que estava discutindo quando o hub caiu volta como pausada (quem retoma é o dono).
    recuperarSalas(ctx);
    const sala = montarSala(ctx, op);
    const servidor = new ServidorHttp(ctx, log, sala);
    let porta: number;
    try {
      porta = await servidor.escutar();
    } catch (e) {
      // F-09: porta ocupada encerra com aviso claro. O hub nunca troca de porta sozinho.
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
      banco.fechar();
      throw new Error(`A porta ${op.config.porta} de 127.0.0.1 já está em uso. Se o hub já está ligado, use o que está aberto; se não, outro programa ocupou a porta: feche-o e ligue o hub de novo.`);
    }
    // Só depois de escutar: o histórico não registra um início que não aconteceu.
    evento(ctx, { atorTipo: 'hub', acao: 'hub_iniciado', resultado: 'ok', detalhe: { versao: VERSAO_HUB, modo: op.config.modo, eventos: v.total, corrente_ok: v.ok } });
    if (!op.semTrava) writeFileSync(trava, String(process.pid));
    const hub = new Hub(ctx, servidor, trava, !!op.semTrava, sala);
    if (!op.semAgendador) {
      hub.intervalo = setInterval(() => void hub.tique(), 60_000);
      hub.intervalo.unref();
      void hub.tique();
    }
    return { hub, porta };
  }

  /** Uma passada do agendador (a cada minuto). Exposta para testes com relógio simulado. */
  async tique(): Promise<void> {
    const ctx = this.ctx;
    if (this.parado) return;
    try {
      const agora = ctx.agora();
      ctx.somador.descarregar(agora);
      ctx.limitador.limpar(agora, HORA);
      ctx.banco.executar('DELETE FROM desafios WHERE expira_em < ?', isoDe(agora - HORA));
      if (ctx.banco.meta('somente_leitura')) return;
      const v = verificarCorrente(ctx.banco);
      if (!v.ok) {
        entrarSomenteLeitura(ctx, `corrente do histórico quebrada no evento ${v.quebraEm} (${v.motivo})`);
        return;
      }
      const ultima = ctx.banco.meta('ultima_copia_em');
      const ultimaMs = ultima ? Date.parse(ultima) : 0;
      const ultimaPonta = Number(ctx.banco.um<{ s: number }>('SELECT COALESCE(MAX(ponta_seq), 0) AS s FROM copias')!.s);
      const mudou = ponta(ctx.banco).seq > ultimaPonta + 1; // +1: o próprio evento "copia_criada"
      if (agora - ultimaMs >= 24 * HORA) await fazerCopia(ctx, 'diaria');
      else if (mudou && agora - ultimaMs >= HORA) await fazerCopia(ctx, 'horaria');
      const ultimaAgora = ctx.banco.meta('ultima_copia_em');
      if (!ultimaAgora || agora - Date.parse(ultimaAgora) > 24 * HORA) {
        criarAlerta(ctx, 'sem_copia', 'Nenhuma cópia bem-sucedida nas últimas 24 horas.');
      }
      const ensaio = ctx.banco.meta('ultimo_ensaio_em');
      if (ultimaAgora && (!ensaio || agora - Date.parse(ensaio) >= 7 * 24 * HORA)) ensaioDeRestauracao(ctx);
      for (const t of ctx.banco.todos<{ id: string; agente_id: string; expira_em: string }>(
        'SELECT id, agente_id, expira_em FROM tokens WHERE revogado_em IS NULL AND expira_em > ? AND expira_em <= ?',
        isoDe(agora), isoDe(agora + AVISO_VENCIMENTO_MS),
      )) {
        criarAlerta(ctx, 'token_vencendo', `O token ${t.id} do agente ${t.agente_id} vence em ${t.expira_em.slice(0, 10)}. Troque-o em Agentes.`);
      }
    } catch (e) {
      console.error('[uah] erro no agendador:', (e as Error).message);
    }
  }

  async parar(fazerCopiaFinal = true): Promise<void> {
    if (this.parado) return;
    this.parado = true;
    if (this.intervalo) clearInterval(this.intervalo);
    await this.servidor.fechar();
    // Salas em andamento: o dono não decidiu parar, então ficam pausadas (hub_reiniciado) quando o hub voltar.
    await this.coordenador.parar();
    const ctx = this.ctx;
    try {
      ctx.somador.descarregar(ctx.agora(), true);
      // DS7: cópia ao desligar, se houve mudança desde a última.
      const ultimaPonta = Number(ctx.banco.um<{ s: number }>('SELECT COALESCE(MAX(ponta_seq), 0) AS s FROM copias')!.s);
      if (fazerCopiaFinal && !ctx.banco.meta('somente_leitura') && ctx.config.pastaEntregaCopias && ponta(ctx.banco).seq > ultimaPonta + 1) {
        await fazerCopia(ctx, 'ao_desligar');
      }
      evento(ctx, { atorTipo: 'hub', acao: 'hub_parado', resultado: 'ok' });
    } finally {
      ctx.banco.fechar();
      if (!this.semTrava) rmSync(this.trava, { force: true });
    }
  }
}

/** Impede dois hubs (ou hub + restauração) sobre o mesmo banco. */
export function conferirTrava(trava: string): void {
  if (!existsSync(trava)) return;
  const pid = Number(readFileSync(trava, 'utf8'));
  if (pid && pid !== process.pid) {
    try {
      process.kill(pid, 0);
      throw new Error(`Já existe um hub rodando com estes dados (processo ${pid}). Pare-o antes.`);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ESRCH') throw e;
    }
  }
}

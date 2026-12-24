// Camada única de acesso ao SQLite (D4, DS2). Só consultas parametrizadas; extensões desligadas.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { ESQUEMA_V1, MIGRACOES, type Migracao } from './schema.ts';
import { registrar, verificarCorrente } from '../dominio/auditoria.ts';
import type { Modo } from '../config.ts';

export type Linha = Record<string, SQLInputValue>;
export type Parametro = SQLInputValue;

export class BancoCorrompido extends Error {}

/** Lançado dentro de transacao(): confirma o que já foi gravado (ex.: o registro da recusa) e relança o erro interno. */
export class ConfirmarELancar extends Error {
  readonly interno: Error;
  constructor(interno: Error) {
    super(interno.message);
    this.interno = interno;
  }
}
export class BancoDeOutroModo extends Error {}
/** Banco feito por um hub mais novo que este: nunca abre (F-20). */
export class BancoMaisNovo extends Error {}
/** Banco de versão antiga aberto por quem não pode atualizar (linha de comando). */
export class BancoAntigo extends Error {}
/** A atualização não terminou: os dados continuam como estavam. */
export class AtualizacaoFalhou extends Error {}

export const NOME_RETRATO_DA_ATUALIZACAO = 'antes-da-atualizacao.db';

export interface OpcoesBanco {
  caminho: string;
  modo: Modo;
  somenteLeitura?: boolean;
  /** Só o hub ao ligar e a restauração atualizam banco de versão antiga; sem isto, ele é recusado (F-20). */
  atualizar?: { pastaRetratos: string; agora: number };
  /** Testes: passos de mentira no lugar de MIGRACOES. */
  migracoes?: readonly Migracao[];
}

export class Banco {
  readonly db: DatabaseSync;
  readonly caminho: string;
  private readonly migracoes: readonly Migracao[];
  private profundidade = 0;

  constructor(opcoes: OpcoesBanco) {
    this.caminho = opcoes.caminho;
    this.migracoes = opcoes.migracoes ?? MIGRACOES;
    // F-18: banco da quarentena nunca é aberto para escrita. Para inspecionar, trabalhe numa cópia.
    if (opcoes.caminho !== ':memory:' && !opcoes.somenteLeitura && basename(dirname(dirname(resolve(opcoes.caminho)))).toLowerCase() === 'quarentena') {
      throw new Error('Este banco está na quarentena e não é aberto para escrita. Para inspecionar, trabalhe numa cópia do arquivo.');
    }
    if (opcoes.caminho !== ':memory:' && !opcoes.somenteLeitura) {
      mkdirSync(dirname(opcoes.caminho), { recursive: true });
      // Banco que já existe é conferido antes em conexão só de leitura: recusar não muda uah.db nem uah.db-wal.
      if (existsSync(opcoes.caminho) && statSync(opcoes.caminho).size > 0) new Banco({ ...opcoes, somenteLeitura: true }).fechar();
    }
    this.db = new DatabaseSync(opcoes.caminho, {
      allowExtension: false,
      enableForeignKeyConstraints: true,
      enableDoubleQuotedStringLiterals: false,
      readOnly: opcoes.somenteLeitura ?? false,
      timeout: 5000,
    });
    // DS2 regra 4: modo defensivo (impede escrita direta no esquema por SQL de fora).
    this.db.enableDefensive(true);
    // DS2 regra 5: não abre banco corrompido.
    let integridade: { integrity_check: string }[];
    try {
      integridade = this.db.prepare('PRAGMA integrity_check').all() as { integrity_check: string }[];
    } catch (e) {
      this.db.close();
      throw new BancoCorrompido(`Banco corrompido: o hub não abre (DS2 regra 5): ${(e as Error).message}`);
    }
    if (integridade.length !== 1 || integridade[0]!.integrity_check !== 'ok') {
      this.db.close();
      throw new BancoCorrompido('Banco corrompido: o hub não abre (DS2 regra 5).');
    }
    try {
      this.conferirModoEVersao(opcoes.modo);
      if (opcoes.somenteLeitura) return;
      if (opcoes.caminho !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
      this.db.exec('PRAGMA synchronous = FULL');
      this.db.exec('PRAGMA trusted_schema = OFF');
      this.migrar(opcoes);
    } catch (e) {
      this.fechar();
      throw e;
    }
  }

  /** Versão da estrutura gravada no banco; null em banco ainda vazio. */
  versaoDoEsquema(): number | null {
    if (!this.um("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'meta'")) return null;
    const v = this.meta('versao_esquema');
    if (v === null) return null;
    if (!/^\d{1,9}$/.test(v)) throw new BancoCorrompido('Banco com versão de estrutura ilegível: o hub não abre.');
    return Number(v);
  }

  private conferirModoEVersao(modo: Modo): number | null {
    const versao = this.versaoDoEsquema();
    if (versao === null) return null;
    // DS1 complemento 2: banco criado em produção nunca abre em desenvolvimento, e vice-versa.
    const modoDoBanco = this.meta('modo');
    if (modoDoBanco !== modo) throw new BancoDeOutroModo(`Este banco é do modo "${modoDoBanco}" e o hub está em "${modo}". Recusado.`);
    const daqui = this.migracoes.length + 1;
    if (versao > daqui) {
      throw new BancoMaisNovo(`Este banco é da versão ${versao} e este hub só conhece até a ${daqui}. Atualize o hub (docs/manual.md, parte 19). Seus dados não foram alterados.`);
    }
    return versao;
  }

  /** Cria o banco novo, completa o da versão 1 e atualiza o antigo: tudo numa transação só (F-20). */
  private migrar(opcoes: OpcoesBanco): void {
    const alvo = this.migracoes.length + 1;
    const antiga = this.versaoDoEsquema();
    let retrato: string | null = null;
    if (antiga !== null && antiga < alvo) {
      if (!opcoes.atualizar) {
        throw new BancoAntigo('Este banco é de uma versão anterior. Ligue o hub uma vez (npm start, ou "iniciar" com a sua configuração) para ele se atualizar, e repita o comando.');
      }
      try {
        retrato = this.tirarRetrato(opcoes, antiga);
      } catch (e) {
        throw new AtualizacaoFalhou(`Não deu para guardar o retrato do banco antes de atualizar; nada foi alterado. Motivo: ${(e as Error).message}`);
      }
    }
    try {
      this.transacao(() => {
        // Relida com a trava de escrita: outro processo pode ter atualizado enquanto este esperava.
        const versao = this.conferirModoEVersao(opcoes.modo);
        if (versao === null || versao <= 1) this.db.exec(ESQUEMA_V1);
        if (versao === null) {
          for (const m of this.migracoes) m.aplicar(this.db);
          this.definirMeta('versao_esquema', String(alvo));
          this.definirMeta('modo', opcoes.modo);
          this.definirMeta('instalacao_id', randomUUID());
        } else if (versao < alvo) {
          this.aplicarPassos(versao, alvo, opcoes.atualizar!.agora);
        }
      });
    } catch (e) {
      if (retrato === null || e instanceof BancoMaisNovo) throw e;
      throw new AtualizacaoFalhou(`A atualização do banco falhou e foi desfeita: os dados continuam como estavam. Retrato de antes em ${retrato}. Motivo: ${(e as Error).message}`);
    }
  }

  private aplicarPassos(de: number, para: number, agora: number): void {
    const antes = this.estadoDoHistorico();
    const passos = this.migracoes.slice(Math.max(de, 1) - 1);
    for (const m of passos) m.aplicar(this.db);
    if (this.todos('PRAGMA foreign_key_check').length) throw new Error('ligação entre tabelas quebrada pela atualização');
    // Compara em vez de exigir corrente íntegra: a já quebrada continua abrindo em somente leitura, para o dono resolver.
    if (this.estadoDoHistorico() !== antes) throw new Error('a atualização mexeu no histórico');
    registrar(this, agora, { atorTipo: 'hub', acao: 'esquema_migrado', resultado: 'ok', seguranca: true,
      detalhe: { de, para, passos: passos.map((m) => m.descricao) } });
    this.definirMeta('versao_esquema', String(para));
  }

  /** Impressão digital de todos os eventos mais o resultado da conferência da corrente. */
  private estadoDoHistorico(): string {
    const h = createHash('sha256');
    for (const e of this.db.prepare('SELECT * FROM eventos ORDER BY seq').iterate()) h.update(JSON.stringify(e) + '\n');
    return h.digest('hex') + JSON.stringify(verificarCorrente(this));
  }

  /** Retrato conferido do banco antes de atualizar. VACUUM INTO é síncrono e o SQLite o recusa dentro de transação. */
  private tirarRetrato(opcoes: OpcoesBanco, versao: number): string {
    const pasta = opcoes.atualizar!.pastaRetratos;
    mkdirSync(pasta, { recursive: true });
    const destino = join(pasta, NOME_RETRATO_DA_ATUALIZACAO);
    const temp = `${destino}.${process.pid}.tmp`;
    rmSync(temp, { force: true });
    try {
      this.db.prepare('VACUUM INTO ?').run(temp);
      const r = new Banco({ caminho: temp, modo: opcoes.modo, migracoes: this.migracoes, somenteLeitura: true });
      let versaoDoRetrato: number | null;
      try {
        versaoDoRetrato = r.versaoDoEsquema();
        // Outro processo já atualizou: este retrato é de depois e não pode substituir o de antes.
        if (versaoDoRetrato === versao && r.estadoDoHistorico() !== this.estadoDoHistorico()) throw new Error('o retrato difere do banco');
      } finally {
        r.fechar();
      }
      if (versaoDoRetrato === versao) renameSync(temp, destino);
      return destino;
    } finally {
      rmSync(temp, { force: true });
    }
  }

  meta(chave: string): string | null {
    const linha = this.db.prepare('SELECT valor FROM meta WHERE chave = ?').get(chave) as { valor: string } | undefined;
    return linha?.valor ?? null;
  }

  definirMeta(chave: string, valor: string): void {
    this.db.prepare('INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(chave, valor);
  }

  apagarMeta(chave: string): void {
    this.db.prepare('DELETE FROM meta WHERE chave = ?').run(chave);
  }

  um<T = Linha>(sql: string, ...params: Parametro[]): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  todos<T = Linha>(sql: string, ...params: Parametro[]): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }

  executar(sql: string, ...params: Parametro[]): { changes: number | bigint; lastInsertRowid: number | bigint } {
    return this.db.prepare(sql).run(...params);
  }

  /** Transação exclusiva (BEGIN IMMEDIATE): serializa também entre processos (hub e linha de comando). */
  transacao<T>(fn: () => T): T {
    if (this.profundidade > 0) return fn();
    this.db.exec('BEGIN IMMEDIATE');
    this.profundidade++;
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      if (e instanceof ConfirmarELancar) {
        this.db.exec('COMMIT');
        throw e.interno;
      }
      this.db.exec('ROLLBACK');
      throw e;
    } finally {
      this.profundidade--;
    }
  }

  fechar(): void {
    if (this.db.isOpen) this.db.close();
  }
}

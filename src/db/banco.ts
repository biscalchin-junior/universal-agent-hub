// Camada única de acesso ao SQLite (D4, DS2). Só consultas parametrizadas; extensões desligadas.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ESQUEMA_V1, VERSAO_ESQUEMA } from './schema.ts';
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

export interface OpcoesBanco {
  caminho: string;
  modo: Modo;
  somenteLeitura?: boolean;
}

export class Banco {
  readonly db: DatabaseSync;
  readonly caminho: string;
  private profundidade = 0;

  constructor(opcoes: OpcoesBanco) {
    this.caminho = opcoes.caminho;
    if (opcoes.caminho !== ':memory:' && !opcoes.somenteLeitura) mkdirSync(dirname(opcoes.caminho), { recursive: true });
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
    if (opcoes.somenteLeitura) return;
    if (opcoes.caminho !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec('PRAGMA synchronous = FULL');
    this.db.exec('PRAGMA trusted_schema = OFF');
    this.migrar(opcoes.modo);
  }

  private migrar(modo: Modo): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec(ESQUEMA_V1);
      const versao = this.meta('versao_esquema');
      if (!versao) {
        this.definirMeta('versao_esquema', String(VERSAO_ESQUEMA));
        this.definirMeta('modo', modo);
        this.definirMeta('instalacao_id', randomUUID());
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    // DS1 complemento 2: banco criado em produção nunca abre em desenvolvimento, e vice-versa.
    const modoDoBanco = this.meta('modo');
    if (modoDoBanco !== modo) {
      this.db.close();
      throw new BancoDeOutroModo(`Este banco é do modo "${modoDoBanco}" e o hub está em "${modo}". Recusado.`);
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

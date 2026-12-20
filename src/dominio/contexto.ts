// Contexto compartilhado pelo núcleo. O núcleo não sabe o que é "ChatGPT" ou "Claude Code".
import type { Banco } from '../db/banco.ts';
import type { Config } from '../config.ts';
import { registrar, SomadorDeRecusas, type NovoEvento } from './auditoria.ts';
import { LimitadorDeTaxa } from './limites.ts';
import { isoDe } from '../util.ts';

export interface Contexto {
  banco: Banco;
  config: Config;
  agora: () => number;
  somador: SomadorDeRecusas;
  limitador: LimitadorDeTaxa;
}

export function criarContexto(banco: Banco, config: Config, agora: () => number = Date.now): Contexto {
  return {
    banco,
    config,
    agora,
    somador: new SomadorDeRecusas(banco, config.limites.janelaRecusasMin * 60_000),
    limitador: new LimitadorDeTaxa(),
  };
}

export function evento(ctx: Contexto, ev: NovoEvento) {
  return registrar(ctx.banco, ctx.agora(), ev);
}

export function agoraIso(ctx: Contexto): string {
  return isoDe(ctx.agora());
}

// Modo somente leitura (DS6 regra 7; DS7): corrente quebrada, âncora ausente ou restauração pendente.
export function motivoSomenteLeitura(ctx: Contexto): string | null {
  return ctx.banco.meta('somente_leitura');
}

export function entrarSomenteLeitura(ctx: Contexto, motivo: string): void {
  if (ctx.banco.meta('somente_leitura')) return;
  ctx.banco.definirMeta('somente_leitura', motivo);
  criarAlerta(ctx, 'somente_leitura', `Hub em modo somente leitura: ${motivo}`);
  evento(ctx, { atorTipo: 'hub', acao: 'modo_somente_leitura', resultado: 'ok', seguranca: true, detalhe: { motivo } });
}

export function sairSomenteLeitura(ctx: Contexto): void {
  ctx.banco.apagarMeta('somente_leitura');
}

export function criarAlerta(ctx: Contexto, tipo: string, texto: string): void {
  const existente = ctx.banco.um('SELECT id FROM alertas WHERE tipo = ? AND texto = ? AND visto_em IS NULL', tipo, texto);
  if (existente) return;
  ctx.banco.executar('INSERT INTO alertas (tipo, texto, criado_em) VALUES (?, ?, ?)', tipo, texto, agoraIso(ctx));
}

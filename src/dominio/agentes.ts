// Agentes e credenciais (DS4, DS5). O token é mostrado uma única vez; o hub guarda só o hash.
import { randomBytes } from 'node:crypto';
import { ErroUAH } from './erros.ts';
import { RE_SLUG } from './filtro.ts';
import { agoraIso, evento, type Contexto } from './contexto.ts';
import { sha256Hex, iguaisTempoConstante, isoDe } from '../util.ts';

export const VALIDADE_TOKEN_MS = 90 * 24 * 3600_000;
export const SOBREPOSICAO_MAX_MS = 24 * 3600_000;
export const AVISO_VENCIMENTO_MS = 7 * 24 * 3600_000;

/** Autor das tarefas nascidas da sala (F-28). Sem token e sem acesso a projeto nenhum: não consegue chamar o hub. */
export const AGENTE_DA_SALA = 'sala-uah';

/** O agente interno do hub nunca ganha token nem acesso: quem os tivesse falaria como se fosse a sala. */
export function recusarAgenteInterno(a: { id: string; tipo_cliente: string }): void {
  if (a.id === AGENTE_DA_SALA || a.tipo_cliente === 'sistema') {
    throw new ErroUAH('agente_interno', 'Identificador ou tipo reservado ao próprio hub: não recebe token nem acesso.', 409);
  }
}

/**
 * Tipo reservado da credencial do vigia da sala (F-28). Ela só busca a próxima fala e entrega a resposta, em /vigia/*:
 * não entra no /mcp, não ganha acesso a projeto e não aprova nada. Uma ativa por vez.
 */
export const TIPO_VIGIA_DA_SALA = 'vigia-sala';

const RE_TOKEN =/^uah_([A-Za-z0-9]{10})_([A-Za-z0-9_-]{43})$/;

/** Confere só o formato (para acusar cópia errada antes de guardar); quem diz se o token vale é o hub. */
export function formatoDeTokenValido(valor: string): boolean {
  return RE_TOKEN.test(valor);
}

export interface Agente {
  id: string;
  nome: string;
  tipo_cliente: string;
  criado_em: string;
  arquivado_em: string | null;
}

function gerarToken(): { id: string; token: string; hash: string } {
  const id = randomBytes(12).toString('base64url').replace(/[-_]/g, '').slice(0, 10).padEnd(10, 'x');
  const token = `uah_${id}_${randomBytes(32).toString('base64url')}`;
  return { id, token, hash: sha256Hex(token) };
}

export function criarAgente(ctx: Contexto, dados: { id: string; nome: string; tipoCliente: string }): { agente: Agente; token: string; tokenId: string } {
  if (!RE_SLUG.test(dados.id)) throw new ErroUAH('id_invalido', 'Identificador do agente inválido (minúsculas, números e hífen).');
  if (!dados.nome.trim() || dados.nome.length > 80) throw new ErroUAH('nome_invalido', 'Nome do agente inválido.');
  if (!RE_SLUG.test(dados.tipoCliente)) throw new ErroUAH('tipo_invalido', 'Tipo de cliente inválido.');
  recusarAgenteInterno({ id: dados.id, tipo_cliente: dados.tipoCliente });
  return ctx.banco.transacao(() => {
    if (ctx.banco.um('SELECT 1 FROM agentes WHERE id = ?', dados.id)) throw new ErroUAH('duplicado', 'Já existe agente com esse identificador.');
    if (dados.tipoCliente === TIPO_VIGIA_DA_SALA && ctx.banco.um('SELECT 1 FROM agentes WHERE tipo_cliente = ? AND arquivado_em IS NULL', TIPO_VIGIA_DA_SALA)) {
      throw new ErroUAH('duplicado', 'Já existe um vigia da sala. Troque o token dele ou arquive-o antes de criar outro.', 409);
    }
    ctx.banco.executar('INSERT INTO agentes (id, nome, tipo_cliente, criado_em) VALUES (?, ?, ?, ?)', dados.id, dados.nome.trim(), dados.tipoCliente, agoraIso(ctx));
    const t = inserirToken(ctx, dados.id, null);
    evento(ctx, { atorTipo: 'dono', acao: 'agente_criado', resultado: 'ok', seguranca: true, detalhe: { agente: dados.id, tipo_cliente: dados.tipoCliente, token_id: t.id } });
    return { agente: obterAgente(ctx, dados.id)!, token: t.token, tokenId: t.id };
  });
}

function inserirToken(ctx: Contexto, agenteId: string, antecessor: string | null) {
  const t = gerarToken();
  const agora = ctx.agora();
  ctx.banco.executar(
    'INSERT INTO tokens (id, agente_id, hash, criado_em, expira_em, antecessor_id) VALUES (?, ?, ?, ?, ?, ?)',
    t.id, agenteId, t.hash, isoDe(agora), isoDe(agora + VALIDADE_TOKEN_MS), antecessor,
  );
  return t;
}

export function obterAgente(ctx: Contexto, id: string): Agente | undefined {
  return ctx.banco.um<Agente>('SELECT id, nome, tipo_cliente, criado_em, arquivado_em FROM agentes WHERE id = ?', id);
}

/**
 * Troca sem queda (DS5 regra 4): o novo vale na hora; o antigo vale até o primeiro uso do novo
 * ou por no máximo 24 horas. Com suspeita de vazamento, use revogar (sem sobreposição).
 */
export function trocarToken(ctx: Contexto, agenteId: string): { token: string; tokenId: string } {
  return ctx.banco.transacao(() => {
    const ag = obterAgente(ctx, agenteId);
    if (!ag || ag.arquivado_em) throw new ErroUAH('nao_encontrado', 'Agente não encontrado.');
    recusarAgenteInterno(ag);
    const agora = ctx.agora();
    const ativos = ctx.banco.todos<{ id: string; expira_em: string }>(
      'SELECT id, expira_em FROM tokens WHERE agente_id = ? AND revogado_em IS NULL AND expira_em > ? ORDER BY criado_em DESC',
      agenteId, isoDe(agora),
    );
    const limite = isoDe(agora + SOBREPOSICAO_MAX_MS);
    for (const a of ativos) {
      if (a.expira_em > limite) ctx.banco.executar('UPDATE tokens SET expira_em = ? WHERE id = ?', limite, a.id);
    }
    const t = inserirToken(ctx, agenteId, ativos[0]?.id ?? null);
    evento(ctx, { atorTipo: 'dono', acao: 'token_trocado', resultado: 'ok', seguranca: true, detalhe: { agente: agenteId, token_id: t.id, antigos: ativos.map((a) => a.id) } });
    return { token: t.token, tokenId: t.id };
  });
}

export function revogarToken(ctx: Contexto, tokenId: string, motivo: string): void {
  if (!motivo.trim()) throw new ErroUAH('motivo', 'Informe o motivo da revogação.');
  ctx.banco.transacao(() => {
    const t = ctx.banco.um<{ agente_id: string; revogado_em: string | null }>('SELECT agente_id, revogado_em FROM tokens WHERE id = ?', tokenId);
    if (!t) throw new ErroUAH('nao_encontrado', 'Token não encontrado.');
    if (t.revogado_em) throw new ErroUAH('ja_revogado', 'Token já revogado.');
    ctx.banco.executar('UPDATE tokens SET revogado_em = ?, motivo_revogacao = ? WHERE id = ?', agoraIso(ctx), motivo.slice(0, 300), tokenId);
    evento(ctx, { atorTipo: 'dono', acao: 'token_revogado', resultado: 'ok', seguranca: true, detalhe: { agente: t.agente_id, token_id: tokenId, motivo: motivo.slice(0, 300) } });
  });
}

/** Revoga todos os tokens ativos de um agente (suspeita de vazamento, restauração em computador novo). */
export function revogarTodosDoAgente(ctx: Contexto, agenteId: string, motivo: string): number {
  return ctx.banco.transacao(() => {
    const ativos = ctx.banco.todos<{ id: string }>('SELECT id FROM tokens WHERE agente_id = ? AND revogado_em IS NULL', agenteId);
    for (const a of ativos) revogarToken(ctx, a.id, motivo);
    return ativos.length;
  });
}

export function arquivarAgente(ctx: Contexto, agenteId: string, motivo: string): void {
  ctx.banco.transacao(() => {
    const ag = obterAgente(ctx, agenteId);
    if (!ag || ag.arquivado_em) throw new ErroUAH('nao_encontrado', 'Agente não encontrado.');
    revogarTodosDoAgente(ctx, agenteId, motivo || 'agente arquivado');
    ctx.banco.executar('UPDATE agentes SET arquivado_em = ? WHERE id = ?', agoraIso(ctx), agenteId);
    evento(ctx, { atorTipo: 'dono', acao: 'agente_arquivado', resultado: 'ok', seguranca: true, detalhe: { agente: agenteId } });
  });
}

export interface Autenticado {
  agente: Agente;
  tokenId: string;
}

export class FalhaDeAutenticacao extends Error {
  readonly motivo: string;
  readonly tokenId: string | null;
  constructor(motivo: string, tokenId: string | null = null) {
    super(motivo);
    this.motivo = motivo;
    this.tokenId = tokenId;
  }
}

/**
 * Identidade só pelo token (DS4 regras 1 e 2). Lança FalhaDeAutenticacao com o motivo interno.
 * `uso` separa as duas portas: o token do vigia da sala não abre o /mcp, e o de um agente não abre o /vigia.
 */
export function autenticar(ctx: Contexto, cabecalho: string | undefined, uso: 'mcp' | 'vigia' = 'mcp'): Autenticado {
  if (!cabecalho) throw new FalhaDeAutenticacao('sem_token');
  const m = /^Bearer ([^\s]+)$/.exec(cabecalho);
  if (!m) throw new FalhaDeAutenticacao('esquema_invalido');
  const partes = RE_TOKEN.exec(m[1]!);
  if (!partes) throw new FalhaDeAutenticacao('formato_invalido');
  const id = partes[1]!;
  const linha = ctx.banco.um<{ id: string; agente_id: string; hash: string; expira_em: string; revogado_em: string | null; primeiro_uso_em: string | null; antecessor_id: string | null }>(
    'SELECT id, agente_id, hash, expira_em, revogado_em, primeiro_uso_em, antecessor_id FROM tokens WHERE id = ?', id,
  );
  if (!linha || !iguaisTempoConstante(linha.hash, sha256Hex(m[1]!))) throw new FalhaDeAutenticacao('token_desconhecido');
  if (linha.revogado_em) throw new FalhaDeAutenticacao('token_revogado', id);
  const agora = ctx.agora();
  if (linha.expira_em <= isoDe(agora)) throw new FalhaDeAutenticacao('token_vencido', id);
  const agente = obterAgente(ctx, linha.agente_id);
  if (!agente || agente.arquivado_em) throw new FalhaDeAutenticacao('agente_arquivado', id);
  if ((agente.tipo_cliente === TIPO_VIGIA_DA_SALA) !== (uso === 'vigia')) throw new FalhaDeAutenticacao('credencial_de_outro_uso', id);
  if (!linha.primeiro_uso_em) {
    ctx.banco.transacao(() => {
      ctx.banco.executar('UPDATE tokens SET primeiro_uso_em = ? WHERE id = ? AND primeiro_uso_em IS NULL', isoDe(agora), id);
      // Primeiro uso do novo token encerra a sobreposição: os anteriores deixam de valer.
      const antigos = ctx.banco.todos<{ id: string }>(
        'SELECT id FROM tokens WHERE agente_id = ? AND id <> ? AND revogado_em IS NULL AND rowid < (SELECT rowid FROM tokens WHERE id = ?)',
        linha.agente_id, id, id,
      );
      for (const a of antigos) {
        ctx.banco.executar('UPDATE tokens SET revogado_em = ?, motivo_revogacao = ? WHERE id = ?', isoDe(agora), 'substituído pelo token novo', a.id);
        evento(ctx, { atorTipo: 'hub', acao: 'token_substituido', resultado: 'ok', seguranca: true, detalhe: { agente: linha.agente_id, token_id: a.id, novo: id } });
      }
    });
  }
  return { agente, tokenId: id };
}

export interface TokenResumo {
  id: string;
  agente_id: string;
  criado_em: string;
  expira_em: string;
  primeiro_uso_em: string | null;
  revogado_em: string | null;
  motivo_revogacao: string | null;
}

export function listarAgentes(ctx: Contexto): (Agente & { tokens: TokenResumo[] })[] {
  const agentes = ctx.banco.todos<Agente>('SELECT id, nome, tipo_cliente, criado_em, arquivado_em FROM agentes ORDER BY criado_em');
  return agentes.map((a) => ({
    ...a,
    tokens: ctx.banco.todos<TokenResumo>(
      'SELECT id, agente_id, criado_em, expira_em, primeiro_uso_em, revogado_em, motivo_revogacao FROM tokens WHERE agente_id = ? ORDER BY criado_em DESC',
      a.id,
    ),
  }));
}

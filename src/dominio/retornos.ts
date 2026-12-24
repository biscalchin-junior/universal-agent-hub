// O que o Claude Code perguntou ou respondeu na janela aberta pelo vigia (F-36). Chega pelo gancho (src/gancho-retorno.ts) e
// só o dono lê, no painel: nenhuma ferramenta MCP devolve isto, e nada aqui aprova nem muda tarefa. Ele responde ali mesmo, e o
// gancho que ficou esperando leva a resposta à janela.
import { ErroUAH, MSG } from './erros.ts';
import { agoraIso, evento, motivoSomenteLeitura, type Contexto } from './contexto.ts';
import { exigirAcesso } from './projetos.ts';
import { exigirSemSegredo, exigirTextoLimpo, padraoDeSegredo, RE_ID_TAREFA } from './filtro.ts';
import { obterTarefa, type Tarefa } from './tarefas.ts';

/** O que a janela informa. O rótulo que o dono vê (TipoRetorno) é decidido pelo hub. */
const ORIGENS = ['resposta', 'andamento', 'pergunta', 'permissao', 'erro', 'fechou', 'dono'] as const;
type Origem = (typeof ORIGENS)[number];
export type TipoRetorno = 'perguntou' | 'terminou' | 'parou' | 'andamento' | 'permissao' | 'erro' | 'fechou' | 'respondeu';

export interface Retorno {
  id: number;
  projeto_id: string;
  agente_id: string;
  tarefa_id: string | null;
  tipo: TipoRetorno;
  conteudo: string;
  criado_em: string;
  visto_em: string | null;
  /** Impressão digital da sessão do Claude Code. Nula no aviso do vigia e nos retornos antigos. */
  janela: string | null;
}

/** esperando = dá para responder; enviando = o gancho ainda não buscou; perdida = a janela parou de esperar antes de receber. */
export type SituacaoDaResposta = 'esperando' | 'enviando' | 'perdida' | null;

const RE_JANELA = /^[0-9a-f]{32}$/;
/** O gancho pergunta a cada 3 segundos; sem notícia dele por este tempo, a janela não está mais esperando. */
const PRESENTE_MS = 15_000;
const MAX_RESPOSTA = 4000;

const MAX_TAREFAS = 100;
const REPETE_EM_MS = 30_000;
const BARRADO = '[texto barrado pelo hub: parecia conter uma credencial. Leia na janela do Claude Code.]';
const FINAIS = ['concluida', 'recusada', 'cancelada'];

/** Das tarefas que abriram a janela, a que ele mexeu por último. Só vale tarefa deste projeto e deste agente. */
function tarefaDaJanela(ctx: Contexto, agenteId: string, projeto: string, ids: string[]): Tarefa | null {
  return ids.map((id) => obterTarefa(ctx, id))
    .filter((t): t is Tarefa => !!t && t.projeto_id === projeto && t.para_agente === agenteId)
    .sort((a, b) => (a.atualizado_em < b.atualizado_em ? 1 : -1))[0] ?? null;
}

/** Texto livre: a pergunta costuma vir no fim. Errar aqui só troca o rótulo; o texto inteiro aparece do mesmo jeito. */
function pareceTerPergunta(texto: string): boolean {
  return texto.trim().split(/\n\s*\n/).slice(-2).some((p) => p.includes('?'));
}

function classificar(origem: Origem, tarefa: Tarefa | null, texto: string): TipoRetorno {
  if (origem === 'pergunta') return 'perguntou';
  if (origem === 'dono') return 'respondeu';
  if (origem !== 'resposta') return origem;
  if (tarefa && FINAIS.includes(tarefa.estado)) return 'terminou';
  return pareceTerPergunta(texto) ? 'perguntou' : 'parou';
}

/** Grava o que a janela mandou. Quem é vem do token; o projeto precisa estar liberado para ele. */
export function registrarRetorno(ctx: Contexto, agenteId: string, corpo: unknown): { ok: true; gravado: boolean; retorno?: number } {
  if (motivoSomenteLeitura(ctx)) throw new ErroUAH('somente_leitura', MSG.somenteLeitura, 423);
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new ErroUAH('entrada', 'Pedido inválido.');
  const c = corpo as Record<string, unknown>;
  const { projeto, origem, texto, tarefas } = c;
  if (typeof projeto !== 'string' || typeof texto !== 'string') throw new ErroUAH('entrada', 'Pedido inválido.');
  if (!ORIGENS.includes(origem as Origem)) throw new ErroUAH('entrada', 'Campo "origem" inválido.');
  if (!Array.isArray(tarefas) || tarefas.length > MAX_TAREFAS || !tarefas.every((t) => typeof t === 'string' && RE_ID_TAREFA.test(t))) {
    throw new ErroUAH('entrada', 'Campo "tarefas" inválido.');
  }
  const janela = c.janela ?? null;
  if (janela !== null && (typeof janela !== 'string' || !RE_JANELA.test(janela))) throw new ErroUAH('entrada', 'Campo "janela" inválido.');
  const caps = exigirAcesso(ctx, agenteId, projeto);
  if (!caps.executar_tarefa && !caps.enviar_mensagem) throw new ErroUAH('sem_capacidade', MSG.semPermissao, 403);
  if (Buffer.byteLength(texto, 'utf8') > ctx.config.limites.bytesConteudo) throw new ErroUAH('tamanho', 'Texto grande demais.', 413);

  const tarefa = tarefaDaJanela(ctx, agenteId, projeto, tarefas as string[]);
  // Fechar a janela só interessa quando ficou tarefa pela metade.
  if (origem === 'fechou' && (!tarefa || FINAIS.includes(tarefa.estado))) return { ok: true, gravado: false };
  // A pergunta com opções também abre uma confirmação, segundos depois: seria o mesmo aviso duas vezes.
  if (origem === 'permissao') {
    const anterior = ctx.banco.um<Retorno>('SELECT * FROM retornos WHERE projeto_id = ? AND agente_id = ? ORDER BY id DESC LIMIT 1', projeto, agenteId);
    if (anterior?.tipo === 'perguntou' && ctx.agora() - Date.parse(anterior.criado_em) < REPETE_EM_MS) return { ok: true, gravado: false };
  }
  // A pergunta com opções respondida pelo painel volta aqui como resposta dada na janela: já está na conversa.
  if (origem === 'dono' && janela) {
    const ultima = ctx.banco.um<{ texto: string }>(
      `SELECT d.texto FROM respostas_do_dono d WHERE d.entregue_em IS NOT NULL
       AND d.retorno_id = (SELECT MAX(id) FROM retornos WHERE janela = ? AND projeto_id = ? AND agente_id = ? AND tipo <> 'permissao')`,
      janela, projeto, agenteId);
    // Só o eco exato (ou o de várias perguntas): o que você digitou na janela e apenas contém a resposta é mensagem nova.
    const eco = ultima?.texto.trim();
    if (eco && (texto.trim() === eco || texto.trim().endsWith(`→ Resposta única do dono para todas as perguntas: ${eco}`))) return { ok: true, gravado: false };
  }
  const barrado = padraoDeSegredo(texto) !== null;
  const conteudo = barrado ? BARRADO : texto.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').trim().toWellFormed();
  if (!conteudo && origem !== 'fechou') return { ok: true, gravado: false };
  const tipo = classificar(origem as Origem, tarefa, texto);
  const id = ctx.banco.transacao(() => {
    ctx.banco.executar('INSERT INTO retornos (projeto_id, agente_id, tarefa_id, tipo, conteudo, criado_em, janela) VALUES (?, ?, ?, ?, ?, ?, ?)',
      projeto, agenteId, tarefa?.id ?? null, tipo, conteudo, agoraIso(ctx), janela);
    const novo = Number(ctx.banco.um<{ id: number }>('SELECT MAX(id) AS id FROM retornos')!.id);
    // Quem respondeu na janela já leu o que estava lá: o aviso do Início perde o sentido.
    if (tipo === 'respondeu') marcarRetornoVisto(ctx, novo);
    evento(ctx, { atorTipo: 'agente', atorId: agenteId, projetoId: projeto, acao: 'retorno_recebido', resultado: 'ok', seguranca: barrado,
      detalhe: { tipo, tarefa: tarefa?.id ?? null, ...(barrado ? { barrado: true } : {}) } });
    return novo;
  });
  return { ok: true, gravado: true, retorno: id };
}

// ---------- resposta do dono pelo painel (Etapa 2) ----------

interface RespostaDoDono { retorno_id: number; texto: string; criado_em: string; entregue_em: string | null; entregue_a: string | null }

/** Quando cada retorno teve notícia do gancho que o espera. Só na memória: com o hub religado, ele volta a perguntar. */
const presencas = new WeakMap<Contexto, Map<number, number>>();

function presencasDe(ctx: Contexto): Map<number, number> {
  let m = presencas.get(ctx);
  if (!m) presencas.set(ctx, (m = new Map()));
  return m;
}

const respostaDe = (ctx: Contexto, id: number) => ctx.banco.um<RespostaDoDono>('SELECT * FROM respostas_do_dono WHERE retorno_id = ?', id);

/** Depois dele, a mesma janela não falou nem ouviu mais nada. O pedido de permissão não conta: acompanha a pergunta com opções. */
function ehOUltimoDaJanela(ctx: Contexto, r: Retorno): boolean {
  return !!r.janela && !ctx.banco.um("SELECT 1 FROM retornos WHERE janela = ? AND id > ? AND tipo <> 'permissao' LIMIT 1", r.janela, r.id);
}

export function situacaoDaResposta(ctx: Contexto, r: Retorno): SituacaoDaResposta {
  const resposta = respostaDe(ctx, r.id);
  if (resposta?.entregue_em) return null;
  const esperando = ehOUltimoDaJanela(ctx, r) && ctx.agora() - (presencasDe(ctx).get(r.id) ?? -Infinity) < PRESENTE_MS;
  if (resposta) return esperando ? 'enviando' : 'perdida';
  return esperando && ['perguntou', 'terminou', 'parou'].includes(r.tipo) ? 'esperando' : null;
}

/** Confere o que o dono vai assinar. Só aceita se a janela está esperando agora: resposta guardada sem ninguém para buscar engana. */
export function conferirResposta(ctx: Contexto, id: number, texto: string): { retorno: number; texto: string } {
  const r = Number.isInteger(id) ? ctx.banco.um<Retorno>('SELECT * FROM retornos WHERE id = ?', id) : undefined;
  if (!r) throw new ErroUAH('nao_encontrado', MSG.naoEncontrado, 404);
  const limpo = texto.trim();
  if (!limpo) throw new ErroUAH('entrada', 'Escreva a resposta antes.');
  // Folga para o limite de 10 mil caracteres que o Claude Code dá ao texto de um gancho.
  if (limpo.length > MAX_RESPOSTA) throw new ErroUAH('entrada', `A resposta passou de ${MAX_RESPOSTA} caracteres.`);
  exigirTextoLimpo(limpo, 'texto');
  exigirSemSegredo(limpo);
  if (situacaoDaResposta(ctx, r) !== 'esperando') {
    throw new ErroUAH('sem_espera', 'A janela do Claude Code não está mais esperando esta resposta. Atualize a tela ou responda na janela dele.', 409);
  }
  return { retorno: id, texto: limpo };
}

/** Grava a resposta assinada pelo dono. Chamar dentro da transação da ação. Devolve o projeto. */
export function gravarResposta(ctx: Contexto, id: number, texto: string): string {
  conferirResposta(ctx, id, texto);
  ctx.banco.executar('INSERT INTO respostas_do_dono (retorno_id, texto, criado_em) VALUES (?, ?, ?)', id, texto, agoraIso(ctx));
  return ctx.banco.um<Retorno>('SELECT * FROM retornos WHERE id = ?', id)!.projeto_id;
}

/**
 * O gancho em espera pergunta se o dono já respondeu a este retorno. Só o agente que o mandou recebe, e só um gancho leva; o mesmo
 * gancho pode repetir o pedido, se a conexão caiu na hora da entrega.
 */
export function esperarResposta(ctx: Contexto, agenteId: string, corpo: unknown): { estado: 'espera' | 'encerrada' } | { estado: 'resposta'; texto: string } {
  const c = (corpo && typeof corpo === 'object' ? corpo : {}) as Record<string, unknown>;
  const { projeto, retorno, espera } = c;
  if (typeof projeto !== 'string' || !Number.isInteger(retorno) || typeof espera !== 'string' || !RE_JANELA.test(espera)) throw new ErroUAH('entrada', 'Pedido inválido.');
  exigirAcesso(ctx, agenteId, projeto);
  const r = ctx.banco.um<Retorno>('SELECT * FROM retornos WHERE id = ? AND projeto_id = ? AND agente_id = ?', retorno as number, projeto, agenteId);
  if (!r) throw new ErroUAH('nao_encontrado', MSG.naoEncontrado, 404);
  const resposta = respostaDe(ctx, r.id);
  if (resposta?.entregue_a) return resposta.entregue_a === espera ? { estado: 'resposta', texto: resposta.texto } : { estado: 'encerrada' };
  if (!ehOUltimoDaJanela(ctx, r)) return { estado: 'encerrada' };
  const vistas = presencasDe(ctx);
  for (const [id, em] of vistas) if (ctx.agora() - em >= PRESENTE_MS) vistas.delete(id);
  vistas.set(r.id, ctx.agora());
  if (!resposta || motivoSomenteLeitura(ctx)) return { estado: 'espera' };
  ctx.banco.transacao(() => {
    ctx.banco.executar('UPDATE respostas_do_dono SET entregue_em = ?, entregue_a = ? WHERE retorno_id = ?', agoraIso(ctx), espera, r.id);
    marcarRetornoVisto(ctx, r.id);
    evento(ctx, { atorTipo: 'agente', atorId: agenteId, projetoId: projeto, acao: 'resposta_do_dono_entregue', resultado: 'ok', detalhe: { retorno: r.id, tarefa: r.tarefa_id } });
  });
  return { estado: 'resposta', texto: resposta.texto };
}

/** Na sala: o último retorno da tarefa, se dá para respondê-lo ou se a resposta ainda não chegou. */
export function respostaDaTarefa(ctx: Contexto, tarefaId: string): { retorno: number; situacao: SituacaoDaResposta } | null {
  const r = ctx.banco.um<Retorno>("SELECT * FROM retornos WHERE tarefa_id = ? AND tipo IN ('perguntou', 'terminou', 'parou') ORDER BY id DESC LIMIT 1", tarefaId);
  const situacao = r ? situacaoDaResposta(ctx, r) : null;
  return r && situacao ? { retorno: r.id, situacao } : null;
}

const PASSOS: Record<string, string> = {
  aprovada: 'aprovada', aceita: 'aceitou', em_andamento: 'iniciou', concluida: 'concluiu', bloqueada: 'bloqueou', cancelada: 'cancelada',
};

/**
 * A execução da tarefa em ordem de tempo: cada passo dela e tudo que foi dito na janela. É a continuação da conversa da sala de
 * onde a tarefa saiu.
 */
export function execucaoDaTarefa(ctx: Contexto, tarefaId: string): { tipo: string; conteudo: string; criado_em: string }[] {
  const passos = ctx.banco.todos<{ para_estado: string; de_estado: string; nota: string | null; criado_em: string }>(
    'SELECT de_estado, para_estado, nota, criado_em FROM tarefa_transicoes WHERE tarefa_id = ? ORDER BY id', tarefaId,
  ).map((p) => ({ tipo: p.de_estado === 'bloqueada' && p.para_estado === 'em_andamento' ? 'retomou' : PASSOS[p.para_estado] ?? p.para_estado, conteudo: p.nota ?? '', criado_em: p.criado_em }));
  const ditos = ctx.banco.todos<Retorno>('SELECT * FROM retornos WHERE tarefa_id = ? ORDER BY id', tarefaId)
    .map((r) => ({ tipo: r.tipo as string, conteudo: r.conteudo, criado_em: r.criado_em }));
  // Pela hora da entrega: a tela da sala só acrescenta no fim.
  const respostas = ctx.banco.todos<{ conteudo: string; criado_em: string }>(
    `SELECT d.texto AS conteudo, d.entregue_em AS criado_em FROM respostas_do_dono d JOIN retornos r ON r.id = d.retorno_id
     WHERE r.tarefa_id = ? AND d.entregue_em IS NOT NULL ORDER BY d.retorno_id`, tarefaId,
  ).map((d) => ({ tipo: 'respondeu_painel', ...d }));
  // Ordenação estável: no mesmo instante, o passo vem antes do que foi dito.
  return [...passos, ...ditos, ...respostas].sort((a, b) => (a.criado_em < b.criado_em ? -1 : a.criado_em > b.criado_em ? 1 : 0));
}

/** Do mais novo para o mais antigo. */
export function retornosDoProjeto(ctx: Contexto, projetoId: string): Retorno[] {
  return ctx.banco.todos<Retorno>('SELECT * FROM retornos WHERE projeto_id = ? ORDER BY id DESC LIMIT 50', projetoId);
}

/** O que ainda pede a atenção do dono, com a sala de onde a tarefa saiu, se houver. "andamento" não avisa: ele não parou. */
export function retornosNaoVistos(ctx: Contexto): (Retorno & { titulo: string | null; sala_id: string | null; resposta: SituacaoDaResposta })[] {
  return ctx.banco.todos<Retorno & { titulo: string | null; sala_id: string | null }>(
    `SELECT r.*, t.titulo, (SELECT s.id FROM salas s WHERE s.tarefa_id = r.tarefa_id LIMIT 1) AS sala_id
     FROM retornos r LEFT JOIN tarefas t ON t.id = r.tarefa_id
     WHERE r.visto_em IS NULL AND r.tipo NOT IN ('andamento', 'respondeu') ORDER BY r.id DESC LIMIT 20`,
  ).map((r) => ({ ...r, resposta: situacaoDaResposta(ctx, r) }));
}

export function haRetornoNaoVisto(ctx: Contexto, id: number): boolean {
  return Number.isInteger(id) && !!ctx.banco.um('SELECT 1 FROM retornos WHERE id = ? AND visto_em IS NULL', id);
}

/** Marca este e os anteriores da mesma tarefa (ou, sem tarefa, da mesma conversa no projeto): quem leu o último já passou por eles. */
export function marcarRetornoVisto(ctx: Contexto, id: number): void {
  const r = ctx.banco.um<Retorno>('SELECT * FROM retornos WHERE id = ?', id);
  if (!r) throw new ErroUAH('nao_encontrado', MSG.naoEncontrado, 404);
  ctx.banco.executar('UPDATE retornos SET visto_em = ? WHERE id <= ? AND projeto_id = ? AND agente_id = ? AND tarefa_id IS ? AND visto_em IS NULL',
    agoraIso(ctx), id, r.projeto_id, r.agente_id, r.tarefa_id);
}

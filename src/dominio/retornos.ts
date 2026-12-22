// O que o Claude Code perguntou ou respondeu na janela aberta pelo vigia (F-36). Chega pelo gancho (src/gancho-retorno.ts) e
// só o dono lê, no painel: nenhuma ferramenta MCP devolve isto, e nada aqui aprova nem muda tarefa.
import { ErroUAH, MSG } from './erros.ts';
import { agoraIso, evento, motivoSomenteLeitura, type Contexto } from './contexto.ts';
import { exigirAcesso } from './projetos.ts';
import { padraoDeSegredo, RE_ID_TAREFA } from './filtro.ts';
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
}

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
export function registrarRetorno(ctx: Contexto, agenteId: string, corpo: unknown): { ok: true; gravado: boolean } {
  if (motivoSomenteLeitura(ctx)) throw new ErroUAH('somente_leitura', MSG.somenteLeitura, 423);
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new ErroUAH('entrada', 'Pedido inválido.');
  const c = corpo as Record<string, unknown>;
  const { projeto, origem, texto, tarefas } = c;
  if (typeof projeto !== 'string' || typeof texto !== 'string') throw new ErroUAH('entrada', 'Pedido inválido.');
  if (!ORIGENS.includes(origem as Origem)) throw new ErroUAH('entrada', 'Campo "origem" inválido.');
  if (!Array.isArray(tarefas) || tarefas.length > MAX_TAREFAS || !tarefas.every((t) => typeof t === 'string' && RE_ID_TAREFA.test(t))) {
    throw new ErroUAH('entrada', 'Campo "tarefas" inválido.');
  }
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
  const barrado = padraoDeSegredo(texto) !== null;
  const conteudo = barrado ? BARRADO : texto.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').trim().toWellFormed();
  if (!conteudo && origem !== 'fechou') return { ok: true, gravado: false };
  const tipo = classificar(origem as Origem, tarefa, texto);
  ctx.banco.transacao(() => {
    ctx.banco.executar('INSERT INTO retornos (projeto_id, agente_id, tarefa_id, tipo, conteudo, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
      projeto, agenteId, tarefa?.id ?? null, tipo, conteudo, agoraIso(ctx));
    // Quem respondeu na janela já leu o que estava lá: o aviso do Início perde o sentido.
    if (tipo === 'respondeu') marcarRetornoVisto(ctx, Number(ctx.banco.um<{ id: number }>('SELECT MAX(id) AS id FROM retornos')!.id));
    evento(ctx, { atorTipo: 'agente', atorId: agenteId, projetoId: projeto, acao: 'retorno_recebido', resultado: 'ok', seguranca: barrado,
      detalhe: { tipo, tarefa: tarefa?.id ?? null, ...(barrado ? { barrado: true } : {}) } });
  });
  return { ok: true, gravado: true };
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
  // Ordenação estável: no mesmo instante, o passo vem antes do que foi dito.
  return [...passos, ...ditos].sort((a, b) => (a.criado_em < b.criado_em ? -1 : a.criado_em > b.criado_em ? 1 : 0));
}

/** Do mais novo para o mais antigo. */
export function retornosDoProjeto(ctx: Contexto, projetoId: string): Retorno[] {
  return ctx.banco.todos<Retorno>('SELECT * FROM retornos WHERE projeto_id = ? ORDER BY id DESC LIMIT 50', projetoId);
}

/** O que ainda pede a atenção do dono, com a sala de onde a tarefa saiu, se houver. "andamento" não avisa: ele não parou. */
export function retornosNaoVistos(ctx: Contexto): (Retorno & { titulo: string | null; sala_id: string | null })[] {
  return ctx.banco.todos(
    `SELECT r.*, t.titulo, (SELECT s.id FROM salas s WHERE s.tarefa_id = r.tarefa_id LIMIT 1) AS sala_id
     FROM retornos r LEFT JOIN tarefas t ON t.id = r.tarefa_id
     WHERE r.visto_em IS NULL AND r.tipo NOT IN ('andamento', 'respondeu') ORDER BY r.id DESC LIMIT 20`,
  );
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

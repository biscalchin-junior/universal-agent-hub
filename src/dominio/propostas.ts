// Sala proposta por um agente (F-38): fica pendente até o dono aceitar ou recusar no painel. Enquanto isso, nenhum modelo é
// chamado. O agente só enxerga o que ele mesmo propôs, e nada aqui aceita, aprova nem executa por ele.
import { ErroUAH, MSG } from './erros.ts';
import { agoraIso, evento, type Contexto } from './contexto.ts';
import { exigirAcesso } from './projetos.ts';
import { exigirSemSegredo, exigirTextoLimpo } from './filtro.ts';
import { AVISO_DADO } from './mensagens.ts';
import { conferirNovaSala, criarSala, falasDaSala, obterSala, solucaoDaSala, type EstadoSala, type NovaSala, type Sala } from './salas.ts';
import { novoId } from '../util.ts';

export const MAX_PENDENTES = 10;
const MAX_MOTIVO = 300;
const MOTIVO_ARQUIVADO = 'projeto arquivado';

export const RE_ID_PROPOSTA = /^p_[A-Za-z0-9]{12,40}$/;

export interface Proposta {
  id: string;
  projeto_id: string;
  agente_id: string;
  titulo: string;
  resumo: string;
  estado: 'pendente' | 'aceita' | 'recusada';
  motivo: string | null;
  sala_id: string | null;
  criado_em: string;
  decidido_em: string | null;
}

/** Só nestes estados a última solução escrita é a que o outro modelo confirmou. */
const COM_SOLUCAO: EstadoSala[] = ['aguardando_decisao', 'aprovada', 'executando', 'interrompida', 'concluida', 'recusada'];

const SITUACOES: Record<EstadoSala, string> = {
  discutindo: 'os modelos estão conversando', pausada: 'pausada, esperando o dono no painel',
  sintese_pronta: 'parada, esperando o dono no painel', aguardando_decisao: 'solução final pronta, esperando a decisão do dono no painel',
  aprovada: 'o dono aprovou a solução; a execução ainda não começou', executando: 'em execução', concluida: 'execução concluída',
  encerrada: 'encerrada pelo dono', recusada: 'o dono recusou a solução', interrompida: 'execução interrompida', falhou: 'a sala falhou',
};

const igual = (a: string, b: string) => a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');

export function proporSala(ctx: Contexto, agenteId: string, d: { projeto: string; titulo: string; resumo: string }) {
  exigirAcesso(ctx, agenteId, d.projeto, 'pedir_tarefa');
  const n = conferirNovaSala(ctx, { projeto: d.projeto, titulo: d.titulo, problema: d.resumo });
  return ctx.banco.transacao(() => {
    const pendentes = ctx.banco.todos<Proposta>("SELECT * FROM salas_propostas WHERE projeto_id = ? AND estado = 'pendente'", d.projeto);
    if (pendentes.some((p) => igual(p.titulo, n.titulo) || igual(p.resumo, n.problema))) {
      throw new ErroUAH('proposta_repetida', 'Já existe uma proposta igual aguardando o dono no painel. Não proponha de novo.', 409);
    }
    if (pendentes.length >= MAX_PENDENTES) {
      throw new ErroUAH('limite_propostas', `Já há ${MAX_PENDENTES} propostas aguardando o dono neste projeto. Peça que ele decida no painel.`, 429);
    }
    const id = novoId('p');
    ctx.banco.executar("INSERT INTO salas_propostas (id, projeto_id, agente_id, titulo, resumo, estado, criado_em) VALUES (?, ?, ?, ?, ?, 'pendente', ?)",
      id, d.projeto, agenteId, n.titulo, n.problema, agoraIso(ctx));
    evento(ctx, { atorTipo: 'agente', atorId: agenteId, projetoId: d.projeto, acao: 'sala_proposta', resultado: 'ok',
      detalhe: { proposta: id, bytes_resumo: Buffer.byteLength(n.problema) } });
    return { id, projeto: d.projeto, estado: 'pendente', situacao: 'Aguardando o aceite do dono no painel do hub, aba Sala. A conversa só começa depois dele.' };
  });
}

function resumoParaOAgente(ctx: Contexto, p: Proposta, completo: boolean) {
  const sala = p.sala_id ? obterSala(ctx, p.sala_id, p.projeto_id) : null;
  const situacao = sala ? SITUACOES[sala.estado]
    : p.estado === 'recusada' ? 'o dono recusou a proposta' : 'aguardando o aceite do dono no painel';
  const solucao = completo && sala && COM_SOLUCAO.includes(sala.estado) ? solucaoDaSala(falasDaSala(ctx, sala.id))?.conteudo ?? null : null;
  return {
    id: p.id, titulo: p.titulo, estado: p.estado, situacao, sala_estado: sala?.estado ?? null, motivo_da_recusa: p.motivo,
    criada_em: p.criado_em, decidida_em: p.decidido_em, ...(completo ? { resumo: p.resumo, solucao_final: solucao } : {}),
  };
}

/** Sem id: as últimas propostas DESTE agente no projeto. Com id: uma delas, com a solução final confirmada, se já houver. */
export function verSalasPropostas(ctx: Contexto, agenteId: string, q: { projeto: string; proposta_id?: string }) {
  exigirAcesso(ctx, agenteId, q.projeto, 'ler');
  if (q.proposta_id === undefined) {
    const linhas = ctx.banco.todos<Proposta>('SELECT * FROM salas_propostas WHERE projeto_id = ? AND agente_id = ? ORDER BY criado_em DESC, id LIMIT 20', q.projeto, agenteId);
    return { aviso: AVISO_DADO, projeto: q.projeto, propostas: linhas.map((p) => resumoParaOAgente(ctx, p, false)) };
  }
  const p = ctx.banco.um<Proposta>('SELECT * FROM salas_propostas WHERE id = ? AND projeto_id = ? AND agente_id = ?', q.proposta_id, q.projeto, agenteId);
  if (!p) throw new ErroUAH('nao_encontrado', MSG.naoEncontrado, 404);
  return { aviso: AVISO_DADO, projeto: q.projeto, proposta: resumoParaOAgente(ctx, p, true) };
}

/** Só para o painel do dono, que vê as de todos os projetos. A mais antiga primeiro: é a que espera há mais tempo. */
export function propostasPendentes(ctx: Contexto): Proposta[] {
  return ctx.banco.todos<Proposta>("SELECT * FROM salas_propostas WHERE estado = 'pendente' ORDER BY criado_em, id");
}

/** A proposta que o dono vai decidir, com o texto exato que ele assina ao aceitar. */
export function propostaPendente(ctx: Contexto, id: string): Proposta {
  const p = RE_ID_PROPOSTA.test(id) ? ctx.banco.um<Proposta>("SELECT * FROM salas_propostas WHERE id = ? AND estado = 'pendente'", id) : undefined;
  if (!p) throw new ErroUAH('nao_encontrado', 'Esta proposta não existe ou já foi decidida.', 404);
  return p;
}

export function conferirMotivo(motivo: string): string {
  const limpo = motivo.trim();
  if (!limpo) return '';
  if (limpo.length > MAX_MOTIVO) throw new ErroUAH('tamanho', `O motivo passou de ${MAX_MOTIVO} caracteres.`);
  exigirTextoLimpo(limpo, 'motivo');
  exigirSemSegredo(limpo);
  return limpo;
}

function decidir(ctx: Contexto, id: string, para: 'aceita' | 'recusada', extra: { sala?: string; motivo?: string }): void {
  const p = propostaPendente(ctx, id);
  ctx.banco.executar('UPDATE salas_propostas SET estado = ?, sala_id = ?, motivo = ?, decidido_em = ? WHERE id = ?',
    para, extra.sala ?? null, extra.motivo || null, agoraIso(ctx), id);
  evento(ctx, { atorTipo: 'dono', projetoId: p.projeto_id, acao: 'sala_proposta_decidida', resultado: 'ok', detalhe: { proposta: id, decisao: para, sala: extra.sala ?? null } });
}

/** Ato do dono (assinado): a sala nasce com o texto que ele leu. Com outra sala em andamento, falha e a proposta continua pendente. */
export function aceitarProposta(ctx: Contexto, id: string, assinado: NovaSala): Sala {
  return ctx.banco.transacao(() => {
    const p = propostaPendente(ctx, id);
    if (p.projeto_id !== assinado.projeto || p.titulo !== assinado.titulo || p.resumo !== assinado.problema) {
      throw new ErroUAH('texto_mudou', 'A proposta mudou: leia de novo e decida outra vez.', 409);
    }
    const sala = criarSala(ctx, assinado);
    decidir(ctx, id, 'aceita', { sala: sala.id });
    return sala;
  });
}

export function recusarProposta(ctx: Contexto, id: string, motivo: string): void {
  ctx.banco.transacao(() => decidir(ctx, id, 'recusada', { motivo }));
}

/** Projeto arquivado: ninguém mais poderia aceitar. */
export function recusarPropostasDoProjeto(ctx: Contexto, projetoId: string): void {
  for (const p of propostasPendentes(ctx)) if (p.projeto_id === projetoId) decidir(ctx, p.id, 'recusada', { motivo: MOTIVO_ARQUIVADO });
}

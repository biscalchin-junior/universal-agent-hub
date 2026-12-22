// Decisão do dono sobre a solução final de uma sala (F-28, F-37): o que pode ser aprovado, a tarefa congelada que nasce
// da aprovação assinada, a recusa e o encerramento. Só o executor de ações do painel chama as que gravam.
import { ErroUAH, MSG } from './erros.ts';
import { agoraIso, type Contexto } from './contexto.ts';
import { agentesDoProjeto, obterProjeto } from './projetos.ts';
import { encerrarSala, falasDaSala, mudarEstado, obterSala, type Sala } from './salas.ts';
import { lerSintese, posicoesFinais, textoDaSolucao, textoDaTarefa, travasCitadas } from './sintese.ts';
import { AGENTE_DA_SALA } from './agentes.ts';
import { cancelarTarefaDaSala, criarTarefaAprovadaDaSala, hashDaTarefa, obterTarefa, type Assinado } from './tarefas.ts';

/**
 * O texto que o dono aprovaria agora: a última solução final dos modelos, que vale também como escopo, ou, em sala antiga, o
 * resumo, que não vale (ninguém o confirmou).
 */
function planoDaSala(ctx: Contexto, sala: Sala): { descricao: string; vale_como_escopo: boolean; travas_citadas: string[] } | null {
  const falas = falasDaSala(ctx, sala.id);
  const ultima = falas.filter((f) => f.tipo === 'sintese').at(-1);
  if (!ultima) return null;
  if (ultima.autor !== 'sistema') {
    return { descricao: textoDaSolucao(sala, ultima), vale_como_escopo: true, travas_citadas: travasCitadas(ultima.conteudo) };
  }
  const resumo = lerSintese(ultima.conteudo, new Set(falas.map((f) => f.ordem)));
  return resumo && { descricao: textoDaTarefa(sala, resumo, posicoesFinais(falas)), vale_como_escopo: false, travas_citadas: [] };
}

/** Quem pode receber a tarefa: Claude Code com "executar tarefa" NO PROJETO DA SALA (nunca em outro). */
export function executoresDaSala(ctx: Contexto, sala: Sala): string[] {
  return agentesDoProjeto(ctx, sala.projeto_id).filter((a) => a.tipo_cliente === 'claude-code' && a.executar_tarefa).map((a) => a.id);
}

/** A tarefa que seria criada se o dono aprovasse agora (sem o destinatário, que ele escolhe). */
export function propostaDeTarefa(ctx: Contexto, sala: Sala) {
  if (sala.estado !== 'aguardando_decisao') return null;
  const plano = planoDaSala(ctx, sala);
  if (!plano) return null;
  return {
    projeto_id: sala.projeto_id, de_agente: AGENTE_DA_SALA, titulo: sala.titulo, ...plano,
    candidatos: executoresDaSala(ctx, sala),
  };
}

/** Dados que o dono assina para aprovar (calculados pelo hub). */
export function dadosDaAprovacao(ctx: Contexto, salaId: string, para: string) {
  const sala = obterSala(ctx, salaId);
  const p = propostaDeTarefa(ctx, sala);
  if (!p) throw new ErroUAH('estado', 'Esta sala não está aguardando a sua decisão.', 409);
  if (obterProjeto(ctx, sala.projeto_id)?.arquivado_em !== null) throw new ErroUAH('nao_encontrado', MSG.projeto, 404);
  if (!p.candidatos.includes(para)) {
    throw new ErroUAH('destinatario', 'Escolha um agente Claude Code com "executar tarefa" neste projeto (aba Projetos e acessos).', 409);
  }
  const base = { projeto_id: p.projeto_id, de_agente: p.de_agente, para_agente: para, titulo: p.titulo, descricao: p.descricao };
  return { sala: sala.id, projeto: base.projeto_id, de: base.de_agente, para, titulo: base.titulo, hash_conteudo: hashDaTarefa(base) };
}

/** Cria a tarefa já aprovada e liga à sala, tudo junto: não existe tarefa da sala antes da decisão do dono. */
export function aprovarSala(ctx: Contexto, d: ReturnType<typeof dadosDaAprovacao>, assinado: Assinado): { sala: string; tarefa: string } {
  return ctx.banco.transacao(() => {
    // Recalcula a partir do banco: se algo mudou desde a assinatura, o texto não bate e nada é criado.
    const agora = dadosDaAprovacao(ctx, d.sala, d.para);
    if (agora.hash_conteudo !== d.hash_conteudo) throw new ErroUAH('texto_mudou', 'O plano mudou: leia de novo e decida outra vez.', 409);
    const sala = obterSala(ctx, d.sala);
    const p = propostaDeTarefa(ctx, sala)!;
    const tarefa = criarTarefaAprovadaDaSala(ctx, { projeto: sala.projeto_id, para: d.para, titulo: p.titulo, descricao: p.descricao, assinado });
    ctx.banco.executar('UPDATE salas SET tarefa_id = ?, atualizado_em = ? WHERE id = ?', tarefa, agoraIso(ctx), sala.id);
    mudarEstado(ctx, sala.id, 'aprovada', { tipo: 'dono' }, 'dono');
    return { sala: sala.id, tarefa };
  });
}

export function recusarSala(ctx: Contexto, salaId: string): Sala {
  return mudarEstado(ctx, salaId, 'recusada', { tipo: 'dono' }, 'dono');
}

/** Encerrar uma sala aprovada cancela a tarefa que ainda não começou ou que parou: é assim que se troca um plano já aprovado. */
export function encerrarSalaETarefa(ctx: Contexto, salaId: string): Sala {
  return ctx.banco.transacao(() => {
    const s = encerrarSala(ctx, salaId);
    const t = s.tarefa_id ? obterTarefa(ctx, s.tarefa_id) : undefined;
    if (t) cancelarTarefaDaSala(ctx, t);
    return s;
  });
}

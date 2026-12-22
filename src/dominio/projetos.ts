// Projetos e acessos com capacidades fixas (DS4 alternativa B). Isolamento: tudo passa por acessoDe().
import { ErroUAH, MSG } from './erros.ts';
import { RE_SLUG } from './filtro.ts';
import { agoraIso, evento, type Contexto } from './contexto.ts';
import { obterAgente, recusarAgenteInterno, TIPO_VIGIA_DA_SALA } from './agentes.ts';

export interface Capacidades {
  ler: boolean;
  enviar_mensagem: boolean;
  pedir_tarefa: boolean;
  executar_tarefa: boolean;
}

export const CAPACIDADES_PADRAO: Capacidades = { ler: true, enviar_mensagem: true, pedir_tarefa: false, executar_tarefa: false };

export interface Projeto {
  id: string;
  nome: string;
  criado_em: string;
  arquivado_em: string | null;
}

export function criarProjeto(ctx: Contexto, dados: { id: string; nome: string }): Projeto {
  if (!RE_SLUG.test(dados.id)) throw new ErroUAH('id_invalido', 'Identificador do projeto inválido (minúsculas, números e hífen).');
  if (!dados.nome.trim() || dados.nome.length > 120) throw new ErroUAH('nome_invalido', 'Nome do projeto inválido.');
  return ctx.banco.transacao(() => {
    if (ctx.banco.um('SELECT 1 FROM projetos WHERE id = ?', dados.id)) throw new ErroUAH('duplicado', 'Já existe projeto com esse identificador.');
    ctx.banco.executar('INSERT INTO projetos (id, nome, criado_em) VALUES (?, ?, ?)', dados.id, dados.nome.trim(), agoraIso(ctx));
    evento(ctx, { atorTipo: 'dono', projetoId: dados.id, acao: 'projeto_criado', resultado: 'ok', detalhe: { nome: dados.nome.trim() } });
    return obterProjeto(ctx, dados.id)!;
  });
}

export function arquivarProjeto(ctx: Contexto, id: string): void {
  ctx.banco.transacao(() => {
    const p = obterProjeto(ctx, id);
    if (!p || p.arquivado_em) throw new ErroUAH('nao_encontrado', 'Projeto não encontrado ou já arquivado.');
    ctx.banco.executar('UPDATE projetos SET arquivado_em = ? WHERE id = ?', agoraIso(ctx), id);
    evento(ctx, { atorTipo: 'dono', projetoId: id, acao: 'projeto_arquivado', resultado: 'ok' });
  });
}

export function obterProjeto(ctx: Contexto, id: string): Projeto | undefined {
  return ctx.banco.um<Projeto>('SELECT id, nome, criado_em, arquivado_em FROM projetos WHERE id = ?', id);
}

export function listarProjetos(ctx: Contexto): Projeto[] {
  return ctx.banco.todos<Projeto>('SELECT id, nome, criado_em, arquivado_em FROM projetos ORDER BY criado_em');
}

export function definirAcesso(ctx: Contexto, agenteId: string, projetoId: string, caps: Capacidades, ativo: boolean): void {
  ctx.banco.transacao(() => {
    const ag = obterAgente(ctx, agenteId);
    const pr = obterProjeto(ctx, projetoId);
    if (!ag || ag.arquivado_em) throw new ErroUAH('nao_encontrado', 'Agente não encontrado.');
    recusarAgenteInterno(ag);
    if (ag.tipo_cliente === TIPO_VIGIA_DA_SALA) throw new ErroUAH('agente_interno', 'O vigia da sala não recebe acesso a projeto: ele só leva e traz as falas.', 409);
    if (!pr || pr.arquivado_em) throw new ErroUAH('nao_encontrado', 'Projeto não encontrado.');
    const antes = ctx.banco.um('SELECT ler, enviar_mensagem, pedir_tarefa, executar_tarefa, ativo FROM acessos WHERE agente_id = ? AND projeto_id = ?', agenteId, projetoId);
    const v = (b: boolean) => (b ? 1 : 0);
    ctx.banco.executar(
      `INSERT INTO acessos (agente_id, projeto_id, ler, enviar_mensagem, pedir_tarefa, executar_tarefa, ativo, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(agente_id, projeto_id) DO UPDATE SET ler = excluded.ler, enviar_mensagem = excluded.enviar_mensagem,
         pedir_tarefa = excluded.pedir_tarefa, executar_tarefa = excluded.executar_tarefa, ativo = excluded.ativo, atualizado_em = excluded.atualizado_em`,
      agenteId, projetoId, v(caps.ler), v(caps.enviar_mensagem), v(caps.pedir_tarefa), v(caps.executar_tarefa), v(ativo), agoraIso(ctx),
    );
    evento(ctx, {
      atorTipo: 'dono', projetoId, acao: 'acesso_definido', resultado: 'ok', seguranca: true,
      detalhe: { agente: agenteId, antes: antes ?? null, depois: { ...caps, ativo } },
    });
  });
}

/** Capacidades do agente no projeto, ou null quando o projeto não existe, está arquivado ou o agente não tem acesso. */
export function acessoDe(ctx: Contexto, agenteId: string, projetoId: string): Capacidades | null {
  if (!RE_SLUG.test(projetoId)) return null;
  const linha = ctx.banco.um<{ ler: number; enviar_mensagem: number; pedir_tarefa: number; executar_tarefa: number }>(
    `SELECT a.ler, a.enviar_mensagem, a.pedir_tarefa, a.executar_tarefa FROM acessos a
     JOIN projetos p ON p.id = a.projeto_id
     WHERE a.agente_id = ? AND a.projeto_id = ? AND a.ativo = 1 AND p.arquivado_em IS NULL`,
    agenteId, projetoId,
  );
  if (!linha) return null;
  return { ler: !!linha.ler, enviar_mensagem: !!linha.enviar_mensagem, pedir_tarefa: !!linha.pedir_tarefa, executar_tarefa: !!linha.executar_tarefa };
}

/** Confere acesso e a capacidade pedida; resposta igual para "não existe" e "sem acesso" (DS4 regra 3). */
export function exigirAcesso(ctx: Contexto, agenteId: string, projetoId: string, capacidade?: keyof Capacidades): Capacidades {
  const caps = acessoDe(ctx, agenteId, projetoId);
  if (!caps) throw new ErroUAH('sem_acesso_projeto', MSG.projeto, 404);
  if (capacidade && !caps[capacidade]) throw new ErroUAH('sem_capacidade', MSG.semPermissao, 403);
  return caps;
}

export function projetosDoAgente(ctx: Contexto, agenteId: string): (Projeto & Capacidades)[] {
  return ctx.banco
    .todos<Projeto & { ler: number; enviar_mensagem: number; pedir_tarefa: number; executar_tarefa: number }>(
      `SELECT p.id, p.nome, p.criado_em, p.arquivado_em, a.ler, a.enviar_mensagem, a.pedir_tarefa, a.executar_tarefa
       FROM acessos a JOIN projetos p ON p.id = a.projeto_id
       WHERE a.agente_id = ? AND a.ativo = 1 AND p.arquivado_em IS NULL ORDER BY p.nome`,
      agenteId,
    )
    .map((l) => ({ ...l, ler: !!l.ler, enviar_mensagem: !!l.enviar_mensagem, pedir_tarefa: !!l.pedir_tarefa, executar_tarefa: !!l.executar_tarefa }));
}

export function listarAcessos(ctx: Contexto) {
  return ctx.banco.todos('SELECT agente_id, projeto_id, ler, enviar_mensagem, pedir_tarefa, executar_tarefa, ativo, atualizado_em FROM acessos ORDER BY projeto_id, agente_id');
}

/** Agentes do projeto (para destinatário de mensagem/tarefa), só com acesso ativo. */
export function agentesDoProjeto(ctx: Contexto, projetoId: string) {
  return ctx.banco.todos<{ id: string; nome: string; tipo_cliente: string; executar_tarefa: number }>(
    `SELECT g.id, g.nome, g.tipo_cliente, a.executar_tarefa FROM acessos a JOIN agentes g ON g.id = a.agente_id
     WHERE a.projeto_id = ? AND a.ativo = 1 AND g.arquivado_em IS NULL ORDER BY g.id`,
    projetoId,
  );
}

// Tarefas entre agentes: nascem "proposta" e só ficam executáveis com aprovação assinada pelo dono (DS3).
import { ErroUAH, MSG } from './erros.ts';
import { exigirSemSegredo, exigirTamanho, exigirTextoLimpo, RE_ID_TAREFA } from './filtro.ts';
import { agoraIso, evento, type Contexto } from './contexto.ts';
import { AGENTE_DA_SALA } from './agentes.ts';
import { acessoDe, exigirAcesso } from './projetos.ts';
import { assinaturaValida, chaveQueAssinou, lerTextoDoDesafio } from './dono.ts';
import { ancoraExiste } from './auditoria.ts';
import { AVISO_DADO } from './mensagens.ts';
import { espelharTarefaNaSala } from './salas.ts';
import { SELO_ESCOPO } from './sintese.ts';
import { jsonCanonico, novoId, sha256Hex } from '../util.ts';

export type EstadoTarefa = 'proposta' | 'aprovada' | 'recusada' | 'aceita' | 'em_andamento' | 'concluida' | 'bloqueada' | 'cancelada';
export type AcaoAgente = 'aceitar' | 'iniciar' | 'concluir' | 'bloquear' | 'retomar' | 'cancelar';

export interface Tarefa {
  id: string;
  projeto_id: string;
  de_agente: string;
  para_agente: string;
  titulo: string;
  descricao: string;
  hash_conteudo: string;
  estado: EstadoTarefa;
  criado_em: string;
  atualizado_em: string;
}

export function hashDaTarefa(t: { projeto_id: string; de_agente: string; para_agente: string; titulo: string; descricao: string }): string {
  return sha256Hex(jsonCanonico({ projeto: t.projeto_id, de: t.de_agente, para: t.para_agente, titulo: t.titulo, descricao: t.descricao }));
}

export function obterTarefa(ctx: Contexto, id: string): Tarefa | undefined {
  return ctx.banco.um<Tarefa>('SELECT * FROM tarefas WHERE id = ?', id);
}

export function criarTarefa(ctx: Contexto, agenteId: string, d: { projeto: string; para: string; titulo: string; descricao: string }) {
  exigirAcesso(ctx, agenteId, d.projeto, 'pedir_tarefa');
  const titulo = d.titulo.trim();
  if (!titulo || titulo.length > 200) throw new ErroUAH('titulo', 'Título vazio ou com mais de 200 caracteres.');
  exigirTamanho(d.descricao, ctx.config.limites.bytesConteudo, 'descricao');
  exigirTextoLimpo(titulo, 'titulo');
  exigirTextoLimpo(d.descricao, 'descricao');
  exigirSemSegredo(titulo, d.descricao);
  const destino = d.para === agenteId ? null : acessoDe(ctx, d.para, d.projeto);
  if (!destino || !destino.executar_tarefa) throw new ErroUAH('destinatario', 'Destinatário não encontrado neste projeto ou sem permissão para executar tarefas.');
  return ctx.banco.transacao(() => {
    const id = novoId('t');
    const agora = agoraIso(ctx);
    const base = { projeto_id: d.projeto, de_agente: agenteId, para_agente: d.para, titulo, descricao: d.descricao };
    ctx.banco.executar(
      `INSERT INTO tarefas (id, projeto_id, de_agente, para_agente, titulo, descricao, hash_conteudo, estado, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'proposta', ?, ?)`,
      id, d.projeto, agenteId, d.para, titulo, d.descricao, hashDaTarefa(base), agora, agora,
    );
    evento(ctx, { atorTipo: 'agente', atorId: agenteId, projetoId: d.projeto, acao: 'tarefa_criada', resultado: 'ok', detalhe: { tarefa: id, para: d.para } });
    return { id, projeto: d.projeto, estado: 'proposta', situacao: 'Aguardando aprovação do dono no painel do hub.' };
  });
}

export interface ConferenciaAprovacao {
  valida: boolean;
  motivo?: string;
}

/**
 * Reconfere a aprovação antes de entregar a tarefa como executável (DS3 regra 4):
 * assinatura válida (pela chave da sessão que a senha daquela época autorizou; nas aprovações antigas, pela própria
 * senha), texto congelado e ponta da corrente existente.
 */
export function conferirAprovacao(ctx: Contexto, t: Tarefa): ConferenciaAprovacao {
  const a = ctx.banco.um<{ texto_assinado: string; assinatura: string; chave_versao: number; hash_conteudo: string }>(
    "SELECT texto_assinado, assinatura, chave_versao, hash_conteudo FROM aprovacoes WHERE tarefa_id = ? AND decisao = 'aprovar' ORDER BY criado_em DESC LIMIT 1", t.id,
  );
  if (!a) return { valida: false, motivo: 'sem_aprovacao' };
  const publica = chaveQueAssinou(ctx, a.texto_assinado, Number(a.chave_versao));
  if (!publica || !assinaturaValida(publica, a.texto_assinado, a.assinatura)) return { valida: false, motivo: 'assinatura_invalida' };
  const lido = lerTextoDoDesafio(a.texto_assinado);
  const dados = lido.dados as { tarefa?: string; hash_conteudo?: string; decisao?: string } | undefined;
  const hashAtual = hashDaTarefa(t);
  // Tarefa nascida da sala (F-28): o dono assinou a sala e o texto; o vínculo sala → tarefa não muda depois de gravado.
  const daSala = lido.acao === 'sala_aprovar'
    && !!ctx.banco.um('SELECT 1 FROM salas WHERE id = ? AND tarefa_id = ?', (dados as { sala?: string } | undefined)?.sala ?? '', t.id);
  const direta = lido.acao === 'decidir_tarefa' && dados?.tarefa === t.id && dados.decisao === 'aprovar';
  if (!daSala && !direta) return { valida: false, motivo: 'assinatura_de_outra_acao' };
  if (dados?.hash_conteudo !== hashAtual || t.hash_conteudo !== hashAtual) return { valida: false, motivo: 'texto_mudou' };
  if (!lido.ponta || !ancoraExiste(ctx.banco, lido.ponta)) return { valida: false, motivo: 'ponta_inexistente' };
  return { valida: true };
}

const ESTADOS_EXECUTAVEIS: EstadoTarefa[] = ['aprovada', 'aceita', 'em_andamento', 'bloqueada'];

/**
 * A aprovação desta tarefa vale também como escopo (F-37)? Só a que o próprio hub montou a partir de uma solução final: um
 * agente que copie a linha para dentro do texto dele não ganha isso, porque o remetente é sempre o do token.
 */
function valeComoEscopo(t: Tarefa): boolean {
  return t.de_agente === AGENTE_DA_SALA && t.descricao.startsWith(`${SELO_ESCOPO}\n`);
}

/** Por que o agente parou, para o dono decidir na sala. null se a tarefa não está bloqueada. */
export function motivoDoBloqueio(ctx: Contexto, t: Tarefa): string | null {
  if (t.estado !== 'bloqueada') return null;
  return ctx.banco.um<{ nota: string | null }>('SELECT nota FROM tarefa_transicoes WHERE tarefa_id = ? ORDER BY id DESC LIMIT 1', t.id)?.nota ?? null;
}

function resumo(ctx: Contexto, t: Tarefa, agenteId: string) {
  const aprov = ctx.banco.um<{ decisao: string; motivo: string | null; criado_em: string }>(
    'SELECT decisao, motivo, criado_em FROM aprovacoes WHERE tarefa_id = ? ORDER BY criado_em DESC LIMIT 1', t.id,
  );
  const ultima = ctx.banco.um<{ para_estado: string; nota: string | null; criado_em: string }>(
    'SELECT para_estado, nota, criado_em FROM tarefa_transicoes WHERE tarefa_id = ? ORDER BY id DESC LIMIT 1', t.id,
  );
  const conf = ESTADOS_EXECUTAVEIS.includes(t.estado) ? conferirAprovacao(ctx, t) : { valida: false };
  return {
    id: t.id, titulo: t.titulo, descricao: t.descricao, de: t.de_agente, para: t.para_agente, estado: t.estado,
    executavel: conf.valida && t.para_agente === agenteId && t.estado !== 'bloqueada',
    escopo_aprovado: conf.valida && valeComoEscopo(t),
    // "conferida" só existe onde a aprovação é reconferida (estados executáveis); fora deles, false pareceria "inválida".
    aprovacao: aprov ? { decisao: aprov.decisao, motivo: aprov.motivo, em: aprov.criado_em, conferida: ESTADOS_EXECUTAVEIS.includes(t.estado) ? conf.valida : undefined } : { decisao: 'pendente' },
    ultima_nota: ultima?.nota ?? null,
    criada_em: t.criado_em, atualizada_em: t.atualizado_em,
  };
}

export function listarTarefas(ctx: Contexto, agenteId: string, q: { projeto: string; papel?: 'recebidas' | 'pedidas' | 'todas'; estado?: EstadoTarefa; limite?: number }) {
  exigirAcesso(ctx, agenteId, q.projeto, 'ler');
  const limite = Math.min(Math.max(q.limite ?? 30, 1), 100);
  const papel = q.papel ?? 'recebidas';
  const filtro = papel === 'recebidas' ? 'AND para_agente = ?' : papel === 'pedidas' ? 'AND de_agente = ?' : 'AND ? IS NOT NULL';
  const linhas = ctx.banco.todos<Tarefa>(
    `SELECT * FROM tarefas WHERE projeto_id = ? ${filtro} AND (? IS NULL OR estado = ?) ORDER BY criado_em DESC LIMIT ?`,
    q.projeto, agenteId, q.estado ?? null, q.estado ?? null, limite,
  );
  evento(ctx, { atorTipo: 'agente', atorId: agenteId, projetoId: q.projeto, acao: 'tarefas_listadas', resultado: 'ok', detalhe: { papel, entregues: linhas.length } });
  return { aviso: AVISO_DADO, projeto: q.projeto, tarefas: linhas.map((t) => resumo(ctx, t, agenteId)) };
}

function tarefaDoProjeto(ctx: Contexto, projeto: string, id: string): Tarefa {
  if (!RE_ID_TAREFA.test(id)) throw new ErroUAH('nao_encontrado', MSG.naoEncontrado, 404);
  const t = obterTarefa(ctx, id);
  if (!t || t.projeto_id !== projeto) throw new ErroUAH('nao_encontrado', MSG.naoEncontrado, 404);
  return t;
}

export function situacaoDaAprovacao(ctx: Contexto, agenteId: string, q: { projeto: string; tarefa_id: string }) {
  exigirAcesso(ctx, agenteId, q.projeto, 'ler');
  const t = tarefaDoProjeto(ctx, q.projeto, q.tarefa_id);
  return { aviso: AVISO_DADO, tarefa: resumo(ctx, t, agenteId) };
}

const TRANSICOES: Record<AcaoAgente, { de: EstadoTarefa[]; para: EstadoTarefa; quem: 'destinatario' | 'pedinte'; exigeAprovacao: boolean; exigeNota?: string }> = {
  aceitar: { de: ['aprovada'], para: 'aceita', quem: 'destinatario', exigeAprovacao: true },
  iniciar: { de: ['aceita'], para: 'em_andamento', quem: 'destinatario', exigeAprovacao: true },
  concluir: { de: ['em_andamento'], para: 'concluida', quem: 'destinatario', exigeAprovacao: true, exigeNota: 'resultado' },
  bloquear: { de: ['aceita', 'em_andamento'], para: 'bloqueada', quem: 'destinatario', exigeAprovacao: true, exigeNota: 'motivo do bloqueio' },
  retomar: { de: ['bloqueada'], para: 'em_andamento', quem: 'destinatario', exigeAprovacao: true },
  cancelar: { de: ['proposta', 'aprovada', 'aceita'], para: 'cancelada', quem: 'pedinte', exigeAprovacao: false },
};

export function atualizarTarefa(ctx: Contexto, agenteId: string, q: { projeto: string; tarefa_id: string; acao: AcaoAgente; nota?: string }) {
  const regra = TRANSICOES[q.acao];
  if (!regra) throw new ErroUAH('acao_invalida', 'Ação inválida.');
  const caps = exigirAcesso(ctx, agenteId, q.projeto, regra.quem === 'destinatario' ? 'executar_tarefa' : 'ler');
  void caps;
  const t = tarefaDoProjeto(ctx, q.projeto, q.tarefa_id);
  const dono = regra.quem === 'destinatario' ? t.para_agente : t.de_agente;
  if (dono !== agenteId) throw new ErroUAH('nao_e_seu', regra.quem === 'destinatario' ? 'Só o destinatário pode fazer isso.' : 'Só quem pediu pode cancelar.', 403);
  if (!regra.de.includes(t.estado)) {
    const possiveis = (Object.keys(TRANSICOES) as AcaoAgente[])
      .filter((a) => TRANSICOES[a].quem === regra.quem && TRANSICOES[a].de.includes(t.estado))
      .map((a) => `"${a}"`);
    const dica = possiveis.length ? ` Ações possíveis agora: ${possiveis.join(', ')}.` : ' Nenhuma ação sua é possível neste estado.';
    throw new ErroUAH('estado', `Não é possível "${q.acao}" uma tarefa no estado "${t.estado}".${dica}`, 409);
  }
  if (regra.exigeAprovacao) {
    const conf = conferirAprovacao(ctx, t);
    if (!conf.valida) {
      evento(ctx, { atorTipo: 'agente', atorId: agenteId, projetoId: q.projeto, acao: 'tarefa_atualizar', resultado: 'recusado', seguranca: true, detalhe: { tarefa: t.id, motivo: `aprovacao_${conf.motivo}` } });
      throw new ErroUAH('sem_aprovacao_valida', 'Tarefa sem aprovação válida do dono: não é executável.', 409);
    }
  }
  const nota = (q.nota ?? '').trim();
  if (regra.exigeNota && !nota) throw new ErroUAH('nota', `Informe o ${regra.exigeNota} no campo "nota".`);
  if (nota) {
    exigirTamanho(nota, ctx.config.limites.bytesConteudo, 'nota');
    exigirTextoLimpo(nota, 'nota');
    exigirSemSegredo(nota);
  }
  return ctx.banco.transacao(() => {
    const agora = agoraIso(ctx);
    ctx.banco.executar('INSERT INTO tarefa_transicoes (tarefa_id, de_estado, para_estado, ator_tipo, ator_id, nota, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
      t.id, t.estado, regra.para, 'agente', agenteId, nota || null, agora);
    ctx.banco.executar('UPDATE tarefas SET estado = ?, atualizado_em = ? WHERE id = ?', regra.para, agora, t.id);
    evento(ctx, { atorTipo: 'agente', atorId: agenteId, projetoId: q.projeto, acao: `tarefa_${q.acao}`, resultado: 'ok', detalhe: { tarefa: t.id, de: t.estado, para: regra.para } });
    espelharTarefaNaSala(ctx, t.id, regra.para);
    return { id: t.id, estado: regra.para };
  });
}

export interface Assinado {
  desafioId: string;
  texto: string;
  assinatura: string;
  chaveVersao: number;
  ponta: { seq: number; hash: string };
}

/**
 * Tarefa da sala (F-28): nasce e é aprovada na mesma transação, com a assinatura do dono. Chamada só pelo executor de
 * ações do painel, depois de conferir a assinatura.
 */
export function criarTarefaAprovadaDaSala(ctx: Contexto, d: { projeto: string; para: string; titulo: string; descricao: string; assinado: Assinado }): string {
  exigirTamanho(d.descricao, ctx.config.limites.bytesConteudo, 'descricao');
  exigirTextoLimpo(d.titulo, 'titulo');
  exigirTextoLimpo(d.descricao, 'descricao');
  exigirSemSegredo(d.titulo, d.descricao);
  return ctx.banco.transacao(() => {
    const autor = ctx.banco.um<{ tipo_cliente: string }>('SELECT tipo_cliente FROM agentes WHERE id = ?', AGENTE_DA_SALA);
    if (autor && autor.tipo_cliente !== 'sistema') throw new ErroUAH('duplicado', `O identificador "${AGENTE_DA_SALA}" é reservado e já está em uso.`, 409);
    const agora = agoraIso(ctx);
    if (!autor) {
      ctx.banco.executar("INSERT INTO agentes (id, nome, tipo_cliente, criado_em) VALUES (?, 'Sala de discussão (interno)', 'sistema', ?)", AGENTE_DA_SALA, agora);
    }
    const id = novoId('t');
    const base = { projeto_id: d.projeto, de_agente: AGENTE_DA_SALA, para_agente: d.para, titulo: d.titulo, descricao: d.descricao };
    const hash = hashDaTarefa(base);
    ctx.banco.executar(
      `INSERT INTO tarefas (id, projeto_id, de_agente, para_agente, titulo, descricao, hash_conteudo, estado, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'proposta', ?, ?)`,
      id, d.projeto, AGENTE_DA_SALA, d.para, d.titulo, d.descricao, hash, agora, agora,
    );
    evento(ctx, { atorTipo: 'hub', projetoId: d.projeto, acao: 'tarefa_criada', resultado: 'ok', detalhe: { tarefa: id, para: d.para, origem: 'sala' } });
    gravarDecisao(ctx, { tarefa: id, projeto: d.projeto, de: AGENTE_DA_SALA, para: d.para, titulo: d.titulo, hash_conteudo: hash, decisao: 'aprovar', motivo: '' }, d.assinado);
    return id;
  });
}

/**
 * O dono encerrou a sala: a tarefa dela que ainda não começou deixa de valer, inclusive a bloqueada (o agente poderia
 * retomá-la). Se ela já anda, recusa: a sala não pode dizer "cancelada" com o agente trabalhando.
 */
export function cancelarTarefaDaSala(ctx: Contexto, t: Tarefa): void {
  if (['concluida', 'recusada', 'cancelada'].includes(t.estado)) return;
  if (!['aprovada', 'aceita', 'bloqueada'].includes(t.estado)) {
    throw new ErroUAH('estado', `A tarefa desta sala está "${t.estado}" e não pode mais ser cancelada por aqui.`, 409);
  }
  ctx.banco.transacao(() => {
    const agora = agoraIso(ctx);
    ctx.banco.executar('INSERT INTO tarefa_transicoes (tarefa_id, de_estado, para_estado, ator_tipo, ator_id, nota, criado_em) VALUES (?, ?, ?, ?, NULL, ?, ?)',
      t.id, t.estado, 'cancelada', 'dono', 'sala encerrada pelo dono', agora);
    ctx.banco.executar("UPDATE tarefas SET estado = 'cancelada', atualizado_em = ? WHERE id = ?", agora, t.id);
  });
}

/** Dados que o dono assina para decidir (calculados pelo hub, nunca vindos do agente). */
export function dadosDaDecisao(ctx: Contexto, tarefaId: string, decisao: 'aprovar' | 'recusar', motivo: string) {
  const t = obterTarefa(ctx, tarefaId);
  if (!t) throw new ErroUAH('nao_encontrado', 'Tarefa não encontrada.', 404);
  if (t.estado !== 'proposta') throw new ErroUAH('estado', `A tarefa já está "${t.estado}".`, 409);
  if (decisao === 'recusar' && !motivo.trim()) throw new ErroUAH('motivo', 'Informe o motivo da recusa.');
  return {
    tarefa: t.id, projeto: t.projeto_id, de: t.de_agente, para: t.para_agente, titulo: t.titulo,
    hash_conteudo: hashDaTarefa(t), decisao, motivo: decisao === 'recusar' ? motivo.trim().slice(0, 500) : '',
  };
}

/** Grava a decisão assinada (chamada só pelo executor de ações do painel, depois de conferir a assinatura). */
export function gravarDecisao(ctx: Contexto, d: ReturnType<typeof dadosDaDecisao>, assinado: Assinado) {
  const t = obterTarefa(ctx, d.tarefa);
  if (!t || t.estado !== 'proposta') throw new ErroUAH('estado', 'A tarefa não está mais aguardando decisão.', 409);
  if (hashDaTarefa(t) !== d.hash_conteudo) throw new ErroUAH('texto_mudou', 'O texto da tarefa mudou: peça uma nova decisão.', 409);
  const agora = agoraIso(ctx);
  ctx.banco.executar(
    `INSERT INTO aprovacoes (id, tarefa_id, decisao, motivo, hash_conteudo, desafio_id, texto_assinado, assinatura, chave_versao, ponta_seq, ponta_hash, criado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    novoId('a'), t.id, d.decisao, d.motivo || null, d.hash_conteudo, assinado.desafioId, assinado.texto, assinado.assinatura, assinado.chaveVersao,
    assinado.ponta.seq, assinado.ponta.hash, agora,
  );
  const para: EstadoTarefa = d.decisao === 'aprovar' ? 'aprovada' : 'recusada';
  ctx.banco.executar('INSERT INTO tarefa_transicoes (tarefa_id, de_estado, para_estado, ator_tipo, ator_id, nota, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
    t.id, 'proposta', para, 'dono', null, d.motivo || null, agora);
  ctx.banco.executar('UPDATE tarefas SET estado = ?, atualizado_em = ? WHERE id = ?', para, agora, t.id);
  return { tarefa: t.id, estado: para };
}

export function tarefasDoProjeto(ctx: Contexto, projetoId: string | null, estado?: string) {
  return ctx.banco.todos<Tarefa>(
    'SELECT * FROM tarefas WHERE (? IS NULL OR projeto_id = ?) AND (? IS NULL OR estado = ?) ORDER BY criado_em DESC LIMIT 300',
    projetoId, projetoId, estado ?? null, estado ?? null,
  ).map((t) => ({
    ...t,
    aprovacao_conferida: ESTADOS_EXECUTAVEIS.includes(t.estado) ? conferirAprovacao(ctx, t).valida : null,
    transicoes: ctx.banco.todos('SELECT de_estado, para_estado, ator_tipo, ator_id, nota, criado_em FROM tarefa_transicoes WHERE tarefa_id = ? ORDER BY id', t.id),
  }));
}

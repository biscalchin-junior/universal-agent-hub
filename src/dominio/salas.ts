// Sala de discussão (F-28, Etapa 1): estados, limites, falas e intervenções do dono.
// Aqui não há rede nem provedor de IA: quem conduz é o coordenador (coordenador.ts), e quem fala com o Codex e o Claude
// Code é o vigia, fora do hub. Texto escrito por modelo é DADO: nunca aprova nem executa nada.
import { ErroUAH, MSG } from './erros.ts';
import { exigirTextoLimpo, exigirSemSegredo, padraoDeSegredo } from './filtro.ts';
import { agoraIso, evento, motivoSomenteLeitura, type Contexto } from './contexto.ts';
import { obterProjeto } from './projetos.ts';
import { novoId } from '../util.ts';

export const ESTADOS_SALA = [
  'discutindo', 'pausada', 'sintese_pronta', 'aguardando_decisao', 'aprovada', 'executando',
  'concluida', 'encerrada', 'recusada', 'interrompida', 'falhou',
] as const;
export type EstadoSala = (typeof ESTADOS_SALA)[number];

export type AutorFala = 'openai' | 'claude' | 'dono' | 'sistema';
export type TipoFala = 'fala' | 'intervencao' | 'sintese' | 'aviso';
export const POSICOES = ['concorda', 'concorda_com_ressalvas', 'discorda', 'precisa_de_informacao', 'indefinida'] as const;
export type Posicao = (typeof POSICOES)[number];

export const LIMITES_SALA = {
  rodadasPadrao: 2,
  rodadasTeto: 8,
  /** Consenso declarado só vale a partir desta rodada: modelos tendem a concordar de cara. */
  rodadasMinimasParaConsenso: 2,
  /** Folga de chamadas além de 2 por rodada: repetições depois de erro e a síntese (Etapa 4). */
  chamadasExtras: 4,
  caracteresPorRodada: 15_000,
  caracteresTeto: 200_000,
  intervencoesPorSala: 20,
  bytesProblema: 16_384,
  bytesIntervencao: 8_192,
  /** Teto do texto que vai a um provedor numa chamada. */
  contextoMaxCaracteres: 100_000,
  /** Perguntas do ChatGPT ao Claude Code sobre o projeto (F-33), fora da conta das rodadas. */
  perguntasPorSala: 6,
  /** Folga de texto para as respostas da pesquisa. */
  caracteresDaPesquisa: 90_000,
  bytesDaResposta: 24 * 1024,
} as const;

const chaveDaLeitura = (projetoId: string) => `sala_leitura:${projetoId}`;

/** O dono deixou o Claude Code ler a pasta deste projeto para responder na sala (F-33)? Desligado por padrão. */
export function leituraLigada(ctx: Contexto, projetoId: string): boolean {
  return ctx.banco.meta(chaveDaLeitura(projetoId)) === '1';
}

/** Ato do dono, uma vez por projeto. Fica em `meta`: uma coluna nova não chegaria aos bancos que já existem. */
export function definirLeitura(ctx: Contexto, projetoId: string, ligar: boolean): void {
  exigirEscrita(ctx);
  const p = obterProjeto(ctx, projetoId);
  if (!p || p.arquivado_em) throw new ErroUAH('nao_encontrado', MSG.projeto, 404);
  if (ligar) ctx.banco.definirMeta(chaveDaLeitura(projetoId), '1');
  else ctx.banco.apagarMeta(chaveDaLeitura(projetoId));
}

/**
 * A pesquisa no projeto dentro das falas. É gravada como "aviso" de um modelo: pergunta do ChatGPT (`conteudo` = o que ele
 * entendeu, `proposta` = a pergunta) e resposta do Claude Code. Assim não conta como rodada nem como posição, e o banco
 * que já existe aceita. Aviso do hub tem autor "sistema".
 */
export function pesquisaDaSala(falas: Fala[]): { itens: Fala[]; perguntas: number; pendente: Fala | null } {
  const itens = falas.filter((f) => f.tipo === 'aviso' && f.autor !== 'sistema');
  const ultima = itens.at(-1);
  return { itens, perguntas: itens.filter((f) => f.autor === 'openai').length, pendente: ultima?.autor === 'openai' ? ultima : null };
}

/** Estados em que a sala ainda gasta chamadas ou espera o dono: só uma por vez. */
const ESTADOS_ATIVOS: EstadoSala[] = ['discutindo', 'pausada'];
/** Estados dos quais o dono ainda pode falar com a sala. */
const ESTADOS_ABERTOS: EstadoSala[] = ['discutindo', 'pausada', 'sintese_pronta', 'aguardando_decisao'];

const TRANSICOES: Record<EstadoSala, EstadoSala[]> = {
  discutindo: ['pausada', 'sintese_pronta', 'encerrada', 'falhou'],
  pausada: ['discutindo', 'encerrada'],
  sintese_pronta: ['aguardando_decisao', 'discutindo', 'encerrada'],
  aguardando_decisao: ['aprovada', 'discutindo', 'recusada', 'encerrada'],
  aprovada: ['executando', 'falhou', 'encerrada'],
  executando: ['concluida', 'falhou', 'interrompida'],
  interrompida: ['encerrada'],
  concluida: [],
  encerrada: [],
  recusada: [],
  falhou: [],
};

export const RE_ID_SALA = /^s_[A-Za-z0-9]{12,40}$/;

export interface Sala {
  id: string;
  projeto_id: string;
  titulo: string;
  problema: string;
  estado: EstadoSala;
  motivo_estado: string | null;
  max_rodadas: number;
  max_chamadas: number;
  max_caracteres: number;
  chamadas: number;
  caracteres: number;
  tarefa_id: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface Fala {
  id: string;
  sala_id: string;
  ordem: number;
  rodada: number;
  autor: AutorFala;
  tipo: TipoFala;
  posicao: Posicao | null;
  proposta: string | null;
  riscos: string[];
  conteudo: string;
  incompleta: boolean;
  modelo: string | null;
  criado_em: string;
}

interface LinhaFala extends Omit<Fala, 'riscos' | 'incompleta'> {
  riscos: string;
  incompleta: number;
}

const COLUNAS_SALA = 'id, projeto_id, titulo, problema, estado, motivo_estado, max_rodadas, max_chamadas, max_caracteres, chamadas, caracteres, tarefa_id, criado_em, atualizado_em';

function exigirEscrita(ctx: Contexto): void {
  if (motivoSomenteLeitura(ctx)) throw new ErroUAH('somente_leitura', MSG.somenteLeitura, 423);
}

/** Resposta igual para "não existe" e "é de outro projeto" (como nas demais consultas). */
export function obterSala(ctx: Contexto, id: string, projetoId?: string): Sala {
  const s = RE_ID_SALA.test(id) ? ctx.banco.um<Sala>(`SELECT ${COLUNAS_SALA} FROM salas WHERE id = ?`, id) : undefined;
  if (!s || (projetoId !== undefined && s.projeto_id !== projetoId)) throw new ErroUAH('nao_encontrado', MSG.naoEncontrado, 404);
  return s;
}

/** `projetoId` null é só para o painel do dono, que vê as salas de todos os projetos. */
export function listarSalas(ctx: Contexto, projetoId: string | null, limite = 50): Sala[] {
  return ctx.banco.todos<Sala>(`SELECT ${COLUNAS_SALA} FROM salas WHERE (? IS NULL OR projeto_id = ?) ORDER BY criado_em DESC, id LIMIT ?`,
    projetoId, projetoId, Math.min(Math.max(limite, 1), 200));
}

function paraFala(l: LinhaFala): Fala {
  let riscos: string[] = [];
  try {
    const r = JSON.parse(l.riscos);
    if (Array.isArray(r)) riscos = r.filter((x): x is string => typeof x === 'string');
  } catch { /* riscos ilegíveis ficam vazios */ }
  return { ...l, riscos, incompleta: !!l.incompleta };
}

/** Falas em ordem. `depoisDe` permite ao painel pedir só o que chegou desde a última consulta. */
export function falasDaSala(ctx: Contexto, salaId: string, depoisDe = 0): Fala[] {
  return ctx.banco
    .todos<LinhaFala>(
      `SELECT id, sala_id, ordem, rodada, autor, tipo, posicao, proposta, riscos, conteudo, incompleta, modelo, criado_em
       FROM sala_falas WHERE sala_id = ? AND ordem > ? ORDER BY ordem`,
      salaId, depoisDe,
    )
    .map(paraFala);
}

/** Quantas falas COMPLETAS de modelo já houve: decide de quem é a vez e em que rodada estamos. */
export function falasCompletas(ctx: Contexto, salaId: string): number {
  return Number(ctx.banco.um<{ n: number }>("SELECT COUNT(*) AS n FROM sala_falas WHERE sala_id = ? AND tipo = 'fala' AND incompleta = 0", salaId)!.n);
}

/** A rodada da próxima fala: cada rodada tem uma fala de cada modelo (ChatGPT primeiro). */
export function rodadaDaProximaFala(completas: number): number {
  return Math.floor(completas / 2) + 1;
}

export function quemFalaAgora(completas: number): 'openai' | 'claude' {
  return completas % 2 === 0 ? 'openai' : 'claude';
}

function validarTexto(texto: string, campo: string, maxBytes: number): string {
  const limpo = texto.trim();
  if (!limpo) throw new ErroUAH('vazio', `O campo "${campo}" está vazio.`);
  if (Buffer.byteLength(limpo, 'utf8') > maxBytes) throw new ErroUAH('tamanho', `O campo "${campo}" passou do limite de ${maxBytes} bytes.`);
  exigirTextoLimpo(limpo, campo);
  exigirSemSegredo(limpo);
  return limpo;
}

export interface NovaSala {
  projeto: string;
  titulo: string;
  problema: string;
  maxRodadas?: number;
}

/**
 * Confere o pedido de sala sem gravar nada e devolve os textos já aparados. O painel usa antes de montar o texto a
 * assinar, para uma credencial colada no problema nunca chegar ao banco (nem dentro do desafio).
 */
export function conferirNovaSala(ctx: Contexto, d: NovaSala): Required<NovaSala> {
  const projeto = obterProjeto(ctx, d.projeto);
  if (!projeto || projeto.arquivado_em) throw new ErroUAH('nao_encontrado', MSG.projeto, 404);
  const titulo = validarTexto(d.titulo, 'titulo', 240);
  if (titulo.length > 120) throw new ErroUAH('tamanho', 'O título passou de 120 caracteres.');
  const problema = validarTexto(d.problema, 'problema', LIMITES_SALA.bytesProblema);
  const maxRodadas = d.maxRodadas ?? LIMITES_SALA.rodadasPadrao;
  if (!Number.isInteger(maxRodadas) || maxRodadas < 1 || maxRodadas > LIMITES_SALA.rodadasTeto) {
    throw new ErroUAH('limite_invalido', `O número de rodadas vai de 1 a ${LIMITES_SALA.rodadasTeto}.`);
  }
  return { projeto: d.projeto, titulo, problema, maxRodadas };
}

/** O mesmo, para a fala ou orientação do dono. */
export function conferirOrientacao(texto: string): string {
  return validarTexto(texto, 'orientacao', LIMITES_SALA.bytesIntervencao);
}

/** Uma sala em andamento por vez. `exceto` é a própria sala que vai continuar. */
function exigirNenhumaAtiva(ctx: Contexto, exceto = ''): void {
  const ativa = ctx.banco.um(`SELECT 1 FROM salas WHERE id <> ? AND estado IN (${ESTADOS_ATIVOS.map(() => '?').join(',')})`, exceto, ...ESTADOS_ATIVOS);
  if (ativa) throw new ErroUAH('sala_ativa', 'Já existe uma sala em andamento. Termine ou encerre a anterior.', 409);
}

/** Projeto arquivado não gasta mais chamadas. */
function exigirProjetoAtivo(ctx: Contexto, s: Sala): void {
  if (obterProjeto(ctx, s.projeto_id)?.arquivado_em !== null) throw new ErroUAH('nao_encontrado', MSG.projeto, 404);
}

/** Ato do dono (a rota do painel confere sessão e assinatura antes de chamar). */
export function criarSala(ctx: Contexto, d: NovaSala): Sala {
  exigirEscrita(ctx);
  const { titulo, problema, maxRodadas: rodadas } = conferirNovaSala(ctx, d);
  return ctx.banco.transacao(() => {
    exigirNenhumaAtiva(ctx);
    const id = novoId('s');
    const agora = agoraIso(ctx);
    // Cada pergunta ao projeto são duas chamadas (perguntar e responder), mais duas de folga.
    const lendo = leituraLigada(ctx, d.projeto);
    const chamadasDaPesquisa = lendo ? LIMITES_SALA.perguntasPorSala * 2 + 2 : 0;
    const textoDaPesquisa = lendo ? LIMITES_SALA.caracteresDaPesquisa : 0;
    ctx.banco.executar(
      `INSERT INTO salas (id, projeto_id, titulo, problema, estado, max_rodadas, max_chamadas, max_caracteres, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, 'discutindo', ?, ?, ?, ?, ?)`,
      id, d.projeto, titulo, problema, rodadas, rodadas * 2 + LIMITES_SALA.chamadasExtras + chamadasDaPesquisa,
      Math.min(rodadas * LIMITES_SALA.caracteresPorRodada + textoDaPesquisa, LIMITES_SALA.caracteresTeto), agora, agora,
    );
    ctx.banco.executar("INSERT INTO sala_transicoes (sala_id, de_estado, para_estado, ator_tipo, motivo, criado_em) VALUES (?, 'novo', 'discutindo', 'dono', NULL, ?)", id, agora);
    evento(ctx, { atorTipo: 'dono', projetoId: d.projeto, acao: 'sala_criada', resultado: 'ok',
      detalhe: { sala: id, max_rodadas: rodadas, bytes_problema: Buffer.byteLength(problema) } });
    return obterSala(ctx, id);
  });
}

export interface Ator {
  tipo: 'dono' | 'hub';
}

/** Única porta de mudança de estado: confere o grafo, grava a transição e o histórico, tudo junto. */
export function mudarEstado(ctx: Contexto, salaId: string, para: EstadoSala, ator: Ator, motivo?: string): Sala {
  return ctx.banco.transacao(() => {
    const s = obterSala(ctx, salaId);
    if (!TRANSICOES[s.estado].includes(para)) {
      throw new ErroUAH('transicao_invalida', 'A sala não pode ir para esse estado a partir do estado atual.', 409);
    }
    const agora = agoraIso(ctx);
    ctx.banco.executar('INSERT INTO sala_transicoes (sala_id, de_estado, para_estado, ator_tipo, motivo, criado_em) VALUES (?, ?, ?, ?, ?, ?)',
      salaId, s.estado, para, ator.tipo, motivo ?? null, agora);
    const r = ctx.banco.executar('UPDATE salas SET estado = ?, motivo_estado = ?, atualizado_em = ? WHERE id = ? AND estado = ?',
      para, motivo ?? null, agora, salaId, s.estado);
    if (Number(r.changes) !== 1) throw new ErroUAH('transicao_invalida', 'A sala mudou enquanto a ação era feita. Tente de novo.', 409);
    evento(ctx, { atorTipo: ator.tipo, projetoId: s.projeto_id, acao: 'sala_estado', resultado: 'ok',
      detalhe: { sala: salaId, de: s.estado, para, motivo: motivo ?? null } });
    return obterSala(ctx, salaId);
  });
}

export function pausarSala(ctx: Contexto, salaId: string): Sala {
  exigirEscrita(ctx);
  return mudarEstado(ctx, salaId, 'pausada', { tipo: 'dono' }, 'dono');
}

export function retomarSala(ctx: Contexto, salaId: string): Sala {
  exigirEscrita(ctx);
  exigirProjetoAtivo(ctx, obterSala(ctx, salaId));
  return mudarEstado(ctx, salaId, 'discutindo', { tipo: 'dono' });
}

/** O dono arquivou o projeto: as salas abertas dele terminam. Devolve quais, para interromper a chamada em andamento. */
export function encerrarSalasDoProjeto(ctx: Contexto, projetoId: string): string[] {
  const ids = ctx.banco.todos<{ id: string }>(
    `SELECT id FROM salas WHERE projeto_id = ? AND estado IN (${ESTADOS_ABERTOS.map(() => '?').join(',')})`, projetoId, ...ESTADOS_ABERTOS,
  ).map((l) => l.id);
  for (const id of ids) mudarEstado(ctx, id, 'encerrada', { tipo: 'dono' }, 'projeto_arquivado');
  return ids;
}

export function encerrarSala(ctx: Contexto, salaId: string): Sala {
  exigirEscrita(ctx);
  return mudarEstado(ctx, salaId, 'encerrada', { tipo: 'dono' }, 'dono');
}

/** O estado da execução vem da tarefa existente, sem um segundo controle paralelo. */
export function espelharTarefaNaSala(ctx: Contexto, tarefaId: string, estadoDaTarefa: string): void {
  const s = ctx.banco.um<{ id: string; estado: EstadoSala }>('SELECT id, estado FROM salas WHERE tarefa_id = ?', tarefaId);
  if (!s) return;
  if (s.estado === 'aprovada' && estadoDaTarefa === 'em_andamento') mudarEstado(ctx, s.id, 'executando', { tipo: 'hub' }, 'tarefa_iniciada');
  else if (s.estado === 'executando' && estadoDaTarefa === 'concluida') mudarEstado(ctx, s.id, 'concluida', { tipo: 'hub' }, 'tarefa_concluida');
}

/**
 * Mais uma rodada (a base do "pedir ajustes"): ajusta os limites para caber uma rodada, nunca acima do teto,
 * grava a orientação do dono, se houver, e volta a discutir.
 */
export function pedirNovaRodada(ctx: Contexto, salaId: string, orientacao?: string): Sala {
  exigirEscrita(ctx);
  const texto = orientacao?.trim() ? validarTexto(orientacao, 'orientacao', LIMITES_SALA.bytesIntervencao) : null;
  return ctx.banco.transacao(() => {
    const s = obterSala(ctx, salaId);
    if (!(['pausada', 'sintese_pronta', 'aguardando_decisao'] as EstadoSala[]).includes(s.estado)) {
      throw new ErroUAH('transicao_invalida', 'A sala não pode ganhar mais uma rodada neste estado.', 409);
    }
    exigirProjetoAtivo(ctx, s);
    // Parada para o resumo não conta como ativa: outra sala pode ter começado nesse meio-tempo.
    exigirNenhumaAtiva(ctx, salaId);
    const falas = falasCompletas(ctx, salaId);
    // Pausada: uma a mais que o combinado. Parada (concordância, repetição, limite): só uma além das que já houve.
    const maxRodadas = (s.estado === 'pausada' ? s.max_rodadas : Math.ceil(falas / 2)) + 1;
    if (maxRodadas > LIMITES_SALA.rodadasTeto) {
      throw new ErroUAH('limite_teto', `A sala já está no teto de ${LIMITES_SALA.rodadasTeto} rodadas. Encerre ou recuse.`, 409);
    }
    const usados = s.caracteres + (texto?.length ?? 0);
    if (usados >= LIMITES_SALA.caracteresTeto) {
      throw new ErroUAH('limite_teto', 'A sala já está no teto de tamanho de texto. Encerre ou recuse.', 409);
    }
    // Chamadas e texto contam a partir do que já foi gasto: senão a rodada nova poderia parar antes da primeira fala.
    const novasFalas = maxRodadas * 2 - falas;
    const maxChamadas = Math.max(s.max_chamadas, s.chamadas + novasFalas + LIMITES_SALA.chamadasExtras);
    const maxCaracteres = Math.max(s.max_caracteres,
      Math.min(usados + Math.ceil(novasFalas / 2) * LIMITES_SALA.caracteresPorRodada, LIMITES_SALA.caracteresTeto));
    ctx.banco.executar('UPDATE salas SET max_rodadas = ?, max_chamadas = ?, max_caracteres = ?, atualizado_em = ? WHERE id = ?',
      maxRodadas, maxChamadas, maxCaracteres, agoraIso(ctx), salaId);
    if (texto) gravarFala(ctx, s, { autor: 'dono', tipo: 'intervencao', conteudo: texto });
    evento(ctx, { atorTipo: 'dono', projetoId: s.projeto_id, acao: 'sala_nova_rodada', resultado: 'ok',
      detalhe: { sala: salaId, max_rodadas: maxRodadas, com_orientacao: !!texto } });
    return mudarEstado(ctx, salaId, 'discutindo', { tipo: 'dono' }, 'nova_rodada');
  });
}

/** Fala do dono no meio da discussão. Não muda o estado; entra no contexto da próxima chamada. */
export function registrarIntervencao(ctx: Contexto, salaId: string, texto: string): Fala {
  exigirEscrita(ctx);
  const limpo = validarTexto(texto, 'intervencao', LIMITES_SALA.bytesIntervencao);
  return ctx.banco.transacao(() => {
    const s = obterSala(ctx, salaId);
    if (!ESTADOS_ABERTOS.includes(s.estado)) throw new ErroUAH('transicao_invalida', 'Esta sala não aceita mais intervenções.', 409);
    const n = Number(ctx.banco.um<{ n: number }>("SELECT COUNT(*) AS n FROM sala_falas WHERE sala_id = ? AND tipo = 'intervencao'", salaId)!.n);
    if (n >= LIMITES_SALA.intervencoesPorSala) throw new ErroUAH('limite_intervencoes', MSG.limite, 429);
    return gravarFala(ctx, s, { autor: 'dono', tipo: 'intervencao', conteudo: limpo });
  });
}

export interface NovaFala {
  autor: AutorFala;
  tipo: TipoFala;
  conteudo: string;
  posicao?: Posicao | null;
  proposta?: string | null;
  riscos?: string[];
  incompleta?: boolean;
  modelo?: string | null;
}

/**
 * Grava uma fala imutável, com número de ordem e rodada. O texto que parecer credencial NUNCA é gravado:
 * troca-se por um aviso e o histórico registra (sem o valor).
 */
export function gravarFala(ctx: Contexto, sala: Sala, f: NovaFala): Fala {
  return ctx.banco.transacao(() => {
    let conteudo = f.conteudo;
    let proposta = f.proposta ?? null;
    let riscos = f.riscos ?? [];
    let barrado: string | null = null;
    for (const t of [conteudo, proposta ?? '', ...riscos]) {
      barrado = padraoDeSegredo(t);
      if (barrado) break;
    }
    if (barrado) {
      conteudo = '[fala removida pelo hub: parecia conter uma credencial]';
      proposta = null;
      riscos = [];
      evento(ctx, { atorTipo: 'hub', projetoId: sala.projeto_id, acao: 'sala_segredo_barrado', resultado: 'recusado', seguranca: true,
        detalhe: { sala: sala.id, autor: f.autor, padrao: barrado } });
    }
    const ordem = Number(ctx.banco.um<{ n: number }>('SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM sala_falas WHERE sala_id = ?', sala.id)!.n);
    // Fala de modelo e intervenção do dono levam o número da rodada em que acontecem (a da próxima fala completa).
    const rodada = rodadaDaProximaFala(falasCompletas(ctx, sala.id));
    const id = novoId('f');
    const posicao = f.tipo === 'fala' ? (barrado ? 'indefinida' : (f.posicao ?? 'indefinida')) : null;
    ctx.banco.executar(
      `INSERT INTO sala_falas (id, sala_id, ordem, rodada, autor, tipo, posicao, proposta, riscos, conteudo, incompleta, modelo, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, sala.id, ordem, rodada, f.autor, f.tipo, posicao, proposta, JSON.stringify(riscos), conteudo, f.incompleta ? 1 : 0, f.modelo ?? null, agoraIso(ctx),
    );
    ctx.banco.executar('UPDATE salas SET caracteres = caracteres + ?, atualizado_em = ? WHERE id = ?', conteudo.length, agoraIso(ctx), sala.id);
    evento(ctx, { atorTipo: f.autor === 'dono' ? 'dono' : 'hub', projetoId: sala.projeto_id,
      acao: f.tipo === 'intervencao' ? 'sala_intervencao' : 'sala_fala', resultado: 'ok',
      detalhe: { sala: sala.id, fala: id, ordem, rodada, autor: f.autor, tipo: f.tipo, posicao, incompleta: !!f.incompleta, caracteres: conteudo.length } });
    return falasDaSala(ctx, sala.id, ordem - 1)[0]!;
  });
}

/** Cada pedido a um provedor, dê certo ou não, conta como chamada (é o que gasta a cota). */
export function contarChamada(ctx: Contexto, salaId: string): void {
  ctx.banco.executar('UPDATE salas SET chamadas = chamadas + 1, atualizado_em = ? WHERE id = ?', agoraIso(ctx), salaId);
}

/**
 * Ao ligar o hub, ou ao sair do modo somente leitura: sala que estava "discutindo" ficou sem quem a conduza. Volta como
 * pausada, nunca como discutindo: quem decide retomar é o dono. `emExecucao` poupa a que ainda está sendo conduzida.
 */
export function recuperarSalas(ctx: Contexto, motivo = 'hub_reiniciado', emExecucao: (id: string) => boolean = () => false): number {
  if (motivoSomenteLeitura(ctx)) return 0;
  const ids = ctx.banco.todos<{ id: string }>("SELECT id FROM salas WHERE estado = 'discutindo'").map((l) => l.id).filter((id) => !emExecucao(id));
  for (const id of ids) mudarEstado(ctx, id, 'pausada', { tipo: 'hub' }, motivo);
  return ids.length;
}

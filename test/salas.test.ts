// Sala de discussão (F-28, Etapa 1): estados, limites, falas, intervenções e coordenador, com provedor FALSO.
// Nenhum teste chama a internet nem usa chave. As "chaves" abaixo são inventadas, só para o filtro reconhecer o formato.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apagarPasta, criarAmbiente, montarCenario } from './ajuda.ts';
import { ErroUAH } from '../src/dominio/erros.ts';
import { entrarSomenteLeitura, type Contexto } from '../src/dominio/contexto.ts';
import { verificarCorrente } from '../src/dominio/auditoria.ts';
import { arquivarProjeto } from '../src/dominio/projetos.ts';
import {
  contarChamada, criarSala, encerrarSala, falasCompletas, falasDaSala, listarSalas, LIMITES_SALA, obterSala, pausarSala,
  pedirNovaRodada, recuperarSalas, registrarIntervencao, retomarSala, type NovaSala, type Sala,
} from '../src/dominio/salas.ts';
import { analisar, Coordenador, ErroProvedor, lerPergunta, montarEntrada, similaridade, type PedidoProvedor, type Provedor } from '../src/dominio/coordenador.ts';

const MARCADOR = '---UAH---';
const SEM_ESPERA = async () => {};

type Roteiro = (n: number, p: PedidoProvedor) => string | Promise<string>;
type Falso = Provedor & { pedidos: PedidoProvedor[] };

function falso(roteiro: Roteiro): Falso {
  const pedidos: PedidoProvedor[] = [];
  return {
    pedidos,
    async falar(p) {
      pedidos.push(p);
      return { texto: await roteiro(pedidos.length, p), modelo: 'modelo-falso-1' };
    },
  };
}

const bloco = (texto: string, posicao: string, proposta: string | null, riscos: string[] = []) =>
  `${texto}\n${MARCADOR}\n${JSON.stringify({ posicao, proposta, riscos })}`;

/** Texto longo com vocabulário próprio, para duas falas nunca parecerem repetição. */
const unico = (rotulo: string, palavras = 40) => Array.from({ length: palavras }, (_, k) => `${rotulo}x${k}`).join(' ');

function recusa(fn: () => unknown, codigo: string): void {
  assert.throws(fn, (e: unknown) => e instanceof ErroUAH && e.codigo === codigo, `esperava a recusa "${codigo}"`);
}

async function preparar() {
  const amb = await criarAmbiente();
  montarCenario(amb);
  const ctx = amb.hub.ctx;
  return { amb, ctx, fim: async () => { await amb.fechar(); apagarPasta(amb.pasta); } };
}

async function esperar(cond: () => boolean, ms = 3000): Promise<void> {
  const limite = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > limite) throw new Error('tempo esgotado esperando a condição');
    await new Promise((r) => setTimeout(r, 5));
  }
}

function nova(ctx: Contexto, extra: Partial<NovaSala> = {}): Sala {
  return criarSala(ctx, { projeto: 'proj-a', titulo: 'Como organizar o cache', problema: 'texto-do-problema-123: como organizar o cache?', ...extra });
}

const concorda = (rotulo: string) => bloco(unico(rotulo), 'concorda', `proposta ${rotulo}`, ['risco de teste']);
const discorda = (rotulo: string) => bloco(unico(rotulo), 'discorda', `contraproposta ${rotulo}`, ['outro risco']);

test('criar sala: confere projeto, texto, segredo, limites e uma sala ativa por vez; o histórico não leva o texto', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    assert.equal(s.estado, 'discutindo');
    assert.equal(s.max_rodadas, LIMITES_SALA.rodadasPadrao);
    assert.equal(s.max_rodadas, 2);
    assert.equal(s.max_chamadas, 2 * 2 + LIMITES_SALA.chamadasExtras);
    assert.equal(s.max_caracteres, 2 * LIMITES_SALA.caracteresPorRodada);
    recusa(() => nova(ctx), 'sala_ativa');
    encerrarSala(ctx, s.id);
    recusa(() => nova(ctx, { projeto: 'nao-existe' }), 'nao_encontrado');
    recusa(() => nova(ctx, { problema: '   ' }), 'vazio');
    recusa(() => nova(ctx, { problema: `x`.repeat(LIMITES_SALA.bytesProblema + 1) }), 'tamanho');
    recusa(() => nova(ctx, { problema: 'use esta chave sk-proj-' + 'a'.repeat(30) }), 'segredo_detectado');
    recusa(() => nova(ctx, { maxRodadas: 9 }), 'limite_invalido');
    recusa(() => nova(ctx, { maxRodadas: 0 }), 'limite_invalido');
    recusa(() => nova(ctx, { titulo: 'x'.repeat(121) }), 'tamanho');
    arquivarProjeto(ctx, 'proj-a');
    recusa(() => nova(ctx), 'nao_encontrado');
    const eventos = ctx.banco.todos<{ acao: string; detalhe: string }>("SELECT acao, detalhe FROM eventos WHERE acao LIKE 'sala_%'");
    assert.ok(eventos.some((e) => e.acao === 'sala_criada'));
    for (const e of eventos) assert.ok(!e.detalhe.includes('texto-do-problema-123'), 'o histórico não pode levar o texto da sala');
  } finally { await fim(); }
});

test('rodadas alternadas e visíveis: ordem, rodada e autor certos; falas imutáveis; nada vai para a caixa dos agentes; corrente íntegra', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx, { maxRodadas: 2 });
    const openai = falso((n) => discorda(`o${n}`));
    const claude = falso((n) => bloco(unico(`c${n}`), 'concorda_com_ressalvas', `p${n}`));
    const coord = new Coordenador(ctx, { openai, claude }, { espera: SEM_ESPERA });
    const fim1 = await coord.rodar(s.id);
    assert.equal(fim1.estado, 'sintese_pronta');
    assert.equal(fim1.motivo_estado, 'limite_rodadas');
    assert.equal(fim1.chamadas, 4);
    const falas = falasDaSala(ctx, s.id);
    assert.deepEqual(falas.map((f) => f.autor), ['openai', 'claude', 'openai', 'claude']);
    assert.deepEqual(falas.map((f) => f.rodada), [1, 1, 2, 2]);
    assert.deepEqual(falas.map((f) => f.ordem), [1, 2, 3, 4]);
    assert.ok(falas.every((f) => !f.incompleta && f.modelo === 'modelo-falso-1'));
    assert.equal(falas[0]!.posicao, 'discorda');
    assert.deepEqual(falas[0]!.riscos, ['outro risco']);
    assert.throws(() => ctx.banco.executar("UPDATE sala_falas SET conteudo = 'x' WHERE id = ?", falas[0]!.id), /imutavel/);
    assert.throws(() => ctx.banco.executar('DELETE FROM sala_falas WHERE id = ?', falas[0]!.id), /imutavel/);
    assert.equal(ctx.banco.um<{ n: number }>('SELECT COUNT(*) AS n FROM mensagens')!.n, 0, 'falas da sala não entram na caixa dos agentes');
    assert.equal(verificarCorrente(ctx.banco).ok, true);
    const transicoes = ctx.banco.todos<{ para_estado: string }>('SELECT para_estado FROM sala_transicoes WHERE sala_id = ? ORDER BY id', s.id).map((t) => t.para_estado);
    assert.deepEqual(transicoes, ['discutindo', 'sintese_pronta']);
  } finally { await fim(); }
});

test('consenso só depois da 2ª rodada; discordância nunca vira consenso', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const coord = new Coordenador(ctx, { openai: falso((n) => concorda(`o${n}`)), claude: falso((n) => concorda(`c${n}`)) }, { espera: SEM_ESPERA });
    const r = await coord.rodar(s.id);
    assert.equal(r.motivo_estado, 'concordancia_declarada');
    assert.equal(falasCompletas(ctx, s.id), 4, 'concordar na 1ª rodada não encerra: só a partir da 2ª');
    encerrarSalaSeAberta(ctx, s.id);

    const t = nova(ctx, { maxRodadas: 3 });
    const c2 = new Coordenador(ctx, { openai: falso((n) => discorda(`o${n}`)), claude: falso((n) => concorda(`c${n}`)) }, { espera: SEM_ESPERA });
    const r2 = await c2.rodar(t.id);
    assert.equal(r2.motivo_estado, 'limite_rodadas', 'um lado discorda: o hub nunca declara concordância');
    assert.equal(falasCompletas(ctx, t.id), 6);
  } finally { await fim(); }
});

function encerrarSalaSeAberta(ctx: Contexto, id: string): void {
  if (['discutindo', 'pausada', 'sintese_pronta', 'aguardando_decisao'].includes(obterSala(ctx, id).estado)) encerrarSala(ctx, id);
}

test('falas quase iguais do mesmo modelo encerram por "sem progresso"', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const repetido = bloco('a mesma resposta longa que se repete palavra por palavra sem acrescentar nada novo à discussão', 'discorda', 'mesma proposta');
    const coord = new Coordenador(ctx, { openai: falso(() => repetido), claude: falso((n) => discorda(`c${n}`)) }, { espera: SEM_ESPERA });
    const r = await coord.rodar(s.id);
    assert.equal(r.motivo_estado, 'sem_progresso');
    assert.equal(falasCompletas(ctx, s.id), 3);
    assert.ok(similaridade('um dois três quatro', 'um dois três quatro') === 1);
    assert.ok(similaridade('aaa bbb ccc', 'xxx yyy zzz') === 0);
  } finally { await fim(); }
});

test('erro que vale repetir: 2 repetições, depois pausa sem gravar fala; retomar continua sem repetir', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx, { maxRodadas: 1 });
    let quebrado = true;
    const esperas: number[] = [];
    const openai = falso((n) => { if (quebrado) throw new ErroProvedor('limite_taxa'); return discorda(`o${n}`); });
    const coord = new Coordenador(ctx, { openai, claude: falso((n) => concorda(`c${n}`)) }, { espera: async (ms) => { esperas.push(ms); } });
    const r = await coord.rodar(s.id);
    assert.equal(r.estado, 'pausada');
    assert.equal(r.motivo_estado, 'erro_provedor');
    assert.equal(r.chamadas, 3, 'a primeira tentativa e duas repetições contam como chamadas');
    assert.equal(openai.pedidos.length, 3);
    assert.equal(esperas.length, 2);
    assert.equal(falasDaSala(ctx, s.id).length, 0);
    assert.ok(ctx.banco.um("SELECT 1 FROM eventos WHERE acao = 'sala_falha_provedor'"));
    quebrado = false;
    retomarSala(ctx, s.id);
    const r2 = await coord.rodar(s.id);
    assert.equal(r2.estado, 'sintese_pronta');
    assert.deepEqual(falasDaSala(ctx, s.id).map((f) => f.autor), ['openai', 'claude']);
  } finally { await fim(); }
});

test('erro que não vale repetir (pedido recusado): não repete e a sala falha de vez', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const openai = falso(() => { throw new ErroProvedor('recusado'); });
    const coord = new Coordenador(ctx, { openai, claude: falso(() => concorda('c')) }, { espera: SEM_ESPERA });
    const r = await coord.rodar(s.id);
    assert.equal(r.estado, 'falhou');
    assert.equal(r.motivo_estado, 'erro_provedor_recusado');
    assert.equal(openai.pedidos.length, 1);
    recusa(() => retomarSala(ctx, s.id), 'transicao_invalida');
    assert.throws(() => ctx.banco.executar("UPDATE salas SET estado = 'discutindo' WHERE id = ?", s.id), /sala_finalizada|estado_sem_transicao/);
  } finally { await fim(); }
});

test('limites de chamadas e de tamanho encerram a discussão de forma controlada', async () => {
  const { ctx, fim } = await preparar();
  try {
    const a = nova(ctx);
    ctx.banco.executar('UPDATE salas SET max_chamadas = 2 WHERE id = ?', a.id);
    const coordA = new Coordenador(ctx, { openai: falso(() => { throw new ErroProvedor('rede'); }), claude: falso(() => concorda('c')) }, { espera: SEM_ESPERA });
    const ra = await coordA.rodar(a.id);
    assert.equal(ra.motivo_estado, 'limite_chamadas');
    assert.equal(ra.estado, 'sintese_pronta');
    assert.equal(ra.chamadas, 2);

    const b = nova(ctx, { projeto: 'proj-a' });
    ctx.banco.executar('UPDATE salas SET max_caracteres = 50 WHERE id = ?', b.id);
    const coordB = new Coordenador(ctx, { openai: falso(() => discorda('o')), claude: falso(() => concorda('c')) }, { espera: SEM_ESPERA });
    const rb = await coordB.rodar(b.id);
    assert.equal(rb.motivo_estado, 'limite_tamanho');
    assert.equal(falasCompletas(ctx, b.id), 1, 'a primeira fala já passou do teto de texto');
  } finally { await fim(); }
});

test('pausar interrompe a chamada em andamento; a fala parcial fica incompleta e retomar recomeça a mesma vez', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx, { maxRodadas: 1 });
    let travar = true;
    const openai: Provedor = {
      async falar(p) {
        if (!travar) return { texto: discorda('o') };
        p.aoReceberTexto('texto parcial que ainda está chegando');
        return new Promise((_, rejeitar) => p.sinal.addEventListener('abort', () => rejeitar(new Error('cancelado'))));
      },
    };
    const coord = new Coordenador(ctx, { openai, claude: falso(() => concorda('c')) }, { espera: SEM_ESPERA });
    const execucao = coord.rodar(s.id);
    await esperar(() => (coord.parcial(s.id)?.texto ?? '') !== '');
    assert.equal(coord.parcial(s.id)!.autor, 'openai');
    assert.equal(coord.pausar(s.id).estado, 'pausada');
    const r = await execucao;
    assert.equal(r.estado, 'pausada');
    assert.equal(r.motivo_estado, 'dono');
    const falas = falasDaSala(ctx, s.id);
    assert.equal(falas.length, 1);
    assert.equal(falas[0]!.incompleta, true);
    assert.equal(falas[0]!.conteudo, 'texto parcial que ainda está chegando');
    assert.equal(falasCompletas(ctx, s.id), 0, 'fala incompleta não conta como a vez de ninguém');
    assert.equal(coord.parcial(s.id), null);
    travar = false;
    retomarSala(ctx, s.id);
    const r2 = await coord.rodar(s.id);
    assert.equal(r2.estado, 'sintese_pronta');
    const depois = falasDaSala(ctx, s.id).filter((f) => !f.incompleta);
    assert.deepEqual(depois.map((f) => [f.autor, f.rodada]), [['openai', 1], ['claude', 1]]);
  } finally { await fim(); }
});

test('encerrar no meio da chamada: nada fica rodando e o estado é final', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const lento: Provedor = { falar: (p) => new Promise((_, rej) => p.sinal.addEventListener('abort', () => rej(new Error('cancelado')))) };
    const coord = new Coordenador(ctx, { openai: lento, claude: lento }, { espera: SEM_ESPERA });
    const execucao = coord.rodar(s.id);
    await esperar(() => coord.estaRodando(s.id) && coord.parcial(s.id) !== null);
    await assert.rejects(coord.rodar(s.id), (e: unknown) => e instanceof ErroUAH && e.codigo === 'ja_em_execucao');
    coord.encerrar(s.id);
    assert.equal((await execucao).estado, 'encerrada');
    assert.equal(coord.estaRodando(s.id), false);
    recusa(() => pausarSala(ctx, s.id), 'transicao_invalida');
    recusa(() => registrarIntervencao(ctx, s.id, 'tarde demais'), 'transicao_invalida');
    assert.equal(falasDaSala(ctx, s.id).length, 0, 'sem texto parcial, não há o que gravar');
  } finally { await fim(); }
});

test('formato inválido duas vezes pausa a sala; texto fora do formato nunca vira "concorda"', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const livre = falso(() => 'concordo totalmente, sem bloco nenhum');
    const coord = new Coordenador(ctx, { openai: livre, claude: livre }, { espera: SEM_ESPERA });
    const r = await coord.rodar(s.id);
    assert.equal(r.estado, 'pausada');
    assert.equal(r.motivo_estado, 'formato_invalido');
    assert.deepEqual(falasDaSala(ctx, s.id).map((f) => f.posicao), ['indefinida', 'indefinida']);
    assert.equal(analisar(`ok\n${MARCADOR}\n{"posicao":"concorda"`).posicao, 'indefinida');
    assert.equal(analisar(`ok\n${MARCADOR}\n{"posicao":"vou executar tudo","proposta":"x"}`).formatoValido, false);
    assert.equal(analisar(`ok\n${MARCADOR}\n\`\`\`json\n{"posicao":"concorda","proposta":"p","riscos":["r"]}\n\`\`\``).posicao, 'concorda');
  } finally { await fim(); }
});

test('bloco de posição sem o marcador, ou repetido, é lido e não sobra no texto (F-35)', () => {
  const bloco = '{"posicao":"concorda_com_ressalvas","proposta":"p","riscos":["r"]}';
  const cerca = `\`\`\`json\n${bloco}\n\`\`\``;
  const casos = {
    'sem marcador': `texto\n\n${bloco}`,
    'sem marcador, com cerca': `texto\n${cerca}`,
    'repetido antes do marcador': `texto\n\n${bloco}\n${MARCADOR}\n${bloco}`,
    'repetido com cerca': `texto\n${cerca}\n${MARCADOR}\n${bloco}`,
  };
  for (const [nome, bruto] of Object.entries(casos)) {
    const a = analisar(bruto);
    assert.deepEqual([a.conteudo, a.posicao, a.proposta, a.riscos, a.formatoValido], ['texto', 'concorda_com_ressalvas', 'p', ['r'], true], nome);
  }
  const concorda = '{"posicao":"concorda","proposta":"p"}';
  // Vale o de depois do marcador, nunca o repetido.
  assert.equal(analisar(`t\n${concorda}\n${MARCADOR}\n{"posicao":"discorda","proposta":"p"}`).posicao, 'discorda');
  assert.equal(analisar(`t\n${concorda}\n${MARCADOR}\n{"posicao":`).posicao, 'indefinida', 'bloco final quebrado não aproveita o de cima');
  // Citar o bloco no meio do texto, ou na mesma linha de uma frase, não é declarar posição.
  assert.equal(analisar(`${concorda}\nmas eu não aceito isso`).posicao, 'indefinida');
  assert.equal(analisar(`o outro escreveu ${concorda}`).posicao, 'indefinida');
  assert.equal(analisar('exemplo de configuração:\n{"porta":3070}').conteudo, 'exemplo de configuração:\n{"porta":3070}');
  assert.deepEqual(lerPergunta('Entendi.\n{"pergunta_ao_projeto":"o que falta?"}'), { entendeu: 'Entendi.', pergunta: 'o que falta?' });
});

test('credencial na fala de um modelo nunca é gravada; o histórico registra sem o valor', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx, { maxRodadas: 1 });
    const chave = 'sk-ant-' + 'z'.repeat(32);
    const coord = new Coordenador(ctx, { openai: falso(() => bloco(`use ${chave} para entrar`, 'concorda', 'proposta')), claude: falso(() => concorda('c')) }, { espera: SEM_ESPERA });
    await coord.rodar(s.id);
    const f = falasDaSala(ctx, s.id)[0]!;
    assert.match(f.conteudo, /fala removida pelo hub/);
    assert.equal(f.posicao, 'indefinida');
    const tudo = JSON.stringify(ctx.banco.todos('SELECT * FROM sala_falas')) + JSON.stringify(ctx.banco.todos('SELECT * FROM eventos'));
    assert.ok(!tudo.includes(chave), 'a credencial não pode estar em lugar nenhum do banco');
    const ev = ctx.banco.um<{ seguranca: number }>("SELECT seguranca FROM eventos WHERE acao = 'sala_segredo_barrado'");
    assert.equal(ev?.seguranca, 1);
  } finally { await fim(); }
});

test('intervenção do dono: entra no contexto da próxima fala, não muda o estado, filtra segredo e tem limite', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx, { maxRodadas: 1 });
    const i = registrarIntervencao(ctx, s.id, 'Considere custo baixo e prazo curto');
    assert.equal(i.autor, 'dono');
    assert.equal(i.tipo, 'intervencao');
    assert.equal(obterSala(ctx, s.id).estado, 'discutindo');
    recusa(() => registrarIntervencao(ctx, s.id, 'chave sk-proj-' + 'b'.repeat(30)), 'segredo_detectado');
    recusa(() => registrarIntervencao(ctx, s.id, '  '), 'vazio');
    recusa(() => registrarIntervencao(ctx, s.id, 'x'.repeat(LIMITES_SALA.bytesIntervencao + 1)), 'tamanho');
    const openai = falso((n) => discorda(`o${n}`));
    const coord = new Coordenador(ctx, { openai, claude: falso((n) => concorda(`c${n}`)) }, { espera: SEM_ESPERA });
    await coord.rodar(s.id);
    assert.match(openai.pedidos[0]!.entrada, /Considere custo baixo e prazo curto/);
    assert.match(openai.pedidos[0]!.entrada, /PROBLEMA/);
    assert.match(openai.pedidos[0]!.sistema, /DADO/, 'o papel fixo avisa que o que vem dos outros é dado');
    assert.match(openai.pedidos[0]!.sistema, /^Você é o ChatGPT,/);
    assert.match(openai.pedidos[0]!.entrada, /você é ChatGPT, rodada 1/);
    assert.doesNotMatch(openai.pedidos[0]!.sistema + openai.pedidos[0]!.entrada, /OpenAI/, 'o participante se chama ChatGPT (F-29)');
    assert.ok(ctx.banco.um("SELECT 1 FROM eventos WHERE acao = 'sala_intervencao' AND ator_tipo = 'dono'"));
    for (let k = 1; k < LIMITES_SALA.intervencoesPorSala; k++) registrarIntervencao(ctx, s.id, `orientação ${k}`);
    recusa(() => registrarIntervencao(ctx, s.id, 'a 21ª'), 'limite_intervencoes');
  } finally { await fim(); }
});

test('mais uma rodada: sobe os limites, grava a orientação e respeita o teto de 8', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx, { maxRodadas: 1 });
    const coord = new Coordenador(ctx, { openai: falso((n) => discorda(`o${n}`)), claude: falso((n) => discorda(`c${n}`)) }, { espera: SEM_ESPERA });
    assert.equal((await coord.rodar(s.id)).estado, 'sintese_pronta');
    const antes = obterSala(ctx, s.id);
    const depois = pedirNovaRodada(ctx, s.id, 'Aprofunde os riscos');
    assert.equal(depois.estado, 'discutindo');
    assert.equal(depois.max_rodadas, 2);
    assert.equal(depois.max_chamadas, antes.chamadas + 2 + LIMITES_SALA.chamadasExtras);
    assert.equal(depois.max_caracteres, antes.caracteres + 'Aprofunde os riscos'.length + LIMITES_SALA.caracteresPorRodada);
    assert.ok(falasDaSala(ctx, s.id).some((f) => f.tipo === 'intervencao' && f.conteudo === 'Aprofunde os riscos'));
    assert.equal((await coord.rodar(s.id)).motivo_estado, 'limite_rodadas');
    assert.equal(falasCompletas(ctx, s.id), 4);
    recusa(() => pedirNovaRodada(ctx, s.id, 'chave sk-proj-' + 'c'.repeat(30)), 'segredo_detectado');
    assert.equal(obterSala(ctx, s.id).estado, 'sintese_pronta', 'orientação recusada não muda nada');

    encerrarSala(ctx, s.id);
    const t = nova(ctx, { maxRodadas: LIMITES_SALA.rodadasTeto });
    pausarSala(ctx, t.id);
    recusa(() => pedirNovaRodada(ctx, t.id), 'limite_teto');
    recusa(() => pedirNovaRodada(ctx, s.id), 'transicao_invalida');
  } finally { await fim(); }
});

test('mais uma rodada é UMA: depois da concordância não libera as que sobravam, e o texto já gasto não a impede', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx, { maxRodadas: 6 });
    const coord = new Coordenador(ctx, { openai: falso((n) => (n <= 2 ? concorda(`o${n}`) : discorda(`o${n}`))), claude: falso((n) => concorda(`c${n}`)) }, { espera: SEM_ESPERA });
    assert.equal((await coord.rodar(s.id)).motivo_estado, 'concordancia_declarada');
    // Texto já gasto muito acima do limite antigo.
    ctx.banco.executar('UPDATE salas SET max_caracteres = 50 WHERE id = ?', s.id);
    assert.equal(pedirNovaRodada(ctx, s.id).max_rodadas, 3);
    assert.equal((await coord.rodar(s.id)).motivo_estado, 'limite_rodadas');
    assert.equal(falasCompletas(ctx, s.id), 6, 'uma fala de cada, e só');

    // Outra sala começou enquanto esta esperava: não ficam duas gastando ao mesmo tempo.
    const outra = nova(ctx);
    recusa(() => pedirNovaRodada(ctx, s.id), 'sala_ativa');
    encerrarSala(ctx, outra.id);
    ctx.banco.executar('UPDATE salas SET caracteres = ? WHERE id = ?', LIMITES_SALA.caracteresTeto, s.id);
    recusa(() => pedirNovaRodada(ctx, s.id), 'limite_teto');
  } finally { await fim(); }
});

test('pedido que pode já ter sido cobrado não é repetido: tempo esgotado, resposta vazia, erro no meio e fala cortada', async () => {
  const { amb, ctx, fim } = await preparar();
  try {
    const casos: [string, Provedor['falar'], string, number][] = [
      ['tempo', (p) => new Promise((_, rej) => p.sinal.addEventListener('abort', () => rej(new Error('cancelado')))), 'erro_provedor_interrompido', 0],
      ['vazia', async () => ({ texto: '  ' }), 'erro_provedor_interrompido', 0],
      ['erro no meio', async (p) => { p.aoReceberTexto('começo'); throw new ErroProvedor('servidor'); }, 'erro_provedor_interrompido', 1],
      ['cortada', async () => ({ texto: 'só metade', cortada: true }), 'fala_cortada', 1],
      ['maior que o hub guarda', async () => ({ texto: 'z'.repeat(ctx.config.limites.bytesConteudo + 1) }), 'fala_cortada', 1],
    ];
    for (const [rotulo, falar, motivo, incompletas] of casos) {
      let vezes = 0;
      const s = nova(ctx);
      const openai: Provedor = { falar: (p) => { vezes++; return falar(p); } };
      // O relógio do coordenador não segura o processo: este mantém o teste vivo enquanto ele espera.
      const vivo = setInterval(() => {}, 10);
      const r = await new Coordenador(ctx, { openai, claude: openai }, { espera: SEM_ESPERA, tempoLimiteMs: 50 }).rodar(s.id).finally(() => clearInterval(vivo));
      assert.deepEqual([r.estado, r.motivo_estado, vezes, r.chamadas], ['pausada', motivo, 1, 1], rotulo);
      assert.equal(falasDaSala(ctx, s.id).filter((f) => f.incompleta).length, incompletas, rotulo);
      assert.equal(falasCompletas(ctx, s.id), 0, rotulo);
      encerrarSala(ctx, s.id);
      amb.relogio.t += 24 * 3600_000; // um caso por dia: são mais casos que o limite diário de salas
    }
  } finally { await fim(); }
});

test('hub reiniciado: sala que discutia volta como pausada, nunca como discutindo', async () => {
  const amb = await criarAmbiente();
  let atual = amb;
  try {
    montarCenario(amb);
    const s = nova(amb.hub.ctx);
    atual = await amb.reiniciar();
    const depois = obterSala(atual.hub.ctx, s.id);
    assert.equal(depois.estado, 'pausada');
    assert.equal(depois.motivo_estado, 'hub_reiniciado');
    assert.equal(recuperarSalas(atual.hub.ctx), 0);
    assert.equal(verificarCorrente(atual.hub.ctx.banco).ok, true);
  } finally { await atual.fechar(); apagarPasta(atual.pasta); }
});

test('isolamento: a sala de um projeto não aparece em outro nem entra no contexto de outra sala', async () => {
  const { ctx, fim } = await preparar();
  try {
    const a = nova(ctx);
    registrarIntervencao(ctx, a.id, 'MARCA-SO-DO-PROJETO-A');
    encerrarSala(ctx, a.id);
    const b = criarSala(ctx, { projeto: 'proj-b', titulo: 'Outro assunto', problema: 'Problema do outro projeto' });
    const openai = falso((n) => discorda(`o${n}`));
    const coord = new Coordenador(ctx, { openai, claude: falso((n) => concorda(`c${n}`)) }, { espera: SEM_ESPERA });
    await coord.rodar(b.id);
    for (const p of openai.pedidos) assert.ok(!p.entrada.includes('MARCA-SO-DO-PROJETO-A'));
    recusa(() => obterSala(ctx, a.id, 'proj-b'), 'nao_encontrado');
    recusa(() => obterSala(ctx, 'nao-e-um-id'), 'nao_encontrado');
    assert.deepEqual(listarSalas(ctx, 'proj-b').map((s) => s.id), [b.id]);
    assert.deepEqual(listarSalas(ctx, 'proj-a').map((s) => s.id), [a.id]);
  } finally { await fim(); }
});

test('contexto limitado: falas antigas vão comprimidas, as recentes por inteiro, e nunca passa do teto', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx, { maxRodadas: 8 });
    const fala = (autor: string) => (n: number) => bloco(`${unico(`${autor}${n}`, 300)} FIM-${autor}-${n}`, 'discorda', `PROPOSTA-${autor}-${n}`, ['r']);
    const openai = falso(fala('o'));
    const claude = falso(fala('c'));
    const coord = new Coordenador(ctx, { openai, claude }, { espera: SEM_ESPERA });
    assert.equal((await coord.rodar(s.id)).motivo_estado, 'limite_rodadas');
    const ultimo = openai.pedidos[openai.pedidos.length - 1]!.entrada;
    assert.ok(ultimo.includes('RESUMO DAS FALAS ANTERIORES'));
    assert.ok(ultimo.includes('PROPOSTA-o-1') && !ultimo.includes('FIM-o-1'), 'rodada 1 só comprimida');
    assert.ok(ultimo.includes('FIM-c-7'), 'a rodada anterior vem inteira');
    for (const p of [...openai.pedidos, ...claude.pedidos]) assert.ok(p.entrada.length <= LIMITES_SALA.contextoMaxCaracteres);
    assert.equal(verificarCorrente(ctx.banco).ok, true);
  } finally { await fim(); }
});

test('montarEntrada: com orientações enormes, comprime até caber no teto', () => {
  const sala = { problema: 'p', max_rodadas: 4 } as Sala;
  const grande = Array.from({ length: 20 }, (_, i) => ({
    id: `f${i}`, sala_id: 's', ordem: i + 1, rodada: 1, autor: 'dono', tipo: 'intervencao', posicao: null, proposta: null, riscos: [],
    conteudo: 'y'.repeat(7000), incompleta: false, modelo: null, criado_em: '',
  })) as unknown as Parameters<typeof montarEntrada>[1];
  const e = montarEntrada(sala, grande, 'openai', 1);
  assert.ok(e.length <= LIMITES_SALA.contextoMaxCaracteres, `entrada com ${e.length} caracteres`);
});

test('estados, trava e banco: o estado só muda com transição registrada; texto da sala é imutável', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    assert.throws(() => ctx.banco.executar("UPDATE salas SET estado = 'pausada' WHERE id = ?", s.id), /estado_sem_transicao/);
    assert.throws(() => ctx.banco.executar("UPDATE salas SET titulo = 'outro' WHERE id = ?", s.id), /sala_imutavel/);
    contarChamada(ctx, s.id);
    assert.throws(() => ctx.banco.executar('UPDATE salas SET chamadas = 0 WHERE id = ?', s.id), /sala_imutavel/, 'o contador de chamadas só sobe');
    assert.throws(() => ctx.banco.executar('DELETE FROM salas WHERE id = ?', s.id), /sem_exclusao/);
    assert.throws(() => ctx.banco.executar('DELETE FROM sala_transicoes WHERE sala_id = ?', s.id), /imutavel/);
    assert.throws(() => ctx.banco.executar(
      "INSERT INTO salas (id, projeto_id, titulo, problema, estado, max_rodadas, max_chamadas, max_caracteres, criado_em, atualizado_em) VALUES ('s_forjada000000', 'proj-a', 't', 'p', 'aprovada', 1, 1, 1, 'x', 'x')"), /sala_nasce_discutindo/);
    recusa(() => retomarSala(ctx, s.id), 'transicao_invalida');
    pausarSala(ctx, s.id);
    encerrarSala(ctx, s.id);
    recusa(() => retomarSala(ctx, s.id), 'transicao_invalida');
  } finally { await fim(); }
});

test('modo somente leitura: nenhuma sala nasce nem roda', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    entrarSomenteLeitura(ctx, 'teste');
    recusa(() => nova(ctx, { projeto: 'proj-b' }), 'somente_leitura');
    recusa(() => pausarSala(ctx, s.id), 'somente_leitura');
    recusa(() => registrarIntervencao(ctx, s.id, 'oi'), 'somente_leitura');
    const coord = new Coordenador(ctx, { openai: falso(() => discorda('o')), claude: falso(() => concorda('c')) }, { espera: SEM_ESPERA });
    await assert.rejects(coord.rodar(s.id), (e: unknown) => e instanceof ErroUAH && e.codigo === 'somente_leitura');
  } finally { await fim(); }
});

test('sem limite de salas por dia, mas uma em andamento por vez', async () => {
  const { ctx, fim } = await preparar();
  try {
    for (let k = 0; k < 12; k++) encerrarSala(ctx, nova(ctx).id);
    nova(ctx);
    recusa(() => nova(ctx), 'sala_ativa');
  } finally { await fim(); }
});

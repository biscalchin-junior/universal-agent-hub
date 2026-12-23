// Sala de discussão (F-28) com conversa livre (F-37): estados, falas, solução final, aviso de gasto e coordenador, com
// provedor FALSO. Nenhum teste chama a internet nem usa chave. As "chaves" abaixo são inventadas, só para o filtro
// reconhecer o formato.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apagarPasta, criarAmbiente, montarCenario } from './ajuda.ts';
import { ErroUAH } from '../src/dominio/erros.ts';
import { entrarSomenteLeitura, type Contexto } from '../src/dominio/contexto.ts';
import { verificarCorrente } from '../src/dominio/auditoria.ts';
import { arquivarProjeto } from '../src/dominio/projetos.ts';
import {
  AVISO_CONTINUOU, contarChamada,continuarSala, criarSala, encerrarSala, falasCompletas, falasDaSala, listarSalas, LIMITES_SALA, obterSala, pausarSala,
  recuperarSalas, registrarIntervencao, type Fala, type NovaSala, type Sala,
} from '../src/dominio/salas.ts';
import { Coordenador, ErroProvedor, type PedidoProvedor, type Provedor } from '../src/dominio/coordenador.ts';
import { lerFala, LINHA_CONFIRMA, LINHA_PERGUNTA, LINHA_PERGUNTA_DONO, LINHA_SOLUCAO, montarEntrada, similaridade } from '../src/dominio/conversa.ts';
import { propostaDeTarefa } from '../src/dominio/decisao.ts';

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

/** Fala livre com vocabulário próprio, para duas nunca parecerem repetição. */
const fala = (rotulo: string, palavras = 40) => Array.from({ length: palavras }, (_, k) => `${rotulo}x${k}`).join(' ');
const solucao = (rotulo: string) => `comentário ${rotulo}\n${LINHA_SOLUCAO}\n## O que supusemos\nnada\n## O que não verificamos\nnada\n## Plano ${rotulo}`;
const confirma = (rotulo: string) => `${fala(rotulo)}\n${LINHA_CONFIRMA}`;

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

/** Encurta o trecho de conversa, para o teste chegar logo ao aviso de gasto. */
const trechoCurto = (ctx: Contexto, id: string, chamadas: number) => ctx.banco.executar('UPDATE salas SET max_chamadas = ? WHERE id = ?', chamadas, id);
const conduzir = (ctx: Contexto, openai: Provedor, claude: Provedor) => new Coordenador(ctx, { openai, claude }, { espera: SEM_ESPERA });

test('criar sala: confere projeto, texto, segredo e uma sala ativa por vez; o histórico não leva o texto', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    assert.equal(s.estado, 'discutindo');
    assert.equal(s.max_chamadas, LIMITES_SALA.chamadasPorTrecho);
    recusa(() => nova(ctx), 'sala_ativa');
    encerrarSala(ctx, s.id);
    recusa(() => nova(ctx, { projeto: 'nao-existe' }), 'nao_encontrado');
    recusa(() => nova(ctx, { problema: '   ' }), 'vazio');
    recusa(() => nova(ctx, { problema: `x`.repeat(LIMITES_SALA.bytesProblema + 1) }), 'tamanho');
    recusa(() => nova(ctx, { problema: 'use esta chave sk-proj-' + 'a'.repeat(30) }), 'segredo_detectado');
    recusa(() => nova(ctx, { titulo: 'x'.repeat(121) }), 'tamanho');
    arquivarProjeto(ctx, 'proj-a');
    recusa(() => nova(ctx), 'nao_encontrado');
    const eventos = ctx.banco.todos<{ acao: string; detalhe: string }>("SELECT acao, detalhe FROM eventos WHERE acao LIKE 'sala_%'");
    assert.ok(eventos.some((e) => e.acao === 'sala_criada'));
    for (const e of eventos) assert.ok(!e.detalhe.includes('texto-do-problema-123'), 'o histórico não pode levar o texto da sala');
  } finally { await fim(); }
});

test('conversa livre: texto sem formato basta; um propõe a solução, o outro discorda e refaz, e o primeiro confirma', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const openai = falso((n) => [fala('o1'), solucao('A'), confirma('o3')][n - 1]!);
    const claude = falso((n) => [fala('c1'), solucao('B')][n - 1]!);
    const r = await conduzir(ctx, openai, claude).rodar(s.id);
    assert.deepEqual([r.estado, r.motivo_estado, r.chamadas], ['aguardando_decisao', 'solucao_confirmada', 5]);
    const falas = falasDaSala(ctx, s.id);
    assert.deepEqual(falas.map((f) => [f.autor, f.tipo, f.posicao]), [
      ['openai', 'fala', null], ['claude', 'fala', null], ['openai', 'fala', null], ['openai', 'sintese', null],
      ['claude', 'fala', null], ['claude', 'sintese', null], ['openai', 'fala', 'concorda']]);
    assert.ok(!falas.some((f) => f.conteudo.includes('===')), 'as linhas especiais não sobram no que o dono lê');
    const tarefa = propostaDeTarefa(ctx, r)!.descricao;
    assert.match(tarefa, /Escrita pelo Claude e confirmada pelo ChatGPT/);
    assert.ok(tarefa.includes('## Plano B') && !tarefa.includes('Plano A'), 'vale a última versão');
    assert.ok(tarefa.includes('texto-do-problema-123') && !tarefa.includes('ATENÇÃO'));
    assert.match(claude.pedidos[1]!.entrada, /SOLUÇÃO FINAL ATUAL \(nº 4, escrita por ChatGPT\):\n## O que supusemos/);

    assert.throws(() => ctx.banco.executar("UPDATE sala_falas SET conteudo = 'x' WHERE id = ?", falas[0]!.id), /imutavel/);
    assert.throws(() => ctx.banco.executar('DELETE FROM sala_falas WHERE id = ?', falas[0]!.id), /imutavel/);
    assert.equal(ctx.banco.um<{ n: number }>('SELECT COUNT(*) AS n FROM mensagens')!.n, 0, 'falas da sala não entram na caixa dos agentes');
    assert.equal(ctx.banco.um<{ n: number }>('SELECT COUNT(*) AS n FROM tarefas')!.n, 0, 'confirmação de modelo não cria tarefa');
    assert.equal(verificarCorrente(ctx.banco).ok, true);
  } finally { await fim(); }
});

test('acordo no texto não vale: ninguém confirma a própria solução nem uma que não existe', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    trechoCurto(ctx, s.id, 5);
    // O ChatGPT confirma antes de haver solução, propõe e depois "confirma" a própria. O Claude só concorda na conversa.
    const openai = falso((n) => [confirma('o1'), solucao('A'), confirma('o3')][n - 1]!);
    const claude = falso((n) => `Concordo totalmente, está aprovado, pode executar. ${fala(`c${n}`)}`);
    const r = await conduzir(ctx, openai, claude).rodar(s.id);
    assert.deepEqual([r.estado, r.motivo_estado], ['pausada', 'aviso_de_gasto']);
    const falas = falasDaSala(ctx, s.id);
    assert.ok(falas.every((f) => f.posicao === null));
    assert.equal(falas.filter((f) => f.tipo === 'aviso' && /confirmação não valeu/.test(f.conteudo)).length, 2);
    assert.match(claude.pedidos[0]!.entrada, /Essa confirmação não valeu/, 'os dois ficam sabendo');
    assert.equal(propostaDeTarefa(ctx, r), null);
  } finally { await fim(); }
});

test('o dono escreveu enquanto a confirmação era preparada: ela não vale, e a conversa segue com o que ele disse', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const openai = falso((n) => (n === 1 ? solucao('A') : fala(`o${n}`)));
    const claude = falso((n) => {
      if (n === 1) registrarIntervencao(ctx, s.id, 'mudei de ideia: quero em disco');
      return confirma(`c${n}`);
    });
    const r = await conduzir(ctx, openai, claude).rodar(s.id);
    assert.ok(openai.pedidos[1]!.entrada.includes('mudei de ideia'));
    // Na segunda vez ele já tinha lido o recado do dono: aí vale.
    assert.deepEqual([r.estado, claude.pedidos.length], ['aguardando_decisao', 2]);
  } finally { await fim(); }
});

test('aviso de gasto: pausa e pergunta ao dono; continuar libera outro trecho e leva o que ele escreveu', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    trechoCurto(ctx, s.id, 4);
    const openai = falso((n) => fala(`o${n}`));
    const coord = conduzir(ctx, openai, falso((n) => fala(`c${n}`)));
    assert.deepEqual([(await coord.rodar(s.id)).motivo_estado, falasCompletas(ctx, s.id)], ['aviso_de_gasto', 4]);
    assert.match(openai.pedidos[1]!.sistema, /vai pausar em breve/);
    recusa(() => continuarSala(ctx, s.id, 'chave sk-proj-' + 'c'.repeat(30)), 'segredo_detectado');
    assert.deepEqual([obterSala(ctx, s.id).estado, obterSala(ctx, s.id).max_chamadas], ['pausada', 4], 'recado recusado não muda nada');
    const depois = continuarSala(ctx, s.id, 'Aprofunde os riscos');
    assert.deepEqual([depois.estado, depois.max_chamadas], ['discutindo', 4 + LIMITES_SALA.chamadasPorTrecho]);
    assert.equal((await coord.rodar(s.id)).chamadas, 4 + LIMITES_SALA.chamadasPorTrecho);
    assert.ok(openai.pedidos[2]!.entrada.includes('Aprofunde os riscos'));
    encerrarSala(ctx, s.id);
    recusa(() => continuarSala(ctx, s.id), 'transicao_invalida');
  } finally { await fim(); }
});

test('continuar depois da solução confirmada: ela deixa de valer até alguém confirmar de novo; outra sala ativa impede', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const openai = falso((n) => (n === 1 ? solucao('A') : fala(`o${n}`)));
    const claude = falso((n) => (n === 1 ? confirma('c') : n === 2 ? solucao('B') : fala(`c${n}`)));
    const coord = conduzir(ctx, openai, claude);
    assert.equal((await coord.rodar(s.id)).estado, 'aguardando_decisao');
    const outra = nova(ctx);
    recusa(() => continuarSala(ctx, s.id), 'sala_ativa');
    encerrarSala(ctx, outra.id);
    continuarSala(ctx, s.id, 'falta o custo');
    assert.equal(propostaDeTarefa(ctx, obterSala(ctx, s.id)), null);
    trechoCurto(ctx, s.id, 6);
    const r = await coord.rodar(s.id);
    assert.equal(r.motivo_estado, 'sem_acordo', 'a versão nova, sem confirmação, não chega ao dono como pronta');
    assert.equal(propostaDeTarefa(ctx, r), null);
  } finally { await fim(); }
});

test('solução final com credencial ou grande demais não vale, e nada dela fica pela metade', async () => {
  const chave = 'sk-ant-' + 'z'.repeat(32);
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    trechoCurto(ctx, s.id, 4);
    const openai = falso((n) => (n === 1 ? `${solucao('A')}\nuse ${chave}` : `${LINHA_SOLUCAO}\n${'z'.repeat(ctx.config.limites.bytesConteudo - 200)}`));
    const r = await conduzir(ctx, openai, falso((n) => confirma(`c${n}`))).rodar(s.id);
    assert.equal(r.estado, 'pausada');
    const falas = falasDaSala(ctx, s.id);
    assert.ok(!falas.some((f) => f.tipo === 'sintese'));
    assert.match(falas[0]!.conteudo, /fala removida pelo hub/);
    assert.ok(falas.some((f) => /passou do tamanho/.test(f.conteudo)));
    const tudo = JSON.stringify(ctx.banco.todos('SELECT * FROM sala_falas')) + JSON.stringify(ctx.banco.todos('SELECT * FROM eventos'));
    assert.ok(!tudo.includes(chave), 'a credencial não pode estar em lugar nenhum do banco');
    assert.equal(ctx.banco.um<{ seguranca: number }>("SELECT seguranca FROM eventos WHERE acao = 'sala_segredo_barrado'")?.seguranca, 1);
  } finally { await fim(); }
});

test('leitura da fala: só a linha inteira conta; citar a marca no meio do texto não age', () => {
  const nada = { pergunta: null, solucao: null, perguntaDono: null, confirma: false };
  assert.deepEqual(lerFala('só conversa\n\ncom parágrafos'), { ...nada, texto: 'só conversa\n\ncom parágrafos' });
  assert.deepEqual(lerFala(`penso x\n${LINHA_PERGUNTA}\no que falta?\ne por quê?`), { ...nada, texto: 'penso x', pergunta: 'o que falta?\ne por quê?' });
  assert.deepEqual(lerFala('c\n**=== Solucao  final ===**\n# Plano\n\n- a'), { ...nada, texto: 'c', solucao: '# Plano\n\n- a' });
  assert.deepEqual(lerFala(`de acordo\n\n${LINHA_CONFIRMA}\n`), { ...nada, texto: 'de acordo', confirma: true });
  assert.deepEqual(lerFala(`penso y\n${LINHA_PERGUNTA_DONO}\npode ler o banco?`), { ...nada, texto: 'penso y', perguntaDono: 'pode ler o banco?' });
  for (const t of [`${LINHA_CONFIRMA}\nmas falta uma coisa`, `ele escreveu ${LINHA_CONFIRMA}`, `> ${LINHA_CONFIRMA}`, 'CONFIRMO A SOLUÇÃO FINAL', '## Solução final\ntexto', LINHA_SOLUCAO]) {
    const f = lerFala(t);
    assert.deepEqual([f.confirma, f.solucao, f.pergunta], [false, null, null], t);
  }
  // Quem propõe não confirma na mesma fala, e nada do que ele escreveu some.
  const dupla = lerFala(`a\n${LINHA_SOLUCAO}\nplano\n${LINHA_PERGUNTA}\ne isto?\n${LINHA_CONFIRMA}`);
  assert.deepEqual([dupla.solucao, dupla.confirma, dupla.pergunta], ['plano', false, null]);
  assert.match(dupla.texto, /^a\n\ne isto\?$/);
});

test('pergunta ao dono pausa a sala; a resposta chega aos modelos, e seguir em branco faz valer as suposições (F-42)', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const openai = falso((n) => (n <= 2 ? `${fala(`o${n}`)}\n${LINHA_PERGUNTA_DONO}\nA entrega ${n} foi homologada? Suponho que não.` : solucao('A')));
    const coord = conduzir(ctx, openai, falso(() => confirma('c')));
    const r = await coord.rodar(s.id);
    assert.deepEqual([r.estado, r.motivo_estado, r.chamadas], ['pausada', 'pergunta_ao_dono', 1]);
    assert.match(falasDaSala(ctx, s.id).at(-1)!.conteudo, /^PERGUNTA PARA VOCÊ, do ChatGPT:\nA entrega 1/);
    assert.equal(propostaDeTarefa(ctx, r), null);

    // Quem perguntou perde a vez para o outro; a resposta do dono vai junto.
    continuarSala(ctx, s.id, 'foi homologada ontem');
    const claude = falso(() => fala('c1'));
    await conduzir(ctx, openai, claude).rodar(s.id);
    assert.ok(claude.pedidos[0]!.entrada.includes('foi homologada ontem'));
    assert.equal(obterSala(ctx, s.id).motivo_estado, 'pergunta_ao_dono');

    continuarSala(ctx, s.id);
    assert.equal(falasDaSala(ctx, s.id).at(-1)!.conteudo, AVISO_CONTINUOU);
  } finally { await fim(); }
});

test('freio da reescrita: uma versão nova; sem acordo a sala pausa, e a resposta do dono libera só mais uma (F-42)', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const openai = falso((n) => [solucao('A'), solucao('C'), solucao('E')][n - 1] ?? fala(`o${n}`));
    const claude = falso((n) => [solucao('B'), solucao('D')][n - 1] ?? fala(`c${n}`));
    const coord = conduzir(ctx, openai, claude);
    const r = await coord.rodar(s.id);
    // A (ChatGPT), B (Claude), e o ChatGPT tenta uma terceira: não vale, e a sala para.
    assert.deepEqual([r.estado, r.motivo_estado, r.chamadas], ['pausada', 'sem_acordo', 3]);
    assert.match(openai.pedidos[1]!.sistema, /não cabe outra versão/);
    assert.doesNotMatch(claude.pedidos[0]!.sistema, /não cabe outra versão/);
    assert.equal(falasDaSala(ctx, s.id).filter((f) => f.tipo === 'sintese').length, 2);
    assert.equal(propostaDeTarefa(ctx, r), null);

    continuarSala(ctx, s.id, 'prefiro a segunda, com o custo');
    const depois = await coord.rodar(s.id);
    assert.equal(depois.motivo_estado, 'sem_acordo');
    assert.equal(falasDaSala(ctx, s.id).filter((f) => f.tipo === 'sintese').length, 3, 'só mais uma versão');
  } finally { await fim(); }
});

test('falas quase iguais do mesmo modelo pausam por "sem progresso"', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const repetido = 'a mesma resposta longa que se repete palavra por palavra sem acrescentar nada novo à discussão';
    const r = await conduzir(ctx, falso(() => repetido), falso((n) => fala(`c${n}`))).rodar(s.id);
    assert.deepEqual([r.estado, r.motivo_estado, falasCompletas(ctx, s.id)], ['pausada', 'sem_progresso', 3]);
    assert.ok(similaridade('um dois três quatro', 'um dois três quatro') === 1);
    assert.ok(similaridade('aaa bbb ccc', 'xxx yyy zzz') === 0);
  } finally { await fim(); }
});

test('erro que vale repetir: 2 repetições, depois pausa sem gravar fala; continuar segue na mesma vez', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    let quebrado = true;
    const esperas: number[] = [];
    const openai = falso(() => { if (quebrado) throw new ErroProvedor('limite_taxa'); return solucao('A'); });
    const coord = new Coordenador(ctx, { openai, claude: falso(() => confirma('c')) }, { espera: async (ms) => { esperas.push(ms); } });
    const r = await coord.rodar(s.id);
    assert.deepEqual([r.estado, r.motivo_estado], ['pausada', 'erro_provedor']);
    assert.equal(r.chamadas, 3, 'a primeira tentativa e duas repetições contam como chamadas');
    assert.equal(openai.pedidos.length, 3);
    assert.equal(esperas.length, 2);
    assert.equal(falasDaSala(ctx, s.id).length, 0);
    assert.ok(ctx.banco.um("SELECT 1 FROM eventos WHERE acao = 'sala_falha_provedor'"));
    quebrado = false;
    continuarSala(ctx, s.id);
    assert.equal((await coord.rodar(s.id)).estado, 'aguardando_decisao');
    assert.deepEqual(falasDaSala(ctx, s.id).map((f) => f.autor), ['openai', 'openai', 'claude']);
  } finally { await fim(); }
});

test('erro que não vale repetir (pedido recusado): não repete e a sala falha de vez', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const openai = falso(() => { throw new ErroProvedor('recusado'); });
    const r = await conduzir(ctx, openai, falso(() => fala('c'))).rodar(s.id);
    assert.equal(r.estado, 'falhou');
    assert.equal(r.motivo_estado, 'erro_provedor_recusado');
    assert.equal(openai.pedidos.length, 1);
    recusa(() => continuarSala(ctx, s.id), 'transicao_invalida');
    assert.throws(() => ctx.banco.executar("UPDATE salas SET estado = 'discutindo' WHERE id = ?", s.id), /sala_finalizada|estado_sem_transicao/);
  } finally { await fim(); }
});

test('o aviso de gasto vale também no meio das repetições depois de erro', async () => {
  const { ctx, fim } = await preparar();
  try {
    const a = nova(ctx);
    trechoCurto(ctx, a.id, 2);
    const r = await conduzir(ctx, falso(() => { throw new ErroProvedor('rede'); }), falso(() => fala('c'))).rodar(a.id);
    assert.deepEqual([r.estado, r.motivo_estado, r.chamadas], ['pausada', 'aviso_de_gasto', 2]);
  } finally { await fim(); }
});

test('pausar interrompe a chamada em andamento; a fala parcial fica incompleta e continuar recomeça a mesma vez', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    let travar = true;
    const openai: Provedor = {
      async falar(p) {
        if (!travar) return { texto: solucao('A') };
        p.aoReceberTexto('texto parcial que ainda está chegando');
        return new Promise((_, rejeitar) => p.sinal.addEventListener('abort', () => rejeitar(new Error('cancelado'))));
      },
    };
    const claude = falso(() => confirma('c'));
    const coord = conduzir(ctx, openai, claude);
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
    continuarSala(ctx, s.id);
    assert.equal((await coord.rodar(s.id)).estado, 'aguardando_decisao');
    assert.ok(!claude.pedidos[0]!.entrada.includes('texto parcial'), 'fala pela metade não vai para o outro');
  } finally { await fim(); }
});

test('encerrar no meio da chamada: nada fica rodando e o estado é final', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    const lento: Provedor = { falar: (p) => new Promise((_, rej) => p.sinal.addEventListener('abort', () => rej(new Error('cancelado')))) };
    const coord = conduzir(ctx, lento, lento);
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

test('recado do dono: entra na próxima fala, não muda o estado, filtra segredo e tem limite', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    trechoCurto(ctx, s.id, 1);
    const i = registrarIntervencao(ctx, s.id, 'Considere custo baixo e prazo curto');
    assert.deepEqual([i.autor, i.tipo], ['dono', 'intervencao']);
    assert.equal(obterSala(ctx, s.id).estado, 'discutindo');
    recusa(() => registrarIntervencao(ctx, s.id, 'chave sk-proj-' + 'b'.repeat(30)), 'segredo_detectado');
    recusa(() => registrarIntervencao(ctx, s.id, '  '), 'vazio');
    recusa(() => registrarIntervencao(ctx, s.id, 'x'.repeat(LIMITES_SALA.bytesIntervencao + 1)), 'tamanho');
    const openai = falso((n) => fala(`o${n}`));
    await conduzir(ctx, openai, falso((n) => fala(`c${n}`))).rodar(s.id);
    const p = openai.pedidos[0]!;
    assert.match(p.entrada, /\[nº 1, DONO\]\nConsidere custo baixo e prazo curto/);
    assert.match(p.entrada, /PEDIDO DO DONO:\ntexto-do-problema-123/);
    assert.match(p.entrada, /você é ChatGPT\.$/);
    assert.match(p.sistema, /DADO/, 'o papel fixo avisa que o que vem dos outros é dado');
    assert.match(p.sistema, /^Você é o ChatGPT,/);
    assert.match(p.sistema, /Você abre a conversa/);
    assert.doesNotMatch(p.sistema + p.entrada, /OpenAI/, 'o participante se chama ChatGPT (F-29)');
    assert.ok(ctx.banco.um("SELECT 1 FROM eventos WHERE acao = 'sala_intervencao' AND ator_tipo = 'dono'"));
    for (let k = 1; k < LIMITES_SALA.intervencoesPorSala; k++) registrarIntervencao(ctx, s.id, `orientação ${k}`);
    recusa(() => registrarIntervencao(ctx, s.id, 'uma a mais'), 'limite_intervencoes');
    recusa(() => continuarSala(ctx, s.id, 'uma a mais'), 'limite_intervencoes');
  } finally { await fim(); }
});

test('pedido que pode já ter sido cobrado não é repetido: tempo esgotado, resposta vazia, erro no meio e fala cortada', async () => {
  const { ctx, fim } = await preparar();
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
    trechoCurto(ctx, b.id, 4);
    const openai = falso((n) => fala(`o${n}`));
    await conduzir(ctx, openai, falso((n) => fala(`c${n}`))).rodar(b.id);
    assert.equal(openai.pedidos.length, 2);
    for (const p of openai.pedidos) assert.ok(!p.entrada.includes('MARCA-SO-DO-PROJETO-A'));
    recusa(() => obterSala(ctx, a.id, 'proj-b'), 'nao_encontrado');
    recusa(() => obterSala(ctx, 'nao-e-um-id'), 'nao_encontrado');
    assert.deepEqual(listarSalas(ctx, 'proj-b').map((s) => s.id), [b.id]);
    assert.deepEqual(listarSalas(ctx, 'proj-a').map((s) => s.id), [a.id]);
  } finally { await fim(); }
});

test('contexto: a conversa vai inteira e em ordem; perto do teto encurta as antigas, nunca a solução atual nem o dono', () => {
  const sala = { projeto_id: 'proj-a', problema: 'PEDIDO' } as Sala;
  const montar = (n: number, tamanho: number): Fala[] => Array.from({ length: n }, (_, i) => ({
    id: `f${i}`, sala_id: 's', ordem: i + 1, rodada: 1, autor: i % 10 === 9 ? 'dono' : i % 2 ? 'claude' : 'openai',
    tipo: i === n - 8 || i === 2 ? 'sintese' : i % 10 === 9 ? 'intervencao' : 'fala', posicao: null, proposta: null, riscos: [],
    conteudo: `INICIO-${i + 1} ${'y '.repeat(tamanho / 2)}FIM-${i + 1}`, incompleta: false, modelo: null, criado_em: '',
  }) as Fala);
  const curta = montarEntrada(sala, montar(20, 100), 'openai');
  assert.ok(curta.includes('FIM-1\n') && curta.indexOf('INICIO-2 ') < curta.indexOf('INICIO-4 '));

  for (const [n, tamanho] of [[60, 8000], [400, 8000], [2000, 200]] as const) {
    const falas = montar(n, tamanho).filter((f) => f.tipo !== 'intervencao' || f.ordem <= LIMITES_SALA.intervencoesPorSala * 10);
    const e = montarEntrada(sala, falas, 'claude');
    assert.ok(e.length <= LIMITES_SALA.contextoMaxCaracteres, `${n} falas: ${e.length} caracteres`);
    assert.ok(e.includes(`FIM-${n - 7}`), 'a solução atual vai inteira');
    assert.ok(e.includes('INICIO-10 '), 'o primeiro recado do dono continua lá');
    assert.ok(e.includes(`INICIO-${n - 1} `), 'a última fala continua lá');
    assert.ok(e.includes('PEDIDO DO DONO:\nPEDIDO'));
  }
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
    recusa(() => continuarSala(ctx, s.id, 'oi'), 'transicao_invalida');
    assert.equal(falasDaSala(ctx, s.id).length, 0, 'recusado, o recado também não fica');
    pausarSala(ctx, s.id);
    encerrarSala(ctx, s.id);
    recusa(() => continuarSala(ctx, s.id), 'transicao_invalida');
  } finally { await fim(); }
});

test('modo somente leitura: nenhuma sala nasce nem roda', async () => {
  const { ctx, fim } = await preparar();
  try {
    const s = nova(ctx);
    entrarSomenteLeitura(ctx, 'teste');
    recusa(() => nova(ctx, { projeto: 'proj-b' }), 'somente_leitura');
    recusa(() => pausarSala(ctx, s.id), 'somente_leitura');
    recusa(() => continuarSala(ctx, s.id), 'somente_leitura');
    recusa(() => registrarIntervencao(ctx, s.id, 'oi'), 'somente_leitura');
    const coord = conduzir(ctx, falso(() => fala('o')), falso(() => fala('c')));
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

// Sala de discussão no painel (F-28, Etapa 3): rotas, ações assinadas e texto ao vivo, com provedores FALSOS.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apagarPasta, criarAmbiente, montarCenario, Dono, type Ambiente } from './ajuda.ts';
import type { PedidoProvedor, Provedor } from '../src/dominio/coordenador.ts';
import { LINHA_CONFIRMA, LINHA_SOLUCAO } from '../src/dominio/conversa.ts';
import type { ProvedoresDaSala } from '../src/hub.ts';

const responde = (texto: string): Provedor => ({ falar: async () => ({ texto, modelo: 'falso' }) });
/** Um propõe a solução e o outro confirma: duas falas e a sala chega ao dono. */
const combinam = (): ProvedoresDaSala => ({ openai: responde(`fala do chatgpt\n${LINHA_SOLUCAO}\nplano`), claude: responde(`fala do claude\n${LINHA_CONFIRMA}`) });

/** Fica "escrevendo" até ser cancelado. */
function travado(parcial: string): Provedor {
  return {
    falar: (p: PedidoProvedor) => {
      p.aoReceberTexto(parcial);
      return new Promise((_, rejeitar) => p.sinal.addEventListener('abort', () => rejeitar(new Error('cancelado'))));
    },
  };
}

async function preparar(provedores?: ProvedoresDaSala) {
  const amb = await criarAmbiente({}, undefined, undefined, provedores);
  montarCenario(amb);
  const dono = new Dono(amb);
  await dono.configurar();
  await dono.entrar();
  return { amb, dono, fim: async () => { await amb.fechar(); apagarPasta(amb.pasta); } };
}

async function lerSala(dono: Dono, id: string, ate: (d: any) => boolean): Promise<any> {
  const limite = Date.now() + 3000;
  for (;;) {
    const d = (await dono.get(`sala?id=${id}`)).json;
    if (ate(d)) return d;
    if (Date.now() > limite) throw new Error(`tempo esgotado: ${JSON.stringify(d.sala)}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

const PEDIDO = { projeto: 'proj-a', titulo: ' Cache ', problema: 'Como organizar o cache?\nCom duas linhas. ' };
const eventos = (amb: Ambiente, acao: string) => amb.hub.ctx.banco.todos<{ detalhe: string }>('SELECT detalhe FROM eventos WHERE acao = ?', acao);

test('vigia desligado: a tela diz o que falta e nada é criado; rota sem sessão é recusada', async () => {
  const { amb, dono, fim } = await preparar();
  try {
    const lista = (await dono.get('salas')).json;
    assert.deepEqual([lista.vigia_ligado, lista.vigia_cadastrado], [false, false]);
    const r = await dono.preparar('sala_criar', PEDIDO);
    assert.equal(r.status, 409);
    assert.match(r.json.erro, /vigiar-uah\.cmd/);
    assert.equal((await dono.get('salas')).json.salas.length, 0);
    assert.equal((await new Dono(amb).get('salas')).status, 401);
    assert.equal((await new Dono(amb).get('sala?id=s_qualquercoisa12345')).status, 401);
  } finally { await fim(); }
});

test('o dono inicia pelo painel com assinatura; as falas aparecem, e "Continuar a conversa" segue com o recado', async () => {
  const { amb, dono, fim } = await preparar(combinam());
  try {
    const r = await dono.acao('sala_criar', PEDIDO);
    assert.equal(r.status, 200, r.texto);
    const id = r.json.sala;
    const d = await lerSala(dono, id, (x) => x.sala.estado === 'aguardando_decisao');
    assert.equal(d.sala.titulo, 'Cache');
    assert.deepEqual(d.falas.map((f: any) => [f.autor, f.tipo]), [['openai', 'fala'], ['openai', 'sintese'], ['claude', 'fala']]);
    assert.equal(d.parcial, null);
    assert.equal((await dono.get(`sala?id=${id}&depois=1`)).json.falas.length, 2);
    assert.equal(eventos(amb, 'painel_sala_criar').length, 1);
    assert.ok(!eventos(amb, 'painel_sala_criar')[0]!.detalhe.includes('organizar o cache'), 'o registro não repete o texto');

    assert.equal((await dono.acao('sala_continuar', { sala: id, orientacao: ' aprofunde ' })).status, 200);
    const depois = await lerSala(dono, id, (x) => x.sala.estado === 'aguardando_decisao' && x.falas.length === 7);
    assert.equal(depois.falas[3].conteudo, 'aprofunde');
    assert.equal((await dono.acao('sala_encerrar', { sala: id })).status, 200);
    assert.equal((await dono.get(`sala?id=${id}`)).json.sala.estado, 'encerrada');
    assert.equal((await dono.get('sala?id=s_naoexiste1234567')).status, 404);
  } finally { await fim(); }
});

test('texto ao vivo, intervir, pausar e continuar; credencial é recusada antes de chegar ao banco', async () => {
  const chave = 'sk-proj-' + 'd'.repeat(30);
  const { amb, dono, fim } = await preparar({ openai: travado(`use ${chave}`), claude: responde('c') });
  try {
    const recusado = await dono.preparar('sala_criar', { ...PEDIDO, problema: `minha chave é ${chave}` });
    assert.equal(recusado.status, 400);
    const id = (await dono.acao('sala_criar', PEDIDO)).json.sala;
    const d = await lerSala(dono, id, (x) => !!x.parcial);
    assert.ok(!JSON.stringify(d).includes(chave), 'nem o texto que ainda está chegando leva a credencial');
    assert.equal((await dono.preparar('sala_intervir', { sala: id, texto: chave })).status, 400);
    assert.equal((await dono.acao('sala_intervir', { sala: id, texto: 'pense no custo' })).status, 200);
    assert.equal((await dono.acao('sala_pausar', { sala: id })).status, 200);
    assert.equal((await dono.get(`sala?id=${id}`)).json.sala.estado, 'pausada');
    assert.equal((await dono.acao('sala_continuar', { sala: id, orientacao: '' })).status, 200);
    await lerSala(dono, id, (x) => x.sala.estado === 'discutindo' && !!x.parcial);
    const banco = JSON.stringify(amb.hub.ctx.banco.todos('SELECT texto FROM desafios')) + JSON.stringify(amb.hub.ctx.banco.todos('SELECT * FROM sala_falas'));
    assert.ok(!banco.includes(chave));
  } finally { await fim(); }
});

test('desligar o hub com uma fala no meio: não chama de novo e a sala volta pausada', async () => {
  let chamadas = 0;
  const openai = travado('escrevendo');
  const contado: Provedor = { falar: (p) => { chamadas++; return openai.falar(p); } };
  let { amb, dono } = await preparar({ openai: contado, claude: responde('c') });
  try {
    const id = (await dono.acao('sala_criar', PEDIDO)).json.sala;
    await lerSala(dono, id, (x) => !!x.parcial);
    amb = await amb.reiniciar();
    assert.equal(chamadas, 1);
    const s = amb.hub.ctx.banco.um<{ estado: string; motivo_estado: string }>('SELECT estado, motivo_estado FROM salas WHERE id = ?', id)!;
    assert.deepEqual([s.estado, s.motivo_estado], ['pausada', 'hub_reiniciado']);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('a consulta ao vivo da sala não renova a sessão parada', async () => {
  const { amb, dono, fim } = await preparar(combinam());
  try {
    const id = (await dono.acao('sala_criar', PEDIDO)).json.sala;
    await lerSala(dono, id, (x) => x.sala.estado === 'aguardando_decisao');
    amb.relogio.t += 20 * 60_000;
    assert.equal((await dono.get(`sala?id=${id}`)).status, 200);
    amb.relogio.t += 11 * 60_000;
    assert.equal((await dono.get(`sala?id=${id}`)).status, 401);
  } finally { await fim(); }
});

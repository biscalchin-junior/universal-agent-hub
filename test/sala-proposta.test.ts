// Sala proposta por um agente (F-38): pendente até o dono decidir, só quem propôs acompanha, e nenhum modelo é chamado antes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apagarPasta, criarAmbiente, montarCenario, ClienteMcp, Dono } from './ajuda.ts';
import { LINHA_CONFIRMA, LINHA_SOLUCAO } from '../src/dominio/conversa.ts';
import { MAX_PENDENTES } from '../src/dominio/propostas.ts';
import { MSG } from '../src/dominio/erros.ts';
import type { Provedor } from '../src/dominio/coordenador.ts';

/** Montada em pedaços: a varredura do repositório procura chaves inteiras. */
const CHAVE_FICTICIA = ['sk', 'proj', 'abcdefghijklmnopqrstuvwxyz012345'].join('-');
const PEDIDO = { projeto: 'proj-a', titulo: ' Cache ', resumo: 'Como organizar o cache?\nJá decidido: sem serviço pago. ' };

async function preparar(comProvedores = true) {
  let chamadas = 0;
  const responde = (texto: string): Provedor => ({ falar: async () => { chamadas++; return { texto, modelo: 'falso' }; } });
  const amb = await criarAmbiente({}, undefined, undefined, comProvedores
    ? { openai: responde(`fala\n${LINHA_SOLUCAO}\nplano final`), claude: responde(`fala\n${LINHA_CONFIRMA}`) } : undefined);
  const { tokens } = montarCenario(amb);
  const dono = new Dono(amb);
  await dono.configurar();
  await dono.entrar();
  const cliente = (id: string) => new ClienteMcp(amb.porta, tokens[id]!);
  const chatgpt = cliente('chatgpt');
  const propor = (extra: Record<string, unknown> = {}) => chatgpt.chamar('uah_propor_sala', { ...PEDIDO, ...extra });
  const ver = async (id: string) => (await chatgpt.chamar('uah_ver_salas_propostas', { projeto: 'proj-a', proposta_id: id })).dados.proposta;
  const salas = async () => (await dono.get('salas')).json;
  return { amb, dono, cliente, chatgpt, propor, ver, salas, chamadas: () => chamadas, fim: async () => { await amb.fechar(); apagarPasta(amb.pasta); } };
}

async function ate(condicao: () => Promise<boolean>): Promise<void> {
  const limite = Date.now() + 3000;
  while (!await condicao()) {
    if (Date.now() > limite) throw new Error('tempo esgotado');
    await new Promise((r) => setTimeout(r, 5));
  }
}

test('do ChatGPT à solução: pendente, aceite assinado, conversa com o resumo e resultado de volta só para quem propôs', async () => {
  const { amb, dono, cliente, chatgpt, propor, ver, salas, chamadas, fim } = await preparar();
  try {
    const r = await propor();
    assert.ok(r.ok, r.texto);
    const id = r.dados.id as string;
    let d = await salas();
    assert.deepEqual([d.propostas.length, d.propostas[0].titulo, d.propostas[0].agente_id, d.salas.length], [1, 'Cache', 'chatgpt', 0]);
    assert.equal((await dono.get('inicio')).json.salas_propostas, 1);
    assert.deepEqual([(await ver(id)).estado, (await ver(id)).solucao_final, chamadas()], ['pendente', null, 0]);

    const aceite = await dono.acao('proposta_aceitar', { proposta: id });
    assert.equal(aceite.status, 200, aceite.texto);
    await ate(async () => (await ver(id)).sala_estado === 'aguardando_decisao');
    const sala = (await dono.get(`sala?id=${aceite.json.sala}`)).json.sala;
    assert.deepEqual([sala.titulo, sala.problema, sala.projeto_id], ['Cache', PEDIDO.resumo.trim(), 'proj-a']);
    const v = await ver(id);
    assert.equal(v.estado, 'aceita');
    assert.match(v.solucao_final, /plano final/);
    d = await salas();
    assert.deepEqual([d.propostas.length, d.salas.length], [0, 1]);

    // Decidida uma vez só.
    assert.equal((await dono.preparar('proposta_aceitar', { proposta: id })).status, 404);
    assert.equal((await dono.preparar('proposta_recusar', { proposta: id, motivo: '' })).status, 404);

    // Quem não propôs não vê, nem com o id na mão.
    const claude = cliente('claude');
    assert.deepEqual((await claude.chamar('uah_ver_salas_propostas', { projeto: 'proj-a' })).dados.propostas, []);
    assert.equal((await claude.chamar('uah_ver_salas_propostas', { projeto: 'proj-a', proposta_id: id })).texto, MSG.naoEncontrado);
    assert.equal((await cliente('so-b').chamar('uah_ver_salas_propostas', { projeto: 'proj-b', proposta_id: id })).texto, MSG.naoEncontrado);
    const lista = (await chatgpt.chamar('uah_ver_salas_propostas', { projeto: 'proj-a' })).dados.propostas;
    assert.deepEqual([lista.length, lista[0].solucao_final], [1, undefined]);

    // O dono mandou continuar: a solução anterior deixa de valer enquanto conversam.
    amb.hub.ctx.banco.transacao(() => {
      amb.hub.ctx.banco.executar("INSERT INTO sala_transicoes (sala_id, de_estado, para_estado, ator_tipo, criado_em) VALUES (?, 'aguardando_decisao', 'discutindo', 'dono', 'x')", sala.id);
      amb.hub.ctx.banco.executar("UPDATE salas SET estado = 'discutindo' WHERE id = ?", sala.id);
    });
    assert.equal((await ver(id)).solucao_final, null);
    const registro = JSON.stringify(amb.hub.ctx.banco.todos('SELECT detalhe FROM eventos'));
    assert.ok(!registro.includes('serviço pago'), 'o histórico não repete o resumo');
  } finally { await fim(); }
});

test('recusa com e sem motivo: nenhum modelo é chamado, e quem propôs lê o motivo', async () => {
  const { dono, propor, ver, salas, chamadas, fim } = await preparar();
  try {
    const um = (await propor()).dados.id;
    assert.equal((await dono.preparar('proposta_recusar', { proposta: um, motivo: CHAVE_FICTICIA })).status, 400);
    assert.equal((await dono.acao('proposta_recusar', { proposta: um, motivo: ' agora não ' })).status, 200);
    assert.deepEqual([(await ver(um)).estado, (await ver(um)).motivo_da_recusa], ['recusada', 'agora não']);
    const dois = await propor();
    assert.ok(dois.ok, 'recusada, a mesma ideia pode voltar');
    assert.equal((await dono.acao('proposta_recusar', { proposta: dois.dados.id, motivo: '' })).status, 200);
    assert.equal((await ver(dois.dados.id)).motivo_da_recusa, null);
    assert.deepEqual([(await salas()).salas.length, chamadas()], [0, 0]);
  } finally { await fim(); }
});

test('quem pode propor, repetição, limite por projeto e credencial', async () => {
  const { amb, cliente, propor, salas, fim } = await preparar();
  try {
    assert.equal((await cliente('codex-ficticio').chamar('uah_propor_sala', PEDIDO)).texto, MSG.semPermissao);
    for (const extra of [{ titulo: `x ${CHAVE_FICTICIA}` }, { resumo: `use ${CHAVE_FICTICIA}` }]) assert.equal((await propor(extra)).texto, MSG.segredo);
    assert.equal((await salas()).propostas.length, 0);
    assert.ok((await propor()).ok);
    assert.match((await propor({ titulo: 'CACHE', resumo: 'outro texto' })).texto, /proposta igual/);
    assert.match((await propor({ titulo: 'Outro' })).texto, /proposta igual/);
    for (let i = 1; i < MAX_PENDENTES; i++) assert.ok((await propor({ titulo: `Assunto ${i}`, resumo: `Resumo ${i}` })).ok);
    assert.match((await propor({ titulo: 'A mais', resumo: 'A mais' })).texto, /Já há 10 propostas/);
    assert.ok((await cliente('so-b').chamar('uah_propor_sala', { ...PEDIDO, projeto: 'proj-b' })).ok, 'o limite e a repetição são por projeto');
    assert.throws(() => amb.hub.ctx.banco.executar("UPDATE salas_propostas SET resumo = 'trocado'"), /imutavel/);
    assert.throws(() => amb.hub.ctx.banco.executar('DELETE FROM salas_propostas'), /imutavel/);
  } finally { await fim(); }
});

test('sala em andamento segura o aceite sem perder a proposta; arquivar o projeto recusa as pendentes', async () => {
  const { amb, dono, propor, ver, salas, fim } = await preparar();
  try {
    const id = (await propor()).dados.id;
    const outra = (await dono.acao('sala_criar', { projeto: 'proj-a', titulo: 'Outra', problema: 'x' })).json.sala;
    await ate(async () => (await dono.get(`sala?id=${outra}`)).json.sala.estado === 'aguardando_decisao');
    amb.hub.ctx.banco.transacao(() => {
      amb.hub.ctx.banco.executar("INSERT INTO sala_transicoes (sala_id, de_estado, para_estado, ator_tipo, criado_em) VALUES (?, 'aguardando_decisao', 'discutindo', 'dono', 'x')", outra);
      amb.hub.ctx.banco.executar("UPDATE salas SET estado = 'discutindo' WHERE id = ?", outra);
    });
    const r = await dono.acao('proposta_aceitar', { proposta: id });
    assert.equal(r.status, 409);
    assert.match(r.json.erro, /sala em andamento/);
    assert.deepEqual([(await ver(id)).estado, (await salas()).salas.length], ['pendente', 1]);

    assert.equal((await dono.acao('arquivar_projeto', { id: 'proj-a' })).status, 200);
    assert.equal((await salas()).propostas.length, 0);
    assert.equal(amb.hub.ctx.banco.um<{ motivo: string }>('SELECT motivo FROM salas_propostas WHERE id = ?', id)!.motivo, 'projeto arquivado');
  } finally { await fim(); }
});

test('vigia desligado: o aceite explica o que falta, e recusar continua possível', async () => {
  const { dono, propor, fim } = await preparar(false);
  try {
    const id = (await propor()).dados.id;
    const r = await dono.acao('proposta_aceitar', { proposta: id });
    assert.equal(r.status, 409);
    assert.match(r.json.erro, /vigiar-uah\.cmd/);
    assert.equal((await dono.acao('proposta_recusar', { proposta: id, motivo: '' })).status, 200);
  } finally { await fim(); }
});

test('a aba não assina uma proposta diferente da que o dono leu', async () => {
  const { dono, propor, salas, fim } = await preparar();
  try {
    const id = (await propor()).dados.id;
    const lida = (await salas()).propostas[0];
    dono.naTela = async () => ({ ...lida, resumo: 'outro texto na tela' });
    await assert.rejects(dono.acao('proposta_aceitar', { proposta: id }), /não corresponde ao que está na tela/);
    assert.equal((await salas()).propostas.length, 1);
  } finally { await fim(); }
});

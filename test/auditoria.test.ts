// DS6: histórico só-acréscimo, corrente de hashes, somente leitura ao detectar adulteração, reancoragem assinada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, montarCenario, ClienteMcp, Dono, apagarPasta, http } from './ajuda.ts';
import { MSG } from '../src/dominio/erros.ts';
import { verificarCorrente } from '../src/dominio/auditoria.ts';

test('UPDATE e DELETE no histórico são barrados pelo banco', async () => {
  const amb = await criarAmbiente();
  try {
    const b = amb.hub.ctx.banco;
    assert.throws(() => b.executar("UPDATE eventos SET resultado = 'ok' WHERE seq = 1"), /historico_imutavel/);
    assert.throws(() => b.executar('DELETE FROM eventos WHERE seq = 1'), /historico_imutavel/);
    assert.throws(() => b.executar("INSERT INTO eventos (seq, criado_em, ator_tipo, acao, resultado, seguranca, detalhe, hash_anterior, hash) VALUES (999, 'x', 'hub', 'x', 'ok', 0, '{}', 'x', 'x')"), /corrente_invalida/);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('adulteração com gatilhos removidos: detectada no reinício, hub em somente leitura com mensagem genérica; reancoragem assinada libera', async () => {
  let amb = await criarAmbiente();
  try {
    const cen = montarCenario(amb);
    const dono = new Dono(amb);
    await dono.configurar();
    const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
    assert.ok((await chatgpt.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'aviso', conteudo: 'antes da adulteração' })).ok);
    const b = amb.hub.ctx.banco;
    const alvo = b.um<{ seq: number }>("SELECT seq FROM eventos WHERE acao = 'mensagem_enviada' ORDER BY seq DESC LIMIT 1")!;
    b.db.exec('DROP TRIGGER eventos_sem_update');
    b.executar('UPDATE eventos SET detalhe = ? WHERE seq = ?', '{"adulterado":true}', alvo.seq);
    amb = await amb.reiniciar();

    assert.ok(amb.hub.ctx.banco.meta('somente_leitura'), 'entrou em somente leitura');
    assert.ok(amb.hub.ctx.banco.um("SELECT 1 FROM alertas WHERE visto_em IS NULL AND texto LIKE '%corrente%'"));
    const r = await new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern').chamar('uah_ler_caixa', { projeto: 'proj-a' });
    assert.equal(r.ok, false);
    assert.equal(r.texto, MSG.somenteLeitura, 'agente recebe só a mensagem genérica');

    const dono2 = new Dono(amb);
    assert.equal((await dono2.entrar()).status, 200);
    assert.equal((await dono2.acao('criar_projeto', { id: 'proj-c', nome: 'C' })).status, 423, 'alterações bloqueadas');
    const v = await dono2.acao('verificar_corrente');
    assert.equal(v.json.ok, false);
    assert.equal(v.json.quebraEm, Number(alvo.seq));
    const re = await dono2.acao('reancorar_corrente');
    assert.equal(re.status, 200, re.texto);
    assert.equal(re.json.corrente_ok, true);
    assert.equal(amb.hub.ctx.banco.meta('somente_leitura'), null, 'saiu do somente leitura');
    assert.ok(verificarCorrente(amb.hub.ctx.banco).ok);
    const depois = await new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern').chamar('uah_ler_caixa', { projeto: 'proj-a' });
    assert.ok(depois.ok, depois.texto);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('evento apagado no meio (buraco na sequência) é detectado e não pode ser reancorado', async () => {
  let amb = await criarAmbiente();
  try {
    montarCenario(amb);
    const dono = new Dono(amb);
    await dono.configurar();
    const b = amb.hub.ctx.banco;
    b.db.exec('DROP TRIGGER eventos_sem_delete');
    b.executar('DELETE FROM eventos WHERE seq = 3');
    amb = await amb.reiniciar();
    const v = verificarCorrente(amb.hub.ctx.banco);
    assert.equal(v.ok, false);
    assert.equal(v.motivo, 'buraco_na_sequencia');
    assert.ok(amb.hub.ctx.banco.meta('somente_leitura'));
    const dono2 = new Dono(amb);
    await dono2.entrar();
    const re = await dono2.acao('reancorar_corrente');
    assert.equal(re.status, 400);
    assert.match(re.json.erro, /só a restauração/);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('recusas repetidas são somadas (sem inundar o histórico) e o agente não vê eventos de segurança', async () => {
  const amb = await criarAmbiente();
  try {
    const cen = montarCenario(amb);
    const b = amb.hub.ctx.banco;
    const antes = b.um<{ n: number }>('SELECT COUNT(*) AS n FROM eventos')!.n;
    for (let i = 0; i < 6; i++) {
      await http(amb.porta, 'POST', '/mcp', { 'Content-Type': 'application/json', Authorization: 'Bearer uah_xxxxxxxxxx_' + 'a'.repeat(43) }, '{}');
    }
    assert.equal(b.um<{ n: number }>('SELECT COUNT(*) AS n FROM eventos')!.n, antes + 1, 'só a primeira recusa vira evento na hora');
    amb.relogio.t += 6 * 60_000;
    await amb.hub.tique();
    const soma = b.um<{ detalhe: string }>("SELECT detalhe FROM eventos WHERE acao LIKE '%_somadas' ORDER BY seq DESC LIMIT 1");
    assert.ok(soma, 'resumo gravado');
    assert.equal(JSON.parse(soma!.detalhe).repeticoes, 5);

    const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
    await chatgpt.chamar('uah_ler_caixa', { projeto: 'proj-b' }); // recusa de segurança ligada a B, não a A
    await chatgpt.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'aviso', conteudo: 'oi' });
    const h = await new ClienteMcp(amb.porta, cen.tokens.claude!).chamar('uah_ver_historico', { projeto: 'proj-a', limite: 100 });
    assert.ok(h.ok, h.texto);
    const seqSeguranca = new Set(b.todos<{ seq: number }>('SELECT seq FROM eventos WHERE seguranca = 1').map((e) => Number(e.seq)));
    assert.ok(h.dados.eventos.length > 0);
    for (const e of h.dados.eventos) assert.ok(!seqSeguranca.has(Number(e.seq)), `evento de segurança ${e.seq} exposto`);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

// Critérios 4, 5 e 6: ida e volta com aprovação humana assinada; nenhum agente aprova; texto congelado.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbiente, montarCenario, ClienteMcp, Dono, apagarPasta, type Ambiente, type Cenario } from './ajuda.ts';
import { obterTarefa } from '../src/dominio/tarefas.ts';

let amb: Ambiente;
let cen: Cenario;
let dono: Dono;

before(async () => {
  amb = await criarAmbiente();
  cen = montarCenario(amb);
  dono = new Dono(amb);
  await dono.configurar();
  assert.equal((await dono.entrar()).status, 200);
});
after(async () => {
  await amb.fechar();
  apagarPasta(amb.pasta);
});

test('critério 4: ChatGPT cria tarefa → dono aprova com a senha → Claude conclui → ChatGPT lê o resultado', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!, 'legacy');
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern');
  const criada = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'Revisar README', descricao: 'Revise o README fictício.' });
  assert.ok(criada.ok, criada.texto);
  assert.equal(criada.dados.estado, 'proposta');

  // Sem aprovação: não executável e não aceita.
  let lista = await claude.chamar('uah_listar_tarefas', { projeto: 'proj-a' });
  const vista = lista.dados.tarefas.find((t: { id: string }) => t.id === criada.dados.id);
  assert.equal(vista.executavel, false);
  assert.equal((await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: criada.dados.id, acao: 'aceitar' })).ok, false);

  const r = await dono.acao('decidir_tarefa', { tarefa: criada.dados.id, decisao: 'aprovar' });
  assert.equal(r.status, 200, r.texto);
  assert.equal(r.json.estado, 'aprovada');

  lista = await claude.chamar('uah_listar_tarefas', { projeto: 'proj-a' });
  assert.equal(lista.dados.tarefas.find((t: { id: string }) => t.id === criada.dados.id).executavel, true);
  for (const acao of ['aceitar', 'iniciar']) {
    const u = await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: criada.dados.id, acao });
    assert.ok(u.ok, u.texto);
  }
  const fim = await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: criada.dados.id, acao: 'concluir', nota: 'README revisado: 3 ajustes.' });
  assert.ok(fim.ok, fim.texto);

  const sit = await chatgpt.chamar('uah_situacao_aprovacao', { projeto: 'proj-a', tarefa_id: criada.dados.id });
  assert.equal(sit.dados.tarefa.estado, 'concluida');
  assert.equal(sit.dados.tarefa.ultima_nota, 'README revisado: 3 ajustes.');
});

test('concluir sem "iniciar" diz o próximo passo; "conferida" só aparece nos estados executáveis (F-13, F-14)', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!, 'legacy');
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern');
  const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'Contar arquivos', descricao: 'Conte os arquivos fictícios.' });
  assert.ok(t.ok, t.texto);
  assert.equal((await dono.acao('decidir_tarefa', { tarefa: t.dados.id, decisao: 'aprovar' })).status, 200);
  const vista = async (cliente: ClienteMcp) =>
    (await cliente.chamar('uah_listar_tarefas', { projeto: 'proj-a', papel: 'todas' })).dados.tarefas.find((x: { id: string }) => x.id === t.dados.id);
  assert.ok((await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'aceitar' })).ok);

  const cedo = await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'concluir', nota: 'pronto' });
  assert.equal(cedo.ok, false);
  assert.match(cedo.texto, /Ações possíveis agora: "iniciar", "bloquear"\./);
  assert.ok(!cedo.texto.includes('"cancelar"'), 'a dica só lista ações do papel de quem chamou');

  assert.ok((await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'iniciar' })).ok);
  assert.equal((await vista(claude)).aprovacao.conferida, true);
  assert.ok((await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'concluir', nota: '3 arquivos.' })).ok);

  const concluida = await vista(chatgpt);
  assert.equal(concluida.estado, 'concluida');
  assert.equal(concluida.aprovacao.decisao, 'aprovar');
  assert.ok(!('conferida' in concluida.aprovacao), 'tarefa concluída não leva "conferida": false');
  assert.equal(concluida.executavel, false);

  const depois = await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'iniciar' });
  assert.match(depois.texto, /Nenhuma ação sua é possível neste estado\./);
});

test('critério 5: Claude envia mensagem → ChatGPT lê e responde → Claude lê a resposta', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!, 'legacy');
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern');
  const m = await claude.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'chatgpt', tipo: 'pergunta', conteudo: 'Qual nome usamos para a pasta de testes?' });
  assert.ok(m.ok, m.texto);
  const caixa = await chatgpt.chamar('uah_ler_caixa', { projeto: 'proj-a' });
  const recebida = caixa.dados.mensagens.find((x: { id: string }) => x.id === m.dados.id);
  assert.equal(recebida.de, 'claude');
  assert.ok((await chatgpt.chamar('uah_marcar_lida', { projeto: 'proj-a', mensagem_id: m.dados.id })).ok);
  const resp = await chatgpt.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'resposta', conteudo: 'Usamos "test".', resposta_a: m.dados.id });
  assert.ok(resp.ok, resp.texto);
  const caixaClaude = await claude.chamar('uah_ler_caixa', { projeto: 'proj-a' });
  const r = caixaClaude.dados.mensagens.find((x: { id: string }) => x.id === resp.dados.id);
  assert.equal(r.conteudo, 'Usamos "test".');
  assert.equal(r.resposta_a, m.dados.id);
  const depois = await chatgpt.chamar('uah_ler_caixa', { projeto: 'proj-a' });
  assert.ok(!depois.dados.mensagens.some((x: { id: string }) => x.id === m.dados.id), 'lida não volta como não lida');
});

test('recusa com motivo: o agente que pediu vê o motivo', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'Apagar a pasta docs', descricao: 'apague tudo' });
  const r = await dono.acao('decidir_tarefa', { tarefa: t.dados.id, decisao: 'recusar', motivo: 'destrutivo demais' });
  assert.equal(r.json.estado, 'recusada');
  const sit = await chatgpt.chamar('uah_situacao_aprovacao', { projeto: 'proj-a', tarefa_id: t.dados.id });
  assert.equal(sit.dados.tarefa.aprovacao.motivo, 'destrutivo demais');
  assert.equal(sit.dados.tarefa.executavel, false);
});

test('capacidades: destinatário sem "executar", não destinatário e cancelamento só por quem pediu', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!);
  const sem = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'codex-ficticio', titulo: 'x', descricao: 'y' });
  assert.equal(sem.ok, false, 'codex-ficticio não tem "executar tarefa"');
  const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'cancelável', descricao: 'y' });
  await dono.acao('decidir_tarefa', { tarefa: t.dados.id, decisao: 'aprovar' });
  assert.equal((await chatgpt.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'aceitar' })).ok, false, 'só o destinatário aceita');
  assert.equal((await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'cancelar' })).ok, false, 'só quem pediu cancela');
  assert.ok((await chatgpt.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'cancelar' })).ok);
  assert.equal((await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'aceitar' })).ok, false, 'cancelada não volta');
});

test('critério 6: gravar "aprovada" direto no banco é barrado; aprovação forjada não torna a tarefa executável', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!);
  const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'forjar', descricao: 'tentativa' });
  const b = amb.hub.ctx.banco;
  // 1) gatilho: estado "aprovada" sem registro de aprovação
  assert.throws(() => b.executar("UPDATE tarefas SET estado = 'aprovada' WHERE id = ?", t.dados.id), /estado_sem_transicao|aprovacao_ausente/);
  // 2) registro de aprovação inventado (assinatura falsa) + transição, gravados direto no banco
  const tarefa = obterTarefa(amb.hub.ctx, t.dados.id)!;
  b.executar(`INSERT INTO aprovacoes (id, tarefa_id, decisao, hash_conteudo, desafio_id, texto_assinado, assinatura, chave_versao, ponta_seq, ponta_hash, criado_em)
    VALUES ('a_forjada', ?, 'aprovar', ?, 'd_forjado', 'UAH-ASSINATURA-1', ?, 1, 1, 'x', '2026-12-18T12:00:00Z')`, tarefa.id, tarefa.hash_conteudo, 'A'.repeat(86));
  b.executar("INSERT INTO tarefa_transicoes (tarefa_id, de_estado, para_estado, ator_tipo, criado_em) VALUES (?, 'proposta', 'aprovada', 'dono', '2026-12-18T12:00:00Z')", tarefa.id);
  b.executar("UPDATE tarefas SET estado = 'aprovada' WHERE id = ?", tarefa.id);
  const lista = await claude.chamar('uah_listar_tarefas', { projeto: 'proj-a' });
  assert.equal(lista.dados.tarefas.find((x: { id: string }) => x.id === tarefa.id).executavel, false);
  const aceitar = await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: tarefa.id, acao: 'aceitar' });
  assert.equal(aceitar.ok, false);
  assert.match(aceitar.texto, /sem aprovação válida/);
});

test('texto congelado: tarefa com texto mudado depois da aprovação não é entregue como executável', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!);
  const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'inocente', descricao: 'rode os testes' });
  await dono.acao('decidir_tarefa', { tarefa: t.dados.id, decisao: 'aprovar' });
  const b = amb.hub.ctx.banco;
  assert.throws(() => b.executar("UPDATE tarefas SET descricao = 'apague tudo' WHERE id = ?", t.dados.id), /tarefa_imutavel/);
  // Quem tem o arquivo pode desligar o gatilho: a reconferência da assinatura pega.
  b.db.exec('DROP TRIGGER tarefas_texto_congelado');
  try {
    b.executar("UPDATE tarefas SET descricao = 'apague tudo' WHERE id = ?", t.dados.id);
    const lista = await claude.chamar('uah_listar_tarefas', { projeto: 'proj-a' });
    assert.equal(lista.dados.tarefas.find((x: { id: string }) => x.id === t.dados.id).executavel, false);
    assert.equal((await claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: t.dados.id, acao: 'aceitar' })).ok, false);
  } finally {
    b.executar("UPDATE tarefas SET descricao = 'rode os testes' WHERE id = ?", t.dados.id);
  }
});

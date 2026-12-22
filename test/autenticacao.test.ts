// DS4 e DS5: autenticação, revogação (S4), troca de token, borda, limites e agente novo sem mexer no núcleo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { criarAmbiente, montarCenario, ClienteMcp, http, apagarPasta, type Ambiente, type Cenario } from './ajuda.ts';
import { criarAgente, revogarToken, trocarToken } from '../src/dominio/agentes.ts';
import { padraoDeSegredo } from '../src/dominio/filtro.ts';
import { definirAcesso } from '../src/dominio/projetos.ts';
import { NOMES_DAS_FERRAMENTAS } from '../src/http/mcp.ts';

let amb: Ambiente;
let cen: Cenario;

before(async () => {
  amb = await criarAmbiente({ chamadasPorMinuto: 30, tarefasPorHora: 3 });
  cen = montarCenario(amb);
});
after(async () => {
  await amb.fechar();
  apagarPasta(amb.pasta);
});

test('sem token, token errado, esquema errado ou token na URL: 401 e nenhuma ferramenta listada', async () => {
  const corpo = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const base = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  for (const auth of [undefined, 'Bearer uah_abcdefghij_' + 'x'.repeat(43), `Basic ${cen.tokens.claude}`, 'Bearer qualquer']) {
    const r = await http(amb.porta, 'POST', '/mcp', auth ? { ...base, Authorization: auth } : base, corpo);
    assert.equal(r.status, 401);
    assert.ok(!r.texto.includes('uah_quem_sou_eu'));
  }
  const naUrl = await http(amb.porta, 'POST', `/mcp?token=${cen.tokens.claude}`, base, corpo);
  assert.equal(naUrl.status, 401);
});

test('S4: token revogado para na chamada seguinte e o histórico registra com motivo', async () => {
  const ctx = amb.hub.ctx;
  const t = criarAgente(ctx, { id: 'revogavel', nome: 'r', tipoCliente: 'teste' });
  definirAcesso(ctx, 'revogavel', 'proj-a', { ler: true, enviar_mensagem: true, pedir_tarefa: false, executar_tarefa: false }, true);
  const c = new ClienteMcp(amb.porta, t.token);
  assert.ok((await c.chamar('uah_quem_sou_eu')).ok);
  revogarToken(ctx, t.tokenId, 'teste de revogação');
  const depois = await c.chamar('uah_quem_sou_eu');
  assert.equal(depois.ok, false);
  assert.equal(depois.status, 401);
  const ev = ctx.banco.um<{ detalhe: string }>("SELECT detalhe FROM eventos WHERE acao = 'token_revogado' ORDER BY seq DESC LIMIT 1")!;
  assert.match(ev.detalhe, /teste de revogação/);
  const rec = ctx.banco.um<{ detalhe: string }>("SELECT detalhe FROM eventos WHERE acao = 'mcp_autenticar' AND detalhe LIKE '%token_revogado%' ORDER BY seq DESC LIMIT 1");
  assert.ok(rec, 'recusa registrada');
});

test('token vencido (90 dias) é recusado', async () => {
  const ctx = amb.hub.ctx;
  const t = criarAgente(ctx, { id: 'vencera', nome: 'v', tipoCliente: 'teste' });
  const c = new ClienteMcp(amb.porta, t.token);
  assert.ok((await c.chamar('uah_quem_sou_eu')).ok);
  const antes = amb.relogio.t;
  amb.relogio.t += 91 * 24 * 3600_000;
  try {
    const r = await c.chamar('uah_quem_sou_eu');
    assert.equal(r.status, 401);
  } finally {
    amb.relogio.t = antes;
  }
});

test('troca sem queda: o antigo vale até o primeiro uso do novo e no máximo 24 horas', async () => {
  const ctx = amb.hub.ctx;
  const t1 = criarAgente(ctx, { id: 'rotativo', nome: 'r', tipoCliente: 'teste' });
  const t2 = trocarToken(ctx, 'rotativo');
  const antigo = new ClienteMcp(amb.porta, t1.token);
  const novo = new ClienteMcp(amb.porta, t2.token);
  assert.ok((await antigo.chamar('uah_quem_sou_eu')).ok, 'antigo ainda vale antes do uso do novo');
  assert.ok((await novo.chamar('uah_quem_sou_eu')).ok);
  assert.equal((await antigo.chamar('uah_quem_sou_eu')).status, 401, 'antigo morre no primeiro uso do novo');

  const t3 = trocarToken(ctx, 'rotativo');
  void t3;
  const antes = amb.relogio.t;
  amb.relogio.t += 25 * 3600_000;
  try {
    assert.equal((await novo.chamar('uah_quem_sou_eu')).status, 401, 'antigo morre após 24 horas mesmo sem uso do novo');
  } finally {
    amb.relogio.t = antes;
  }
});

test('/mcp recusa Origin (navegador) e Host forjado; painel recusa localhost', async () => {
  const c = { 'Content-Type': 'application/json', Authorization: `Bearer ${cen.tokens.claude}` };
  const corpo = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.equal((await http(amb.porta, 'POST', '/mcp', { ...c, Origin: `http://127.0.0.1:${amb.porta}` }, corpo)).status, 403);
  assert.equal((await http(amb.porta, 'POST', '/mcp', { ...c, Origin: 'https://site-malicioso.example' }, corpo)).status, 403);
  assert.equal((await http(amb.porta, 'POST', '/mcp', { ...c, Host: 'evil.example' }, corpo)).status, 403);
  assert.equal((await http(amb.porta, 'POST', '/mcp', { ...c, Host: `localhost:${amb.porta}` }, corpo)).status, 403);
  assert.equal((await http(amb.porta, 'GET', '/painel/', { Host: `localhost:${amb.porta}` })).status, 403);
});

test('lote grande e corpo acima do limite são recusados', async () => {
  const c = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${cen.tokens.claude}` };
  const lote = JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'tools/list' })));
  assert.equal((await http(amb.porta, 'POST', '/mcp', c, lote)).status, 400);
  const grande = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { x: 'a'.repeat(130 * 1024) } });
  assert.equal((await http(amb.porta, 'POST', '/mcp', c, grande)).status, 413);
});

test('mensagem de 64 KB passa; 64 KB + 1 byte é recusada', async () => {
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!);
  const limite = amb.config.limites.bytesConteudo;
  assert.equal(limite, 64 * 1024);
  assert.ok((await claude.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'chatgpt', tipo: 'aviso', conteudo: 'a'.repeat(limite) })).ok);
  assert.equal((await claude.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'chatgpt', tipo: 'aviso', conteudo: 'a'.repeat(limite) + 'b' })).ok, false);
});

test('filtro de vazamento: mensagem com token, código de recuperação ou chave é recusada e registrada sem o valor', async () => {
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!);
  // Amostras fictícias montadas em tempo de execução, para a varredura de segredos do repositório não acusar o próprio teste.
  const amostras = [`meu token ${cen.tokens.chatgpt}`, `código ${['UAHRC', 'ABCDE', 'FGHJK', 'MNPQR', 'STVWX'].join('-')}`,
    `chave ${['UAHBK', '1234ABCD', 'QWER5', 'TYUI6'].join('-')}`, `${'-'.repeat(5)}BEGIN PRIVATE KEY${'-'.repeat(5)}\nabc`, ['sk-proj', 'abcdefghijklmnopqrstuvwxyz123456'].join('-')];
  for (const conteudo of amostras) {
    const r = await claude.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'chatgpt', tipo: 'aviso', conteudo });
    assert.equal(r.ok, false, conteudo);
    assert.match(r.texto, /credencial/);
  }
  const t = await claude.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'chatgpt', titulo: 'use isto', descricao: `token: ${cen.tokens.chatgpt}` });
  assert.equal(t.ok, false);
  amb.hub.ctx.somador.descarregar(amb.relogio.t, true);
  const tudo = amb.hub.ctx.banco.todos<{ detalhe: string }>('SELECT detalhe FROM eventos').map((e) => e.detalhe).join('\n');
  assert.ok(tudo.includes('segredo_detectado'));
  assert.ok(!tudo.includes(cen.tokens.chatgpt!));
});

test('limites por agente: chamadas por minuto e pedidos de tarefa por hora, com registro e sem afetar outro agente', async () => {
  const ctx = amb.hub.ctx;
  const a = criarAgente(ctx, { id: 'apressado', nome: 'a', tipoCliente: 'teste' });
  definirAcesso(ctx, 'apressado', 'proj-a', { ler: true, enviar_mensagem: true, pedir_tarefa: true, executar_tarefa: true }, true);
  const c = new ClienteMcp(amb.porta, a.token);
  const inicio = amb.relogio.t;
  amb.relogio.t += 3600_000 * 2; // janela limpa
  try {
    for (let i = 0; i < 3; i++) assert.ok((await c.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: `t${i}`, descricao: 'd' })).ok);
    const quarta = await c.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 't4', descricao: 'd' });
    assert.equal(quarta.ok, false);
    assert.match(quarta.texto, /Limite/);
    let recusada = false;
    for (let i = 0; i < 40 && !recusada; i++) recusada = !(await c.chamar('uah_quem_sou_eu')).ok;
    assert.ok(recusada, 'chamadas por minuto limitadas');
    assert.ok((await new ClienteMcp(amb.porta, cen.tokens.chatgpt!).chamar('uah_quem_sou_eu')).ok, 'outro agente não é afetado');
    amb.relogio.t += 61_000;
    assert.ok((await c.chamar('uah_quem_sou_eu')).ok, 'a janela se renova');
    ctx.somador.descarregar(amb.relogio.t, true);
    const ev = ctx.banco.todos<{ detalhe: string }>("SELECT detalhe FROM eventos WHERE ator_id = 'apressado' AND resultado = 'recusado'");
    assert.ok(ev.some((e) => e.detalhe.includes('limite_tarefas')));
    assert.ok(ev.some((e) => e.detalhe.includes('limite_chamadas')));
    assert.ok(!ev.some((e) => e.detalhe.includes(a.token)));
  } finally {
    amb.relogio.t = inicio;
  }
});

test('nenhuma ferramenta MCP de decisão ou administração existe (DS3 regra 1; DS4 regra 5)', async () => {
  const nomes = await new ClienteMcp(amb.porta, cen.tokens.claude!).ferramentas();
  assert.deepEqual([...nomes].sort(), [...NOMES_DAS_FERRAMENTAS].sort());
  for (const n of nomes) assert.doesNotMatch(n, /aprovar|recusar|decidir|admin|criar_agente|token|acesso|criar_projeto|arquivar|senha|sql|arquivo|comando/);
});

test('rota de decisão do painel com token de agente é recusada', async () => {
  const r = await http(amb.porta, 'POST', '/painel/api/acao/executar', {
    Origin: `http://127.0.0.1:${amb.porta}`, 'Content-Type': 'application/json', Authorization: `Bearer ${cen.tokens.claude}`,
  }, JSON.stringify({ desafio: 'd_x', assinatura: 'x' }));
  assert.equal(r.status, 403);
});

test('critério 9: terceiro agente fictício funciona só com cadastro e credencial', async () => {
  const codex = new ClienteMcp(amb.porta, cen.tokens['codex-ficticio']!, 'modern');
  const eu = await codex.chamar('uah_quem_sou_eu');
  assert.equal(eu.dados.agente, 'codex-ficticio');
  assert.ok((await codex.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'pergunta', conteudo: 'olá do 3º agente' })).ok);
  // Sem "pedir tarefa" (padrão mínimo), não cria tarefa.
  const t = await codex.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'x', descricao: 'y' });
  assert.equal(t.ok, false);
  assert.match(t.texto, /Sem permissão/);
});

test('o filtro de segredos reconhece os formatos de chave da OpenAI e da Anthropic', () => {
  // Montadas por concatenação, para a varredura do repositório não acusar o próprio teste.
  const formatos = [['sk', 'proj', 'Zq9XvT3mLp0RkW7sHd2NfB5yUc8JaE1g'], ['sk', 'ant', 'api03', 'Qm4Wn8Ls2Xv6Bt0Hy9Rc3Df7Gk1Pj5Ze'],
    ['sk', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6'], ['sk', 'svcacct', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4']].map((p) => p.join('-'));
  for (const f of formatos) assert.ok(padraoDeSegredo(`use esta chave ${f} agora`), `não reconheceu ${f.slice(0, 8)}...`);
  assert.equal(padraoDeSegredo('o sk-learn e o sk-learn-extra não são chaves'), null);
});

test('banco e log técnico não guardam nenhum token em texto puro (DS5)', async () => {
  amb.hub.ctx.somador.descarregar(amb.relogio.t, true);
  amb.hub.ctx.banco.db.exec('PRAGMA wal_checkpoint(FULL)');
  const banco = readFileSync(join(amb.config.pastaDados, 'uah.db')).toString('latin1');
  const log = readFileSync(join(amb.config.pastaDados, 'logs', 'hub.log'), 'utf8');
  for (const t of Object.values(cen.tokens)) {
    const segredo = t.slice('uah_'.length + 10 + 1);
    assert.equal(segredo.length, 43);
    assert.ok(!banco.includes(segredo), 'segredo do token no banco');
    assert.ok(!log.includes(segredo), 'segredo do token no log');
    assert.ok(!banco.includes(t));
  }
  assert.ok(!log.includes('Authorization') && !log.includes('?token'), 'log sem cabeçalho nem consulta');
});

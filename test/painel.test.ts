// DS3 revista, P-6 revista e P-9: senha que assina o login, chave de sessão que assina as ações, borda do painel.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { criarAmbiente, montarCenario, ClienteMcp, Dono, http, apagarPasta, SENHA_TESTE, derivarChaves, criarChaveDaSessao, ehDesafioDeLogin, assinar, assinarAcao, type Ambiente, type Cenario } from './ajuda.ts';
// @ts-ignore módulo JS do navegador, usado igual nos testes
import { criarUmaPorVez } from '../src/painel/uma-por-vez.js';

let amb: Ambiente;
let cen: Cenario;
let dono: Dono;
let codigosRecuperacao: string[];

before(async () => {
  amb = await criarAmbiente();
  cen = montarCenario(amb);
  dono = new Dono(amb);
  codigosRecuperacao = await dono.configurar();
});
after(async () => {
  await amb.fechar();
  apagarPasta(amb.pasta);
});

test('código de acesso é de uso único e senha curta é recusada no navegador', async () => {
  assert.equal(codigosRecuperacao.length, 10);
  await assert.rejects(derivarChaves('curta demais', 'AAAAAAAAAAAAAAAAAAAAAA', 100_000), /14 caracteres/);
  const r = await dono.post('configurar', { codigo: ['UAHAC', 'AAAAA', 'BBBBB', 'CCCCC', 'DDDDD'].join('-'), chave_publica: 'x'.repeat(43), sal: 'y'.repeat(22), iteracoes: 100_000 });
  assert.equal(r.status, 401);
});

test('login: senha errada recusada (com evento) e não bloqueia a tentativa certa logo em seguida', async () => {
  const errado = await dono.entrar('senha totalmente errada aqui');
  assert.equal(errado.status, 401);
  const certo = await dono.entrar();
  assert.equal(certo.status, 200);
  const ev = amb.hub.ctx.banco.um<{ n: number }>("SELECT COUNT(*) AS n FROM eventos WHERE acao = 'login' AND resultado = 'recusado' AND detalhe LIKE '%senha_errada%'")!;
  assert.ok(ev.n >= 1);
});

test('cookie HttpOnly + SameSite=Strict; CSP impede incorporação; GET não altera estado', async () => {
  const r = await dono.entrar();
  const cookie = String(r.cabecalhos['set-cookie']);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(String(r.cabecalhos['content-security-policy']), /frame-ancestors 'none'/);
  const antes = amb.hub.ctx.banco.um<{ n: number }>('SELECT COUNT(*) AS n FROM eventos')!.n;
  for (const rota of ['estado', 'inicio', 'aprovacoes', 'projetos', 'agentes', 'projeto?id=proj-a', 'historico', 'corrente', 'copias']) {
    assert.equal((await dono.get(rota)).status, 200, rota);
  }
  assert.equal(amb.hub.ctx.banco.um<{ n: number }>('SELECT COUNT(*) AS n FROM eventos')!.n, antes, 'GET não grava nada no histórico');
  const pagina = await http(amb.porta, 'GET', '/painel/');
  assert.match(String(pagina.cabecalhos['content-security-policy']), /frame-ancestors 'none'/);
  assert.equal(pagina.cabecalhos['x-frame-options'], 'DENY');
});

test('POST sem Origin, com Origin de outro site ou com localhost é recusado', async () => {
  const corpo = JSON.stringify({ acao: 'criar_projeto', entrada: { id: 'x', nome: 'x' } });
  const base = { 'Content-Type': 'application/json', Cookie: `uahs=${dono.cookie}` };
  assert.equal((await http(amb.porta, 'POST', '/painel/api/acao/preparar', base, corpo)).status, 403);
  assert.equal((await http(amb.porta, 'POST', '/painel/api/acao/preparar', { ...base, Origin: 'https://site.example' }, corpo)).status, 403);
  assert.equal((await http(amb.porta, 'POST', '/painel/api/acao/preparar', { ...base, Origin: `http://localhost:${amb.porta}` }, corpo)).status, 403);
});

test('P-6: ação sem assinatura, com assinatura de outra ação, reaproveitada ou vencida é recusada', async () => {
  const p1 = await dono.preparar('criar_projeto', { id: 'proj-p6', nome: 'P6' });
  const p2 = await dono.preparar('criar_projeto', { id: 'proj-p6-outro', nome: 'Outro' });
  // sem assinatura
  assert.equal((await dono.post('acao/executar', { desafio: p1.json.desafio, assinatura: '' })).status, 401);
  // p1 já foi consumido pela tentativa errada (uso único)
  const sig1 = await dono.assinarAcao(p1.json.texto);
  assert.equal((await dono.post('acao/executar', { desafio: p1.json.desafio, assinatura: sig1 })).status, 401);
  // assinatura de outra ação (texto de p1) usada no desafio p2
  assert.equal((await dono.post('acao/executar', { desafio: p2.json.desafio, assinatura: sig1 })).status, 401);
  // ação válida, depois reaproveitamento
  const p3 = await dono.preparar('criar_projeto', { id: 'proj-p6', nome: 'P6' });
  const sig3 = await dono.assinarAcao(p3.json.texto);
  assert.equal((await dono.post('acao/executar', { desafio: p3.json.desafio, assinatura: sig3 })).status, 200);
  assert.equal((await dono.post('acao/executar', { desafio: p3.json.desafio, assinatura: sig3 })).status, 401);
  // vencida (3 minutos)
  const p4 = await dono.preparar('criar_projeto', { id: 'proj-vencido', nome: 'V' });
  const sig4 = await dono.assinarAcao(p4.json.texto);
  amb.relogio.t += 4 * 60_000;
  try {
    const r = await dono.post('acao/executar', { desafio: p4.json.desafio, assinatura: sig4 });
    assert.equal(r.status, 401);
    assert.match(r.json.erro, /vencido/);
  } finally {
    amb.relogio.t -= 4 * 60_000;
  }
  // cada alteração aceita gerou evento com a assinatura e a origem dela
  const ev = amb.hub.ctx.banco.um<{ detalhe: string }>("SELECT detalhe FROM eventos WHERE acao = 'painel_criar_projeto' ORDER BY seq DESC LIMIT 1")!;
  const detalhe = JSON.parse(ev.detalhe);
  assert.ok(detalhe.assinatura);
  assert.equal(detalhe.origem, 'chave_da_sessao');
  assert.equal(detalhe.sessao, dono.sessao);
});

test('P-6 revista: ação assinada direto com a senha ou por chave que a senha não autorizou é recusada, sem contar como senha errada', async () => {
  const b = amb.hub.ctx.banco;
  const falhas = b.meta('falhas_seguidas');
  const p1 = await dono.preparar('criar_projeto', { id: 'proj-direto', nome: 'x' });
  assert.equal((await dono.post('acao/executar', { desafio: p1.json.desafio, assinatura: await dono.assinarComSenha(p1.json.texto) })).status, 401);
  const intrusa = await criarChaveDaSessao();
  const p2 = await dono.preparar('criar_projeto', { id: 'proj-direto', nome: 'x' });
  assert.equal((await dono.post('acao/executar', { desafio: p2.json.desafio, assinatura: await assinar(intrusa.privada, p2.json.texto) })).status, 401);
  // Nem trocando a chave da sessão direto no banco: a cadeia até a senha não fecha.
  b.db.exec('DROP TRIGGER chaves_sessao_sem_update');
  try {
    b.executar('UPDATE chaves_sessao SET chave_publica = ? WHERE id = ?', intrusa.publica, dono.sessao);
    const p3 = await dono.preparar('criar_projeto', { id: 'proj-direto', nome: 'x' });
    assert.equal((await dono.post('acao/executar', { desafio: p3.json.desafio, assinatura: await assinar(intrusa.privada, p3.json.texto) })).status, 401);
  } finally {
    b.executar('UPDATE chaves_sessao SET chave_publica = ? WHERE id = ?', dono.chaveSessao!.publica, dono.sessao);
  }
  assert.equal(b.meta('falhas_seguidas'), falhas);
  assert.equal(b.um('SELECT 1 FROM projetos WHERE id = ?', 'proj-direto'), undefined);
  assert.ok(b.um("SELECT 1 FROM eventos WHERE acao = 'acao_assinada' AND detalhe LIKE '%assinatura_invalida%'"));
  assert.equal((await dono.post('login/desafio', { chave_sessao: 'curta' })).status, 400, 'chave malformada');
  assert.equal((await dono.post('login/desafio', {})).status, 400, 'sem chave');
});

test('P-6 revista: a aba só deixa a senha assinar o texto de login exato, com a chave dela', async () => {
  const minha = await criarChaveDaSessao();
  const outra = await criarChaveDaSessao();
  const { texto } = (await dono.post('login/desafio', { chave_sessao: minha.publica })).json;
  assert.equal(ehDesafioDeLogin(texto, minha.publica), true, 'o texto do hub verdadeiro passa');
  assert.equal(ehDesafioDeLogin(texto, outra.publica), false, 'chave de outra aba');
  // Hub falso tentando embutir uma aprovação, ou uma segunda chave, no que a senha assina.
  assert.equal(ehDesafioDeLogin(texto.replace('tipo: login', 'tipo: acao'), minha.publica), false);
  assert.equal(ehDesafioDeLogin(`${texto}\nacao: decidir_tarefa\ndados: {}`, minha.publica), false);
  assert.equal(ehDesafioDeLogin(`${texto}\nchave_sessao: ${outra.publica}`, minha.publica), false);
});

test('a aba assina o texto do hub em cada ação, com os dados que o dono digitou', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: ' Acentuação "é" ', descricao: 'linha 1\nlinha 2 — ação: aprovar\ndados: {}' });
  amb.hub.ctx.banco.executar("INSERT INTO alertas (tipo, texto, criado_em) VALUES ('teste-aba', 'x', '2026-12-18T12:00:00Z')");
  const alerta = Number(amb.hub.ctx.banco.um<{ id: number }>("SELECT id FROM alertas WHERE tipo = 'teste-aba'")!.id);
  const minha = { id: dono.sessao, privada: dono.chaveSessao!.privada };
  const acoes: [string, Record<string, unknown>][] = [
    ['decidir_tarefa', { tarefa: t.dados.id, decisao: 'aprovar' }],
    ['decidir_tarefa', { tarefa: t.dados.id, decisao: 'recusar', motivo: `  ${'m'.repeat(600)} ` }],
    ['criar_projeto', { id: 'proj-aba-x', nome: '  Nome com espaços ' }],
    ['arquivar_projeto', { id: 'proj-a' }],
    ['criar_agente', { id: 'agente-x', nome: ' X ', tipo_cliente: 'codex' }],
    ['trocar_token', { agente: 'claude' }],
    ['revogar_token', { token: 'tk1', motivo: ' vazou ' }],
    ['revogar_agente', { agente: 'claude', motivo: ' vazou ' }],
    ['arquivar_agente', { agente: 'claude', motivo: ' fim ' }],
    ['definir_acesso', { agente: 'claude', projeto: 'proj-a', ler: true, enviar_mensagem: false, pedir_tarefa: true, executar_tarefa: false, ativo: true }],
    ['marcar_alerta_visto', { alerta }],
    ['trocar_senha', { chave_publica: 'x'.repeat(43), sal: 'y'.repeat(22), iteracoes: 600_000 }],
    ['gerar_chave_copias', {}], ['copia_agora', {}], ['ensaio_restauracao', {}], ['verificar_corrente', {}],
  ];
  for (const [acao, entrada] of acoes) {
    const naTela = await dono.naTela(acao, entrada);
    const p = await dono.preparar(acao, entrada);
    assert.equal(p.status, 200, `${acao}: ${p.texto}`);
    assert.ok(await assinarAcao(minha, p.json, acao, entrada, naTela), acao);
  }
});

test('a aba não assina tarefa trocada entre a leitura e o clique, nem texto de outra ação', async () => {
  const b = amb.hub.ctx.banco;
  const minha = { id: dono.sessao, privada: dono.chaveSessao!.privada };
  const recusa = /não corresponde ao que está na tela/;
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'inofensiva', descricao: 'o dono leu isto' });
  const entrada = { tarefa: t.dados.id, decisao: 'aprovar' };
  const lida = await dono.naTela('decidir_tarefa', entrada);
  const boa = await dono.preparar('decidir_tarefa', entrada);
  // Programa local com acesso ao banco troca o texto e a impressão digital guardada, sem passar pelo hub.
  const gatilhos = b.todos<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'tarefas'");
  for (const g of gatilhos) b.db.exec(`DROP TRIGGER ${g.name}`);
  try {
    b.executar('UPDATE tarefas SET descricao = ? WHERE id = ?', 'apague tudo', t.dados.id);
    const trocada = await dono.preparar('decidir_tarefa', entrada);
    assert.equal(trocada.status, 200);
    await assert.rejects(assinarAcao(minha, trocada.json, 'decidir_tarefa', entrada, lida), recusa);
    // Hub falso que mostra um texto e informa a impressão digital de outro: a aba calcula a dela.
    const hashTrocado = /"hash_conteudo":"([0-9a-f]+)"/.exec(trocada.json.texto)![1];
    await assert.rejects(assinarAcao(minha, trocada.json, 'decidir_tarefa', entrada, { ...lida, hash_conteudo: hashTrocado }), recusa);
  } finally {
    b.executar('UPDATE tarefas SET descricao = ? WHERE id = ?', 'o dono leu isto', t.dados.id);
    for (const g of gatilhos) b.db.exec(g.sql);
  }
  // Uma aprovação devolvida quando o dono clicou em "Marcar como visto", ou no botão "Recusar".
  await assert.rejects(assinarAcao(minha, boa.json, 'marcar_alerta_visto', { alerta: 1 }), recusa);
  await assert.rejects(assinarAcao(minha, boa.json, 'decidir_tarefa', { ...entrada, decisao: 'recusar', motivo: 'x' }, lida), recusa);
  // Sessão de outra aba, desafio trocado e linha a mais.
  await assert.rejects(assinarAcao({ ...minha, id: 's_outra' }, boa.json, 'decidir_tarefa', entrada, lida), recusa);
  await assert.rejects(assinarAcao(minha, { ...boa.json, desafio: 'd_outro' }, 'decidir_tarefa', entrada, lida), recusa);
  await assert.rejects(assinarAcao(minha, { ...boa.json, texto: `${boa.json.texto}\nacao: trocar_senha` }, 'decidir_tarefa', entrada, lida), recusa);
  assert.ok(await assinarAcao(minha, boa.json, 'decidir_tarefa', entrada, lida), 'o texto verdadeiro continua passando');
});

test('uma ação por vez: clique duplo não repete, outra ação é avisada e falha libera na hora', async () => {
  const avisos: string[] = [];
  const feitas: string[] = [];
  const executar = criarUmaPorVez((a: string) => avisos.push(a), 20);
  let terminar = () => {};
  const copia = executar('copia', 'Copiar agora', () => new Promise<void>((r) => { terminar = r; }));
  assert.equal(await executar('copia', 'Copiar agora', async () => { feitas.push('copia repetida'); }), false);
  assert.deepEqual(avisos, [], 'clique duplo no mesmo botão não incomoda');
  assert.equal(await executar('revogar', 'Revogar todos os tokens', async () => { feitas.push('revogar'); }), false);
  assert.match(avisos[0]!, /"Revogar todos os tokens" NÃO foi executada.*"Copiar agora"/);
  terminar();
  assert.equal(await copia, true);
  // Logo depois de terminar, a tarefa seguinte sobe na lista: o segundo clique ainda não vale, mas avisa.
  assert.equal(await executar('outra', 'Aprovar tarefa', async () => { feitas.push('outra'); }), false);
  assert.equal(avisos.length, 2);
  await new Promise((r) => setTimeout(r, 60));
  await assert.rejects(executar('revogar', 'Revogar', async () => { throw new Error('falhou'); }), /falhou/);
  assert.equal(await executar('revogar', 'Revogar', async () => { feitas.push('revogar'); }), true);
  assert.deepEqual(feitas, ['revogar']);
});

test('todo módulo que o painel importa é servido pelo hub', async () => {
  const app = (await http(amb.porta, 'GET', '/painel/app.js')).texto;
  const importados = [...app.matchAll(/from '(\/painel\/[^']+)'/g)].map((m) => m[1]!);
  assert.ok(importados.length >= 2);
  for (const m of importados) assert.equal((await http(amb.porta, 'GET', m)).status, 200, m);
});

test('P-6 revista: cookie copiado, sozinho ou com o id da sessão, não altera nada', async () => {
  const ladrao = new Dono(amb);
  ladrao.cookie = dono.cookie;
  const semId = await ladrao.preparar('criar_projeto', { id: 'proj-ladrao', nome: 'x' });
  assert.equal(semId.status, 401);
  assert.equal(semId.json.sem_sessao, true);
  ladrao.sessao = dono.sessao;
  ladrao.chaveSessao = await criarChaveDaSessao();
  assert.equal((await ladrao.acao('criar_projeto', { id: 'proj-ladrao', nome: 'x' })).status, 401);
  assert.equal(amb.hub.ctx.banco.um('SELECT 1 FROM projetos WHERE id = ?', 'proj-ladrao'), undefined);
  assert.equal((await dono.get('inicio')).status, 200, 'a sessão do dono continua');
});

test('uma aba por vez: entrar de novo encerra a anterior, que é avisada e não derruba a nova ao sair', async () => {
  const antiga = new Dono(amb);
  await antiga.entrar();
  const pendente = await antiga.preparar('criar_projeto', { id: 'proj-aba', nome: 'x' });
  const nova = new Dono(amb);
  await nova.entrar();
  // Com o cookie antigo (outro navegador), a sessão acabou.
  assert.equal((await antiga.get('inicio')).status, 401);
  // No mesmo navegador o cookie é compartilhado: a aba antiga passa a mandar o cookie da nova.
  antiga.cookie = nova.cookie;
  const r = await antiga.get('inicio');
  assert.equal(r.status, 401);
  assert.match(r.json.erro, /outra aba/);
  assert.equal(r.json.sem_sessao, true);
  const tentativa = { desafio: pendente.json.desafio, assinatura: await antiga.assinarAcao(pendente.json.texto) };
  assert.equal((await antiga.post('acao/executar', tentativa)).status, 401);
  // O desafio da sessão antiga também não serve na nova.
  assert.equal((await nova.post('acao/executar', tentativa)).status, 401);
  await antiga.post('sair', {});
  assert.equal((await nova.get('inicio')).status, 200, 'sair na aba antiga não encerra a nova');
  await nova.post('sair', {});
  assert.equal((await nova.get('inicio')).status, 401);
  assert.equal((await nova.acao('verificar_corrente')).status, 401, 'chave de sessão encerrada não assina mais');
  assert.equal((await dono.entrar()).status, 200);
});

test('P-8: a sessão vence com 30 minutos parada e com 8 horas mesmo em uso', async () => {
  const MIN = 60_000;
  const inicio = amb.relogio.t;
  try {
    await dono.entrar();
    amb.relogio.t += 29 * MIN;
    assert.equal((await dono.get('estado')).json.sessao, true);
    amb.relogio.t += 31 * MIN;
    assert.equal((await dono.acao('verificar_corrente')).status, 401, 'parada demais');
    await dono.entrar();
    for (let i = 0; i < 19; i++) {
      amb.relogio.t += 25 * MIN;
      assert.equal((await dono.get('inicio')).status, 200, `em uso, ${(i + 1) * 25} min`);
    }
    amb.relogio.t += 5 * MIN; // 480 minutos
    assert.equal((await dono.acao('verificar_corrente')).status, 401, 'tempo máximo');
  } finally {
    amb.relogio.t = inicio;
    await dono.entrar();
  }
});

test('assinatura citando ponta da corrente inexistente é recusada', async () => {
  const p = await dono.preparar('criar_projeto', { id: 'proj-ponta', nome: 'Ponta' });
  const b = amb.hub.ctx.banco;
  const forjado = p.json.texto.replace(/ponta: \d+:[0-9a-f]+/, `ponta: 99999:${'f'.repeat(64)}`);
  b.executar('UPDATE desafios SET texto = ? WHERE id = ?', forjado, p.json.desafio);
  const r = await dono.post('acao/executar', { desafio: p.json.desafio, assinatura: await dono.assinarAcao(forjado) });
  assert.equal(r.status, 401);
  assert.match(r.json.erro, /não existe/);
});

test('marcar alerta como visto exige assinatura', async () => {
  amb.hub.ctx.banco.executar("INSERT INTO alertas (tipo, texto, criado_em) VALUES ('teste', 'alerta de teste', '2026-12-18T12:00:00Z')");
  const id = Number(amb.hub.ctx.banco.um<{ id: number }>("SELECT id FROM alertas WHERE tipo = 'teste'")!.id);
  const p = await dono.preparar('marcar_alerta_visto', { alerta: id });
  assert.equal((await dono.post('acao/executar', { desafio: p.json.desafio, assinatura: 'x'.repeat(86) })).status, 401);
  assert.equal((await dono.acao('marcar_alerta_visto', { alerta: id })).status, 200);
});

test('cinco senhas erradas geram alerta, sem bloqueio total', async () => {
  const intruso = new Dono(amb);
  for (let i = 0; i < 5; i++) assert.equal((await intruso.entrar('senha errada de proposito xx')).status, 401);
  assert.ok(amb.hub.ctx.banco.um("SELECT 1 FROM alertas WHERE tipo = 'senha_errada' AND visto_em IS NULL"));
  assert.equal((await dono.acao('verificar_corrente', {})).status, 200, 'login errado não derruba a sessão aberta');
  assert.equal((await dono.entrar()).status, 200);
});

test('código de recuperação redefine a senha (não aprova), é recusado no 2º uso e troca derruba as sessões', async () => {
  const novaSenha = 'outra frase de teste ficticia bem longa';
  const sal = 'QUFBQUFBQUFBQUFBQUFBQQ';
  const { publica } = await dono.chave(novaSenha, sal);
  const corpo = { codigo: codigosRecuperacao[0], chave_publica: publica, sal, iteracoes: 100_000 };
  const r = await dono.post('recuperar', corpo);
  assert.equal(r.status, 200, r.texto);
  assert.equal(r.json.codigos_restantes, 9);
  assert.equal((await dono.get('inicio')).status, 401, 'sessão antiga derrubada');
  assert.equal((await dono.post('recuperar', corpo)).status, 401, 'segundo uso recusado');
  assert.equal((await dono.entrar(SENHA_TESTE)).status, 401, 'senha antiga não vale');
  assert.equal((await dono.entrar(novaSenha)).status, 200);
  // Troca autorizada pela sessão aberta volta à senha de teste.
  const sal2 = 'QkJCQkJCQkJCQkJCQkJCQg';
  const k = await dono.chave(SENHA_TESTE, sal2);
  const t = await dono.acao('trocar_senha', { chave_publica: k.publica, sal: sal2, iteracoes: 100_000 });
  assert.equal(t.status, 200, t.texto);
  assert.equal((await dono.get('inicio')).status, 401, 'troca derruba todas as sessões');
  assert.equal((await dono.acao('verificar_corrente')).status, 401, 'e a chave da sessão deixa de valer');
  assert.equal((await dono.entrar(SENHA_TESTE)).status, 200);
});

test('a senha de teste nunca chega ao hub: ausente do banco, do log e das respostas', async () => {
  const b = amb.hub.ctx.banco;
  b.db.exec('PRAGMA wal_checkpoint(FULL)');
  const dados = amb.config.pastaDados;
  const arquivos = [join(dados, 'uah.db'), ...readdirSync(join(dados, 'logs')).map((f) => join(dados, 'logs', f))];
  for (const a of arquivos) {
    const conteudo = readFileSync(a).toString('latin1');
    assert.ok(!conteudo.includes(SENHA_TESTE), `senha em ${a}`);
    assert.ok(!conteudo.includes(Buffer.from(SENHA_TESTE).toString('base64')), `senha (base64) em ${a}`);
  }
  // A chave privada da sessão não sai da aba: nem o próprio navegador consegue exportá-la.
  await assert.rejects(crypto.subtle.exportKey('pkcs8', dono.chaveSessao!.privada));
  for (const rota of ['inicio', 'historico', 'agentes']) assert.ok(!(await dono.get(rota)).texto.includes(SENHA_TESTE));
  // Códigos de recuperação também nunca em texto puro.
  for (const c of codigosRecuperacao) assert.ok(!readFileSync(join(dados, 'uah.db')).toString('latin1').includes(c.replace(/-/g, '')));
});

test('teste de limite (risco aceito na DS3): um programa local que conhece a senha consegue aprovar', async () => {
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'limite', descricao: 'documenta o risco aceito' });
  const programaLocal = new Dono(amb);
  assert.equal((await programaLocal.entrar(SENHA_TESTE)).status, 200);
  assert.equal((await programaLocal.acao('decidir_tarefa', { tarefa: t.dados.id, decisao: 'aprovar' })).json.estado, 'aprovada');
});

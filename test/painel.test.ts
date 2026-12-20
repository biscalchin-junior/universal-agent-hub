// DS3 revista, P-6 e P-9: senha que assina, desafios de uso único, sessão, borda do painel.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { criarAmbiente, montarCenario, ClienteMcp, Dono, http, apagarPasta, SENHA_TESTE, derivarChaves, type Ambiente, type Cenario } from './ajuda.ts';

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
  const d = await dono.post('login/desafio', {});
  const assinatura = await dono.assinarTexto(d.json.texto, d.json.sal);
  const r = await dono.post('login', { desafio: d.json.desafio, assinatura });
  const cookie = String(r.cabecalhos['set-cookie']);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(String(r.cabecalhos['content-security-policy']), /frame-ancestors 'none'/);
  dono.cookie = /uahs=([^;]*)/.exec(cookie)![1]!;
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
  const sig1 = await dono.assinarTexto(p1.json.texto, p1.json.sal);
  assert.equal((await dono.post('acao/executar', { desafio: p1.json.desafio, assinatura: sig1 })).status, 401);
  // assinatura de outra ação (texto de p1) usada no desafio p2
  assert.equal((await dono.post('acao/executar', { desafio: p2.json.desafio, assinatura: sig1 })).status, 401);
  // ação válida, depois reaproveitamento
  const p3 = await dono.preparar('criar_projeto', { id: 'proj-p6', nome: 'P6' });
  const sig3 = await dono.assinarTexto(p3.json.texto, p3.json.sal);
  assert.equal((await dono.post('acao/executar', { desafio: p3.json.desafio, assinatura: sig3 })).status, 200);
  assert.equal((await dono.post('acao/executar', { desafio: p3.json.desafio, assinatura: sig3 })).status, 401);
  // vencida (3 minutos)
  const p4 = await dono.preparar('criar_projeto', { id: 'proj-vencido', nome: 'V' });
  const sig4 = await dono.assinarTexto(p4.json.texto, p4.json.sal);
  amb.relogio.t += 4 * 60_000;
  try {
    const r = await dono.post('acao/executar', { desafio: p4.json.desafio, assinatura: sig4 });
    assert.equal(r.status, 401);
    assert.match(r.json.erro, /vencido/);
  } finally {
    amb.relogio.t -= 4 * 60_000;
  }
  // cada alteração aceita gerou evento com a assinatura
  const ev = amb.hub.ctx.banco.um<{ detalhe: string }>("SELECT detalhe FROM eventos WHERE acao = 'painel_criar_projeto' ORDER BY seq DESC LIMIT 1")!;
  assert.ok(JSON.parse(ev.detalhe).assinatura);
});

test('assinatura citando ponta da corrente inexistente é recusada', async () => {
  const p = await dono.preparar('criar_projeto', { id: 'proj-ponta', nome: 'Ponta' });
  const b = amb.hub.ctx.banco;
  const forjado = p.json.texto.replace(/ponta: \d+:[0-9a-f]+/, `ponta: 99999:${'f'.repeat(64)}`);
  b.executar('UPDATE desafios SET texto = ? WHERE id = ?', forjado, p.json.desafio);
  const r = await dono.post('acao/executar', { desafio: p.json.desafio, assinatura: await dono.assinarTexto(forjado, p.json.sal) });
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
  for (let i = 0; i < 5; i++) assert.equal((await dono.acao('verificar_corrente', {}, 'senha errada de proposito xx')).status, 401);
  assert.ok(amb.hub.ctx.banco.um("SELECT 1 FROM alertas WHERE tipo = 'senha_errada' AND visto_em IS NULL"));
  assert.equal((await dono.acao('verificar_corrente', {})).status, 200);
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
  // Troca assinada com a senha atual volta à senha de teste.
  const sal2 = 'QkJCQkJCQkJCQkJCQkJCQg';
  const k = await dono.chave(SENHA_TESTE, sal2);
  const t = await dono.acao('trocar_senha', { chave_publica: k.publica, sal: sal2, iteracoes: 100_000 }, novaSenha);
  assert.equal(t.status, 200, t.texto);
  assert.equal((await dono.get('inicio')).status, 401, 'troca derruba todas as sessões');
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

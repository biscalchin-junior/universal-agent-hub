// Conexão de pastas pelo painel (F-24): acesso só depois dos arquivos, só com a assinatura do dono; outras conexões do .mcp.json
// intactas; repetir é seguro. Pastas e dados FICTÍCIOS.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { apagarPasta, criarAmbiente, Dono, http, montarCenario, type Ambiente } from './ajuda.ts';
import { atenderConexoes, conectarPasta, listarParaOPainel } from '../src/conexao-de-pastas.ts';
import { criarAgente } from '../src/dominio/agentes.ts';
import { PRAZO_DA_CONEXAO_MS, SILENCIO_DO_VIGIA_MS } from '../src/dominio/conexoes.ts';
import { acessoDe, arquivarProjeto, obterProjeto } from '../src/dominio/projetos.ts';
import { ARGUMENTOS_DE_LIGAR, registroDoAtalho, remocaoDoAtalho } from '../src/atalho-do-vigia.ts';
import { agentesDaConexao, AVISOS_DA_CONEXAO as TEXTOS_DOS_AVISOS, MOTIVOS_DA_CONEXAO, sugerirProjeto } from '../src/painel/pastas.js';
import { RE_SLUG } from '../src/dominio/filtro.ts';
import { AVISOS_DA_CONEXAO, FALHAS_DA_CONEXAO } from '../src/dominio/conexoes.ts';

const TODAS = { ler: true, enviar_mensagem: true, pedir_tarefa: true, executar_tarefa: true };
const UAH = { type: 'http', url: 'http://127.0.0.1:3070/mcp', headers: { Authorization: 'Bearer ${UAH_TOKEN_CLAUDE}' } };
const OUTRA = { command: 'programa-ficticio', args: ['--x'], env: { CHAVE: 'valor-ficticio' } };

function comRaiz(pastas: string[], fn: (raiz: string, op: { raiz: string; porta: number; variavel: string }) => void): void {
  const raiz = mkdtempSync(join(tmpdir(), 'uah-conexao-'));
  try {
    for (const p of pastas) mkdirSync(join(raiz, p));
    fn(raiz, { raiz, porta: 3070, variavel: 'UAH_TOKEN_CLAUDE' });
  } finally {
    apagarPasta(raiz);
  }
}
const ler = (...partes: string[]) => readFileSync(join(...partes), 'utf8');
const git = (pasta: string, ...args: string[]) =>
  execFileSync('git', ['-C', pasta, '-c', 'user.name=teste', '-c', 'user.email=teste@example.com', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8', stdio: 'pipe' });

test('pasta nova: cria os dois arquivos, e repetir não muda nada', () => comRaiz(['app'], (raiz, op) => {
  assert.deepEqual(conectarPasta(op, 'app', 'meu-app'), { ok: true, avisos: ['sem_git'] });
  assert.deepEqual(JSON.parse(ler(raiz, 'app', '.mcp.json')), { mcpServers: { uah: UAH } });
  assert.deepEqual(JSON.parse(ler(raiz, 'app', 'uah-projeto.json')), { projeto: 'meu-app' });
  const antes = ler(raiz, 'app', '.mcp.json');
  assert.deepEqual(conectarPasta(op, 'app', 'meu-app'), { ok: true, avisos: ['sem_git'] });
  assert.equal(ler(raiz, 'app', '.mcp.json'), antes);
  assert.deepEqual(readdirSync(join(raiz, 'app')).sort(), ['.mcp.json', 'uah-projeto.json']);
}));

test('.mcp.json com outra conexão: guarda cópia idêntica e acrescenta só o uah', () => comRaiz(['app'], (raiz, op) => {
  const original = `\uFEFF${JSON.stringify({ outro: 1, mcpServers: { firebase: OUTRA } }, null, 4).replaceAll('\n', '\r\n')}`;
  writeFileSync(join(raiz, 'app', '.mcp.json'), original);
  writeFileSync(join(raiz, 'app', '.mcp.json.antes-do-uah'), 'cópia de antes');
  assert.deepEqual(conectarPasta(op, 'app', 'meu-app'), { ok: true, avisos: ['sem_git', 'copia_do_mcp'] });
  assert.equal(ler(raiz, 'app', '.mcp.json.antes-do-uah'), 'cópia de antes');
  assert.equal(ler(raiz, 'app', '.mcp.json.antes-do-uah-2'), original);
  const novo = ler(raiz, 'app', '.mcp.json');
  assert.deepEqual(JSON.parse(novo.slice(1)), { outro: 1, mcpServers: { firebase: OUTRA, uah: UAH } });
  assert.ok(novo.startsWith('\uFEFF{\r\n    "outro"'), 'mantém o formato do arquivo');
  assert.ok(!existsSync(join(raiz, 'app', '.mcp.json.uah-novo')));
}));

test('recusas não gravam nada', () => comRaiz(['app', 'outra'], (raiz, op) => {
  const caso = (arquivo: string, texto: string, motivo: string) => {
    writeFileSync(join(raiz, 'app', arquivo), texto);
    assert.deepEqual(conectarPasta(op, 'app', 'meu-app'), { ok: false, motivo }, texto);
    assert.equal(ler(raiz, 'app', arquivo), texto);
    assert.deepEqual(readdirSync(join(raiz, 'app')), [arquivo]);
    apagarPasta(join(raiz, 'app', arquivo));
  };
  for (const ruim of ['{ quebrado', '[]', 'null', '{"mcpServers": []}', '{"mcpServers": null}', '']) caso('.mcp.json', ruim, 'mcp_com_defeito');
  caso('.mcp.json', JSON.stringify({ mcpServers: { uah: { ...UAH, url: 'http://127.0.0.1:9/mcp' } } }), 'uah_diferente');
  caso('uah-projeto.json', '{"projeto":"outro-app"}', 'pasta_de_outro_projeto');
  caso('uah-projeto.json', '{ quebrado', 'manifesto_com_defeito');
  mkdirSync(join(raiz, 'app', '.mcp.json'));
  assert.deepEqual(conectarPasta(op, 'app', 'meu-app'), { ok: false, motivo: 'mcp_com_defeito' });
  apagarPasta(join(raiz, 'app', '.mcp.json'));
  writeFileSync(join(raiz, 'outra', 'uah-projeto.json'), '{"projeto":"meu-app"}');
  assert.deepEqual(conectarPasta(op, 'app', 'meu-app'), { ok: false, motivo: 'projeto_em_outra_pasta' });
  for (const nome of ['nao-existe', '..', '../fora', 'app/..', raiz]) assert.deepEqual(conectarPasta(op, nome, 'x'), { ok: false, motivo: 'pasta_ausente' }, nome);
  assert.deepEqual(conectarPasta({ ...op, variavel: 'x}"' }, 'app', 'app-livre'), { ok: false, motivo: 'falha_ao_gravar' });
  assert.deepEqual(readdirSync(join(raiz, 'app')), []);
}));

test('git: mostra o ramo e tira os arquivos do git, também nas pastas de trabalho ligadas', () => comRaiz(['app', 'com-mcp', 'rede'], (raiz, op) => {
  const app = join(raiz, 'app');
  git(raiz, 'init', '-q', '-b', 'main', app);
  git(app, 'commit', '-q', '--allow-empty', '-m', 'inicio');
  git(app, 'worktree', 'add', '-q', '-b', 'assunto/novo', join(raiz, 'app-2'));
  writeFileSync(join(app, '.git', 'info', 'exclude'), '# minha regra\n/meu.txt');
  writeFileSync(join(raiz, 'rede', '.git'), 'gitdir: //servidor-ficticio/x\n');
  assert.deepEqual(listarParaOPainel(op).pastas, [
    { nome: 'app', ramo: 'main', projeto: null }, { nome: 'app-2', ramo: 'assunto/novo', projeto: null },
    { nome: 'com-mcp', ramo: null, projeto: null }, { nome: 'rede', ramo: null, projeto: null },
  ]);
  writeFileSync(join(raiz, 'app-2', '.mcp.json'), JSON.stringify({ mcpServers: { firebase: OUTRA } }));
  assert.deepEqual(conectarPasta(op, 'app-2', 'app-novo'), { ok: true, avisos: ['copia_do_mcp'] });
  assert.deepEqual(conectarPasta(op, 'app', 'app-main'), { ok: true, avisos: [] });
  assert.equal(git(app, 'status', '--porcelain'), '');
  assert.equal(git(join(raiz, 'app-2'), 'status', '--porcelain'), '', 'nem a cópia aparece');
  const regras = ler(app, '.git', 'info', 'exclude');
  assert.ok(regras.startsWith('# minha regra\n/meu.txt\n'), 'a regra que já existia continua');
  assert.equal(regras.split('/uah-projeto.json').length, 2, 'sem repetir');

  const mcp = join(raiz, 'com-mcp');
  git(raiz, 'init', '-q', mcp);
  writeFileSync(join(mcp, '.mcp.json'), JSON.stringify({ mcpServers: { firebase: OUTRA } }));
  git(mcp, 'add', '.mcp.json');
  assert.deepEqual(conectarPasta(op, 'com-mcp', 'com-mcp'), { ok: true, avisos: ['copia_do_mcp', 'mcp_no_git'] });
}));

// ---------- hub e vigia juntos ----------

async function comHub(fn: (x: { amb: Ambiente; dono: Dono; raiz: string; vigia: () => Promise<void>; rota: (r: string, c: unknown, t?: string) => ReturnType<typeof http>; tokens: Record<string, string> }) => Promise<void>): Promise<void> {
  const amb = await criarAmbiente();
  const raiz = mkdtempSync(join(tmpdir(), 'uah-conexao-hub-'));
  try {
    const { tokens } = montarCenario(amb);
    const token = criarAgente(amb.hub.ctx, { id: 'vigia', nome: 'Vigia', tipoCliente: 'vigia-sala' }).token;
    const dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    for (const p of ['app', 'outra']) mkdirSync(join(raiz, p));
    const rota = (r: string, c: unknown, t = token) => http(amb.porta, 'POST', `/vigia/${r}`, { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, JSON.stringify(c));
    const vigia = () => atenderConexoes({ base: `http://127.0.0.1:${amb.porta}`, token, raiz, porta: amb.porta, variavel: 'UAH_TOKEN_CLAUDE' });
    await fn({ amb, dono, raiz, vigia, rota, tokens });
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
    apagarPasta(raiz);
  }
}
const PEDIDO = { pasta: 'app', projeto: 'app-novo', nome: ' App novo ', acessos: [{ agente: 'chatgpt', ...TODAS }, { agente: 'claude', ...TODAS, pedir_tarefa: false }] };

test('do painel à pasta: projeto e acessos só nascem depois dos arquivos', () => comHub(async ({ amb, dono, raiz, vigia, rota, tokens }) => {
  const ctx = amb.hub.ctx;
  assert.equal((await dono.get('pastas')).json.vigia_ligado, false);
  assert.equal((await dono.acao('conectar_pasta', PEDIDO)).status, 409, 'vigia desligado');
  await vigia();
  const lista = (await dono.get('pastas')).json;
  assert.equal(lista.vigia_ligado, true);
  assert.deepEqual(lista.pastas, [{ nome: 'app', ramo: null, projeto: null, situacao: 'livre' }, { nome: 'outra', ramo: null, projeto: null, situacao: 'livre' }]);
  assert.ok(!JSON.stringify(lista).includes(tmpdir()), 'sem caminho');

  const r = await dono.acao('conectar_pasta', PEDIDO);
  assert.equal(r.status, 200, r.texto);
  assert.equal(obterProjeto(ctx, 'app-novo'), undefined);
  assert.equal((await dono.get('pastas')).json.conexao.situacao, 'andando');
  assert.equal((await dono.acao('conectar_pasta', { ...PEDIDO, pasta: 'outra', projeto: 'x' })).status, 409, 'uma de cada vez');

  await vigia();
  const depois = (await dono.get('pastas')).json;
  assert.deepEqual(depois.conexao, { id: r.json.conexao, pasta: 'app', projeto: 'app-novo', situacao: 'conectada', motivo: null, avisos: ['sem_git'] });
  assert.equal(depois.pastas[0].situacao, 'conectada');
  assert.equal(JSON.parse(ler(raiz, 'app', 'uah-projeto.json')).projeto, 'app-novo');
  assert.equal(obterProjeto(ctx, 'app-novo')!.nome, 'App novo');
  assert.deepEqual(acessoDe(ctx, 'chatgpt', 'app-novo'), TODAS);
  assert.deepEqual(acessoDe(ctx, 'claude', 'app-novo'), { ...TODAS, pedir_tarefa: false });
  assert.equal(acessoDe(ctx, 'so-b', 'app-novo'), null, 'só quem o dono escolheu');
  for (const acao of ['painel_conectar_pasta', 'pasta_conectada']) assert.ok(ctx.banco.um('SELECT 1 FROM eventos WHERE acao = ? AND seguranca = 1', acao), acao);

  assert.equal((await rota('pastas-resultado', { id: r.json.conexao, ok: true, avisos: [] })).status, 409, 'não se repete');
  assert.equal((await rota('pastas-buscar', {}, tokens.claude)).status, 401, 'token de agente não entra');
  assert.equal((await dono.acao('conectar_pasta', { ...PEDIDO, projeto: 'app-outro' })).status, 409, 'pasta já ligada');
  assert.equal((await dono.acao('conectar_pasta', { ...PEDIDO, pasta: 'outra' })).status, 409, 'projeto já ligado');
}));

test('falha, prazo vencido e resposta inventada não liberam acesso; repetir resolve', () => comHub(async ({ amb, dono, raiz, vigia, rota }) => {
  const ctx = amb.hub.ctx;
  const nada = () => { assert.equal(obterProjeto(ctx, 'app-novo'), undefined); assert.equal(acessoDe(ctx, 'claude', 'app-novo'), null); };
  await dono.get('pastas');
  await vigia();

  writeFileSync(join(raiz, 'app', '.mcp.json'), '{ quebrado');
  assert.equal((await dono.acao('conectar_pasta', PEDIDO)).status, 200);
  await vigia();
  assert.equal((await dono.get('pastas')).json.conexao.motivo, 'mcp_com_defeito');
  nada();
  apagarPasta(join(raiz, 'app', '.mcp.json'));

  // O vigia grava os arquivos, mas a resposta chega depois do prazo.
  assert.equal((await dono.acao('conectar_pasta', PEDIDO)).status, 200);
  const { conectar } = (await rota('pastas-buscar', {})).json;
  assert.deepEqual(Object.keys(conectar).sort(), ['id', 'pasta', 'projeto']);
  assert.equal((await rota('pastas-buscar', {})).json.conectar, null, 'o pedido sai uma vez só');
  assert.equal((await rota('pastas-resultado', { id: 'c_inventado', ok: true, avisos: [] })).status, 409);
  assert.equal((await rota('pastas-resultado', { id: conectar.id, ok: true, avisos: ['inventado'] })).status, 400);
  assert.equal(conectarPasta({ raiz, porta: amb.porta, variavel: 'UAH_TOKEN_CLAUDE' }, 'app', 'app-novo').ok, true);
  amb.relogio.t += PRAZO_DA_CONEXAO_MS;
  assert.equal((await rota('pastas-resultado', { id: conectar.id, ok: true, avisos: [] })).status, 409);
  assert.equal((await dono.get('pastas')).json.conexao.motivo, 'vigia_desligado');
  nada();

  await vigia();
  assert.equal((await dono.get('pastas')).json.pastas[0].situacao, 'incompleta');
  assert.equal((await dono.acao('conectar_pasta', PEDIDO)).status, 200);
  await vigia();
  assert.equal((await dono.get('pastas')).json.conexao.situacao, 'conectada');
  assert.ok(acessoDe(ctx, 'claude', 'app-novo'));

  amb.relogio.t += SILENCIO_DO_VIGIA_MS;
  assert.equal((await dono.get('pastas')).json.vigia_ligado, false);
}));

test('projeto arquivado entre a assinatura e a resposta: nada é liberado', () => comHub(async ({ amb, dono, vigia }) => {
  await dono.get('pastas');
  await vigia();
  assert.equal((await dono.acao('conectar_pasta', { ...PEDIDO, projeto: 'proj-b' })).status, 200, 'projeto que já existe e não tem pasta serve');
  arquivarProjeto(amb.hub.ctx, 'proj-b');
  await vigia();
  assert.equal((await dono.get('pastas')).json.conexao.motivo, 'recusada_pelo_hub');
  assert.equal(acessoDe(amb.hub.ctx, 'claude', 'proj-b'), null);
  // O vigia manda a lista de novo depois do pedido: os arquivos ficaram na pasta, e ela mostra o que há de verdade.
  assert.equal((await dono.get('pastas')).json.pastas[0].situacao, 'projeto_arquivado');
}));

test('entradas recusadas antes da assinatura, e sem sessão nada aparece', () => comHub(async ({ amb, dono, vigia, rota }) => {
  await dono.get('pastas');
  await vigia();
  const status = async (e: Record<string, unknown>) => (await dono.preparar('conectar_pasta', { ...PEDIDO, ...e })).status;
  assert.equal(await status({}), 200);
  assert.equal(await status({ pasta: 'fora-da-lista' }), 404);
  for (const e of [{ projeto: '../x' }, { nome: '  ' }, { nome: 'a\nb' }, { pasta: 7 }, { acessos: [] }, { acessos: 'claude' },
    { acessos: [PEDIDO.acessos[0], PEDIDO.acessos[0]] }, { acessos: [{ agente: 'claude' }] }, { acessos: [{ agente: 'vigia', ...TODAS }] }]) {
    assert.equal(await status(e), 400, JSON.stringify(e));
  }
  assert.equal(await status({ acessos: [{ agente: 'ninguem', ...TODAS }] }), 404);
  for (const pastas of [null, [{ nome: '../x' }], [{ nome: 'a', projeto: 'X Y' }], [{ nome: 'a', ramo: 'x\n' }], Array(201).fill({ nome: 'a' })]) {
    assert.equal((await rota('pastas-entregar', { pastas })).status, 400);
  }
  assert.equal((await new Dono(amb).get('pastas')).status, 401);
}));

// ---------- tela e atalho ----------

test('tela: textos para todo motivo e aviso, identificador sugerido e IAs já marcadas', () => comHub(async ({ amb }) => {
  for (const m of [...FALHAS_DA_CONEXAO, 'vigia_desligado', 'recusada_pelo_hub']) assert.ok(Object.hasOwn(MOTIVOS_DA_CONEXAO, m), m);
  for (const a of AVISOS_DA_CONEXAO) assert.ok(Object.hasOwn(TEXTOS_DOS_AVISOS, a), a);
  for (const nome of ['Financeiro', 'Meu Projeto (v2)', 'ação_nova', `${'a'.repeat(47)} b`]) assert.match(sugerirProjeto(nome), RE_SLUG, nome);
  assert.equal(sugerirProjeto('Meu Projeto (ação)'), 'meu-projeto-acao');
  const g = (id: string, tipo_cliente: string, arquivado_em: string | null = null) => ({ id, tipo_cliente, arquivado_em });
  assert.deepEqual(
    agentesDaConexao([g('chatgpt-desktop', 'chatgpt'), g('cc', 'claude-code'), g('outro', 'codex'), g('v', 'vigia-sala'), g('s', 'sistema'), g('velho', 'chatgpt', 'ontem')])
      .map((x: { id: string; marcado: boolean }) => [x.id, x.marcado]),
    [['chatgpt-desktop', true], ['cc', true], ['outro', false]]);
  assert.equal((await http(amb.porta, 'GET', '/painel/pastas.js', {})).status, 200);
}));

test('atalho do vigia: só na conta do usuário, comando fixo e nada do endereço no comando', () => {
  const passos = registroDoAtalho('C:\\no de\\node.exe', 'C:\\uah');
  assert.ok(passos.every((p) => p[1]!.startsWith('HKCU\\Software\\Classes\\uah-vigia')));
  const comando = passos[2]![4]!;
  assert.match(comando, /^"C:\\no de\\node\.exe" "C:\\uah[\\/]src[\\/]atalho-do-vigia\.ts" ligar$/);
  assert.ok(!comando.includes('%'), 'o que chega no endereço não é repassado');
  assert.deepEqual(ARGUMENTOS_DE_LIGAR.filter((x) => /[%&|<>^]/.test(x)), []);
  assert.deepEqual(remocaoDoAtalho(), [['delete', 'HKCU\\Software\\Classes\\uah-vigia', '/f']]);
});

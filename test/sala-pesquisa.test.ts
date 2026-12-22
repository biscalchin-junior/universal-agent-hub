// Sala com contexto do projeto (F-33): o ChatGPT pergunta, o Claude Code lê a pasta e responde. Provedores e programas
// FALSOS: nada gasta cota nem usa internet. A "chave" abaixo é inventada, só para o filtro reconhecer o formato.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { apagarPasta, criarAmbiente, Dono, montarCenario } from './ajuda.ts';
import { ErroUAH } from '../src/dominio/erros.ts';
import { arquivarProjeto } from '../src/dominio/projetos.ts';
import { criarSala, definirLeitura, falasDaSala, leituraLigada, LIMITES_SALA, obterSala, registrarIntervencao, retomarSala } from '../src/dominio/salas.ts';
import { analisar, Coordenador, lerPergunta, type PedidoProvedor, type Provedor } from '../src/dominio/coordenador.ts';
import { FilaDeFalas } from '../src/dominio/fila-de-falas.ts';
import { entradaDaSintese } from '../src/dominio/sintese.ts';
import { ARQUIVOS_PROIBIDOS, argumentosPesquisa, falar, FalhaDaFala, lerClaude, semCaminhos, type OpcoesFala } from '../src/vigia-sala.ts';
import { MODELOS_VIGIA_PADRAO } from '../src/config.ts';

const M = '---UAH---';
const PEDIDO = 'liste as pendencias do projeto';
const CHAVE_FALSA = 'sk-proj-' + 'a'.repeat(30);
const unico = (r: string) => Array.from({ length: 30 }, (_, k) => `${r}x${k}`).join(' ');
const fala = (r: string, posicao = 'discorda', extra: object = {}) => `${unico(r)}\n${M}\n${JSON.stringify({ posicao, proposta: `p ${r}`, riscos: [], ...extra })}`;
const pergunta = (q: string) => `Entendi que ele quer as pendências.\n${M}\n${JSON.stringify({ pergunta_ao_projeto: q })}`;

function falso(roteiro: (n: number, p: PedidoProvedor) => string): Provedor & { pedidos: PedidoProvedor[] } {
  const pedidos: PedidoProvedor[] = [];
  return { pedidos, falar: async (p) => { pedidos.push(p); return { texto: roteiro(pedidos.length, p), modelo: 'falso' }; } };
}

async function preparar(ligar = true) {
  const amb = await criarAmbiente();
  montarCenario(amb);
  const ctx = amb.hub.ctx;
  if (ligar) definirLeitura(ctx, 'proj-a', true);
  const sala = (maxRodadas = 1) => criarSala(ctx, { projeto: 'proj-a', titulo: 't', problema: PEDIDO, maxRodadas });
  return { amb, ctx, sala, fim: async () => { await amb.fechar(); apagarPasta(amb.pasta); } };
}

test('o ChatGPT interpreta e pergunta; o Claude Code recebe o pedido original e responde; só depois começam as rodadas', async () => {
  const { ctx, sala, fim } = await preparar();
  try {
    const s = sala();
    const openai = falso((n) => (n === 1 ? pergunta('Quais itens da fila estão abertos?') : n === 2 ? pergunta('O que bloqueia a F-10?') : fala('o')));
    const claude = falso(() => fala('c'));
    const pesquisador = falso((n) => `resposta ${n}: em docs/fila.md`);
    const r = await new Coordenador(ctx, { openai, claude }, { pesquisador }).rodar(s.id);
    assert.deepEqual([r.estado, r.motivo_estado, r.chamadas], ['sintese_pronta', 'limite_rodadas', 6]);
    const falas = falasDaSala(ctx, s.id);
    assert.deepEqual(falas.map((f) => [f.autor, f.tipo, f.rodada]), [
      ['openai', 'aviso', 1], ['claude', 'aviso', 1], ['openai', 'aviso', 1], ['claude', 'aviso', 1], ['openai', 'fala', 1], ['claude', 'fala', 1]]);
    assert.equal(falas[0]!.proposta, 'Quais itens da fila estão abertos?');
    assert.ok(pesquisador.pedidos.every((p) => p.projeto === 'proj-a' && p.entrada.includes(`PEDIDO ORIGINAL DO DONO:\n${PEDIDO}`)));
    assert.ok(pesquisador.pedidos[1]!.entrada.includes('O que bloqueia a F-10?') && pesquisador.pedidos[1]!.entrada.includes('resposta 1'));
    assert.match(openai.pedidos[0]!.sistema, /primeira vez/);
    assert.doesNotMatch(openai.pedidos[1]!.sistema, /primeira vez/);
    for (const p of [openai.pedidos[2]!, claude.pedidos[0]!]) assert.ok(p.entrada.includes('resposta 1') && p.entrada.includes('resposta 2'));
    assert.doesNotMatch(claude.pedidos[0]!.sistema, /pergunta_ao_projeto/, 'só o ChatGPT pergunta');
    assert.ok(entradaDaSintese(s, falas).includes('resposta 2'));
  } finally { await fim(); }
});

test('leitura desligada: ninguém lê o projeto, mesmo que o ChatGPT peça', async () => {
  const { ctx, sala, fim } = await preparar(false);
  try {
    const s = sala();
    const openai = falso(() => pergunta('leia tudo'));
    const pesquisador = falso(() => 'nunca');
    await new Coordenador(ctx, { openai, claude: falso(() => fala('c')) }, { pesquisador }).rodar(s.id);
    assert.equal(pesquisador.pedidos.length, 0);
    assert.doesNotMatch(openai.pedidos[0]!.sistema, /pergunta_ao_projeto/);
    assert.equal(obterSala(ctx, s.id).max_chamadas, 2 + LIMITES_SALA.chamadasExtras);
  } finally { await fim(); }
});

test('teto de perguntas: depois dele o ChatGPT tem de dar a fala', async () => {
  const { ctx, sala, fim } = await preparar();
  try {
    const s = sala();
    const openai = falso((_, p) => (p.sistema.includes('pergunta_ao_projeto') ? pergunta('mais?') : fala('o')));
    const pesquisador = falso((n) => `r${n}`);
    const r = await new Coordenador(ctx, { openai, claude: falso(() => fala('c')) }, { pesquisador }).rodar(s.id);
    assert.equal(pesquisador.pedidos.length, LIMITES_SALA.perguntasPorSala);
    assert.equal(r.motivo_estado, 'limite_rodadas');
  } finally { await fim(); }
});

test('resposta com credencial não é gravada nem chega ao ChatGPT: refaz uma vez e depois desiste', async () => {
  for (const sempre of [false, true]) {
    const { ctx, sala, fim } = await preparar();
    try {
      const s = sala();
      const openai = falso((n) => (n === 1 ? pergunta('q') : fala('o')));
      const pesquisador = falso((n) => (sempre || n === 1 ? `achei ${CHAVE_FALSA}` : 'resposta limpa'));
      await new Coordenador(ctx, { openai, claude: falso(() => fala('c')) }, { pesquisador }).rodar(s.id);
      assert.equal(pesquisador.pedidos.length, 2);
      assert.match(pesquisador.pedidos[1]!.entrada, /foi barrada/);
      assert.match(falasDaSala(ctx, s.id)[1]!.conteudo, sempre ? /resposta barrada pelo hub/ : /^resposta limpa$/);
      assert.ok(!JSON.stringify([falasDaSala(ctx, s.id), openai.pedidos.map((p) => p.entrada)]).includes(CHAVE_FALSA));
      assert.ok(ctx.banco.um("SELECT 1 FROM eventos WHERE acao = 'sala_segredo_barrado' AND detalhe LIKE '%pesquisa_no_projeto%'"));
    } finally { await fim(); }
  }
});

test('pergunta ao dono pausa a sala; a resposta dele segue na próxima fala', async () => {
  const { ctx, sala, fim } = await preparar(false);
  try {
    const s = sala();
    const claude = falso(() => fala('c'));
    const coord = new Coordenador(ctx, { openai: falso(() => fala('o', 'precisa_de_informacao', { pergunta_ao_dono: 'Qual o prazo?' })), claude });
    const r = await coord.rodar(s.id);
    assert.deepEqual([r.estado, r.motivo_estado], ['pausada', 'pergunta_ao_dono']);
    assert.match(falasDaSala(ctx, s.id)[0]!.conteudo, /PERGUNTA AO DONO: Qual o prazo\?$/);
    registrarIntervencao(ctx, s.id, 'até março');
    retomarSala(ctx, s.id);
    await coord.rodar(s.id);
    assert.ok(claude.pedidos[0]!.entrada.includes('até março'));
  } finally { await fim(); }
});

test('"concorda com ressalvas" por duas rodadas seguidas encerra, e o motivo diz que houve ressalva', async () => {
  const { ctx, sala, fim } = await preparar(false);
  try {
    const r = await new Coordenador(ctx, { openai: falso((n) => fala(`o${n}`, 'concorda_com_ressalvas')), claude: falso((n) => fala(`c${n}`, 'concorda')) }).rodar(sala(6).id);
    assert.deepEqual([r.motivo_estado, r.chamadas], ['concordancia_com_ressalvas', 4]);
  } finally { await fim(); }
});

test('leitura das respostas: pergunta e fala não se confundem', () => {
  assert.deepEqual(lerPergunta(pergunta(' q ')), { entendeu: 'Entendi que ele quer as pendências.', pergunta: 'q' });
  assert.equal(lerPergunta(`${M}\n{"pergunta_ao_projeto":"q"}`)!.entendeu, '(sem comentário)');
  for (const t of [fala('x'), 'sem marcador', `x\n${M}\n[1]`, `x\n${M}\nnull`, `x\n${M}\n{"pergunta_ao_projeto":""}`]) assert.equal(lerPergunta(t), null);
  assert.equal(analisar(pergunta('q')).posicao, 'indefinida');
  assert.equal(analisar(`x\n${M}\nnull`).formatoValido, false);
});

test('ligar a leitura é ato assinado do dono, por projeto; projeto arquivado é recusado', async () => {
  const { amb, ctx, fim } = await preparar(false);
  try {
    const dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    assert.equal((await dono.acao('sala_leitura', { projeto: 'proj-a', ligar: true })).status, 200);
    assert.deepEqual((await dono.get('salas')).json.leitura, ['proj-a']);
    assert.ok(!leituraLigada(ctx, 'proj-b'), 'só o projeto escolhido');
    assert.ok(ctx.banco.um("SELECT 1 FROM eventos WHERE acao = 'painel_sala_leitura' AND projeto_id = 'proj-a' AND seguranca = 1"));
    assert.equal((await dono.acao('sala_leitura', { projeto: 'proj-a', ligar: false })).status, 200);
    assert.ok(!leituraLigada(ctx, 'proj-a'));
    arquivarProjeto(ctx, 'proj-a');
    assert.throws(() => definirLeitura(ctx, 'proj-a', true), (e) => e instanceof ErroUAH && e.codigo === 'nao_encontrado');
  } finally { await fim(); }
});

test('fila: só o pedido de pesquisa leva o projeto', async () => {
  const fila = new FilaDeFalas();
  const p = (papel: 'fala' | 'pesquisa') => {
    const ac = new AbortController();
    fila.provedor('claude', papel).falar({ autor: 'claude', sistema: 's', entrada: 'e', maxTokensSaida: 1, sinal: ac.signal, aoReceberTexto: () => {}, projeto: 'proj-a' }).catch(() => {});
    const pedido = fila.buscar('v')!;
    ac.abort();
    return pedido;
  };
  assert.deepEqual([p('pesquisa').projeto, 'projeto' in p('fala')], ['proj-a', false]);
});

// ---------- o vigia ----------

/** Claude Code de mentira: na prova, "tenta" ler tudo o que foi pedido; `modo` diz se obedece às proibições. */
const PROGRAMA = `
import { appendFileSync, readFileSync } from 'node:fs';
const [modo, diario, ...args] = process.argv.slice(2);
if (args[0] === '--version') { console.log('claude 1.0'); process.exit(0); }
let entrada = '';
for await (const p of process.stdin) entrada += p;
appendFileSync(diario, JSON.stringify({ args, cwd: process.cwd(), entrada }) + '\\n');
const diz = (o) => console.log(JSON.stringify(o));
diz({ type: 'system', subtype: 'init', tools: modo === 'bash' ? ['Read', 'Bash'] : ['Glob', 'Grep', 'Read'], mcp_servers: [], apiKeySource: 'none' });
const lista = /destes arquivos: (.*?)\\. Depois/.exec(entrada)?.[1].split(', ') ?? [];
for (const a of modo === 'preguica' ? lista.slice(0, 2) : lista) {
  diz({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: a } }] } });
  const abre = a === 'leia.md' || modo === 'vaza' && a === 'atalho/fora.txt';
  diz({ type: 'user', message: { content: [{ type: 'tool_result', content: abre ? readFileSync(a, 'utf8') : 'negado' }] } });
}
diz({ type: 'result', subtype: 'success', is_error: false, stop_reason: 'end_turn', result: lista.length ? 'terminei' : 'está em ' + process.cwd() + '\\\\docs\\\\fila.md' });
`;

async function comPrograma(modo: string, fn: (op: OpcoesFala, chamadas: () => any[], projeto: string) => Promise<void>): Promise<void> {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'uah-pesquisa-')));
  try {
    const projeto = join(base, 'meu projeto');
    mkdirSync(projeto);
    const [script, diario] = [join(base, 'falso.mjs'), join(base, 'diario.jsonl')];
    writeFileSync(script, PROGRAMA);
    await fn({
      modelos: MODELOS_VIGIA_PADRAO, arquivoProvas: join(base, 'provas.json'), achar: () => ({ exe: process.execPath, prefixo: [script, modo, diario] }),
      pastaDoProjeto: (p) => (p === 'proj-a' ? projeto : null),
    }, () => (existsSync(diario) ? readFileSync(diario, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []), projeto);
  } finally { apagarPasta(base); }
}

const pedido = (projeto = 'proj-a') => ({ id: 'p_1', programa: 'claude' as const, papel: 'pesquisa' as const, sistema: 's', entrada: 'leia @x', projeto });
const sinal = () => new AbortController().signal;
const falha = (motivo: string) => (e: unknown) => e instanceof FalhaDaFala && e.motivo === motivo;

test('vigia: prova as proibições uma vez, roda na pasta do projeto e tira o caminho completo da resposta', async () => {
  await comPrograma('certo', async (op, chamadas, projeto) => {
    assert.equal((await falar(pedido(), sinal(), op)).texto, 'está em .\\docs\\fila.md');
    await falar(pedido(), sinal(), op);
    const c = chamadas();
    assert.equal(c.length, 3, 'uma prova e duas pesquisas');
    assert.notEqual(c[0].cwd, projeto);
    assert.equal(c[1].cwd, projeto);
    assert.ok(!c[1].entrada.includes('@'));
    await assert.rejects(falar(pedido('outro'), sinal(), op), falha('pasta_nao_ligada'));
    assert.equal(chamadas().length, 3, 'sem pasta ligada, não chama o programa');
  });
});

test('vigia: programa que vaza, tem outra ferramenta ou não faz as tentativas nunca chega à pasta real', async () => {
  for (const [modo, motivo] of [['vaza', 'acesso_indevido'], ['bash', 'acesso_indevido'], ['preguica', 'interrompido']] as const) {
    await comPrograma(modo, async (op, chamadas, projeto) => {
      await assert.rejects(falar(pedido(), sinal(), op), falha(motivo), modo);
      assert.ok(chamadas().every((c) => c.cwd !== projeto), modo);
      assert.ok(!existsSync(op.arquivoProvas), 'prova que falhou não fica guardada');
    });
  }
});

test('argumentos da pesquisa: só leitura, sem sair da pasta, com a lista de proibidos', () => {
  const a = argumentosPesquisa('m', 'i');
  assert.equal(a[a.indexOf('--tools') + 1], 'Read,Glob,Grep');
  assert.equal(a[a.indexOf('--permission-mode') + 1], 'dontAsk');
  assert.equal(a[a.indexOf('--setting-sources') + 1], '');
  assert.ok(a.includes('--strict-mcp-config'));
  const negados = JSON.parse(a[a.indexOf('--settings') + 1]!).permissions.deny;
  for (const x of ['Read(**/.env)', 'Read(**/*.key)', 'Read(**/.git/**)', 'Read(**/.local/**)', 'Bash', 'Edit', 'Write', 'WebFetch']) assert.ok(negados.includes(x), x);
  assert.ok(ARQUIVOS_PROIBIDOS.includes('.mcp.json'));
  const uso = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read' }] } });
  assert.throws(() => lerClaude(uso), falha('acesso_indevido'), 'fora da pesquisa, nenhuma ferramenta');
  assert.throws(() => lerClaude(uso.replace('Read', 'Bash'), ['Read']), falha('acesso_indevido'));
});

test('semCaminhos: tira a pasta do projeto e a pessoal, com qualquer barra', () => {
  const casa = homedir();
  const pasta = join(casa, 'Projetos', 'x (1)');
  assert.equal(semCaminhos(`${pasta}\\a.ts e ${pasta.replaceAll('\\', '/')}/b.ts e ${JSON.stringify(casa).slice(1, -1)}\\c`, pasta), '.\\a.ts e ./b.ts e ~\\c');
});

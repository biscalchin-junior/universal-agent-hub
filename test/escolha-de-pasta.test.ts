// Escolher as pastas pela janela do Windows (F-24): pastas lembradas, recusas, o que o hub recebe (nomes, nunca caminho), a
// lista do ChatGPT e o vigia. A janela é de mentira; pastas e dados FICTÍCIOS.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import { test } from 'node:test';
import { apagarPasta, ClienteMcp, criarAmbiente, Dono, montarCenario, type Ambiente, type Cenario } from './ajuda.ts';
import { atenderConexoes, conectarPasta, listarParaOPainel, novoEstadoDaConexao, type OpcoesDoLaco } from '../src/conexao-de-pastas.ts';
import { caminhoReal, recusaDeProjeto } from '../src/janela-de-pasta.ts';
import { gravarLembradas, lerLembradas, pastasLigadas } from '../src/pastas-lembradas.ts';
import { criarAgente } from '../src/dominio/agentes.ts';
import { SILENCIO_DO_VIGIA_MS } from '../src/dominio/conexoes.ts';
import { FERRAMENTA_PASTAS } from '../src/http/mcp.ts';
import { MOTIVOS_DA_CONEXAO, SITUACOES_DA_PASTA } from '../src/painel/pastas.js';

const TODAS = { ler: true, enviar_mensagem: true, pedir_tarefa: true, executar_tarefa: true };

interface Cena {
  amb: Ambiente;
  cen: Cenario;
  dono: Dono;
  /** Pasta real, com "todos" (subpastas app e outra), "fora" (solta) e o arquivo do vigia. */
  base: string;
  op: OpcoesDoLaco;
  /** O que a próxima janela devolve (null = cancelar). */
  janela: { resposta: string | null; inicial?: string | null };
  /** Uma volta do vigia, esperando a janela fechar se ela abriu. */
  vigia: () => Promise<void>;
  escolher: (modo: string, resposta: string | null, pasta?: string) => Promise<any>;
  conectar: (pasta: string, projeto: string) => Promise<any>;
  tela: () => Promise<any>;
}

const manifesto = (pasta: string, projeto: string) => writeFileSync(join(pasta, 'uah-projeto.json'), JSON.stringify({ projeto }));

async function cena(raizDaConfig: string | null, fn: (c: Cena) => Promise<void>): Promise<void> {
  const amb = await criarAmbiente();
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'uah-escolha-')));
  try {
    const cen = montarCenario(amb);
    const token = criarAgente(amb.hub.ctx, { id: 'vigia', nome: 'Vigia', tipoCliente: 'vigia-sala' }).token;
    const dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    for (const p of ['todos/app', 'todos/outra', 'fora/solto', 'fora/app', 'segunda/nova']) mkdirSync(join(base, p), { recursive: true });
    const janela: Cena['janela'] = { resposta: null };
    const op: OpcoesDoLaco = {
      base: `http://127.0.0.1:${amb.porta}`, token, raiz: raizDaConfig && join(base, raizDaConfig), porta: amb.porta, variavel: 'UAH_TOKEN_CLAUDE',
      arquivo: join(base, 'vigia-pastas.json'), estado: novoEstadoDaConexao(),
      abrirJanela: async (inicial) => { janela.inicial = inicial; return janela.resposta; },
    };
    const vigia = async () => { await atenderConexoes(op); await op.estado!.janela; };
    const tela = async () => (await dono.get('pastas')).json;
    const escolher = async (modo: string, resposta: string | null, pasta?: string) => {
      await vigia();
      janela.resposta = resposta;
      const r = await dono.acao('escolher_pasta', { modo, pasta });
      assert.equal(r.status, 200, r.texto);
      await vigia();
      return (await tela()).escolha;
    };
    const conectar = async (pasta: string, projeto: string) => {
      const r = await dono.acao('conectar_pasta', { pasta, projeto, nome: projeto, acessos: [{ agente: 'claude', ...TODAS }] });
      assert.equal(r.status, 200, r.texto);
      await vigia();
      return (await tela()).conexao;
    };
    await fn({ amb, cen, dono, base, op, janela, vigia, escolher, conectar, tela });
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
    apagarPasta(base);
  }
}

const nomes = (t: any) => t.pastas.map((p: any) => `${p.nome}:${p.situacao}`);

test('sem nada configurado: a tela convida, o ChatGPT é avisado, e a janela define a pasta', () => cena(null, async (c) => {
  c.amb.hub.ctx.config.agentesQueVeemPastas = ['chatgpt'];
  const chatgpt = new ClienteMcp(c.amb.porta, c.cen.tokens.chatgpt!);
  assert.match((await chatgpt.chamar(FERRAMENTA_PASTAS)).texto, /vigia está desligado/);
  await c.vigia();
  let t = await c.tela();
  assert.deepEqual([t.sem_principal, t.pastas], [true, []]);
  assert.match((await chatgpt.chamar(FERRAMENTA_PASTAS)).texto, /ainda não escolheu/);

  const e = await c.escolher('principal', join(c.base, 'todos'));
  assert.deepEqual([e.situacao, e.pasta, e.parece_projeto], ['feita', null, false]);
  t = await c.tela();
  assert.equal(t.sem_principal, false);
  assert.deepEqual(nomes(t), ['app:livre', 'outra:livre']);
  assert.ok(!JSON.stringify(t).includes('uah-escolha'), 'nenhum caminho vai ao hub');
  const r = await chatgpt.chamar(FERRAMENTA_PASTAS);
  assert.deepEqual(r.dados.pastas.map((p: any) => p.nome), ['app', 'outra']);
  assert.ok(!r.texto.includes('ATENÇÃO'));

  c.amb.relogio.t += SILENCIO_DO_VIGIA_MS;
  assert.match((await chatgpt.chamar(FERRAMENTA_PASTAS)).texto, /vigia está desligado/);
  const ev = c.amb.hub.ctx.banco.todos<{ detalhe: string }>("SELECT detalhe FROM eventos WHERE acao IN ('painel_escolher_pasta', 'pasta_escolha')");
  assert.ok(ev.length >= 2 && ev.every((x) => !/todos|app/.test(String(x.detalhe))), 'o histórico não guarda nomes');
}));

test('uma pasta de fora: entra na lista, conecta, é lembrada e não aparece para o ChatGPT', () => cena('todos', async (c) => {
  c.amb.hub.ctx.config.agentesQueVeemPastas = ['chatgpt'];
  const e = await c.escolher('uma', join(c.base, 'fora', 'solto'));
  assert.deepEqual([e.situacao, e.pasta], ['feita', 'solto']);
  assert.equal(c.janela.inicial, join(c.base, 'todos'), 'abre na última pasta usada');
  assert.deepEqual(nomes(await c.tela()), ['app:livre', 'outra:livre', 'solto:livre']);
  assert.equal((await c.conectar('solto', 'solto')).situacao, 'conectada');

  // Um vigia novo (sem memória) continua sabendo dela, e a pasta da configuração segue valendo.
  const l = lerLembradas(c.op.arquivo, join(c.base, 'todos'));
  assert.deepEqual(l.conectadas, [{ caminho: join(c.base, 'fora', 'solto'), projeto: 'solto' }]);
  assert.equal(l.escolhida, null);
  assert.equal(pastasLigadas(l).mapa.get('solto'), join(c.base, 'fora', 'solto'));
  const chatgpt = new ClienteMcp(c.amb.porta, c.cen.tokens.chatgpt!);
  assert.deepEqual((await chatgpt.chamar(FERRAMENTA_PASTAS)).dados.pastas.map((p: any) => p.nome), ['app', 'outra']);
  assert.equal(c.janela.inicial, join(c.base, 'todos'));
  await c.escolher('uma', null);
  assert.equal(c.janela.inicial, join(c.base, 'fora'), 'agora abre onde o dono esteve');
}));

test('recusas e cancelamento não mudam nada', () => cena('todos', async (c) => {
  await c.vigia();
  const antes = nomes(await c.tela());
  assert.equal((await c.escolher('uma', null)).situacao, 'cancelada');
  for (const [resposta, motivo] of [
    [parse(c.base).root, 'raiz_do_disco'], [homedir(), 'pasta_do_usuario'], ['\\\\servidor-ficticio\\x', 'pasta_de_rede'],
    [join(c.base, 'nao-existe'), 'pasta_ausente'], [join(c.base, 'fora', 'app'), 'nome_repetido'],
  ] as const) {
    const e = await c.escolher('uma', resposta);
    assert.deepEqual([e.situacao, e.motivo, e.pasta], ['falhou', motivo, null], resposta);
  }
  assert.equal((await c.escolher('principal', '\\\\servidor-ficticio\\x')).motivo, 'pasta_de_rede');
  assert.deepEqual(nomes(await c.tela()), antes);
  assert.deepEqual(lerLembradas(c.op.arquivo, c.op.raiz).conectadas, []);
  assert.equal(recusaDeProjeto(join(c.base, 'todos', 'app')), null);
  assert.equal(recusaDeProjeto(join(c.base, 'todos'), join(c.base, 'todos', 'app')), 'pasta_do_usuario', 'o que está acima da pasta de usuário');
  assert.deepEqual(conectarPasta({ ...c.op, casa: join(c.base, 'todos', 'app') }, 'app', 'x'), { ok: false, motivo: 'pasta_proibida' });
  assert.ok(Object.hasOwn(MOTIVOS_DA_CONEXAO, 'pasta_proibida'));
  assert.ok('motivo' in caminhoReal('//servidor-ficticio/x'));
}));

test('trocar a pasta principal não desliga o que já estava ligado', () => cena('todos', async (c) => {
  manifesto(join(c.base, 'todos', 'app'), 'proj-a');
  const e = await c.escolher('principal', join(c.base, 'segunda'));
  assert.equal(e.situacao, 'feita');
  const t = await c.tela();
  assert.deepEqual(t.pastas.map((p: any) => [p.nome, !!p.fora]), [['app', true], ['nova', false]]);
  const l = lerLembradas(c.op.arquivo, c.op.raiz);
  assert.equal(l.raiz, join(c.base, 'segunda'), 'a escolhida vale mais que a da configuração');
  assert.equal(pastasLigadas(l).mapa.get('proj-a'), join(c.base, 'todos', 'app'));
}));

test('projeto escolhido como pasta de todos: avisa, oferece conectar só ele e devolve a de antes', () => cena('todos', async (c) => {
  const solto = join(c.base, 'fora', 'solto');
  mkdirSync(join(solto, '.git'));
  mkdirSync(join(solto, 'src'));
  const e = await c.escolher('principal', solto);
  assert.deepEqual([e.situacao, e.pasta, e.parece_projeto], ['feita', 'solto', true]);
  assert.deepEqual(nomes(await c.tela()), ['solto:livre', 'src:livre']);
  assert.equal((await c.conectar('solto', 'solto')).situacao, 'conectada');
  const l = lerLembradas(c.op.arquivo, c.op.raiz);
  assert.equal(l.raiz, join(c.base, 'todos'));
  assert.deepEqual(nomes(await c.tela()), ['app:livre', 'outra:livre', 'solto:conectada']);
}));

test('conectada que mudou de lugar aparece como não encontrada e o dono a localiza', () => cena('todos', async (c) => {
  const solto = join(c.base, 'fora', 'solto');
  await c.escolher('uma', solto);
  await c.conectar('solto', 'solto');
  const novo = join(c.base, 'segunda', 'solto-movido');
  renameSync(solto, novo);
  c.amb.relogio.t += 60_000;
  await c.vigia();
  assert.ok(nomes(await c.tela()).includes('solto:nao_encontrada'));
  assert.ok(Object.hasOwn(SITUACOES_DA_PASTA, 'nao_encontrada'));
  assert.equal((await c.dono.preparar('conectar_pasta', { pasta: 'solto', projeto: 'solto', nome: 'x', acessos: [{ agente: 'claude', ...TODAS }] })).status, 409);
  assert.equal((await c.dono.preparar('escolher_pasta', { modo: 'localizar', pasta: 'app' })).status, 404);

  assert.equal((await c.escolher('localizar', join(c.base, 'segunda', 'nova'), 'solto')).motivo, 'nao_e_esta_pasta');
  const e = await c.escolher('localizar', novo, 'solto');
  assert.deepEqual([e.situacao, e.pasta], ['feita', 'solto-movido']);
  assert.ok(nomes(await c.tela()).includes('solto-movido:conectada'));
  assert.equal(pastasLigadas(lerLembradas(c.op.arquivo, c.op.raiz)).mapa.get('solto'), novo);
}));

test('a pasta conectada pelo dono vence uma cópia do uah-projeto.json', () => cena('todos', async (c) => {
  const solto = join(c.base, 'fora', 'solto');
  manifesto(solto, 'proj-a');
  manifesto(join(c.base, 'todos', 'app'), 'proj-a');
  gravarLembradas(c.op.arquivo!, { raiz: null, escolhida: null, ultima: null, conectadas: [{ caminho: solto, projeto: 'proj-a' }] });
  const l = lerLembradas(c.op.arquivo, c.op.raiz);
  assert.equal(pastasLigadas(l).mapa.get('proj-a'), solto);
  assert.deepEqual(pastasLigadas(l).repetidos, ['app']);
  assert.deepEqual(listarParaOPainel(c.op).pastas.filter((p) => p.copia).map((p) => p.nome), ['app']);
}));

test('uma janela por vez; resposta de quem não pediu e nome com caminho não entram', () => cena('todos', async (c) => {
  await c.vigia();
  let fechar!: (v: string | null) => void;
  c.op.abrirJanela = () => new Promise((r) => { fechar = r; });
  assert.equal((await c.dono.acao('escolher_pasta', { modo: 'uma' })).status, 200);
  await atenderConexoes(c.op);
  assert.equal((await c.tela()).escolha.situacao, 'andando');
  assert.equal((await c.dono.preparar('escolher_pasta', { modo: 'uma' })).status, 409);
  await atenderConexoes(c.op); // o vigia continua dando notícia com a janela aberta
  fechar(null);
  await c.op.estado!.janela;
  assert.equal((await c.tela()).escolha.situacao, 'cancelada');
  assert.equal((await c.dono.preparar('escolher_pasta', { modo: 'qualquer' })).status, 400);
}));

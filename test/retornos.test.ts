// F-36: o que o Claude Code perguntou ou respondeu na janela do vigia chega ao painel do dono, e só a ele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { apagarPasta, criarAmbiente, montarCenario, ClienteMcp, Dono, http } from './ajuda.ts';
import { enviarRetorno, lerEvento, VARIAVEIS_DO_RETORNO } from '../src/gancho-retorno.ts';
import { ganchosDaJanela, novoEstado, rodada, type AbrirJanela } from '../src/vigia.ts';
import { definirAcesso } from '../src/dominio/projetos.ts';
import { verificarCorrente } from '../src/dominio/auditoria.ts';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const GANCHO = join(import.meta.dirname, '../src/gancho-retorno.ts');
/** Montada em pedaços: a varredura do repositório procura chaves inteiras. */
const CHAVE_FICTICIA = ['sk', 'proj', 'abcdefghijklmnopqrstuvwxyz012345'].join('-');

async function preparar() {
  const amb = await criarAmbiente();
  const cen = montarCenario(amb);
  const dono = new Dono(amb);
  await dono.configurar();
  await dono.entrar();
  const base = `http://127.0.0.1:${amb.porta}`;
  const postar = (token: string, corpo: unknown, extra: Record<string, string> = {}) =>
    http(amb.porta, 'POST', '/retorno', { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...extra }, JSON.stringify(corpo));
  const inicio = async () => (await dono.get('inicio')).json.retornos as any[];
  /** Tarefa pedida pelo ChatGPT e aprovada pelo dono. */
  const tarefa = async (titulo = 'Tarefa') => {
    const t = await new ClienteMcp(amb.porta, cen.tokens.chatgpt!).chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo, descricao: 'Teste fictício.' });
    assert.equal((await dono.acao('decidir_tarefa', { tarefa: t.dados.id, decisao: 'aprovar' })).status, 200);
    return t.dados.id as string;
  };
  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern');
  const passo = (id: string, acao: string, nota?: string) => claude.chamar('uah_atualizar_tarefa', { projeto: 'proj-a', tarefa_id: id, acao, ...(nota ? { nota } : {}) });
  return { amb, cen, dono, base, postar, inicio, tarefa, claude, passo, fim: async () => { await amb.fechar(); apagarPasta(amb.pasta); } };
}

/** Roda o gancho como o Claude Code roda: processo à parte, com o aviso na entrada. */
function rodarGancho(entrada: string, env: Record<string, string>): Promise<{ codigo: number | null; saida: string }> {
  return new Promise((resolver) => {
    const p = spawn(process.execPath, [GANCHO], { env: { ...process.env, ...env }, windowsHide: true });
    let saida = '';
    p.stdout.setEncoding('utf8').on('data', (t: string) => { saida += t; });
    p.on('close', (codigo) => resolver({ codigo, saida }));
    p.stdin.end(entrada);
  });
}

test('o gancho lê cada aviso do Claude Code e ignora o que não interessa', () => {
  assert.deepEqual(lerEvento({ hook_event_name: 'Stop', last_assistant_message: 'pronto', background_tasks: [] }), { origem: 'resposta', texto: 'pronto' });
  assert.equal(lerEvento({ hook_event_name: 'Stop', last_assistant_message: 'pronto', background_tasks: [{}] })?.origem, 'andamento');
  assert.equal(lerEvento({ hook_event_name: 'Stop', last_assistant_message: '  ' }), null);
  assert.deepEqual(lerEvento({ hook_event_name: 'StopFailure', error: 'rate_limit' }), { origem: 'erro', texto: 'rate_limit' });
  assert.deepEqual(lerEvento({ hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: { questions: [
    { question: 'Azul ou verde?', options: [{ label: 'Azul', description: 'mais frio' }, { label: 'Verde' }] }, { question: 'Quando?' }] } }),
  { origem: 'pergunta', texto: 'Azul ou verde?\n- Azul: mais frio\n- Verde\n\nQuando?' });
  assert.equal(lerEvento({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'x' } }), null, 'comando dele não vai ao hub');
  assert.equal(lerEvento({ hook_event_name: 'Notification', notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash' })?.texto,
    'Uma janela de confirmação está aberta para usar: Bash.');
  assert.deepEqual(lerEvento({ hook_event_name: 'Notification', notification_type: 'permission_prompt', message: 'Claude needs your permission' }),
    { origem: 'permissao', texto: 'Uma janela de confirmação está aberta.' });
  assert.equal(lerEvento({ hook_event_name: 'Notification', notification_type: 'idle_prompt', message: 'x' }), null);
  const grande = lerEvento({ hook_event_name: 'Stop', last_assistant_message: 'ç'.repeat(50_000) })!.texto;
  assert.ok(Buffer.byteLength(grande) <= 64 * 1024 && grande.includes('[texto cortado') && !grande.includes('\uFFFD'));
  assert.deepEqual(Object.keys((ganchosDaJanela() as any).hooks), ['Stop', 'StopFailure', 'PreToolUse', 'PostToolUse', 'UserPromptSubmit', 'Notification']);
});

test('o que o dono responde na janela também vai, menos o pedido com que o vigia a abriu', () => {
  const respondeu = (answers: unknown) => lerEvento({ hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion', tool_response: { answers } });
  assert.deepEqual(respondeu({ 'Azul ou verde?': 'Verde' }), { origem: 'dono', texto: 'Verde' });
  assert.equal(respondeu({ 'Cor?': 'Verde', 'Quais dias?': ['seg', 'ter'] })?.texto, 'Cor?\n→ Verde\n\nQuais dias?\n→ seg, ter');
  assert.equal(respondeu(undefined), null);
  assert.equal(lerEvento({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_response: { answers: { a: 'b' } } }), null);
  const digitou = (prompt: string) => lerEvento({ hook_event_name: 'UserPromptSubmit', prompt }, 'Pedido fixo do vigia. ');
  assert.deepEqual(digitou('pode seguir'), { origem: 'dono', texto: 'pode seguir' });
  assert.equal(digitou('Pedido fixo do vigia.'), null);
  assert.equal(digitou('<task-notification>x</task-notification>'), null);
});

test('de ponta a ponta: o programa do gancho entrega, o dono vê no Início e no projeto, e marca como visto', async () => {
  const x = await preparar();
  try {
    const id = await x.tarefa('Cache');
    const env = {
      [VARIAVEIS_DO_RETORNO.base]: x.base, [VARIAVEIS_DO_RETORNO.variavel]: 'TOKEN_FICTICIO_DO_TESTE', TOKEN_FICTICIO_DO_TESTE: x.cen.tokens.claude!,
      [VARIAVEIS_DO_RETORNO.projeto]: 'proj-a', [VARIAVEIS_DO_RETORNO.tarefas]: id,
    };
    const parar = (texto: string) => rodarGancho(JSON.stringify({ hook_event_name: 'Stop', last_assistant_message: texto }), env);
    assert.deepEqual(await parar('Olhei tudo.\n\nPosso trocar a trava? É <b>seguro</b>.'), { codigo: 0, saida: '' });
    const [r] = await x.inicio();
    assert.deepEqual([r.tipo, r.tarefa_id, r.titulo, r.agente_id, r.projeto_id, r.sala_id], ['perguntou', id, 'Cache', 'claude', 'proj-a', null]);
    assert.equal(r.conteudo, 'Olhei tudo.\n\nPosso trocar a trava? É <b>seguro</b>.');

    assert.ok((await x.passo(id, 'aceitar')).ok);
    assert.ok((await x.passo(id, 'iniciar')).ok);
    await parar('Fiz metade.');
    assert.ok((await x.passo(id, 'concluir', 'feito')).ok);
    await parar('Tudo pronto. Quer mais algo?');
    assert.deepEqual((await x.inicio()).map((y) => y.tipo), ['terminou', 'parou', 'perguntou'], 'tarefa concluída: terminou, mesmo com pergunta no fim');
    assert.equal((await x.dono.get('projeto?id=proj-a')).json.retornos.length, 3);

    const ultimo = (await x.inicio())[0].id;
    assert.equal((await x.dono.acao('marcar_retorno_visto', { retorno: ultimo })).status, 200);
    assert.deepEqual(await x.inicio(), [], 'ver o último dá por vistos os anteriores da mesma tarefa');
    assert.equal((await x.dono.acao('marcar_retorno_visto', { retorno: ultimo })).status, 400);
    assert.throws(() => x.amb.hub.ctx.banco.executar("UPDATE retornos SET conteudo = 'outro'"), /imutavel/);
    assert.throws(() => x.amb.hub.ctx.banco.executar('DELETE FROM retornos'), /imutavel/);
    assert.equal(verificarCorrente(x.amb.hub.ctx.banco).ok, true);
  } finally { await x.fim(); }
});

test('sem o hub, ou com entrada estranha, a janela segue: sai com 0 e avisa só quando perdeu um texto', async () => {
  const env = { [VARIAVEIS_DO_RETORNO.base]: 'http://127.0.0.1:1', [VARIAVEIS_DO_RETORNO.variavel]: 'TOKEN_FICTICIO_DO_TESTE', TOKEN_FICTICIO_DO_TESTE: 'x', [VARIAVEIS_DO_RETORNO.projeto]: 'proj-a' };
  const evento = JSON.stringify({ hook_event_name: 'Stop', last_assistant_message: 'texto' });
  const [fora, longe, torto] = await Promise.all([
    rodarGancho(evento, env), rodarGancho(evento, { ...env, [VARIAVEIS_DO_RETORNO.base]: 'http://exemplo.invalid' }), rodarGancho('{', env),
  ]);
  for (const r of [fora, longe]) {
    assert.equal(r!.codigo, 0);
    assert.match(JSON.parse(r!.saida).systemMessage, /só está nesta janela/);
  }
  assert.deepEqual(torto, { codigo: 0, saida: '' });
});

test('quem pode mandar, e o quê: identidade pelo token, isolamento entre projetos, credencial barrada', async () => {
  const x = await preparar();
  try {
    const id = await x.tarefa();
    const { claude, chatgpt } = x.cen.tokens as Record<string, string>;
    const corpo = { projeto: 'proj-a', tarefas: [id], origem: 'resposta', texto: 'oi' };
    assert.equal((await x.postar('uah_falso', corpo)).status, 401);
    assert.equal((await x.postar(claude!, corpo, { Origin: 'http://127.0.0.1' })).status, 403, 'navegador não entra');
    assert.equal((await http(x.amb.porta, 'GET', '/retorno', { Authorization: `Bearer ${claude}` })).status, 405);
    assert.equal((await x.postar(x.cen.tokens['so-b']!, corpo)).status, 404, 'projeto de outro');
    assert.equal((await x.postar(claude!, { ...corpo, projeto: 'proj-b' })).status, 404);
    definirAcesso(x.amb.hub.ctx, 'codex-ficticio', 'proj-a', { ler: true, enviar_mensagem: false, pedir_tarefa: false, executar_tarefa: false }, true);
    assert.equal((await x.postar(x.cen.tokens['codex-ficticio']!, corpo)).status, 403, 'quem só lê não escreve aqui');
    for (const ruim of [{ origem: 'terminou' }, { tarefas: ['x'] }, { tarefas: 'x' }, { texto: 1 }]) {
      assert.equal((await x.postar(claude!, { ...corpo, ...ruim })).status, 400, JSON.stringify(ruim));
    }
    assert.equal((await x.postar(claude!, { ...corpo, texto: 'a'.repeat(70_000) })).status, 413);
    assert.deepEqual(await x.inicio(), [], 'nada disso foi gravado');

    // Outro agente do mesmo projeto não consegue falar em nome da tarefa do Claude Code.
    assert.equal((await x.postar(chatgpt!, corpo)).status, 200);
    assert.deepEqual((await x.inicio()).map((r) => [r.agente_id, r.tarefa_id]), [['chatgpt', null]]);

    assert.equal((await x.postar(claude!, { ...corpo, texto: `a chave é ${CHAVE_FICTICIA}` })).status, 200);
    assert.match((await x.inicio())[0].conteudo, /barrado pelo hub/);
    assert.equal(JSON.stringify(x.amb.hub.ctx.banco.todos('SELECT * FROM retornos')).includes(CHAVE_FICTICIA), false);

    // Nenhuma ferramenta de agente devolve o retorno, nem ao próprio autor.
    await x.postar(claude!, { ...corpo, texto: 'MARCA-SO-DO-DONO' });
    for (const token of [claude!, chatgpt!]) {
      const c = new ClienteMcp(x.amb.porta, token, 'modern');
      for (const [nome, args] of [['uah_listar_tarefas', { papel: 'todas' }], ['uah_ler_caixa', {}], ['uah_ver_historico', {}], ['uah_situacao_aprovacao', { tarefa_id: id }]] as const) {
        const r = await c.chamar(nome, { projeto: 'proj-a', ...args });
        assert.ok(r.ok, `${nome}: ${r.texto}`);
        assert.equal(r.texto.includes('MARCA-SO-DO-DONO'), false, nome);
      }
    }
  } finally { await x.fim(); }
});

test('trabalho em segundo plano não avisa; janela fechada avisa só se a tarefa ficou pela metade', async () => {
  const x = await preparar();
  const raiz = mkdtempSync(join(tmpdir(), 'uah-retorno-'));
  try {
    mkdirSync(join(raiz, 'app'));
    writeFileSync(join(raiz, 'app', 'uah-projeto.json'), JSON.stringify({ projeto: 'proj-a' }));
    let fechar = () => {};
    let recebidas: string[] = [];
    const abrir: AbrirJanela = (_pasta, _projeto, _pedido, _modo, tarefas) => { recebidas = tarefas; return { aoFechar: (fn) => { fechar = fn; } }; };
    const op = { base: x.base, token: x.cen.tokens.claude!, raiz, estado: novoEstado(), agora: () => x.amb.relogio.t, abrir, log: () => {} };
    const esperar = async (n: number) => {
      for (let i = 0; i < 200 && (await x.inicio()).length < n; i++) await new Promise((r) => setTimeout(r, 10));
      return x.inicio();
    };

    const t1 = await x.tarefa('Um');
    assert.deepEqual(await rodada(op), ['proj-a']);
    assert.deepEqual(recebidas, [t1], 'a janela sabe de quais tarefas é');
    assert.ok(await enviarRetorno(x.base, op.token, 'proj-a', [t1], { origem: 'andamento', texto: 'rodando os testes' }));
    assert.deepEqual(await x.inicio(), []);
    assert.equal((await x.dono.get('projeto?id=proj-a')).json.retornos.length, 1);
    fechar();
    assert.deepEqual((await esperar(1)).map((r) => [r.tipo, r.tarefa_id]), [['fechou', t1]]);

    const t2 = await x.tarefa('Dois');
    assert.deepEqual(await rodada(op), ['proj-a']);
    for (const [acao, nota] of [['aceitar'], ['iniciar'], ['concluir', 'feito']] as [string, string?][]) assert.ok((await x.passo(t2, acao, nota)).ok);
    fechar();
    await new Promise((r) => setTimeout(r, 150));
    assert.equal((await x.inicio()).length, 1, 'terminou antes de fechar: nada a avisar');

    // A pergunta com opções também abre uma confirmação; a permissão de verdade, mais tarde, avisa.
    const mandar = (origem: 'pergunta' | 'permissao') => enviarRetorno(x.base, op.token, 'proj-a', [t2], { origem, texto: 'x' });
    assert.ok(await mandar('pergunta'));
    assert.ok(await mandar('permissao'));
    assert.equal((await x.inicio()).length, 2);
    x.amb.relogio.t += 60_000;
    assert.ok(await mandar('permissao'));
    assert.deepEqual((await x.inicio()).map((r) => r.tipo), ['permissao', 'perguntou', 'fechou']);
  } finally { await x.fim(); apagarPasta(raiz); }
});

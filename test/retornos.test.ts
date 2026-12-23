// F-36: o que o Claude Code perguntou ou respondeu na janela do vigia chega ao painel do dono, e só a ele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { apagarPasta, criarAmbiente, montarCenario, ClienteMcp, Dono, http } from './ajuda.ts';
import { enviarRetorno, lerEvento, PREFIXO_DA_RESPOSTA, saidaDaPergunta, VARIAVEIS_DO_RETORNO } from '../src/gancho-retorno.ts';
import { execucaoDaTarefa, respostaDaTarefa } from '../src/dominio/retornos.ts';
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
function rodarGancho(entrada: string, env: Record<string, string>, ...papel: string[]): Promise<{ codigo: number | null; saida: string; erro: string }> {
  return new Promise((resolver) => {
    const p = spawn(process.execPath, [GANCHO, ...papel], { env: { ...process.env, ...env }, windowsHide: true });
    let saida = '';
    let erro = '';
    p.stdout.setEncoding('utf8').on('data', (t: string) => { saida += t; });
    p.stderr.setEncoding('utf8').on('data', (t: string) => { erro += t; });
    p.on('close', (codigo) => resolver({ codigo, saida, erro }));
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
  const { hooks } = ganchosDaJanela() as any;
  assert.deepEqual(Object.keys(hooks), ['Stop', 'StopFailure', 'PreToolUse', 'PostToolUse', 'PermissionRequest', 'UserPromptSubmit', 'Notification']);
  assert.deepEqual(hooks.PermissionRequest.map((g: any) => g.matcher), ['AskUserQuestion'], 'permissão de verdade nunca é dada pelo painel');
  assert.equal(hooks.Stop[1].hooks[0].asyncRewake, true, 'a espera não prende a janela');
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
    assert.deepEqual(await parar('Olhei tudo.\n\nPosso trocar a trava? É <b>seguro</b>.'), { codigo: 0, saida: '', erro: '' });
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
  assert.deepEqual(torto, { codigo: 0, saida: '', erro: '' });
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

// ---------- Etapa 2: o dono responde pelo painel ----------

const evt = (hook_event_name: string, extra: Record<string, unknown>) => JSON.stringify({ hook_event_name, session_id: 'sessao-1', ...extra });

test('resposta pelo painel: o gancho em espera a leva à janela, uma vez, na parada e na pergunta com opções', async () => {
  const x = await preparar();
  try {
    const id = await x.tarefa('Cache');
    const env = {
      [VARIAVEIS_DO_RETORNO.base]: x.base, [VARIAVEIS_DO_RETORNO.variavel]: 'TOKEN_FICTICIO_DO_TESTE', TOKEN_FICTICIO_DO_TESTE: x.cen.tokens.claude!,
      [VARIAVEIS_DO_RETORNO.projeto]: 'proj-a', [VARIAVEIS_DO_RETORNO.tarefas]: id,
    };
    const esperando = async () => {
      for (let i = 0; i < 100; i++) {
        const [r] = await x.inicio();
        if (r?.resposta === 'esperando') return r;
        await new Promise((f) => setTimeout(f, 100));
      }
      throw new Error('o gancho não ficou esperando');
    };

    const parada = evt('Stop', { last_assistant_message: 'Sigo com a trava?', background_tasks: [] });
    const espera1 = rodarGancho(parada, env, 'esperar');
    assert.deepEqual(await rodarGancho(parada, env), { codigo: 0, saida: '', erro: '' });
    const r1 = await esperando();
    assert.deepEqual(respostaDaTarefa(x.amb.hub.ctx, id), { retorno: r1.id, situacao: 'esperando' });
    const texto = 'Sim: "siga" & use 100% da trava.\nSó isso, São João.';
    assert.equal((await x.dono.acao('responder_retorno', { retorno: r1.id, texto: `  ${texto}\n` })).status, 200);
    assert.notEqual((await x.dono.acao('responder_retorno', { retorno: r1.id, texto: 'outra' })).status, 200, 'uma resposta por retorno');
    assert.deepEqual(await espera1, { codigo: 2, saida: '', erro: PREFIXO_DA_RESPOSTA + texto });
    assert.deepEqual(await x.inicio(), [], 'entregue: sai do Início');
    x.amb.relogio.t += 1000;

    const tool_input = { questions: [{ question: 'Azul ou verde?', header: 'Cor', options: [{ label: 'Azul' }, { label: 'Verde' }] }] };
    const pergunta = { tool_name: 'AskUserQuestion', tool_input };
    await rodarGancho(evt('PreToolUse', pergunta), env);
    const espera2 = rodarGancho(evt('PermissionRequest', pergunta), env, 'esperar');
    const r2 = await esperando();
    // O aviso de permissão que acompanha a pergunta não derruba a espera.
    x.amb.relogio.t += 60_000;
    await rodarGancho(evt('Notification', { notification_type: 'permission_prompt', message: 'Claude needs your permission' }), env);
    for (let i = 0; i < 100 && respostaDaTarefa(x.amb.hub.ctx, id)?.situacao !== 'esperando'; i++) await new Promise((f) => setTimeout(f, 100));
    assert.equal((await x.dono.acao('responder_retorno', { retorno: r2.id, texto: 'Roxo' })).status, 200);
    const saida = JSON.parse((await espera2).saida).hookSpecificOutput;
    assert.deepEqual(saida, { hookEventName: 'PermissionRequest', decision: { behavior: 'allow', updatedInput: { ...tool_input, answers: { 'Azul ou verde?': 'Roxo' } } } });
    await rodarGancho(evt('PostToolUse', { ...pergunta, tool_response: { answers: { 'Azul ou verde?': 'Roxo' } } }), env);

    const ditos = execucaoDaTarefa(x.amb.hub.ctx, id).filter((p) => p.tipo !== 'aprovada').map((p) => [p.tipo, p.conteudo]);
    assert.deepEqual(ditos.filter(([t]) => t !== 'permissao'), [
      ['perguntou', 'Sigo com a trava?'], ['respondeu_painel', texto], ['perguntou', 'Azul ou verde?\n- Azul\n- Verde'], ['respondeu_painel', 'Roxo'],
    ], 'a resposta aparece uma vez só, sem repetir como dada na janela');
    assert.equal(verificarCorrente(x.amb.hub.ctx.banco).ok, true);
  } finally { await x.fim(); }
});

test('quem recebe a resposta: só o agente e o gancho certos; conversa que seguiu, janela sumida e credencial são recusadas', async () => {
  const x = await preparar();
  try {
    const id = await x.tarefa();
    const { claude, chatgpt } = x.cen.tokens as Record<string, string>;
    const [J1, J2, E1, E2] = ['a', 'b', 'c', 'd'].map((l) => l.repeat(32)) as [string, string, string, string];
    const falar = async (texto: string, janela = J1, origem = 'resposta') =>
      (await x.postar(claude!, { projeto: 'proj-a', tarefas: [id], origem, texto, janela })).json.retorno as number;
    const esperar = (retorno: number, espera = E1, token = claude!, projeto = 'proj-a') => http(x.amb.porta, 'POST', '/retorno/esperar',
      { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, JSON.stringify({ projeto, retorno, espera }));
    const responder = (retorno: number, texto = 'sim') => x.dono.acao('responder_retorno', { retorno, texto });

    const r1 = await falar('Posso?');
    assert.equal((await responder(r1)).status, 409, 'ninguém esperando: não guarda resposta que não chega');
    assert.deepEqual((await esperar(r1)).json, { estado: 'espera' });
    assert.equal((await esperar(r1, E1, 'uah_falso')).status, 401);
    assert.equal((await esperar(r1, E1, chatgpt!)).status, 404, 'outro agente do mesmo projeto');
    assert.equal((await esperar(r1, E1, x.cen.tokens['so-b']!)).status, 404);
    assert.equal((await esperar(r1, 'x')).status, 400);
    assert.equal((await esperar(999)).status, 404);
    for (const ruim of ['', '   ', 'a'.repeat(4001), `use ${CHAVE_FICTICIA}`, 'a\u0007b']) assert.notEqual((await responder(r1, ruim)).status, 200, ruim.slice(0, 10));
    await falar('de outra janela', J2);
    assert.equal((await responder(r1, 'MARCA-DA-RESPOSTA')).status, 200, 'a outra janela não atrapalha');
    assert.equal((await x.inicio()).find((r) => r.id === r1).resposta, 'enviando');
    for (const token of [claude!, chatgpt!]) {
      const h = await new ClienteMcp(x.amb.porta, token, 'modern').chamar('uah_ver_historico', { projeto: 'proj-a' });
      assert.ok(h.ok && !h.texto.includes('MARCA-DA-RESPOSTA'), 'a resposta não vai para as ferramentas');
    }
    assert.deepEqual((await esperar(r1)).json, { estado: 'resposta', texto: 'MARCA-DA-RESPOSTA' });
    assert.deepEqual((await esperar(r1)).json, { estado: 'resposta', texto: 'MARCA-DA-RESPOSTA' }, 'o mesmo gancho pode repetir');
    assert.deepEqual((await esperar(r1, E2)).json, { estado: 'encerrada' }, 'outro gancho não leva');
    assert.throws(() => x.amb.hub.ctx.banco.executar("UPDATE respostas_do_dono SET texto = 'outro'"), /imutavel/);
    assert.throws(() => x.amb.hub.ctx.banco.executar('DELETE FROM respostas_do_dono'), /imutavel/);

    // O dono respondeu na própria janela: a espera antiga acaba e o painel não oferece mais.
    const r2 = await falar('E agora?');
    await esperar(r2);
    await falar('pode', J1, 'dono');
    assert.deepEqual((await esperar(r2)).json, { estado: 'encerrada' });
    assert.equal((await responder(r2)).status, 409);

    // A janela sumiu depois da resposta: o painel diz que ela não chegou.
    const r3 = await falar('Última?');
    await esperar(r3);
    assert.equal((await responder(r3)).status, 200);
    x.amb.relogio.t += 20_000;
    assert.deepEqual(respostaDaTarefa(x.amb.hub.ctx, id), { retorno: r3, situacao: 'perdida' });
    assert.equal(execucaoDaTarefa(x.amb.hub.ctx, id).filter((p) => p.tipo === 'respondeu_painel').length, 1, 'só a que foi entregue entra na conversa');
  } finally { await x.fim(); }
});

test('várias perguntas de uma vez: o mesmo texto vai em todas, dizendo que é um só', () => {
  const s = saidaDaPergunta({ questions: [{ question: 'A?' }, { question: 'B?' }] }, 'sim e não') as any;
  const unica = 'Resposta única do dono para todas as perguntas: sim e não';
  assert.deepEqual(s.hookSpecificOutput.decision.updatedInput.answers, { 'A?': unica, 'B?': unica });
});

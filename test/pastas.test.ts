// F-23: lista de pastas (só nomes, só para quem o dono liberou, sem revelar projeto alheio), ligar-pasta e vigia.
// F-25: o vigia também abre a janela com mensagem não lida.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarAmbiente, montarCenario, ClienteMcp, Dono, apagarPasta, type Ambiente, type Cenario } from './ajuda.ts';
import { FERRAMENTA_PASTAS } from '../src/http/mcp.ts';
import { ligarPasta, manifestoDaPasta } from '../src/dominio/pastas.ts';
import { ARGUMENTOS_ESCRIBA, decidirAberturas, novoEstado, pedidoPara, rodada, ErroDoHub, type AbrirJanela, type ModoJanela } from '../src/vigia.ts';

let amb: Ambiente;
let cen: Cenario;
let dono: Dono;
let raiz: string;
let temAtalho = false;

before(async () => {
  amb = await criarAmbiente();
  cen = montarCenario(amb);
  dono = new Dono(amb);
  await dono.configurar();
  assert.equal((await dono.entrar()).status, 200);
  raiz = mkdtempSync(join(tmpdir(), 'uah-pastas-'));
  for (const p of ['app-a', 'app-b', 'sem-manifesto', 'zz-manifesto-ruim', '.oculta', '$sistema']) mkdirSync(join(raiz, p));
  writeFileSync(join(raiz, 'app-a', 'uah-projeto.json'), JSON.stringify({ projeto: 'proj-a' }));
  writeFileSync(join(raiz, 'app-b', 'uah-projeto.json'), JSON.stringify({ projeto: 'proj-b' }));
  writeFileSync(join(raiz, 'zz-manifesto-ruim', 'uah-projeto.json'), '{ isto não é JSON');
  writeFileSync(join(raiz, 'nota.txt'), 'arquivo solto, não é pasta');
  try {
    symlinkSync(join(raiz, 'app-a'), join(raiz, 'atalho'), 'junction');
    temAtalho = true;
  } catch { /* sistema sem junção: o caso do atalho fica sem teste */ }
});
after(async () => {
  await amb.fechar();
  apagarPasta(amb.pasta);
  apagarPasta(raiz);
});

function configurar(pasta: string | null, agentes: string[]): void {
  amb.hub.ctx.config.pastaProjetos = pasta;
  amb.hub.ctx.config.agentesQueVeemPastas = agentes;
}

test('lista de pastas desligada por padrão: a ferramenta nem aparece', async () => {
  configurar(null, []);
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  assert.ok(!(await chatgpt.ferramentas()).includes(FERRAMENTA_PASTAS));
  assert.equal((await chatgpt.chamar(FERRAMENTA_PASTAS)).ok, false);
});

test('só nomes de subpastas comuns; projeto marcado só com acesso; agente fora da lista não vê', async () => {
  configurar(raiz, ['chatgpt']);
  const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
  assert.ok((await chatgpt.ferramentas()).includes(FERRAMENTA_PASTAS));
  const r = await chatgpt.chamar(FERRAMENTA_PASTAS);
  assert.ok(r.ok, r.texto);
  assert.deepEqual(r.dados.pastas.map((p: { nome: string }) => p.nome), ['app-a', 'app-b', 'sem-manifesto', 'zz-manifesto-ruim'],
    'sem arquivo solto, pasta oculta, pasta de sistema nem atalho');
  const porNome = Object.fromEntries(r.dados.pastas.map((p: { nome: string; projeto_do_hub: string | null }) => [p.nome, p.projeto_do_hub]));
  assert.equal(porNome['app-a'], 'proj-a');
  assert.equal(porNome['app-b'], null, 'proj-b é de outro agente: a pasta sai como pasta comum (isolamento)');
  assert.equal(porNome['zz-manifesto-ruim'], null);
  assert.ok(!r.texto.includes(raiz) && !r.texto.includes('proj-b'), 'nem o caminho nem o projeto alheio saem do hub');

  const claude = new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern');
  assert.ok(!(await claude.ferramentas()).includes(FERRAMENTA_PASTAS));
  assert.equal((await claude.chamar(FERRAMENTA_PASTAS)).ok, false);

  const ev = amb.hub.ctx.banco.um<{ detalhe: string; seguranca: number }>("SELECT detalhe, seguranca FROM eventos WHERE acao = 'pastas_listadas' ORDER BY seq DESC LIMIT 1");
  assert.equal(ev?.seguranca, 1);
  assert.ok(!String(ev?.detalhe).includes('app-a'), 'o histórico guarda a quantidade, não os nomes');
});

test('pasta de projetos que não existe: recusa clara, sem caminho na resposta', async () => {
  const sumida = join(raiz, 'nao-existe');
  configurar(sumida, ['chatgpt']);
  const r = await new ClienteMcp(amb.porta, cen.tokens.chatgpt!).chamar(FERRAMENTA_PASTAS);
  assert.equal(r.ok, false);
  assert.match(r.texto, /não existe ou o hub não tem acesso/);
  assert.ok(!r.texto.includes(sumida));
  configurar(null, []);
});

test('ligar-pasta: cria os dois arquivos, nunca sobrescreve e recusa caminho, atalho e pasta oculta', () => {
  const r = ligarPasta({ raiz, nome: 'sem-manifesto', projeto: 'proj-a', porta: 3070 });
  assert.deepEqual(r.criados.sort(), ['.mcp.json', 'uah-projeto.json']);
  assert.equal(manifestoDaPasta(join(raiz, 'sem-manifesto')), 'proj-a');
  const mcp = readFileSync(join(raiz, 'sem-manifesto', '.mcp.json'), 'utf8');
  assert.match(mcp, /\$\{UAH_TOKEN_CLAUDE\}/, 'só o nome da variável');
  assert.match(mcp, /http:\/\/127\.0\.0\.1:3070\/mcp/);

  // A pasta app-b já tem manifesto de outro projeto: fica como está e o comando avisa.
  const b = ligarPasta({ raiz, nome: 'app-b', projeto: 'proj-a', porta: 3070 });
  assert.deepEqual(b.mantidos, ['uah-projeto.json']);
  assert.equal(b.divergente, true);
  assert.equal(manifestoDaPasta(join(raiz, 'app-b')), 'proj-b', 'não sobrescreveu');

  for (const nome of ['..', '../app-a', '.oculta', 'nao-existe', ...(temAtalho ? ['atalho'] : [])]) {
    assert.throws(() => ligarPasta({ raiz, nome, projeto: 'proj-a', porta: 3070 }), /não é uma subpasta comum/, nome);
  }
  assert.throws(() => ligarPasta({ raiz, nome: 'app-a', projeto: 'Proj A', porta: 3070 }), /Identificador do projeto inválido/);
  assert.throws(() => ligarPasta({ raiz, nome: 'app-a', projeto: 'proj-a', porta: 3070, variavel: 'x; rm' }), /Nome de variável inválido/);
});

test('vigia: uma janela por projeto, o mesmo item não repete e no máximo 3 por hora, somando tarefas e mensagens', () => {
  const estado = novoEstado();
  const agora = Date.parse('2026-12-21T12:00:00Z');
  const c = (projeto: string, ...tarefas: string[]) => ({ projeto, pasta: `C:/p/${projeto}`, tarefas, mensagens: [] as string[] });
  const m = (projeto: string, ...mensagens: string[]) => ({ projeto, pasta: `C:/p/${projeto}`, tarefas: [] as string[], mensagens });
  assert.deepEqual(decidirAberturas(estado, [c('a', 't1')], agora).map((x) => x.projeto), ['a']);
  assert.deepEqual(decidirAberturas(estado, [m('a', 'm1')], agora)[0]?.mensagens, ['m1'], 'mensagem sozinha também abre (F-25)');
  estado.abertas.add('a');
  assert.deepEqual(decidirAberturas(estado, [c('a', 't2')], agora), [], 'projeto com janela aberta');
  estado.abertas.delete('a');
  estado.itensVistos.add('m1');
  assert.deepEqual(decidirAberturas(estado, [m('a', 'm1')], agora), [], 'mensagem que já abriu janela');
  estado.itensVistos.add('t1');
  assert.deepEqual(decidirAberturas(estado, [c('a', 't1')], agora), [], 'tarefa que já abriu janela');
  assert.deepEqual(decidirAberturas(estado, [c('a', 't1', 't2')], agora)[0]?.tarefas, ['t2']);
  estado.aberturas.push(agora - 10_000, agora - 20_000);
  assert.deepEqual(decidirAberturas(estado, [m('b', 'x'), c('c', 'y')], agora).map((x) => x.projeto), ['b'], 'terceira da hora, somando mensagem e tarefa');
  assert.equal(decidirAberturas(estado, [c('b', 'x')], agora + 3_600_000).length, 1, 'passada a hora, libera');

  // F-26: tarefa e mensagem juntas abrem a janela de tarefa só com a tarefa; a mensagem espera a janela escriba.
  const juntas = { projeto: 'j', pasta: 'C:/p/j', tarefas: ['t9'], mensagens: ['m9'] };
  const [aberta] = decidirAberturas(novoEstado(), [juntas], agora);
  assert.deepEqual([aberta?.tarefas, aberta?.mensagens], [['t9'], []]);
});

test('modo escriba: poderes fixos e sem caractere que o cmd interprete (F-26)', () => {
  const a = ARGUMENTOS_ESCRIBA;
  assert.match(a, /--permission-mode dontAsk/, 'o que não está liberado é recusado sozinho');
  assert.match(a, /--tools "Read,Glob,Grep,Edit,Write"/, 'sem Bash, internet nem outras ferramentas embutidas');
  assert.match(a, /--allowedTools "Read Glob Grep Edit\(\*\*\/\*\.md\) mcp__uah"/, 'lê livremente e escreve só em .md');
  const barradas = /--disallowedTools "([^"]*)"/.exec(a)?.[1] ?? '';
  for (const item of ['Bash', 'WebFetch', 'WebSearch', 'Edit(AGENTS.md)', 'Edit(CLAUDE.md)', 'Edit(.claude/**)', 'Edit(.agents/**)', 'Edit(.codex/**)',
    'mcp__uah__uah_criar_tarefa', 'mcp__uah__uah_atualizar_tarefa']) {
    assert.ok(barradas.split(' ').includes(item), `deve barrar ${item}`);
  }
  assert.doesNotMatch(a, /[%^&<>|]|[^\x20-\x7e]/, 'constante fixa, sem nada que o cmd interprete');
  assert.match(pedidoPara(false, true), /so de conversa e registro/);
  assert.doesNotMatch(pedidoPara(true, false), /so de conversa e registro/, 'a janela de tarefa não é escriba');
});

test('vigia: o pedido da janela é fixo, diz o que chegou e não tem caractere que o cmd interprete', () => {
  for (const [t, msg] of [[true, false], [false, true], [true, true]] as const) {
    const p = pedidoPara(t, msg);
    assert.doesNotMatch(p, /["%^&<>|]|[^\x20-\x7e]/, 'sem aspas, %, ^, &, redirecionamento nem acento');
    assert.equal(p.includes('uah_listar_tarefas'), t);
    assert.equal(p.includes('uah_ler_caixa'), msg);
    assert.equal(p.includes('escopo_aprovado true'), t, 'a janela de mensagem não fala em escopo já aprovado (F-37)');
    assert.match(p, /pode ser fechada/);
  }
});

test('vigia de ponta a ponta: só abre depois da aprovação, na pasta certa, uma vez; hub fora não abre nada', async () => {
  const pastaVigia = mkdtempSync(join(tmpdir(), 'uah-vigia-'));
  try {
    mkdirSync(join(pastaVigia, 'meu-app'));
    mkdirSync(join(pastaVigia, 'outro'));
    writeFileSync(join(pastaVigia, 'meu-app', 'uah-projeto.json'), JSON.stringify({ projeto: 'proj-a' }));
    writeFileSync(join(pastaVigia, 'outro', 'uah-projeto.json'), JSON.stringify({ projeto: 'proj-b' })); // claude sem acesso

    const abertas: { pasta: string; projeto: string; pedido: string; modo: ModoJanela; fechar: (falhou?: boolean) => void }[] = [];
    const abrir: AbrirJanela = (pasta, projeto, pedido, modo) => {
      let aoFechar = (_falhou?: boolean) => {};
      abertas.push({ pasta, projeto, pedido, modo, fechar: (falhou?: boolean) => aoFechar(falhou) });
      return { aoFechar: (fn) => { aoFechar = fn; } };
    };
    const estado = novoEstado();
    const op = {
      base: `http://127.0.0.1:${amb.porta}`, token: cen.tokens.claude!, raiz: pastaVigia, estado,
      agora: () => amb.relogio.t, abrir, log: () => {},
    };

    const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
    const t1 = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'Tarefa do vigia', descricao: 'Teste fictício.' });
    assert.ok(t1.ok, t1.texto);
    assert.deepEqual(await rodada(op), [], 'tarefa ainda proposta: nada abre');

    assert.equal((await dono.acao('decidir_tarefa', { tarefa: t1.dados.id, decisao: 'aprovar' })).status, 200);
    assert.deepEqual(await rodada(op), ['proj-a']);
    assert.equal(abertas.length, 1);
    assert.equal(abertas[0]!.pasta, join(pastaVigia, 'meu-app'));
    assert.deepEqual(await rodada(op), [], 'janela aberta: não abre outra');

    abertas[0]!.fechar();
    assert.deepEqual(await rodada(op), [], 'fechou sem aceitar: a mesma tarefa não reabre');

    const t2 = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'Segunda', descricao: 'Teste fictício.' });
    assert.equal((await dono.acao('decidir_tarefa', { tarefa: t2.dados.id, decisao: 'aprovar' })).status, 200);
    assert.deepEqual(await rodada(op), ['proj-a'], 'tarefa nova aprovada abre de novo');
    assert.match(abertas[1]!.pedido, /uah_listar_tarefas/);
    assert.deepEqual([abertas[0]!.modo, abertas[1]!.modo], ['completo', 'completo'], 'tarefa aprovada: janela com os poderes de hoje');
    abertas[1]!.fechar();

    // F-25: mensagem não lida também abre, com o pedido de ler a caixa; com --so-tarefas, não.
    const msg = await chatgpt.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'pergunta', conteudo: 'Do que se trata o projeto?' });
    assert.ok(msg.ok, msg.texto);
    const soTarefasVistas = () => {
      const e = novoEstado();
      e.itensVistos.add(t1.dados.id);
      e.itensVistos.add(t2.dados.id);
      return e;
    };
    assert.deepEqual(await rodada({ ...op, estado: soTarefasVistas(), mensagens: false, abrir: () => assert.fail('--so-tarefas abriu') }), [],
      '--so-tarefas ignora a mensagem');
    assert.deepEqual(await rodada(op), ['proj-a'], 'mensagem nova abre a janela');
    assert.equal(abertas[2]!.modo, 'escriba', 'mensagem abre a janela escriba (F-26)');
    assert.match(abertas[2]!.pedido, /uah_ler_caixa/);
    assert.doesNotMatch(abertas[2]!.pedido, /uah_listar_tarefas/, 'sem tarefa nova, o pedido fala só da mensagem');
    assert.ok(!abertas[2]!.pedido.includes('Do que se trata'), 'o conteúdo da mensagem não entra no comando');
    abertas[2]!.fechar();
    assert.deepEqual(await rodada(op), [], 'a mesma mensagem não reabre');

    const claude = new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern');
    const caixa = await claude.chamar('uah_ler_caixa', { projeto: 'proj-a' });
    assert.equal(caixa.dados.nao_lidas, 1, 'o vigia leu a caixa sem marcar como lida');
    assert.ok((await claude.chamar('uah_marcar_lida', { projeto: 'proj-a', mensagem_id: msg.dados.id })).ok);
    assert.deepEqual(await rodada({ ...op, estado: soTarefasVistas(), abrir: () => assert.fail('mensagem lida não abre janela') }), []);

    // F-26: tarefa aprovada e mensagem ao mesmo tempo. Abre a janela completa só com a tarefa; a mensagem, que pode
    // trazer texto de agente, espera a janela escriba depois que a primeira fechar.
    const t3 = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'Terceira', descricao: 'Teste fictício.' });
    assert.equal((await dono.acao('decidir_tarefa', { tarefa: t3.dados.id, decisao: 'aprovar' })).status, 200);
    const m2 = await chatgpt.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'pergunta', conteudo: 'Segunda pergunta fictícia.' });
    assert.ok(m2.ok, m2.texto);
    const juntos = soTarefasVistas();
    const antes = abertas.length;
    assert.deepEqual(await rodada({ ...op, estado: juntos }), ['proj-a']);
    const jTarefa = abertas[antes]!;
    assert.equal(jTarefa.modo, 'completo');
    assert.doesNotMatch(jTarefa.pedido, /uah_ler_caixa/, 'a janela com poderes de alteração não recebe o pedido de ler mensagens');
    jTarefa.fechar();
    assert.deepEqual(await rodada({ ...op, estado: juntos }), ['proj-a'], 'a mensagem que esperou abre a janela escriba');
    assert.equal(abertas[antes + 1]!.modo, 'escriba');
    abertas[antes + 1]!.fechar();

    await assert.rejects(rodada({ ...op, estado: novoEstado(), base: 'http://127.0.0.1:1' }), (e) => e instanceof ErroDoHub && e.tipo === 'fora_do_ar');
    await assert.rejects(rodada({ ...op, estado: novoEstado(), token: 'token-errado' }), (e) => e instanceof ErroDoHub && e.tipo === 'token');
    assert.equal(abertas.length, 5, 'erro do hub não abre janela');

    // F-46: janela que falha ao abrir não conta como atendida.
    const comFalha = { ...op, estado: novoEstado() };
    assert.deepEqual(await rodada(comFalha), ['proj-a']);
    abertas.at(-1)!.fechar(true);
    assert.deepEqual(await rodada(comFalha), ['proj-a'], 'o vigia tenta de novo');
    abertas.at(-1)!.fechar();
    assert.ok(!(await rodada(comFalha)).length || abertas.at(-1)!.modo === 'escriba', 'janela que abriu não é repetida');
  } finally {
    apagarPasta(pastaVigia);
  }
});

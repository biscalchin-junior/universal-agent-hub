// Uso das assinaturas (F-32): leitura das respostas, trava contra gasto, o que chega ao hub e as rotas. Os programas são FALSOS
// e imitam o formato real, visto em 22/12/2026 (Claude Code 2.1.356, Codex 0.180.0-alpha.5). Nenhum teste gasta cota.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apagarPasta, criarAmbiente, Dono, http, montarCenario } from './ajuda.ts';
import { ARGUMENTOS_USO_CODEX, argumentosUsoClaude, atenderUso, criarConsulta, lerRenovacao, lerUsoClaude, lerUsoCodex, type OpcoesUso } from '../src/uso-assinaturas.ts';
import { conferirLeitura, FALHAS_DO_USO, UsoDasAssinaturas } from '../src/dominio/uso.ts';
// @ts-ignore módulo JS do navegador, usado igual nos testes
import { avisoDoLogin, avisosDeCota, diaEHora, linhasDoUso, rodapeDoUso } from '../src/painel/uso.js';
import { ErroUAH } from '../src/dominio/erros.ts';
import { criarAgente } from '../src/dominio/agentes.ts';

const AGORA = Date.parse('2026-12-23T00:30:00Z');
const TEXTO = `You are currently using your subscription to power your Claude Code usage

Current session: 50% used · 2h 56m of 5h · resets Dec 22, 10pm (America/Cuiaba)
Current week (all models): 69% used · day 6 of 7 · resets Dec 24, 5am (America/Cuiaba)

What's contributing to your usage?
  70%  Start fresh when you switch tasks
  Top skills: /habilidade-secreta 5%
  Top MCP servers: conexao-secreta 2%`;
const CLAUDE = { type: 'result', subtype: 'success', is_error: false, num_turns: 0, local_command: 'usage', result: TEXTO, credential_expires_at: '2026-12-28T08:39:53.820Z' };
const CODEX = {
  accountId: 'conta-secreta', rateLimitsByLimitId: null,
  rateLimits: { limitId: 'codex', planType: 'plano-secreto', primary: { usedPercent: 21, windowDurationMins: 43200, resetsAt: 1799725853 }, secondary: null },
};
const LEITURAS = {
  claude: { janelas: [{ nome: 'sessão', usado: 50, renova_em: '2026-12-23T02:00:00.000Z' }, { nome: 'semana', usado: 69, renova_em: '2026-12-24T09:00:00.000Z' }], login_vence_em: '2026-12-28T08:39:53.820Z' },
  codex: { janelas: [{ nome: '30 dias', usado: 21, renova_em: '2027-01-12T03:50:53.000Z' }], login_vence_em: null },
};
const recusa = (fn: () => unknown, codigo = 'entrada') => assert.throws(fn, (e: unknown) => e instanceof ErroUAH && e.codigo === codigo);

let pasta: string;
let script: string;
let n = 0;
before(() => {
  pasta = mkdtempSync(join(tmpdir(), 'uah-uso-teste-'));
  script = join(pasta, 'falso.mjs');
  writeFileSync(script, `
import { appendFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
const [controle, programa, ...args] = process.argv.slice(2);
const c = JSON.parse(readFileSync(controle, 'utf8'));
const anota = (o) => appendFileSync(c.diario, JSON.stringify({ programa, ...o }) + '\\n');
anota({ args, env: Object.keys(process.env) });
if (c[programa + 'Preso']) { setInterval(() => {}, 1000); await new Promise(() => {}); }
if (programa === 'claude') { console.log(typeof c.claude === 'string' ? c.claude : JSON.stringify(c.claude)); process.exit(0); }
const diz = (o) => console.log(JSON.stringify(o));
for await (const l of createInterface({ input: process.stdin })) {
  const m = JSON.parse(l);
  anota({ metodo: m.method });
  if (c.codexTexto) console.log(c.codexTexto);
  diz({ method: 'skills/changed', params: {} });
  diz({ id: 2, method: 'pedido/do-servidor' });
  if (m.id === 1) diz({ id: 1, result: {} });
  if (m.id === 2) diz(c.codexErro ? { id: 2, error: { message: c.codexErro } } : { id: 2, result: c.codex });
}
`);
});
after(() => apagarPasta(pasta));

function montar(controle: Record<string, unknown> = {}, extra: Partial<OpcoesUso> = {}) {
  const base = join(pasta, `caso-${++n}`);
  const mudar = (c: Record<string, unknown>) => writeFileSync(`${base}.json`, JSON.stringify({ diario: `${base}.jsonl`, claude: CLAUDE, codex: CODEX, ...c }));
  mudar(controle);
  const consultar = criarConsulta({ modeloLeve: 'leve', agora: () => AGORA, achar: (p) => ({ exe: process.execPath, prefixo: [script, `${base}.json`, p] }), ...extra });
  const chamadas = (): any[] => (existsSync(`${base}.jsonl`) ? readFileSync(`${base}.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
  return { consultar, mudar, chamadas, rodouClaude: () => chamadas().filter((x) => x.programa === 'claude').length };
}

test('uso: lê as duas respostas e só deixa sair nome da janela, porcentagem e datas', async () => {
  const { consultar, chamadas } = montar({}, { env: { ...process.env, OPENAI_API_KEY: 'x', ANTHROPIC_API_KEY: 'x', UAH_TOKEN_VIGIA_SALA: 'x' } });
  const r = await consultar();
  assert.deepEqual(r, LEITURAS);
  assert.ok(!/secret/.test(JSON.stringify(r)));
  assert.deepEqual(chamadas().filter((c) => c.metodo).map((c) => c.metodo), ['initialize', 'initialized', 'account/rateLimits/read']);
  for (const c of chamadas().filter((x) => x.args)) {
    assert.deepEqual(c.args, c.programa === 'claude' ? argumentosUsoClaude('leve') : ARGUMENTOS_USO_CODEX);
    assert.deepEqual(c.env.filter((k: string) => /OPENAI|ANTHROPIC|UAH/i.test(k)), []);
  }
});

test('uso: argumentos fixos, sem ferramentas e com o modelo leve', () => {
  const a = argumentosUsoClaude('leve');
  assert.deepEqual(a.slice(0, 4), ['-p', '/usage', '--tools', '']);
  assert.equal(a[a.indexOf('--model') + 1], 'leve');
  assert.equal(a[a.indexOf('--setting-sources') + 1], '');
  for (const x of ['--strict-mcp-config', '--no-session-persistence']) assert.ok(a.includes(x), x);
  assert.equal(ARGUMENTOS_USO_CODEX[ARGUMENTOS_USO_CODEX.indexOf('--forced-login-method') + 1], 'chatgpt');
});

test('uso: trava contra gasto: sem a marca de comando interno, o Claude não é mais chamado', async () => {
  const casos: Record<string, unknown>[] = [
    { claude: { ...CLAUDE, local_command: undefined } }, { claude: { ...CLAUDE, num_turns: 1 } }, { claude: { ...CLAUDE, num_turns: undefined } },
    { claude: 'texto solto' }, { claude: 'null' },
  ];
  await Promise.all(casos.map(async (caso) => {
    const { consultar, mudar, rodouClaude } = montar(caso);
    assert.deepEqual((await consultar()).claude, { motivo: 'consulta_bloqueada' }, JSON.stringify(caso));
    mudar({});
    const depois = await consultar();
    assert.deepEqual(depois.claude, { motivo: 'consulta_bloqueada' }, 'só volta reabrindo o vigia');
    assert.deepEqual(depois.codex, LEITURAS.codex, 'o ChatGPT continua');
    assert.equal(rodouClaude(), 1);
  }));
});

test('uso: demora também trava o Claude; programa ausente e texto novo, não', async () => {
  // Só o Claude prende: o prazo curto não pode derrubar o Codex falso, que nem é conferido aqui.
  const preso = montar({ claudePreso: true }, { tempoMs: 1500 });
  assert.deepEqual((await preso.consultar()).claude, { motivo: 'interrompido' });
  preso.mudar({});
  assert.deepEqual((await preso.consultar()).claude, { motivo: 'consulta_bloqueada' });
  assert.equal(preso.rodouClaude(), 1);

  const novo = montar({ claude: { ...CLAUDE, result: 'Usage: metade' } });
  assert.deepEqual((await novo.consultar()).claude, { motivo: 'resposta_desconhecida' });
  novo.mudar({});
  assert.deepEqual((await novo.consultar()).claude, LEITURAS.claude);

  assert.deepEqual(await montar({}, { achar: () => null }).consultar(), { claude: { motivo: 'programa_ausente' }, codex: { motivo: 'programa_ausente' } });
  const some = join(pasta, 'nao-existe.exe');
  assert.deepEqual(await montar({}, { achar: () => ({ exe: some }) }).consultar(), { claude: { motivo: 'programa_ausente' }, codex: { motivo: 'programa_ausente' } });
});

test('uso: falha do Codex não derruba o Claude', async () => {
  const casos: [Record<string, unknown>, string][] = [
    [{ codexErro: 'authentication required to read rate limits' }, 'login_vencido'], [{ codexTexto: 'não é json' }, 'resposta_desconhecida'],
    [{ codex: null }, 'resposta_desconhecida'], [{ codex: { rateLimits: { primary: null, secondary: null } } }, 'resposta_desconhecida'],
    [{ codex: { rateLimits: { primary: { usedPercent: 'muito' } } } }, 'resposta_desconhecida'],
  ];
  await Promise.all(casos.map(async ([caso, motivo]) => {
    assert.deepEqual(await montar(caso).consultar(), { claude: LEITURAS.claude, codex: { motivo } }, JSON.stringify(caso));
  }));
  const preso = await montar({ codexPreso: true }, { tempoMs: 4000 }).consultar();
  assert.deepEqual(preso, { claude: LEITURAS.claude, codex: { motivo: 'interrompido' } });
});

test('uso: renovação do Claude em UTC, sem ano no texto, e nunca um palpite', () => {
  const ler = (t: string, agora = AGORA) => lerRenovacao(`x · resets ${t}`, agora);
  assert.equal(ler('Dec 22, 10:30pm (America/Cuiaba)'), '2026-12-23T02:30:00.000Z');
  assert.equal(ler('Jan 2, 12am (America/Cuiaba)'), '2027-01-02T04:00:00.000Z', 'vira o ano');
  assert.equal(ler('Dec 31, 12pm (UTC)', Date.parse('2027-01-01T00:00:00Z')), '2026-12-31T12:00:00.000Z');
  assert.equal(ler('10pm (America/Cuiaba)'), '2026-12-23T02:00:00.000Z', 'só a hora: ainda hoje');
  assert.equal(ler('5am (America/Cuiaba)'), '2026-12-23T09:00:00.000Z', 'só a hora: amanhã');
  assert.equal(ler('Mar 15, 5am (America/New_York)', Date.parse('2027-03-13T12:00:00Z')), '2027-03-15T09:00:00.000Z', 'horário de verão');
  for (const t of ['amanhã', 'Dez 22, 10pm (America/Cuiaba)', 'Dec 22, 10pm (Lugar/Nenhum)', 'Dec 22, 10pm']) assert.equal(ler(t), null, t);
});

test('uso: nomes das janelas', () => {
  const claude: any = lerUsoClaude({ ...CLAUDE, result: 'Current session: 0% used\nCurrent week (Sonnet <b>only</b>): 12.5% used · resets Dec 24, 5am (UTC)' }, AGORA);
  assert.deepEqual(claude.janelas.map((j: any) => [j.nome, j.usado]), [['sessão', 0], ['semana (Sonnet bonlyb)', 12.5]]);
  assert.equal(claude.janelas[0].renova_em, null);
  const nome = (min: unknown) => (lerUsoCodex({ rateLimits: { primary: { usedPercent: 1, windowDurationMins: min, resetsAt: null } } }, AGORA) as any).janelas[0].nome;
  assert.deepEqual([300, 60, 10080, 1440, 43200, 45, null].map(nome), ['5 horas', '1 hora', 'semana', '1 dia', '30 dias', '45 minutos', 'cota']);
  const duas: any = lerUsoCodex({ rateLimits: { primary: { usedPercent: 1, windowDurationMins: 300 }, secondary: { usedPercent: 2, windowDurationMins: 10080 } } }, AGORA);
  assert.equal(duas.janelas.length, 2);
});

test('uso: o hub confere tudo e copia só os campos conhecidos', () => {
  const j = { nome: 'semana', usado: 10, renova_em: null };
  const limpa = conferirLeitura({ janelas: [{ ...j, extra: 'x' }], login_vence_em: null, conta: 'x' }, AGORA);
  assert.deepEqual(limpa, { janelas: [j], login_vence_em: null });
  for (const ruim of [null, 'x', {}, { janelas: [] }, { janelas: Array(7).fill(j) }, { janelas: [null] }, { motivo: 'outro' }, { janelas: [j], login_vence_em: 'ontem' },
    ...[-1, 101, NaN, '10', null].map((usado) => ({ janelas: [{ ...j, usado }] })),
    ...['', 'a'.repeat(41), '<b>x</b>', 'a\nb', 5].map((nome) => ({ janelas: [{ ...j, nome }] })),
    ...['2020-01-01T00:00:00Z', 5, 'x'].map((renova_em) => ({ janelas: [{ ...j, renova_em }] }))]) recusa(() => conferirLeitura(ruim, AGORA));
});

test('uso: só consulta com o painel aberto, a cada 5 minutos ou pelo botão, com 30 segundos no mínimo', () => {
  let t = AGORA;
  const uso = new UsoDasAssinaturas(() => t);
  assert.equal(uso.buscar('v'), false, 'painel fechado');
  uso.painelAberto();
  assert.equal(uso.buscar('v'), true);
  recusa(() => uso.entregar('outro', LEITURAS), 'uso_nao_esperado');
  recusa(() => uso.entregar('v', { claude: LEITURAS.claude }));
  uso.entregar('v', LEITURAS);
  recusa(() => uso.entregar('v', LEITURAS), 'uso_nao_esperado');
  t += 29_000;
  assert.equal(uso.atualizar(), false, 'acabou de consultar');
  assert.equal(uso.buscar('v'), false);
  t += 1_000;
  assert.equal(uso.atualizar(), true);
  assert.equal(uso.buscar('v'), true);
  assert.equal(uso.buscar('v'), false, 'o clique vale uma vez');
  t += 299_000;
  uso.painelAberto();
  assert.equal(uso.buscar('v'), false);
  t += 1_000;
  assert.equal(uso.buscar('v'), true, 'a consulta que se perdeu não prende as próximas');
  t += 300_000;
  assert.equal(uso.buscar('v'), false, 'o painel parou de pedir: está fechado');
  uso.painelAberto();
  uso.painelFechado();
  assert.equal(uso.buscar('v'), false, 'saiu do painel');
});

test('uso: cores, idade da leitura, janela renovada e aviso do login', () => {
  let t = AGORA;
  const uso = new UsoDasAssinaturas(() => t);
  assert.deepEqual([uso.retrato().lido_em, (uso.retrato().claude as any).situacao], [null, 'sem_leitura']);
  uso.painelAberto();
  uso.buscar('v');
  const janelas = [79.9, 80, 94.9, 95].map((usado, i) => ({ nome: `j${i}`, usado, renova_em: '2026-12-23T00:40:00Z' }));
  uso.entregar('v', { claude: { janelas, login_vence_em: '2026-12-30T00:31:00Z' }, codex: { motivo: 'login_vencido' } });
  let r: any = uso.retrato();
  assert.deepEqual(r.claude.janelas.map((j: any) => j.nivel), ['normal', 'amarelo', 'amarelo', 'vermelho']);
  assert.deepEqual([r.antiga, r.claude.login_vencendo], [false, false]);
  assert.deepEqual(r.codex, { situacao: 'indisponivel', motivo: 'login_vencido' });
  t += 60_000;
  assert.equal((uso.retrato() as any).claude.login_vencendo, true, 'sete dias');
  t += 14 * 60_000;
  r = uso.retrato();
  assert.equal(r.antiga, true);
  assert.deepEqual([r.claude.janelas[3].usado, r.claude.janelas[3].renovada, r.claude.janelas[3].nivel], [null, true, 'normal']);
});

test('uso na tela: textos do canto do topo e da aba Sala, a partir do que o hub devolve', () => {
  let t = AGORA;
  const uso = new UsoDasAssinaturas(() => t);
  const d = (vigia_ligado = true): any => ({ vigia_ligado, ...uso.retrato() });
  const partes = (x: any): string[] => linhasDoUso(x, t).map((l: any) => `${l.nome}: ${l.partes.map((p: any) => p.texto).join(' | ')}`);
  const hora = (iso: string) => diaEHora(iso, t);
  assert.deepEqual(partes(d()), ['Claude: lendo…', 'ChatGPT: lendo…']);
  assert.deepEqual(partes(d(false)), ['Claude: sem leitura', 'ChatGPT: sem leitura']);
  assert.deepEqual(rodapeDoUso(d(false), t), { texto: 'vigia desligado: ligue o vigia', atencao: true });
  assert.deepEqual([avisoDoLogin(d()), avisosDeCota(d())], ['', []]);

  uso.painelAberto();
  uso.buscar('v');
  uso.entregar('v', {
    claude: { janelas: [{ nome: 'sessão', usado: 80.5, renova_em: '2026-12-23T00:40:00Z' }, { nome: 'semana', usado: 97, renova_em: null }], login_vence_em: '2026-12-28T08:39:53.820Z' },
    codex: { motivo: 'consulta_bloqueada' },
  });
  assert.deepEqual(partes(d()), [`Claude: sessão 80,5% (renova ${hora('2026-12-23T00:40:00Z')}) | semana 97%`, 'ChatGPT: não disponível (consulta parada; feche e abra o vigia)']);
  assert.match(avisoDoLogin(d()), /vence até 28\/12.*claude auth login/);
  assert.deepEqual(avisosDeCota(d()).map((a: any) => a.nivel), ['amarelo', 'vermelho']);
  assert.match(avisosDeCota(d())[1].texto, /^Claude: 97% da cota \(semana\).*quase no fim/);
  assert.equal(rodapeDoUso(d(), t).atencao, false);

  t += 16 * 60_000;
  assert.match(partes(d())[0]!, /sessão: renovou /);
  assert.equal(avisosDeCota(d()).length, 1, 'janela renovada não avisa mais');
  assert.match(rodapeDoUso(d(false), t).texto, /^lido .*, leitura antiga · vigia desligado/);
  assert.match(diaEHora(new Date(t).toISOString(), t), /^hoje \d\d:\d\d$/);
  assert.match(diaEHora('2027-01-12T12:00:00Z', t), /^1[123]\/01 \d\d:\d\d$/);
  for (const motivo of FALHAS_DO_USO) {
    assert.doesNotMatch(linhasDoUso({ claude: { situacao: 'indisponivel', motivo }, codex: { situacao: 'indisponivel', motivo } }, t)[0].partes[0].texto, /desconhecido/, motivo);
  }
});

test('uso pelas rotas: do painel ao vigia e de volta; sem login ou com outra credencial, nada', async () => {
  const amb = await criarAmbiente();
  try {
    const { tokens } = montarCenario(amb);
    amb.relogio.t = AGORA;
    const token = criarAgente(amb.hub.ctx, { id: 'vigia', nome: 'Vigia', tipoCliente: 'vigia-sala' }).token;
    const base = `http://127.0.0.1:${amb.porta}`;
    const vigia = (rota: string, corpo: unknown, t = token) => http(amb.porta, 'POST', `/vigia/${rota}`, { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, JSON.stringify(corpo));
    let consultas = 0;
    const consultar = async () => { consultas++; return LEITURAS; };
    const dono = new Dono(amb);
    await dono.configurar();
    assert.equal((await dono.get('uso')).status, 401);
    assert.equal((await dono.post('uso/atualizar', {})).status, 401);
    assert.equal(await atenderUso(base, token, consultar), false, 'consulta sem login não conta como painel aberto');

    await dono.entrar();
    assert.equal((await dono.get('uso')).json.claude.situacao, 'sem_leitura');
    for (const rota of ['uso-buscar', 'uso-entregar']) assert.equal((await vigia(rota, { programas: LEITURAS }, tokens.claude)).status, 401, rota);
    const eventos = () => Number(amb.hub.ctx.banco.um<{ n: number }>('SELECT COUNT(*) AS n FROM eventos')!.n);
    const antes = eventos();
    assert.equal(await atenderUso(base, token, consultar), true);
    assert.equal(await atenderUso(base, token, consultar), false);
    const r = (await dono.get('uso')).json;
    assert.deepEqual(r.codex.janelas, [{ nome: '30 dias', usado: 21, renova_em: '2027-01-12T03:50:53.000Z', renovada: false, nivel: 'normal' }]);
    assert.equal(r.lido_em, new Date(AGORA).toISOString());
    assert.equal(eventos(), antes, 'nada vai para o histórico');
    assert.equal((await vigia('uso-entregar', { programas: LEITURAS })).status, 409);

    amb.relogio.t += 31_000;
    assert.equal((await dono.post('uso/atualizar', {}, { Origin: 'http://malicioso.example' })).status, 403);
    assert.equal((await dono.post('uso/atualizar', {})).json.pedido, true);
    assert.equal(await atenderUso(base, token, consultar), true);
    assert.equal(consultas, 2);

    amb.relogio.t += 31_000;
    await dono.post('uso/atualizar', {});
    await dono.post('sair', {});
    assert.equal(await atenderUso(base, token, consultar), false, 'saiu: não consulta mais');
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('uso: a atualização automática não segura a sessão parada', async () => {
  const amb = await criarAmbiente();
  try {
    const dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    for (let min = 0; min < 30; min += 5) {
      assert.equal((await dono.get('uso')).status, 200);
      amb.relogio.t += 5 * 60_000;
    }
    amb.relogio.t += 1_000;
    assert.equal((await dono.get('uso')).status, 401);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

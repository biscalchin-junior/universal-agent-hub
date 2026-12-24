// O ChatGPT confere os arquivos (F-45). Provedores FALSOS e pasta de mentira: nada gasta cota nem usa internet. Os
// "segredos" abaixo são inventados.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { apagarPasta, criarAmbiente, Dono, montarCenario } from './ajuda.ts';
import { atenderArquivos, proibidoPor } from '../src/arquivos-da-sala.ts';
import { ARQUIVOS_PROIBIDOS, falar } from '../src/vigia-sala.ts';
import { MODELOS_VIGIA_PADRAO } from '../src/config.ts';
import { arquivosLigados, criarSala, definirArquivos, falasDaSala, leituraLigada } from '../src/dominio/salas.ts';
import { Coordenador, type PedidoProvedor, type Provedor } from '../src/dominio/coordenador.ts';
import { LINHA_ARQUIVOS, LINHA_CONFIRMA, LINHA_SOLUCAO } from '../src/dominio/conversa.ts';

const proibido = proibidoPor(ARQUIVOS_PROIBIDOS);

function comProjeto(fn: (projeto: string) => void | Promise<void>): Promise<void> {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'uah-arquivos-')));
  const projeto = join(base, 'projeto');
  const criar = (nome: string, texto: string) => writeFileSync(join(projeto, nome), texto);
  for (const d of ['src', '.local', '.git', 'config']) mkdirSync(join(projeto, d), { recursive: true });
  mkdirSync(join(base, 'fora'));
  criar('src/a.ts', 'const um = 1;\nconst dois = 2; // alvo\nconst chave = "sk-proj-' + 'a'.repeat(30) + '"; // alvo\n');
  for (const n of ['.env', '.local/x.txt', '.git/config', 'config/secrets.yaml', 'config/Credentials.json', 'config/chave.pem']) criar(n, 'SEGREDO alvo\n');
  writeFileSync(join(base, 'fora', 'fora.txt'), 'SEGREDO alvo\n');
  symlinkSync(join(base, 'fora'), join(projeto, 'atalho'), 'junction');
  linkSync(join(projeto, '.env'), join(projeto, 'config', 'copia.txt'));
  return Promise.resolve(fn(projeto)).finally(() => apagarPasta(base));
}

test('lista, procura e lê o que é comum, com o número da linha; linha com credencial é retirada', () => comProjeto((p) => {
  const r = atenderArquivos(p, 'LISTAR\nPROCURAR alvo\n- `LER src/a.ts 2-2`\nLER src/a.ts 3-3', proibido);
  assert.match(r, /### LISTAR[\s\S]*src\/a\.ts/);
  assert.match(r, /src\/a\.ts:2: const dois = 2; \/\/ alvo/);
  assert.match(r, /\(linhas 2 a 2 de 4\)\n2\| const dois/);
  assert.ok(!r.includes('sk-proj-') && r.includes('parecia uma credencial'));
}));

test('arquivo proibido, atalho, pasta de fora, cópia com outro nome e nomes disfarçados nunca saem', () => comProjeto((p) => {
  const alvos = ['.env', '.ENV', '.env.', '.env::$DATA', '.local/x.txt', '.git/config', 'config/secrets.yaml', 'config/credentials.json',
    'config/chave.pem', 'config/copia.txt', 'atalho/fora.txt', '../fora/fora.txt', 'src/../../fora/fora.txt', join(p, '..', 'fora', 'fora.txt')];
  for (const a of alvos) assert.ok(!atenderArquivos(p, `LER ${a}`, proibido).includes('SEGREDO'), a);
  for (const c of ['LISTAR', 'LISTAR atalho', 'LISTAR ..', 'LISTAR .git', 'PROCURAR SEGREDO']) {
    const r = atenderArquivos(p, c, proibido);
    assert.ok(!/SEGREDO alvo|fora\.txt|secrets|\.env|x\.txt/.test(r), `${c}: ${r}`);
  }
  assert.match(atenderArquivos(p, 'apague tudo', proibido), /não entendido/);
}));

test('a busca não enxerga o que foi retirado, e chave privada sai inteira', () => comProjeto((p) => {
  // Montadas em pedaços: o formato inteiro no arquivo faria a varredura de segredos parar o commit.
  const marca = (ponta: string, tipo = '') => `-----${ponta} ${tipo}${'PRIVATE'} KEY-----`;
  writeFileSync(join(p, 'config', 'deploy.yaml'), `a: 1\n${marca('BEGIN', 'RSA ')}\nMIIcorpoDaChave\noutraLinhaDoCorpo\n${marca('END', 'RSA ')}\nb: 2\n`);
  writeFileSync(join(p, 'config', 'cortada.txt'), `${marca('BEGIN')}\nMIIsemFim\n`);
  for (const t of ['sk-proj-a', 'MIIcorpo', 'outraLinha', 'MIIsemFim']) assert.match(atenderArquivos(p, `PROCURAR ${t}`, proibido), /Nada encontrado/, t);
  const r = atenderArquivos(p, 'LER config/deploy.yaml\nLER config/deploy.yaml 3-4\nLER config/cortada.txt', proibido);
  assert.ok(!/MIIcorpo|outraLinha|MIIsemFim/.test(r), r);
  assert.match(r, /6\| b: 2/);
}));

test('quem fala sem ver o outro não confirma a solução dele', async () => {
  const amb = await criarAmbiente();
  try {
    montarCenario(amb);
    const ctx = amb.hub.ctx;
    definirArquivos(ctx, 'proj-a', true);
    const s = criarSala(ctx, { projeto: 'proj-a', titulo: 't', problema: 'pedido' });
    ctx.banco.executar('UPDATE salas SET max_chamadas = 2 WHERE id = ?', s.id);
    const openai = falso(() => `${LINHA_SOLUCAO}\nfazer assim`);
    const claude = falso(() => `${fala('c')}\n${LINHA_CONFIRMA}`);
    const r = await new Coordenador(ctx, { openai, claude }, { leitor: falso(() => 'x') }).rodar(s.id);
    assert.equal(r.motivo_estado, 'aviso_de_gasto');
    assert.ok(falasDaSala(ctx, s.id).some((f) => f.conteudo.includes('ainda não tinha visto')));
  } finally { await amb.fechar(); apagarPasta(amb.pasta); }
});

test('busca incompleta avisa, e PROCURAR[pasta] olha o que a busca geral pulou', () => comProjeto((p) => {
  mkdirSync(join(p, 'dist'));
  writeFileSync(join(p, 'dist', 'saida.js'), 'somenteGerado\n');
  assert.match(atenderArquivos(p, 'PROCURAR somenteGerado', proibido), /Nada encontrado\.\nNão olhei as pastas geradas/);
  assert.match(atenderArquivos(p, 'PROCURAR[dist] somenteGerado', proibido), /dist\/saida\.js:1:/);
  assert.match(atenderArquivos(p, 'PROCURAR[atalho] SEGREDO', proibido), /Sem acesso a essa pasta/);
}));

test('vigia: atende os arquivos sem chamar programa nenhum', () => comProjeto(async (p) => {
  const r = await falar({ id: 'p_1', programa: 'codex', papel: 'arquivos', sistema: 'arquivos', entrada: 'LER src/a.ts', projeto: 'proj-a' },
    new AbortController().signal, { modelos: MODELOS_VIGIA_PADRAO, arquivoProvas: 'x', achar: () => { throw new Error('não era para chamar'); }, pastaDoProjeto: () => p });
  assert.match(r.texto, /const um = 1/);
}));

const fala = (r: string) => Array.from({ length: 30 }, (_, k) => `${r}x${k}`).join(' ');
function falso(roteiro: (n: number) => string): Provedor & { pedidos: PedidoProvedor[] } {
  const pedidos: PedidoProvedor[] = [];
  return { pedidos, falar: async (p) => { pedidos.push(p); return { texto: roteiro(pedidos.length), modelo: 'falso' }; } };
}

async function rodarSala(ligar: boolean, chamadas: number) {
  const amb = await criarAmbiente();
  montarCenario(amb);
  const ctx = amb.hub.ctx;
  if (ligar) definirArquivos(ctx, 'proj-a', true);
  const s = criarSala(ctx, { projeto: 'proj-a', titulo: 't', problema: 'pedido' });
  ctx.banco.executar('UPDATE salas SET max_chamadas = ? WHERE id = ?', chamadas, s.id);
  const openai = falso((n) => (n === 1 ? `Vou conferir.\n${LINHA_ARQUIVOS}\nLER src/a.ts` : fala(`doGpt${n}`)));
  const claude = falso((n) => fala(`doClaude${n}`));
  const leitor = falso(() => 'CONTEUDO-DO-ARQUIVO');
  const sala = await new Coordenador(ctx, { openai, claude }, { leitor }).rodar(s.id);
  return { sala, openai, claude, leitor, falas: falasDaSala(ctx, s.id), fim: async () => { await amb.fechar(); apagarPasta(amb.pasta); } };
}

test('o ChatGPT pede, recebe e segue com a vez; entrega não conta como pedido; o Claude forma a posição sem ver a dele', async () => {
  const t = await rodarSala(true, 5);
  try {
    assert.deepEqual([t.sala.motivo_estado, t.sala.chamadas, t.leitor.pedidos.length], ['aviso_de_gasto', 5, 1]);
    assert.equal(t.leitor.pedidos[0]!.entrada, 'LER src/a.ts');
    assert.deepEqual(t.falas.slice(0, 3).map((f) => [f.autor, f.tipo, !!f.proposta]),
      [['openai', 'aviso', true], ['openai', 'aviso', false], ['openai', 'fala', false]]);
    assert.ok(t.openai.pedidos[1]!.entrada.includes('CONTEUDO-DO-ARQUIVO'));
    assert.ok(t.openai.pedidos[0]!.sistema.includes(LINHA_ARQUIVOS));
    const primeira = t.claude.pedidos[0]!;
    assert.ok(!primeira.sistema.includes(LINHA_ARQUIVOS));
    assert.ok(!/doGpt\d|Vou conferir|src\/a\.ts/.test(primeira.entrada), 'primeira posição sem ver a opinião do outro');
    assert.ok(primeira.entrada.includes('CONTEUDO-DO-ARQUIVO'), 'o que já foi lido é fato: não se pede de novo');
    assert.ok(t.claude.pedidos[1]!.entrada.includes('Vou conferir'), 'depois ele vê tudo');
  } finally { await t.fim(); }
});

test('sem a permissão, nada é aberto', async () => {
  const t = await rodarSala(false, 2);
  try {
    assert.equal(t.leitor.pedidos.length, 0);
    assert.ok(!t.openai.pedidos[0]!.sistema.includes(LINHA_ARQUIVOS));
    assert.ok(t.claude.pedidos[0]!.entrada.includes('nada foi aberto'));
  } finally { await t.fim(); }
});

test('confirmar sem existir solução nenhuma diz isso, mesmo na primeira fala', async () => {
  const amb = await criarAmbiente();
  try {
    montarCenario(amb);
    const ctx = amb.hub.ctx;
    definirArquivos(ctx, 'proj-a', true);
    const s = criarSala(ctx, { projeto: 'proj-a', titulo: 't', problema: 'pedido' });
    ctx.banco.executar('UPDATE salas SET max_chamadas = 1 WHERE id = ?', s.id);
    const openai = falso(() => `${fala('o')}\n${LINHA_CONFIRMA}`);
    await new Coordenador(ctx, { openai, claude: falso(() => 'x') }, { leitor: falso(() => 'x') }).rodar(s.id);
    assert.ok(falasDaSala(ctx, s.id).some((f) => f.conteudo.includes('não há solução final escrita')));
  } finally { await amb.fechar(); apagarPasta(amb.pasta); }
});

test('liberar os arquivos é ato assinado do dono, separado da leitura do Claude Code', async () => {
  const amb = await criarAmbiente();
  try {
    montarCenario(amb);
    const ctx = amb.hub.ctx;
    const dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    assert.equal((await dono.acao('sala_arquivos', { projeto: 'proj-a', ligar: true })).status, 200);
    assert.deepEqual((await dono.get('salas')).json.arquivos, ['proj-a']);
    assert.ok(!leituraLigada(ctx, 'proj-a') && !arquivosLigados(ctx, 'proj-b'));
    assert.ok(ctx.banco.um("SELECT 1 FROM eventos WHERE acao = 'painel_sala_arquivos' AND projeto_id = 'proj-a' AND seguranca = 1"));
    assert.equal((await dono.acao('sala_arquivos', { projeto: 'proj-a', ligar: false })).status, 200);
    assert.ok(!arquivosLigados(ctx, 'proj-a'));
  } finally { await amb.fechar(); apagarPasta(amb.pasta); }
});

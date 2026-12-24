// F-20: o hub atualiza sozinho o banco antigo, recusa o mais novo e nunca deixa pela metade. Os passos são de mentira,
// menos na restauração, que passa também pelos de verdade (MIGRACOES).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { criarAmbiente, montarCenario, ClienteMcp, Dono, apagarPasta } from './ajuda.ts';
import { AtualizacaoFalhou, Banco, BancoAntigo, BancoDeOutroModo, BancoMaisNovo, NOME_RETRATO_DA_ATUALIZACAO } from '../src/db/banco.ts';
import { MIGRACOES, type Migracao } from '../src/db/schema.ts';
import { registrar, verificarCorrente } from '../src/dominio/auditoria.ts';
import { restaurar } from '../src/copias/restauracao.ts';

const AGORA = Date.parse('2026-12-22T12:00:00Z');
const RAIZ = join(import.meta.dirname, '..');

const COLUNA: Migracao = {
  descricao: 'coluna nova em acessos',
  aplicar: (db) => db.exec('ALTER TABLE acessos ADD COLUMN ver_pastas INTEGER NOT NULL DEFAULT 0'),
};
/** Troca a lista de autores de sala_falas, que é um CHECK: a tabela precisa ser recriada, com os gatilhos. */
const TABELA_RECRIADA: Migracao = {
  descricao: 'autor novo em sala_falas',
  aplicar: (db: DatabaseSync) => {
    const tabela = (db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'sala_falas'").get() as { sql: string }).sql;
    const gatilhos = db.prepare("SELECT sql FROM sqlite_schema WHERE type = 'trigger' AND tbl_name = 'sala_falas'").all() as { sql: string }[];
    db.exec(tabela.replace('sala_falas', 'sala_falas_nova').replace("'claude',", "'claude','gemini',"));
    db.exec('INSERT INTO sala_falas_nova SELECT * FROM sala_falas; DROP TABLE sala_falas; ALTER TABLE sala_falas_nova RENAME TO sala_falas');
    for (const g of gatilhos) db.exec(g.sql);
  },
};
const PASSOS = [COLUNA, TABELA_RECRIADA];

function preparar() {
  const pasta = mkdtempSync(join(tmpdir(), 'uah-teste-atualiza-'));
  const caminho = join(pasta, 'uah.db');
  const retratos = join(pasta, 'retratos');
  const abrir = (migracoes: readonly Migracao[], atualizar = true, modo: 'desenvolvimento' | 'producao' = 'desenvolvimento') =>
    new Banco({ caminho, modo, migracoes, ...(atualizar ? { atualizar: { pastaRetratos: retratos, agora: AGORA } } : {}) });
  return { pasta, caminho, retratos, retrato: join(retratos, NOME_RETRATO_DA_ATUALIZACAO), abrir };
}

function encher(b: Banco, eventos = 20): void {
  for (let i = 0; i < eventos; i++) registrar(b, AGORA, { atorTipo: 'hub', acao: 'teste', resultado: 'ok', detalhe: { i } });
}

/** Estrutura e conteúdo de todas as tabelas, para comparar antes e depois. */
function tudo(b: Banco): string {
  const esquema = b.todos<{ type: string; name: string; sql: string }>('SELECT type, name, sql FROM sqlite_schema ORDER BY type, name');
  return JSON.stringify([esquema, ...esquema.filter((t) => t.type === 'table').map((t) => b.todos(`SELECT * FROM ${t.name}`))]);
}
const eventos = (b: Banco) => b.todos<{ seq: number; acao: string; detalhe: string }>('SELECT * FROM eventos ORDER BY seq');
const versao = (b: Banco) => b.meta('versao_esquema');

test('banco antigo atualiza: eventos intactos, um registro encadeado, retrato de antes; ligar de novo não faz nada', () => {
  const a = preparar();
  try {
    let b = a.abrir([]);
    encher(b);
    const antes = eventos(b);
    const fotoAntes = tudo(b);
    b.fechar();

    b = a.abrir(PASSOS);
    assert.equal(versao(b), '3');
    const depois = eventos(b);
    assert.deepEqual(depois.slice(0, antes.length), antes, 'eventos 1..N idênticos');
    assert.equal(depois.length, antes.length + 1);
    assert.equal(depois.at(-1)!.acao, 'esquema_migrado');
    assert.deepEqual(JSON.parse(depois.at(-1)!.detalhe), { de: 1, para: 3, passos: PASSOS.map((m) => m.descricao) });
    assert.equal(verificarCorrente(b).ok, true);
    b.um('SELECT ver_pastas FROM acessos');
    assert.match(b.um<{ sql: string }>("SELECT sql FROM sqlite_schema WHERE name = 'sala_falas'")!.sql, /'gemini'/);
    assert.equal(b.todos("SELECT 1 FROM sqlite_schema WHERE type = 'trigger' AND tbl_name = 'sala_falas'").length, 2, 'gatilhos de volta');
    const fotoDepois = tudo(b);
    b.fechar();

    assert.deepEqual(readdirSync(a.retratos), [NOME_RETRATO_DA_ATUALIZACAO], 'só o retrato, sem temporário');
    const conteudo = readFileSync(a.retrato);
    b = a.abrir(PASSOS);
    assert.equal(tudo(b), fotoDepois, 'segunda vez: nada muda');
    b.fechar();
    assert.ok(readFileSync(a.retrato).equals(conteudo), 'o retrato de antes continua');
    const r = new Banco({ caminho: a.retrato, modo: 'desenvolvimento', somenteLeitura: true });
    assert.equal(tudo(r), fotoAntes, 'o retrato é o banco de antes');
    r.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('passo real da versão 2 para a 3: os retornos gravados continuam iguais, com as travas, e aceitam a resposta do dono', () => {
  const a = preparar();
  try {
    let b = a.abrir(MIGRACOES.slice(0, 1));
    encher(b, 2);
    b.db.exec("INSERT INTO projetos VALUES ('p', 'P', 'x', NULL); INSERT INTO agentes VALUES ('c', 'C', 'claude-code', 'x', NULL)");
    b.db.exec("INSERT INTO retornos (projeto_id, agente_id, tipo, conteudo, criado_em) VALUES ('p', 'c', 'perguntou', 'azul?', 'x'), ('p', 'c', 'terminou', 'fim', 'y')");
    const linhas = () => b.todos('SELECT * FROM retornos ORDER BY id');
    const pecas = () => b.todos("SELECT type, name FROM sqlite_schema WHERE tbl_name = 'retornos' ORDER BY type, name");
    const [antes, estrutura] = [linhas(), pecas()];
    b.fechar();

    b = a.abrir(MIGRACOES.slice(0, 2));
    assert.deepEqual(linhas(), antes);
    assert.deepEqual(pecas(), estrutura);
    b.db.exec("INSERT INTO retornos (projeto_id, agente_id, tipo, conteudo, criado_em) VALUES ('p', 'c', 'respondeu', 'azul', 'z')");
    assert.equal(Number(b.um<{ id: number }>('SELECT MAX(id) AS id FROM retornos')!.id), 3);
    assert.throws(() => b.db.exec("UPDATE retornos SET conteudo = 'x'"), /imutavel/);
    assert.throws(() => b.db.exec('DELETE FROM retornos'), /imutavel/);
    b.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('passo real da versão 3 para a 4: as salas continuam iguais, e a proposta nasce pendente e só muda com a decisão', () => {
  const a = preparar();
  try {
    let b = a.abrir(MIGRACOES.slice(0, 2));
    encher(b, 2);
    b.db.exec("INSERT INTO projetos VALUES ('p', 'P', 'x', NULL); INSERT INTO agentes VALUES ('c', 'C', 'chatgpt', 'x', NULL)");
    b.db.exec("INSERT INTO salas (id, projeto_id, titulo, problema, estado, max_rodadas, max_chamadas, max_caracteres, criado_em, atualizado_em) VALUES ('s', 'p', 't', 'x', 'discutindo', 1, 24, 1, 'x', 'x')");
    const salas = () => [b.todos('SELECT * FROM salas'), b.todos("SELECT name, sql FROM sqlite_schema WHERE tbl_name = 'salas' ORDER BY name")];
    const antes = salas();
    b.fechar();

    b = a.abrir(MIGRACOES.slice(0, 3));
    assert.deepEqual(salas(), antes);
    const nova = (id: string, estado: string) => b.db.exec(`INSERT INTO salas_propostas (id, projeto_id, agente_id, titulo, resumo, estado, criado_em) VALUES ('${id}', 'p', 'c', 't', 'r', '${estado}', 'x')`);
    assert.throws(() => nova('a', 'recusada'), /proposta_nasce_pendente/);
    nova('a', 'pendente');
    assert.throws(() => b.db.exec("UPDATE salas_propostas SET estado = 'aceita', decidido_em = 'y'"), /CHECK/, 'aceita exige a sala');
    b.db.exec("UPDATE salas_propostas SET estado = 'aceita', sala_id = 's', decidido_em = 'y'");
    assert.throws(() => b.db.exec("UPDATE salas_propostas SET motivo = 'x'"), /imutavel/);
    b.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('passo real da versão 4 para a 5: os retornos continuam iguais, e a resposta do dono só muda com a entrega', () => {
  const a = preparar();
  try {
    let b = a.abrir(MIGRACOES.slice(0, 3));
    encher(b, 2);
    b.db.exec("INSERT INTO projetos VALUES ('p', 'P', 'x', NULL); INSERT INTO agentes VALUES ('c', 'C', 'claude-code', 'x', NULL)");
    b.db.exec("INSERT INTO retornos (projeto_id, agente_id, tipo, conteudo, criado_em) VALUES ('p', 'c', 'perguntou', 'azul?', 'x')");
    const antes = b.todos<Record<string, unknown>>('SELECT * FROM retornos');
    b.fechar();

    b = a.abrir(MIGRACOES.slice(0, 4));
    assert.deepEqual(b.todos<Record<string, unknown>>('SELECT * FROM retornos').map((r) => ({ ...r })), antes.map((r) => ({ ...r, janela: null })));
    assert.throws(() => b.db.exec("UPDATE retornos SET janela = 'x'"), /imutavel/);
    b.db.exec("UPDATE retornos SET visto_em = 'y'");
    assert.throws(() => b.db.exec("INSERT INTO respostas_do_dono VALUES (1, 'azul', 'x', 'y', 'g')"), /resposta_nasce_pendente/);
    assert.throws(() => b.db.exec("INSERT INTO respostas_do_dono VALUES (9, 'azul', 'x', NULL, NULL)"), /FOREIGN KEY/);
    b.db.exec("INSERT INTO respostas_do_dono VALUES (1, 'azul', 'x', NULL, NULL)");
    assert.throws(() => b.db.exec("UPDATE respostas_do_dono SET entregue_em = 'y'"), /CHECK/);
    b.db.exec("UPDATE respostas_do_dono SET entregue_em = 'y', entregue_a = 'g'");
    assert.throws(() => b.db.exec("UPDATE respostas_do_dono SET entregue_a = 'h'"), /imutavel/);
    b.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('falha em qualquer passo desfaz tudo, o retrato abre, e a próxima tentativa funciona', () => {
  const a = preparar();
  const quebra: Migracao = { descricao: 'quebra', aplicar: () => { throw new Error('falha injetada'); } };
  const mexeNoHistorico: Migracao = {
    descricao: 'mexe no histórico',
    aplicar: (db) => db.exec("DROP TRIGGER eventos_sem_update; UPDATE eventos SET acao = 'outra' WHERE seq = 2"),
  };
  const soltaLigacao: Migracao = {
    descricao: 'solta uma ligação',
    aplicar: (db) => db.exec("PRAGMA defer_foreign_keys = ON; INSERT INTO leituras VALUES ('m_inexistente', 'ninguem', 'x')"),
  };
  try {
    let b = a.abrir([]);
    encher(b);
    const antes = tudo(b);
    b.fechar();
    for (const passos of [[quebra, ...PASSOS], [COLUNA, quebra], [...PASSOS, quebra], [COLUNA, mexeNoHistorico], [COLUNA, soltaLigacao]]) {
      assert.throws(() => a.abrir(passos), (e: Error) => e instanceof AtualizacaoFalhou && e.message.includes(a.retrato), passos.map((p) => p.descricao).join(', '));
      b = a.abrir([]);
      assert.equal(tudo(b), antes);
      b.fechar();
      const r = new Banco({ caminho: a.retrato, modo: 'desenvolvimento', somenteLeitura: true });
      assert.equal(tudo(r), antes);
      r.fechar();
    }
    // Sem conseguir guardar o retrato, nem começa.
    const semPasta = join(a.pasta, 'arquivo');
    writeFileSync(semPasta, 'x');
    assert.throws(() => new Banco({ caminho: a.caminho, modo: 'desenvolvimento', migracoes: PASSOS, atualizar: { pastaRetratos: semPasta, agora: AGORA } }), /retrato/);
    b = a.abrir([]);
    assert.equal(tudo(b), antes);
    b.fechar();
    b = a.abrir(PASSOS);
    assert.equal(versao(b), '3');
    b.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('banco mais novo, ou de outro modo, é recusado sem mudar um byte, mesmo depois de uma queda', () => {
  const a = preparar();
  try {
    const origem = a.abrir(PASSOS);
    encher(origem);
    // Cópia com o -wal pendente, como fica depois de uma queda.
    const pasta = join(a.pasta, 'queda');
    mkdirSync(pasta);
    const caminho = join(pasta, 'uah.db');
    for (const s of ['', '-wal']) copyFileSync(a.caminho + s, caminho + s);
    origem.fechar();
    const bytes = () => ['', '-wal'].map((s) => readFileSync(caminho + s).toString('base64'));
    const antes = bytes();
    assert.ok(antes[1]!.length > 0, 'há -wal pendente');
    const atualizar = { pastaRetratos: a.retratos, agora: AGORA };
    assert.throws(() => new Banco({ caminho, modo: 'desenvolvimento', migracoes: [COLUNA], atualizar }), (e: Error) => e instanceof BancoMaisNovo && /Atualize o hub/.test(e.message));
    assert.throws(() => new Banco({ caminho, modo: 'desenvolvimento', migracoes: [COLUNA], somenteLeitura: true }), BancoMaisNovo);
    assert.throws(() => new Banco({ caminho, modo: 'producao', migracoes: [...PASSOS, COLUNA], atualizar }), BancoDeOutroModo);
    assert.deepEqual(bytes(), antes);
    assert.ok(!existsSync(a.retratos), 'nem retrato');
  } finally {
    apagarPasta(a.pasta);
  }
});

test('versão 1 com tabela faltando é completada e atualizada; banco novo já nasce na versão atual', () => {
  const a = preparar();
  try {
    let b = a.abrir([]);
    encher(b);
    b.db.exec('DROP TABLE chaves_sessao; DROP TABLE sala_falas');
    b.fechar();
    b = a.abrir(PASSOS);
    assert.equal(versao(b), '3');
    b.todos('SELECT * FROM chaves_sessao');
    assert.equal(eventos(b).length, 21);
    b.fechar();
    const novo = new Banco({ caminho: ':memory:', modo: 'desenvolvimento', migracoes: PASSOS });
    assert.equal(versao(novo), '3');
    novo.um('SELECT ver_pastas FROM acessos');
    assert.equal(eventos(novo).length, 0);
    novo.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('corrente já quebrada: atualiza sem esconder a quebra', () => {
  const a = preparar();
  try {
    let b = a.abrir([]);
    encher(b);
    b.db.exec('DROP TRIGGER eventos_sem_update');
    b.executar("UPDATE eventos SET detalhe = '{}' WHERE seq = 5");
    b.fechar();
    b = a.abrir(PASSOS);
    assert.equal(versao(b), '3');
    const v = verificarCorrente(b);
    assert.deepEqual([v.ok, v.quebraEm], [false, 5]);
    b.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('linha de comando não atualiza: recusa o banco antigo e manda ligar o hub', () => {
  const a = preparar();
  try {
    const b = a.abrir([]);
    // Uma versão abaixo da atual, seja ela qual for.
    b.definirMeta('versao_esquema', String(MIGRACOES.length));
    const antes = tudo(b);
    b.fechar();
    assert.throws(() => a.abrir(MIGRACOES, false), BancoAntigo);
    const config = join(a.pasta, 'config.json');
    writeFileSync(config, JSON.stringify({ modo: 'desenvolvimento', pastaDados: a.pasta }));
    for (const comando of ['verificar', 'codigo-acesso', 'copia-agora']) {
      const r = spawnSync(process.execPath, ['src/cli.ts', comando, '--config', config], { encoding: 'utf8', cwd: RAIZ });
      assert.equal(r.status, 1, comando);
      assert.match(r.stderr, /Ligue o hub uma vez/, comando);
    }
    const c = new Banco({ caminho: a.caminho, modo: 'desenvolvimento', somenteLeitura: true });
    assert.equal(tudo(c), antes);
    c.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

/** Abre o banco noutro processo, com um passo de mentira cujo corpo é `corpo`. */
function processo(a: ReturnType<typeof preparar>, corpo: string): Promise<{ codigo: number | null; erro: string }> {
  const codigo = `
    const { Banco } = await import(${JSON.stringify(pathToFileURL(join(RAIZ, 'src/db/banco.ts')).href)});
    const { existsSync, writeFileSync } = await import('node:fs');
    const espera = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    new Banco({ caminho: ${JSON.stringify(a.caminho)}, modo: 'desenvolvimento', atualizar: { pastaRetratos: ${JSON.stringify(a.retratos)}, agora: ${AGORA} },
      migracoes: [{ descricao: 'passo', aplicar: (db) => { db.exec('ALTER TABLE acessos ADD COLUMN ver_pastas INTEGER NOT NULL DEFAULT 0'); ${corpo} } }] }).fechar();`;
  const p = spawn(process.execPath, ['--input-type=module', '-e', codigo], { stdio: ['ignore', 'ignore', 'pipe'] });
  let erro = '';
  p.stderr.on('data', (d) => (erro += String(d)));
  return new Promise((r) => p.once('close', (c) => r({ codigo: c, erro })));
}

test('dois processos ao mesmo tempo: só um atualiza', async () => {
  const a = preparar();
  try {
    const b = a.abrir([]);
    encher(b);
    b.fechar();
    // O passo demora, para o outro processo chegar enquanto a trava de escrita está presa.
    const r = await Promise.all([processo(a, 'espera(1500);'), processo(a, 'espera(1500);')]);
    for (const x of r) assert.equal(x.codigo, 0, x.erro);
    const c = a.abrir([COLUNA]);
    assert.equal(eventos(c).filter((e) => e.acao === 'esquema_migrado').length, 1);
    assert.equal(verificarCorrente(c).ok, true);
    c.fechar();
    const ret = new Banco({ caminho: a.retrato, modo: 'desenvolvimento', somenteLeitura: true });
    assert.equal(versao(ret), '1', 'o retrato é o de antes');
    ret.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('processo derrubado no meio da atualização: ao ligar de novo, atualiza por inteiro', async () => {
  const a = preparar();
  try {
    let b = a.abrir([]);
    encher(b);
    const antes = tudo(b);
    b.fechar();
    const marca = join(a.pasta, 'no-meio');
    const r = await processo(a, `writeFileSync(${JSON.stringify(marca)}, 'x'); process.kill(process.pid, 'SIGKILL'); espera(5000);`);
    assert.notEqual(r.codigo, 0);
    assert.ok(existsSync(marca), 'morreu dentro do passo');
    b = a.abrir([]);
    assert.equal(tudo(b), antes);
    b.fechar();
    b = a.abrir([COLUNA]);
    assert.equal(versao(b), '2');
    assert.equal(verificarCorrente(b).ok, true);
    b.fechar();
  } finally {
    apagarPasta(a.pasta);
  }
});

test('restauração: cópia antiga é conferida, atualizada e volta a funcionar; versão mais nova para sem trocar nada', async () => {
  // Banco da versão 1, levado pelos passos de verdade (MIGRACOES) e depois pelos de mentira.
  const passos = [...MIGRACOES, ...PASSOS];
  let amb = await criarAmbiente({}, undefined, undefined, undefined, { migracoes: [] });
  try {
    const { tokens } = montarCenario(amb);
    let dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    const papel = (await dono.acao('gerar_chave_copias')).json.papel as string;
    const copia = await dono.acao('copia_agora');
    assert.equal(copia.json.ok, true, copia.texto);
    await amb.fechar(false);
    const dados = amb.config.pastaDados;
    const banco = join(dados, 'uah.db');
    const pedido = { config: amb.config, arquivo: join(amb.entrega, copia.json.arquivo), papel, computadorNovo: false, agora: amb.relogio.t };
    const quarentena = join(dados, 'quarentena');

    // Passo que falha: nada é trocado.
    const antes = readFileSync(banco);
    assert.throws(() => restaurar({ ...pedido, migracoes: [{ descricao: 'quebra', aplicar: () => { throw new Error('falha injetada'); } }] }), AtualizacaoFalhou);
    assert.ok(readFileSync(banco).equals(antes));
    assert.ok(!existsSync(quarentena));

    const r = restaurar({ ...pedido, migracoes: passos });
    assert.ok(r.quarentena);
    const guardado = join(r.quarentena!, 'uah.db');
    assert.equal(statSync(guardado).mode & 0o200, 0, 'o banco da quarentena fica só para leitura (F-18)');
    assert.throws(() => new Banco({ caminho: guardado, modo: 'desenvolvimento' }), /quarentena/, 'não abre para escrita');
    // A inspeção é feita numa cópia.
    const inspecao = join(dados, 'inspecao.db');
    for (const suf of ['', '-wal']) {
      if (!existsSync(guardado + suf)) continue;
      copyFileSync(guardado + suf, inspecao + suf);
      chmodSync(inspecao + suf, 0o666);
    }
    const velho = new Banco({ caminho: inspecao, modo: 'desenvolvimento', somenteLeitura: true });
    assert.equal(versao(velho), '1', 'o banco da quarentena não foi atualizado');
    velho.fechar();
    assert.deepEqual(readdirSync(join(dados, 'restauracao')), [], 'sem temporários');

    amb = await criarAmbiente({}, amb.pasta, amb.relogio, undefined, { migracoes: passos });
    assert.equal(versao(amb.hub.ctx.banco), String(passos.length + 1));
    assert.equal(verificarCorrente(amb.hub.ctx.banco).ok, true);
    dono = new Dono(amb);
    await dono.entrar();
    const conf = await dono.acao('confirmar_restauracao');
    assert.equal(conf.status, 200, conf.texto);
    assert.ok((await new ClienteMcp(amb.porta, tokens.chatgpt!).chamar('uah_ler_caixa', { projeto: 'proj-a' })).ok);
    await amb.fechar(false);

    // Banco atual mais novo que o hub: não é tratado como corrompido.
    const bytes = readFileSync(banco);
    const quantas = readdirSync(quarentena).length;
    assert.throws(() => restaurar({ ...pedido, impressaoDigitalPapel: 'XXXX', agora: pedido.agora + 1000 }), BancoMaisNovo);
    assert.ok(readFileSync(banco).equals(bytes));
    assert.equal(readdirSync(quarentena).length, quantas);
  } finally {
    await amb.fechar(false);
    apagarPasta(amb.pasta);
  }
});

test('restauração: cópia mais nova que o hub é recusada antes de qualquer troca', async () => {
  const amb = await criarAmbiente();
  try {
    const dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    const papel = (await dono.acao('gerar_chave_copias')).json.papel as string;
    // Marca a versão só enquanto a cópia é cifrada: quem a relê é um hub que já conhece essa versão.
    const { cifrarCopia } = await import('../src/copias/cifra.ts');
    const b = amb.hub.ctx.banco;
    const chave = b.um<{ id: string; chave_publica: string }>('SELECT id, chave_publica FROM chaves_copia')!;
    const p = b.um<{ seq: number; hash: string }>('SELECT seq, hash FROM eventos ORDER BY seq DESC LIMIT 1')!;
    const temp = join(amb.pasta, 'nova.db');
    b.definirMeta('versao_esquema', '99');
    b.db.prepare('VACUUM INTO ?').run(temp);
    b.definirMeta('versao_esquema', String(MIGRACOES.length + 1));
    const arquivo = join(amb.pasta, 'uah-copia-000009-20261222T120000Z.uahbk');
    writeFileSync(arquivo, cifrarCopia(readFileSync(temp), {
      numero: 9, criada_em: '2026-12-22T12:00:00.000Z', hub_versao: '9.0.0', instalacao_id: b.meta('instalacao_id')!,
      ponta: { seq: Number(p.seq), hash: p.hash }, chave_cifra_id: chave.id, contagens: {},
    }, chave.chave_publica, readFileSync(join(amb.config.pastaDados, 'segredos', 'assinatura-copias.der'))));
    await amb.fechar(false);
    const banco = join(amb.config.pastaDados, 'uah.db');
    const antes = readFileSync(banco);
    assert.throws(() => restaurar({ config: amb.config, arquivo, papel, computadorNovo: false, agora: amb.relogio.t }), BancoMaisNovo);
    assert.ok(readFileSync(banco).equals(antes));
    assert.ok(!existsSync(join(amb.config.pastaDados, 'quarentena')));
  } finally {
    await amb.fechar(false);
    apagarPasta(amb.pasta);
  }
});

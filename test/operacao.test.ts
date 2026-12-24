// Operação: reinício sem perda (inclusive processo derrubado), DS1 complemento 2 (modo e conta), banco corrompido, trava.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, openSync, writeSync, closeSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarAmbiente, montarCenario, ClienteMcp, Dono, apagarPasta, http } from './ajuda.ts';
import { Hub, conferirTrava } from '../src/hub.ts';
import { Banco, BancoCorrompido, BancoDeOutroModo } from '../src/db/banco.ts';
import { LIMITES_PADRAO, carregarConfig, conferirContaDoServico, validarLimites, type Config } from '../src/config.ts';
import { criarAgente } from '../src/dominio/agentes.ts';
import { criarProjeto, definirAcesso } from '../src/dominio/projetos.ts';
import { criarContexto } from '../src/dominio/contexto.ts';
import { VERSAO_HUB } from '../src/versao.ts';

test('versão: um número só, igual ao package.json, com Novidades no README e visível no painel sem entrar', async () => {
  const raiz = join(import.meta.dirname, '..');
  const ler = (arquivo: string) => readFileSync(join(raiz, arquivo), 'utf8');
  const lock = JSON.parse(ler('package-lock.json'));
  assert.match(VERSAO_HUB, /^\d+\.\d+\.\d+$/);
  assert.deepEqual([JSON.parse(ler('package.json')).version, lock.version, lock.packages[''].version], [VERSAO_HUB, VERSAO_HUB, VERSAO_HUB]);
  const novidades = ler('README.md').split(/^## /m).find((s) => s.startsWith('Novidades'));
  assert.ok(novidades, 'README.md sem a seção "Novidades"');
  assert.match(novidades!, new RegExp(`^### ${VERSAO_HUB.replaceAll('.', '\\.')} `, 'm'), 'subiu a versão? Escreva a linha dela nas Novidades');
  const amb = await criarAmbiente();
  try {
    assert.equal((await http(amb.porta, 'GET', '/painel/api/estado')).json.versao, VERSAO_HUB);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('reinício do hub mantém projetos, agentes, tokens, mensagens, tarefas aprovadas e a senha do painel', async () => {
  let amb = await criarAmbiente();
  try {
    const cen = montarCenario(amb);
    const dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    const chatgpt = new ClienteMcp(amb.porta, cen.tokens.chatgpt!);
    const m = await chatgpt.chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'aviso', conteudo: 'sobrevive ao reinício' });
    const t = await chatgpt.chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'persistir', descricao: 'fictícia' });
    await dono.acao('decidir_tarefa', { tarefa: t.dados.id, decisao: 'aprovar' });

    amb = await amb.reiniciar();
    const claude = new ClienteMcp(amb.porta, cen.tokens.claude!, 'modern');
    const caixa = await claude.chamar('uah_ler_caixa', { projeto: 'proj-a' });
    assert.ok(caixa.dados.mensagens.some((x: { id: string }) => x.id === m.dados.id));
    const lista = await claude.chamar('uah_listar_tarefas', { projeto: 'proj-a' });
    assert.equal(lista.dados.tarefas.find((x: { id: string }) => x.id === t.dados.id).executavel, true);
    assert.equal((await new Dono(amb).entrar()).status, 200, 'senha do painel continua valendo');
    assert.equal(amb.hub.ctx.banco.meta('somente_leitura'), null);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

function portaLivre(): Promise<number> {
  return new Promise((r) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => r(p));
    });
  });
}

function esperarLinha(proc: ChildProcess, padrao: RegExp): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    let acumulado = '';
    const tempo = setTimeout(() => rejeitar(new Error(`hub não subiu: ${acumulado}`)), 20_000);
    proc.stdout!.on('data', (d) => {
      acumulado += String(d);
      if (padrao.test(acumulado)) {
        clearTimeout(tempo);
        resolver(acumulado);
      }
    });
    proc.stderr!.on('data', (d) => (acumulado += String(d)));
    proc.on('exit', () => rejeitar(new Error(`hub saiu: ${acumulado}`)));
  });
}

test('processo real: npm start sobe em 127.0.0.1, é derrubado à força e volta sem perder dados', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'uah-teste-proc-'));
  const porta = await portaLivre();
  const arqConfig = join(pasta, 'config.json');
  writeFileSync(arqConfig, JSON.stringify({ modo: 'desenvolvimento', porta, pastaDados: join(pasta, 'dados'), pastaEntregaCopias: join(pasta, 'entrega') }));
  const subir = async () => {
    const p = spawn(process.execPath, ['src/cli.ts', 'iniciar', '--config', arqConfig], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, UAH_TESTE: '1' } });
    const saida = await esperarLinha(p, /Painel do dono/);
    return { p, saida };
  };
  let proc: ChildProcess | null = null;
  try {
    const a = await subir();
    proc = a.p;
    assert.match(a.saida, new RegExp(`http://127\\.0\\.0\\.1:${porta}/mcp`));
    assert.equal((await http(porta, 'GET', '/painel/')).status, 200);
    // Código de acesso pela linha de comando com o hub rodando (o WAL permite ler e gravar ao mesmo tempo).
    const r = spawnSync(process.execPath, ['src/cli.ts', 'codigo-acesso', '--config', arqConfig], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /UAHAC-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}/);
    proc.kill('SIGKILL');
    await new Promise((res) => proc!.once('exit', res));

    const v = spawnSync(process.execPath, ['src/cli.ts', 'verificar', '--config', arqConfig], { encoding: 'utf8' });
    assert.equal(v.status, 0, v.stdout + v.stderr);
    const info = JSON.parse(v.stdout);
    assert.equal(info.corrente.ok, true);
    assert.ok(info.corrente.total >= 3, 'eventos de antes da queda continuam lá');

    const b = await subir();
    proc = b.p;
    assert.equal((await http(porta, 'GET', '/painel/api/estado')).status, 200);
  } finally {
    if (proc && proc.exitCode === null) {
      proc.kill('SIGKILL');
      await new Promise((res) => proc!.once('exit', res));
    }
    apagarPasta(pasta);
  }
});

test('DS1 complemento 2: modo produção só na conta do serviço; banco de um modo não abre no outro', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'uah-teste-modo-'));
  try {
    const prod: Config = { modo: 'producao', porta: 0, pastaDados: join(pasta, 'prod'), pastaEntregaCopias: null, contaServico: 'uah-servico', limites: LIMITES_PADRAO };
    await assert.rejects(Hub.iniciar({ config: prod, semAgendador: true, semTrava: true }), /conta "uah-servico"/);
    assert.equal(conferirContaDoServico(prod, 'UAH-SERVICO'), null);
    assert.equal(conferirContaDoServico({ ...prod, modo: 'desenvolvimento' }, 'qualquer'), null);

    const caminho = join(pasta, 'dev.db');
    new Banco({ caminho, modo: 'desenvolvimento' }).fechar();
    assert.throws(() => new Banco({ caminho, modo: 'producao' }), BancoDeOutroModo);

    // F-09: porta ocupada vira aviso claro, sem registrar um início que não houve.
    const config: Config = { ...prod, modo: 'desenvolvimento', pastaDados: join(pasta, 'dados') };
    const ocupante = await Hub.iniciar({ config: { ...config, pastaDados: join(pasta, 'ocupante') }, semAgendador: true, semTrava: true });
    try {
      await assert.rejects(Hub.iniciar({ config: { ...config, porta: ocupante.porta }, semAgendador: true, semTrava: true }),
        new RegExp(`A porta ${ocupante.porta} de 127\\.0\\.0\\.1 já está em uso`));
    } finally {
      await ocupante.hub.parar(false);
    }
    const semInicio = new Banco({ caminho: join(config.pastaDados, 'uah.db'), modo: 'desenvolvimento', somenteLeitura: true });
    assert.equal(semInicio.um<{ n: number }>("SELECT COUNT(*) AS n FROM eventos WHERE acao = 'hub_iniciado'")!.n, 0);
    semInicio.fechar();
  } finally {
    apagarPasta(pasta);
  }
});

test('banco corrompido não abre (DS2 regra 5)', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'uah-teste-corrompido-'));
  try {
    const caminho = join(pasta, 'uah.db');
    const b = new Banco({ caminho, modo: 'desenvolvimento' });
    const ctx = criarContexto(b, { modo: 'desenvolvimento', porta: 0, pastaDados: pasta, pastaEntregaCopias: null, contaServico: 'uah-servico', limites: LIMITES_PADRAO });
    criarProjeto(ctx, { id: 'proj-x', nome: 'X' });
    criarAgente(ctx, { id: 'ag', nome: 'ag', tipoCliente: 'teste' });
    definirAcesso(ctx, 'ag', 'proj-x', { ler: true, enviar_mensagem: true, pedir_tarefa: false, executar_tarefa: false }, true);
    b.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    b.fechar();
    const tamanho = statSync(caminho).size;
    const fd = openSync(caminho, 'r+');
    writeSync(fd, Buffer.alloc(tamanho - 4096, 0xab), 0, tamanho - 4096, 4096); // estraga todas as páginas depois da primeira
    closeSync(fd);
    assert.throws(() => new Banco({ caminho, modo: 'desenvolvimento' }), BancoCorrompido);
    assert.ok(readFileSync(caminho).length === tamanho, 'arquivo preservado (nada apagado)');
  } finally {
    apagarPasta(pasta);
  }
});

test('banco de antes da chave de sessão abre sem perda: ganha a tabela nova e o painel volta a funcionar', async () => {
  // Banco daquela época é da versão 1, e o hub de hoje o atualiza ao ligar (F-20).
  let amb = await criarAmbiente({}, undefined, undefined, undefined, { migracoes: [] });
  try {
    montarCenario(amb);
    const dono = new Dono(amb);
    await dono.configurar();
    // Deixa o banco como a versão anterior deixava: sem a tabela, sem os limites guardados e com uma sessão aberta.
    const b = amb.hub.ctx.banco;
    b.db.exec('DROP TABLE chaves_sessao');
    b.apagarMeta('limites_vigentes');
    const cookieAntigo = 'A'.repeat(43);
    b.executar('INSERT INTO sessoes (id_hash, criada_em, ultimo_uso, expira_max, chave_versao) VALUES (?, ?, ?, ?, 1)',
      createHash('sha256').update(cookieAntigo).digest('hex'), '2026-12-18T12:00:00Z', '2026-12-18T12:00:00Z', '2026-12-18T14:00:00Z');
    const eventos = b.um<{ n: number }>('SELECT COUNT(*) AS n FROM eventos')!.n;

    await amb.fechar();
    amb = await criarAmbiente({}, amb.pasta, amb.relogio);
    const depois = amb.hub.ctx.banco;
    assert.ok(depois.um<{ n: number }>('SELECT COUNT(*) AS n FROM eventos')!.n > eventos);
    assert.equal(depois.meta('somente_leitura'), null);
    assert.equal(depois.um<{ n: number }>('SELECT COUNT(*) AS n FROM agentes')!.n, 4);
    const velho = new Dono(amb);
    velho.cookie = cookieAntigo;
    assert.equal((await velho.get('inicio')).status, 401, 'sessão antiga, sem chave, pede a senha');
    const novo = new Dono(amb);
    assert.equal((await novo.entrar()).status, 200, 'mesma senha');
    assert.equal((await novo.acao('criar_projeto', { id: 'proj-novo', nome: 'Novo' })).status, 200);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('P-8: o hub registra os limites no histórico ao ligar, e só o que mudou nas vezes seguintes', async () => {
  let amb = await criarAmbiente();
  const registros = () => amb.hub.ctx.banco.todos<{ acao: string; detalhe: string }>("SELECT acao, detalhe FROM eventos WHERE acao LIKE 'limites_%' ORDER BY seq");
  try {
    assert.deepEqual(registros().map((e) => e.acao), ['limites_registrados']);
    amb = await amb.reiniciar();
    assert.equal(registros().length, 1, 'nada mudou, nada gravado');
    const { pasta, relogio } = amb;
    await amb.fechar();
    amb = await criarAmbiente({ tarefasPorHora: 500 }, pasta, relogio);
    const lista = registros();
    assert.equal(lista.length, 2);
    assert.equal(lista[1]!.acao, 'limites_alterados');
    assert.deepEqual(JSON.parse(lista[1]!.detalhe), { antes: { tarefasPorHora: 30 }, depois: { tarefasPorHora: 500 } });
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('limites no arquivo: o que não foi escrito se ajusta ao teto; texto, nome errado e valor vazio são recusados', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'uah-teste-limites-'));
  const arquivo = join(pasta, 'uah.json');
  const carregar = (limites: unknown) => {
    writeFileSync(arquivo, JSON.stringify({ pastaDados: pasta, limites }));
    return carregarConfig(arquivo).limites;
  };
  try {
    assert.deepEqual(carregar(undefined), LIMITES_PADRAO);
    // Arquivos que valiam com os padrões antigos (15 min parada, mensagem de 32 KB) continuam valendo.
    assert.equal(carregar({ sessaoMaximaMin: 20 }).sessaoOciosaMin, 20);
    assert.equal(carregar({ sessaoMaximaMin: 60 }).sessaoOciosaMin, 30);
    assert.equal(carregar({ bytesCorpo: 40 * 1024 }).bytesConteudo, 40 * 1024);
    // O que o dono escreveu nunca é ajustado em silêncio.
    assert.throws(() => carregar({ sessaoMaximaMin: 20, sessaoOciosaMin: 25 }), /ociosa/);
    for (const nome of Object.keys(LIMITES_PADRAO)) {
      for (const valor of ['30 minutos', '30', 1.5, null, true]) {
        assert.throws(() => carregar({ [nome]: valor }), new RegExp(`"${nome}" precisa ser um número inteiro`), `${nome}: ${valor}`);
      }
      assert.throws(() => carregar({ [nome]: 0 }), nome);
    }
    assert.throws(() => carregar({ sessaoOciosaMinutos: 30 }), /desconhecido.*sessaoOciosaMinutos/);
  } finally {
    apagarPasta(pasta);
  }
});

test('limites rígidos da configuração e trava contra dois hubs no mesmo banco', () => {
  const p = LIMITES_PADRAO;
  assert.deepEqual([p.sessaoOciosaMin, p.sessaoMaximaMin, p.chamadasPorMinuto, p.tarefasPorHora, p.bytesConteudo, p.bytesCorpo],
    [30, 480, 120, 30, 64 * 1024, 128 * 1024], 'valores aprovados em 21/12/2026');
  assert.doesNotThrow(() => validarLimites(p));
  assert.throws(() => validarLimites({ ...LIMITES_PADRAO, chamadasPorMinuto: 0 }), /não podem ser desligados/);
  assert.throws(() => validarLimites({ ...LIMITES_PADRAO, iteracoesPbkdf2: 1000 }), /fraca/);
  assert.throws(() => validarLimites({ ...LIMITES_PADRAO, sessaoMaximaMin: 24 * 60 }), /8 horas/);
  const pasta = mkdtempSync(join(tmpdir(), 'uah-teste-trava-'));
  try {
    const trava = join(pasta, 'hub.trava');
    writeFileSync(trava, String(process.ppid));
    assert.throws(() => conferirTrava(trava), /Já existe um hub/);
    writeFileSync(trava, String(process.pid));
    assert.doesNotThrow(() => conferirTrava(trava));
  } finally {
    apagarPasta(pasta);
  }
});

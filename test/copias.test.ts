// DS7 + P-1: cópia cifrada e assinada, chave de papel, ensaio, retenção, restauração (S3) com quarentena e confirmação.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { criarAmbiente, montarCenario, ClienteMcp, Dono, apagarPasta, type Ambiente } from './ajuda.ts';
import { criarAlerta } from '../src/dominio/contexto.ts';
import { MSG } from '../src/dominio/erros.ts';
import { cifrarCopia, conferirCopia, decifrarCopia, gerarParDeAssinatura, gerarParDeCifra, lerPapel } from '../src/copias/cifra.ts';
import { aplicarRetencao } from '../src/copias/copias.ts';
import { restaurar } from '../src/copias/restauracao.ts';
import { Banco } from '../src/db/banco.ts';

const MIN = 60_000;

async function preparar(): Promise<{ amb: Ambiente; dono: Dono; tokens: Record<string, string>; papel: string }> {
  const amb = await criarAmbiente();
  const { tokens } = montarCenario(amb);
  const dono = new Dono(amb);
  await dono.configurar();
  await dono.entrar();
  const g = await dono.acao('gerar_chave_copias');
  assert.equal(g.status, 200, g.texto);
  return { amb, dono, tokens, papel: g.json.papel };
}

function contar(amb: Ambiente, tabela: string): number {
  return Number(amb.hub.ctx.banco.um<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabela}`)!.n);
}

test('cópia: só arquivo cifrado e assinado; abre só com a chave de papel; adulteração e outra origem recusadas', async () => {
  const { amb, dono, tokens, papel } = await preparar();
  try {
    assert.match(papel, /^UAHBK-/);
    await new ClienteMcp(amb.porta, tokens.chatgpt!).chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'aviso', conteudo: 'conteudo-ficticio-para-a-copia' });
    const c = await dono.acao('copia_agora');
    assert.equal(c.json.ok, true, c.texto);
    const arquivos = readdirSync(amb.entrega);
    assert.deepEqual(arquivos, [c.json.arquivo], 'só o arquivo final, sem .parcial');
    const bruto = readFileSync(join(amb.entrega, c.json.arquivo));
    assert.ok(!bruto.includes(Buffer.from('SQLite format 3')), 'não há banco em claro');
    assert.ok(!bruto.includes(Buffer.from('conteudo-ficticio-para-a-copia')), 'não há conteúdo em claro');

    const publica = amb.hub.ctx.banco.meta('copias_assinatura_publica')!;
    const aberta = decifrarCopia(bruto, papel, publica);
    assert.ok(aberta.dados.includes(Buffer.from('SQLite format 3')));
    assert.ok(aberta.dados.includes(Buffer.from('conteudo-ficticio-para-a-copia')));

    assert.throws(() => decifrarCopia(bruto, gerarParDeCifra().papel, publica), 'outra chave de papel não abre');
    const trocado = Buffer.from(bruto);
    trocado[Math.floor(trocado.length / 2)]! ^= 0x01;
    assert.throws(() => conferirCopia(trocado, publica), /Assinatura da cópia inválida/);

    const outra = gerarParDeAssinatura();
    const chave = amb.hub.ctx.banco.um<{ id: string; chave_publica: string }>('SELECT id, chave_publica FROM chaves_copia')!;
    const forjada = cifrarCopia(Buffer.from('banco falso'), {
      numero: 99, criada_em: '2026-12-18T12:00:00.000Z', hub_versao: '0.1.0', instalacao_id: 'x', ponta: { seq: 1, hash: 'x' }, chave_cifra_id: chave.id, contagens: {},
    }, chave.chave_publica, outra.privadaDer);
    assert.throws(() => conferirCopia(forjada, publica), /outra chave/);

    // Erro de transcrição: um caractere trocado num bloco é apontado pelo dígito de conferência.
    const partes = papel.split('-');
    const i = 3;
    const bloco = partes[i]!;
    partes[i] = (bloco[0] === 'A' ? 'B' : 'A') + bloco.slice(1);
    assert.throws(() => lerPapel(partes.join('-')), /bloco/i);

    const e = await dono.acao('ensaio_restauracao');
    assert.equal(e.json.ok, true, e.texto);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('sem chave de papel não há cópia e o hub alerta depois de 24 h sem cópia', async () => {
  const amb = await criarAmbiente();
  try {
    amb.relogio.t += 25 * 60 * MIN;
    await amb.hub.tique();
    const b = amb.hub.ctx.banco;
    assert.ok(b.um("SELECT 1 FROM alertas WHERE tipo = 'copia_sem_chave'"));
    assert.ok(b.um("SELECT 1 FROM alertas WHERE tipo = 'sem_copia'"));
    assert.equal(existsSync(amb.entrega) ? readdirSync(amb.entrega).length : 0, 0);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('lembrete visto (cópia desligada, token vencendo) só volta depois de 24 h; falha volta sempre (F-50)', async () => {
  const amb = await criarAmbiente();
  try {
    montarCenario(amb);
    const dono = new Dono(amb);
    await dono.configurar();
    const { ctx } = amb.hub;
    const abertos = (): string[] => [...new Set(ctx.banco.todos<{ tipo: string }>('SELECT tipo FROM alertas WHERE visto_em IS NULL').map((a) => a.tipo))].sort();
    const verTudo = async (): Promise<void> => {
      await dono.entrar();
      for (const a of ctx.banco.todos<{ id: number }>('SELECT id FROM alertas WHERE visto_em IS NULL')) {
        const r = await dono.acao('marcar_alerta_visto', { alerta: a.id });
        assert.equal(r.status, 200, r.texto);
      }
      assert.deepEqual(abertos(), []);
    };
    const LEMBRETES = ['copia_sem_chave', 'sem_copia', 'token_vencendo'];
    amb.relogio.t += 85 * 24 * 60 * MIN; // o token vale 90 dias; faltam 5
    await amb.hub.tique();
    assert.deepEqual(abertos(), LEMBRETES);
    await amb.hub.tique();
    assert.equal(contar(amb, "alertas WHERE tipo = 'sem_copia'"), 1, 'sem ver, não repete');
    await verTudo();

    amb.relogio.t += MIN;
    await amb.hub.tique();
    assert.deepEqual(abertos(), [], 'um minuto depois de visto, não volta');
    amb.relogio.t += 23 * 60 * MIN;
    await amb.hub.tique();
    assert.deepEqual(abertos(), [], 'no mesmo dia, não volta');
    amb.relogio.t += 60 * MIN;
    await amb.hub.tique();
    assert.deepEqual(abertos(), LEMBRETES, 'a situação continua: avisa de novo no dia seguinte');

    // Falha não é lembrete: vista, volta na próxima vez que acontecer.
    await verTudo();
    criarAlerta(ctx, 'copia_falhou', 'A cópia falhou: motivo fictício');
    assert.deepEqual(abertos(), ['copia_falhou']);
    await verTudo();
    amb.relogio.t += MIN;
    criarAlerta(ctx, 'copia_falhou', 'A cópia falhou: motivo fictício');
    assert.deepEqual(abertos(), ['copia_falhou']);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('retenção: 48 horárias + 30 diárias + 12 mensais; a mais nova nunca sai', async () => {
  const amb = await criarAmbiente();
  try {
    mkdirSync(amb.entrega, { recursive: true });
    const inicio = Date.parse('2026-12-10T00:00:00Z');
    for (let n = 1; n <= 100; n++) {
      const iso = new Date(inicio + (n - 1) * 60 * MIN).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      writeFileSync(join(amb.entrega, `uah-copia-${String(n).padStart(6, '0')}-${iso}.uahbk`), 'x');
    }
    const removidas = aplicarRetencao(amb.hub.ctx);
    assert.equal(removidas.length, 50);
    const restantes = readdirSync(amb.entrega);
    assert.ok(restantes.some((n) => n.startsWith('uah-copia-000100-')), 'mais nova fica');
    assert.ok(restantes.some((n) => n.startsWith('uah-copia-000024-')), 'última do dia 10 fica (diária)');
    assert.ok(!restantes.some((n) => n.startsWith('uah-copia-000001-')));
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('truncar o fim do histórico depois de uma cópia é detectado pela âncora no reinício', async () => {
  let { amb, dono } = await preparar();
  try {
    assert.equal((await dono.acao('copia_agora')).json.ok, true);
    const b = amb.hub.ctx.banco;
    const ancora = Number(b.um<{ s: number }>('SELECT ponta_seq AS s FROM copias ORDER BY numero DESC LIMIT 1')!.s);
    b.db.exec('DROP TRIGGER eventos_sem_delete');
    b.executar('DELETE FROM eventos WHERE seq >= ?', ancora);
    amb = await amb.reiniciar();
    assert.match(String(amb.hub.ctx.banco.meta('somente_leitura')), /não existe mais no histórico/);
  } finally {
    await amb.fechar();
    apagarPasta(amb.pasta);
  }
});

test('S3: restauração com contagens iguais, quarentena, somente leitura até a confirmação assinada; computador novo revoga tokens', async () => {
  let { amb, dono, tokens, papel } = await preparar();
  try {
    const chatgpt = () => new ClienteMcp(amb.porta, tokens.chatgpt!);
    await chatgpt().chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'aviso', conteudo: 'mensagem 1' });
    const t = await chatgpt().chamar('uah_criar_tarefa', { projeto: 'proj-a', para: 'claude', titulo: 'tarefa 1', descricao: 'fictícia' });
    await dono.acao('decidir_tarefa', { tarefa: t.dados.id, decisao: 'aprovar' });
    amb.relogio.t += MIN;
    const c1 = await dono.acao('copia_agora');
    assert.equal(c1.json.ok, true, c1.texto);
    const esperado = { mensagens: contar(amb, 'mensagens'), tarefas: contar(amb, 'tarefas'), aprovacoes: contar(amb, 'aprovacoes'), agentes: contar(amb, 'agentes') };
    // Depois da cópia: mais dados, e uma cópia posterior (vai para a quarentena da pasta de entrega).
    await chatgpt().chamar('uah_enviar_mensagem', { projeto: 'proj-a', para: 'claude', tipo: 'aviso', conteudo: 'mensagem posterior' });
    amb.relogio.t += 61 * MIN; // em outra hora: a retenção guarda uma cópia por hora
    await dono.entrar(); // a sessão ociosa venceu (30 min)
    const posterior = await dono.acao('copia_agora');
    assert.equal(posterior.json.ok, true, posterior.texto);
    await amb.fechar(false);

    const r = restaurar({ config: amb.config, arquivo: join(amb.entrega, c1.json.arquivo), papel, computadorNovo: false, agora: amb.relogio.t,
      proteger: () => { throw new Error('falha injetada'); } });
    assert.ok(r.quarentena && existsSync(join(r.quarentena, 'uah.db')), 'banco anterior guardado na quarentena');
    assert.ok(r.avisos.some((a) => /somente leitura/.test(a)), 'F-18: não marcou, a restauração segue e avisa');
    assert.ok(r.avisos.some((a) => /movidas/.test(a)), 'cópia posterior foi para a subpasta de quarentena');
    amb = await criarAmbiente({}, amb.pasta, amb.relogio);

    assert.ok(amb.hub.ctx.banco.um("SELECT 1 FROM alertas WHERE tipo = 'quarentena_sem_protecao' AND visto_em IS NULL"), 'F-18: alerta no painel');
    assert.equal(contar(amb, 'mensagens'), esperado.mensagens);
    assert.equal(contar(amb, 'tarefas'), esperado.tarefas);
    assert.equal(contar(amb, 'aprovacoes'), esperado.aprovacoes);
    assert.equal(contar(amb, 'agentes'), esperado.agentes);
    const bloqueado = await chatgpt().chamar('uah_ler_caixa', { projeto: 'proj-a' });
    assert.equal(bloqueado.texto, MSG.somenteLeitura, 'somente leitura até a confirmação');

    dono = new Dono(amb);
    assert.equal((await dono.entrar()).status, 200);
    const conf = await dono.acao('confirmar_restauracao');
    assert.equal(conf.status, 200, conf.texto);
    assert.equal(conf.json.tokens_revogados, 0);
    const caixa = await chatgpt().chamar('uah_ler_caixa', { projeto: 'proj-a' });
    assert.ok(caixa.ok, caixa.texto);
    // A tarefa aprovada continua executável depois da restauração (assinatura reconferida).
    const lista = await new ClienteMcp(amb.porta, tokens.claude!).chamar('uah_listar_tarefas', { projeto: 'proj-a' });
    assert.equal(lista.dados.tarefas.find((x: { id: string }) => x.id === t.dados.id).executavel, true);

    // Nova cópia não sobrescreve nenhuma existente; ensaio passa na linha restaurada.
    amb.relogio.t += 61 * MIN;
    await dono.entrar();
    const c2 = await dono.acao('copia_agora');
    assert.equal(c2.json.ok, true, c2.texto);
    assert.notEqual(c2.json.arquivo, c1.json.arquivo);
    const ensaio = await dono.acao('ensaio_restauracao');
    assert.equal(ensaio.json.ok, true, ensaio.texto);
    await amb.fechar(false);

    // Computador novo: confirmação revoga todos os tokens.
    restaurar({ config: amb.config, arquivo: join(amb.entrega, c2.json.arquivo), papel, computadorNovo: true, agora: amb.relogio.t });
    amb = await criarAmbiente({}, amb.pasta, amb.relogio);
    dono = new Dono(amb);
    await dono.entrar();
    const conf2 = await dono.acao('confirmar_restauracao');
    assert.ok(conf2.json.tokens_revogados >= 4, conf2.texto);
    assert.equal((await chatgpt().chamar('uah_ler_caixa', { projeto: 'proj-a' })).status, 401);
  } finally {
    await amb.fechar(false);
    apagarPasta(amb.pasta);
  }
});

test('restauração recusa cópia que não é o começo da corrente atual (sem --aceitar-divergencia)', async () => {
  let { amb, dono, papel } = await preparar();
  try {
    const c = await dono.acao('copia_agora');
    await amb.fechar(false);
    // Banco atual "mexido": o evento da ponta da cópia foi trocado.
    const seq = conferirCopia(readFileSync(join(amb.entrega, c.json.arquivo)), null).cabecalho.ponta.seq;
    const b = new Banco({ caminho: join(amb.config.pastaDados, 'uah.db'), modo: amb.config.modo });
    b.db.exec('DROP TRIGGER eventos_sem_update');
    b.executar('UPDATE eventos SET hash = ? WHERE seq = ?', 'f'.repeat(64), seq);
    b.fechar();
    const pedido = { config: amb.config, arquivo: join(amb.entrega, c.json.arquivo), papel, computadorNovo: false, agora: amb.relogio.t };
    assert.throws(() => restaurar(pedido), /NÃO é o começo/);
    assert.ok(!existsSync(join(amb.config.pastaDados, 'quarentena')), 'nada foi trocado');
  } finally {
    apagarPasta(amb.pasta);
  }
});

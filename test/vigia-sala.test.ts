// Fila de falas e credencial do vigia da sala (F-28, Etapa 2 das assinaturas), com um vigia FALSO falando por HTTP.
// Nenhum teste abre o Codex nem o Claude Code.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { apagarPasta, ClienteMcp, criarAmbiente, Dono, http, montarCenario, type Ambiente, type Resposta } from './ajuda.ts';
import { ErroUAH } from '../src/dominio/erros.ts';
import { entrarSomenteLeitura } from '../src/dominio/contexto.ts';
import { arquivarAgente, criarAgente, formatoDeTokenValido, revogarTodosDoAgente, trocarToken } from '../src/dominio/agentes.ts';
import { definirAcesso } from '../src/dominio/projetos.ts';
import { criarSala, falasDaSala, obterSala, retomarSala, type Sala } from '../src/dominio/salas.ts';

const fala = (texto: string, posicao = 'discorda') => `${texto}\n---UAH---\n${JSON.stringify({ posicao, proposta: `proposta ${texto}`, riscos: [] })}`;
const TODAS = { ler: true, enviar_mensagem: true, pedir_tarefa: true, executar_tarefa: true };

class VigiaFalso {
  readonly amb: Ambiente;
  readonly token: string;
  constructor(amb: Ambiente, token: string) {
    this.amb = amb;
    this.token = token;
  }

  post(rota: string, corpo: unknown = {}, extra: Record<string, string> = {}): Promise<Resposta> {
    return http(this.amb.porta, 'POST', `/vigia/${rota}`, { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}`, ...extra }, JSON.stringify(corpo));
  }

  /** Pergunta até aparecer um pedido. */
  async esperarPedido(): Promise<any> {
    const limite = Date.now() + 3000;
    for (;;) {
      const r = await this.post('buscar');
      assert.equal(r.status, 200, r.texto);
      if (r.json.pedido) return r.json.pedido;
      if (Date.now() > limite) throw new Error('nenhum pedido chegou');
      await new Promise((ok) => setTimeout(ok, 5));
    }
  }
}

async function preparar(silencioDoVigiaMs?: number) {
  const amb = await criarAmbiente({}, undefined, undefined, undefined, { silencioDoVigiaMs });
  const { tokens } = montarCenario(amb);
  const ctx = amb.hub.ctx;
  const vigia = new VigiaFalso(amb, criarAgente(ctx, { id: 'vigia', nome: 'Vigia da sala', tipoCliente: 'vigia-sala' }).token);
  const abrir = (maxRodadas = 1): Sala => {
    const s = criarSala(ctx, { projeto: 'proj-a', titulo: 'Cache', problema: 'Como organizar o cache?', maxRodadas });
    amb.hub.coordenador!.conduzir(s.id);
    return s;
  };
  return { amb, ctx, tokens, vigia, abrir, fim: async () => { await amb.fechar(); apagarPasta(amb.pasta); } };
}

async function ate(cond: () => boolean): Promise<void> {
  const limite = Date.now() + 3000;
  while (!cond()) {
    if (Date.now() > limite) throw new Error('tempo esgotado esperando a condição');
    await new Promise((r) => setTimeout(r, 5));
  }
}

const recusa = (fn: () => unknown, codigo: string) => assert.throws(fn, (e: unknown) => e instanceof ErroUAH && e.codigo === codigo);

test('sala de ponta a ponta pelo vigia: Codex, Claude e resumo, até a decisão do dono', async () => {
  const { ctx, vigia, abrir, fim } = await preparar();
  try {
    const s = abrir();
    const a = await vigia.esperarPedido();
    assert.deepEqual(Object.keys(a).sort(), ['entrada', 'id', 'papel', 'programa', 'sistema']);
    assert.deepEqual([a.programa, a.papel], ['codex', 'fala']);
    assert.match(a.entrada, /Como organizar o cache/);
    assert.equal((await vigia.post('continua', { id: a.id })).json.continua, true);
    assert.equal((await vigia.post('entregar', { id: a.id, texto: fala('fala\u0007 do codex'), modelo: 'gpt-x' })).status, 200);
    assert.equal((await vigia.post('entregar', { id: a.id, texto: 'de novo' })).status, 409, 'a mesma fala não entra duas vezes');

    const b = await vigia.esperarPedido();
    assert.deepEqual([b.programa, b.papel], ['claude', 'fala']);
    assert.match(b.entrada, /fala do codex/, 'sem o caractere de controle');
    await vigia.post('entregar', { id: b.id, texto: fala('fala do claude') });

    const c = await vigia.esperarPedido();
    assert.deepEqual([c.programa, c.papel], ['claude', 'resumo']);
    await vigia.post('entregar', { id: c.id, texto: JSON.stringify({
      proposta: 'usar cache local', alternativas: [], acordos: [], divergencias: [], riscos: [], areas: [], proximos_passos: ['medir'],
    }) });
    await ate(() => obterSala(ctx, s.id).estado !== 'sintese_pronta');
    assert.equal(obterSala(ctx, s.id).estado, 'aguardando_decisao');
    assert.deepEqual(falasDaSala(ctx, s.id).map((f) => [f.autor, f.tipo]), [['openai', 'fala'], ['claude', 'fala'], ['sistema', 'sintese']]);
    assert.equal(falasDaSala(ctx, s.id)[0]!.modelo, 'gpt-x');
    const buscas = ctx.banco.todos<{ ator_id: string; detalhe: string }>("SELECT ator_id, detalhe FROM eventos WHERE acao = 'vigia_buscou_fala'");
    assert.equal(buscas.length, 3, 'a pergunta vazia não vai ao histórico');
    assert.ok(buscas.every((e) => e.ator_id === 'vigia' && !e.detalhe.includes('cache')));
  } finally { await fim(); }
});

test('as portas não se misturam: token do vigia não abre o /mcp, token de agente não abre o /vigia', async () => {
  const { amb, ctx, tokens, vigia, abrir, fim } = await preparar();
  try {
    abrir();
    for (const era of ['legacy', 'modern'] as const) {
      const mcp = new ClienteMcp(amb.porta, vigia.token, era);
      assert.equal((await (era === 'legacy' ? mcp.iniciar() : mcp.rpc('tools/list'))).status, 401);
    }
    for (const token of [tokens.claude!, tokens.chatgpt!, 'errado']) {
      for (const rota of ['buscar', 'continua', 'entregar', 'falha']) assert.equal((await new VigiaFalso(amb, token).post(rota)).status, 401);
    }
    assert.equal((await http(amb.porta, 'POST', '/vigia/buscar', {}, '{}')).status, 401);
    assert.equal((await vigia.post('buscar', {}, { Origin: `http://127.0.0.1:${amb.porta}` })).status, 403);
    assert.equal((await vigia.post('buscar', {}, { Host: `localhost:${amb.porta}` })).status, 403);
    assert.equal((await vigia.post('buscar?x=1')).status, 401);
    assert.equal((await http(amb.porta, 'GET', '/vigia/buscar', { Authorization: `Bearer ${vigia.token}` })).status, 405);
    assert.equal((await vigia.post('aprovar')).status, 404);
    // A rota do painel recusa qualquer credencial de agente, a do vigia também.
    assert.equal((await http(amb.porta, 'GET', '/painel/api/salas', { Authorization: `Bearer ${vigia.token}` })).status, 403);
    ctx.somador.descarregar(ctx.agora(), true);
    const recusas = ctx.banco.todos<{ acao: string; detalhe: string }>("SELECT acao, detalhe FROM eventos WHERE resultado = 'recusado'");
    for (const acao of ['mcp_autenticar', 'vigia_autenticar']) {
      assert.ok(recusas.some((e) => e.acao === acao && e.detalhe.includes('credencial_de_outro_uso')), acao);
    }
    assert.ok((await vigia.esperarPedido()).id, 'as recusas não gastaram o pedido');
  } finally { await fim(); }
});

test('credencial do vigia: uma ativa por vez, sem acesso a projeto; trocar, revogar e arquivar valem', async () => {
  const { amb, ctx, vigia, fim } = await preparar();
  try {
    recusa(() => definirAcesso(ctx, 'vigia', 'proj-a', TODAS, true), 'agente_interno');
    recusa(() => criarAgente(ctx, { id: 'vigia-2', nome: 'Outro', tipoCliente: 'vigia-sala' }), 'duplicado');
    const novo = new VigiaFalso(amb, trocarToken(ctx, 'vigia').token);
    assert.equal((await vigia.post('buscar')).status, 200, 'o antigo vale até o primeiro uso do novo');
    assert.equal((await novo.post('buscar')).status, 200);
    assert.equal((await vigia.post('buscar')).status, 401);
    revogarTodosDoAgente(ctx, 'vigia', 'teste');
    assert.equal((await novo.post('buscar')).status, 401);
    arquivarAgente(ctx, 'vigia', 'teste');
    const outro = new VigiaFalso(amb, criarAgente(ctx, { id: 'vigia-2', nome: 'Outro', tipoCliente: 'vigia-sala' }).token);
    assert.equal((await outro.post('buscar')).status, 200);
  } finally { await fim(); }
});

test('vigia desligado: a sala pausa com o motivo, antes e depois de buscar a fala, e o dono retoma', async () => {
  const { amb, ctx, vigia, abrir, fim } = await preparar(150);
  try {
    const s = abrir();
    await ate(() => obterSala(ctx, s.id).estado === 'pausada');
    assert.equal(obterSala(ctx, s.id).motivo_estado, 'vigia_desligado');
    assert.equal(obterSala(ctx, s.id).chamadas, 1, 'não repete sozinho');

    await ate(() => !amb.hub.coordenador!.estaRodando(s.id));
    retomarSala(ctx, s.id);
    amb.hub.coordenador!.conduzir(s.id);
    const p = await vigia.esperarPedido();
    // Dando sinal, a fala pode demorar mais que o limite de silêncio.
    const inicio = Date.now();
    while (Date.now() - inicio < 400) {
      assert.equal((await vigia.post('continua', { id: p.id })).json.continua, true);
      await new Promise((r) => setTimeout(r, 20));
    }
    await ate(() => obterSala(ctx, s.id).estado === 'pausada');
    assert.equal(obterSala(ctx, s.id).motivo_estado, 'vigia_desligado');
    assert.equal((await vigia.post('entregar', { id: p.id, texto: fala('tarde demais') })).status, 409);
    assert.equal(falasDaSala(ctx, s.id).length, 0);
  } finally { await fim(); }
});

test('falhas informadas pelo vigia pausam a sala com o motivo certo; motivo ou corpo estranho é recusado', async () => {
  const { amb, ctx, vigia, abrir, fim } = await preparar();
  try {
    const s = abrir();
    const casos = [['cota_esgotada', 'cota_esgotada'], ['login_vencido', 'login_vencido'], ['programa_ausente', 'programa_ausente'],
      ['acesso_indevido', 'acesso_indevido'], ['interrompido', 'erro_provedor_interrompido']] as const;
    for (const [informado, motivo] of casos) {
      const p = await vigia.esperarPedido();
      assert.equal((await vigia.post('falha', { id: p.id, motivo: 'chave' })).status, 400);
      assert.equal((await vigia.post('falha', { id: 'p_outro', motivo: informado })).status, 409);
      assert.equal((await vigia.post('entregar', { id: p.id })).status, 400);
      assert.equal((await vigia.post('entregar', { id: p.id, texto: 'x', modelo: 'a b\nc' })).status, 400);
      assert.equal((await vigia.post('entregar', { id: p.id, texto: 'x'.repeat(200_000) })).status, 413);
      assert.equal((await vigia.post('falha', { id: p.id, motivo: informado })).status, 200);
      await ate(() => obterSala(ctx, s.id).estado === 'pausada' && !amb.hub.coordenador!.estaRodando(s.id));
      assert.equal(obterSala(ctx, s.id).motivo_estado, motivo);
      retomarSala(ctx, s.id);
      amb.hub.coordenador!.conduzir(s.id);
    }
    const ev = ctx.banco.todos<{ seguranca: number; detalhe: string }>("SELECT seguranca, detalhe FROM eventos WHERE acao = 'sala_falha_provedor'");
    assert.deepEqual(ev.map((e) => !!e.seguranca), casos.map(([i]) => i === 'acesso_indevido'));
  } finally { await fim(); }
});

test('o dono pausa: o vigia fica sabendo e a resposta atrasada não entra; vigia religado não repete a fala', async () => {
  const { amb, ctx, vigia, abrir, fim } = await preparar();
  try {
    const s = abrir();
    const p = await vigia.esperarPedido();
    amb.hub.coordenador!.pausar(s.id);
    assert.equal((await vigia.post('continua', { id: p.id })).json.continua, false);
    assert.equal((await vigia.post('entregar', { id: p.id, texto: fala('atrasada') })).status, 409);
    assert.equal((await vigia.post('buscar')).json.pedido, null);

    await ate(() => !amb.hub.coordenador!.estaRodando(s.id));
    retomarSala(ctx, s.id);
    amb.hub.coordenador!.conduzir(s.id);
    await vigia.esperarPedido();
    assert.equal((await vigia.post('buscar')).json.pedido, null, 'perguntar de novo quer dizer que a resposta se perdeu');
    await ate(() => obterSala(ctx, s.id).estado === 'pausada');
    assert.equal(obterSala(ctx, s.id).motivo_estado, 'erro_provedor_interrompido');
    assert.equal(falasDaSala(ctx, s.id).length, 0);
  } finally { await fim(); }
});

test('modo somente leitura: o vigia não leva fala nenhuma', async () => {
  const { ctx, vigia, abrir, fim } = await preparar();
  try {
    abrir();
    entrarSomenteLeitura(ctx, 'teste');
    assert.equal((await vigia.post('buscar')).status, 423);
  } finally { await fim(); }
});

test('nada pago: o código não tem endereço nem chave de API de provedor', () => {
  const src = join(import.meta.dirname, '..', 'src');
  const arquivos = readdirSync(src, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
  assert.ok(arquivos.length > 20);
  const achados = arquivos.filter((a) => /api\.(openai|anthropic)\.com|(OPENAI|ANTHROPIC)_API_KEY/.test(readFileSync(a, 'utf8')));
  assert.deepEqual(achados, []);
});

test('pelo painel: o dono cria a credencial, o vigia aparece ligado e a sala inicia; vigia calado barra a retomada', async () => {
  const amb = await criarAmbiente({}, undefined, undefined, undefined, { silencioDoVigiaMs: 1500 });
  montarCenario(amb);
  try {
    const dono = new Dono(amb);
    await dono.configurar();
    await dono.entrar();
    const situacao = async () => { const d = (await dono.get('salas')).json; return [d.vigia_cadastrado, d.vigia_ligado]; };
    assert.deepEqual(await situacao(), [false, false]);
    const r = await dono.acao('criar_agente', { id: 'vigia-sala', nome: 'Vigia da sala', tipo_cliente: 'vigia-sala' });
    assert.equal(r.status, 200, r.texto);
    assert.ok(formatoDeTokenValido(r.json.token));
    assert.ok(!formatoDeTokenValido(r.json.token.slice(0, -1)));
    assert.deepEqual(await situacao(), [true, false]);
    assert.equal((await new VigiaFalso(amb, r.json.token).post('buscar')).json.pedido, null);
    assert.deepEqual(await situacao(), [true, true]);
    const criada = await dono.acao('sala_criar', { projeto: 'proj-a', titulo: 'Cache', problema: 'Como organizar?', max_rodadas: 1 });
    assert.equal(criada.status, 200, criada.texto);
    await ate(() => obterSala(amb.hub.ctx, criada.json.sala).estado === 'pausada');
    assert.deepEqual(await situacao(), [true, false]);
    assert.equal((await dono.preparar('sala_retomar', { sala: criada.json.sala })).status, 409);
    assert.equal((await dono.acao('sala_encerrar', { sala: criada.json.sala })).status, 200, 'encerrar não depende do vigia');
  } finally { await amb.fechar(); apagarPasta(amb.pasta); }
});

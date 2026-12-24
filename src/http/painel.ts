// Painel do dono (P-9: http://127.0.0.1:<porta>, Host e Origin exatos, GET só leitura, cookie HttpOnly e
// SameSite=Strict, CSP que impede incorporação, conteúdo de agente como texto puro). Sem token de agente aqui.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CABECALHOS_SEGURANCA, CorpoGrande, json, lerCorpo } from './borda.ts';
import { ErroUAH } from '../dominio/erros.ts';
import { motivoSomenteLeitura, type Contexto } from '../dominio/contexto.ts';
import {
  chaveAtual, criarDesafioDeLogin, definirSenhaComCodigoDeAcesso, encerrarSessao, ErroSenhaErrada, exigirSessao, login,
  redefinirSenhaComRecuperacao,
} from '../dominio/dono.ts';
import { executarAcao, prepararAcao, type Conducao } from '../dominio/acoes.ts';
import { arquivosLigados, falasDaSala, leituraLigada,listarSalas, obterSala } from '../dominio/salas.ts';
import { propostasPendentes } from '../dominio/propostas.ts';
import { padraoDeSegredo } from '../dominio/filtro.ts';
import { listarProjetos, listarAcessos } from '../dominio/projetos.ts';
import { listarAgentes, AVISO_VENCIMENTO_MS, TIPO_VIGIA_DA_SALA } from '../dominio/agentes.ts';
import { mensagensDoProjeto } from '../dominio/mensagens.ts';
import { motivoDoBloqueio, obterTarefa, tarefasDoProjeto } from '../dominio/tarefas.ts';
import { propostaDeTarefa } from '../dominio/decisao.ts';
import { execucaoDaTarefa, respostaDaTarefa, retornosDoProjeto, retornosNaoVistos } from '../dominio/retornos.ts';
import { verificarCorrente } from '../dominio/auditoria.ts';
import { situacaoDasCopias } from '../copias/copias.ts';
import { LimitadorDeTaxa } from '../dominio/limites.ts';
import { RE_SLUG } from '../dominio/filtro.ts';
import { VERSAO_HUB } from '../versao.ts';

const PASTA_PAINEL = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'painel');
const ESTATICOS: Record<string, { arquivo: string; tipo: string }> = {
  '/painel/': { arquivo: 'index.html', tipo: 'text/html; charset=utf-8' },
  '/painel/app.js': { arquivo: 'app.js', tipo: 'text/javascript; charset=utf-8' },
  '/painel/senha-que-assina.js': { arquivo: 'senha-que-assina.js', tipo: 'text/javascript; charset=utf-8' },
  '/painel/uma-por-vez.js': { arquivo: 'uma-por-vez.js', tipo: 'text/javascript; charset=utf-8' },
  '/painel/pastas.js': { arquivo: 'pastas.js', tipo: 'text/javascript; charset=utf-8' },
  '/painel/uso.js':{ arquivo: 'uso.js', tipo: 'text/javascript; charset=utf-8' },
  '/painel/estilo.css': { arquivo: 'estilo.css', tipo: 'text/css; charset=utf-8' },
};

const COOKIE = 'uahs';

function lerCookie(req: IncomingMessage): string | undefined {
  const c = req.headers.cookie;
  if (!c) return undefined;
  for (const parte of c.split(';')) {
    const [k, v] = parte.trim().split('=');
    if (k === COOKIE) return v;
  }
  return undefined;
}

export class Painel {
  private readonly ctx: Contexto;
  private readonly inundacao = new LimitadorDeTaxa();
  private alertouInundacao = 0;

  private readonly sala: Conducao;

  constructor(ctx: Contexto, sala: Conducao) {
    this.ctx = ctx;
    this.sala = sala;
  }

  private get origem(): string {
    return `http://127.0.0.1:${this.ctx.config.porta}`;
  }

  async atender(req: IncomingMessage, res: ServerResponse, caminho: string, consulta: URLSearchParams): Promise<void> {
    const ctx = this.ctx;
    const metodo = req.method ?? 'GET';
    // Inundação de pedidos (muito acima do uso humano): recusa rápida e alerta, sem bloqueio longo (P-8 revisto).
    if (!this.inundacao.permitir('painel', ctx.config.limites.pedidosPainelPorMinuto, 60_000, ctx.agora())) {
      if (ctx.agora() - this.alertouInundacao > 300_000) {
        this.alertouInundacao = ctx.agora();
        ctx.banco.executar('INSERT INTO alertas (tipo, texto, criado_em) VALUES (?, ?, ?)', 'inundacao_painel', 'Pedidos ao painel muito acima do uso humano: algum programa local está insistindo.', new Date(ctx.agora()).toISOString());
      }
      return json(res, 429, { erro: 'Pedidos demais. Aguarde um minuto.' });
    }
    // Origin exato (P-9 controle 2); POST sempre exige Origin do próprio painel.
    const origin = req.headers.origin;
    if (origin !== undefined && origin !== this.origem) return json(res, 403, { erro: 'Origem recusada.' });
    if (metodo === 'POST' && origin !== this.origem) return json(res, 403, { erro: 'Origem recusada.' });
    const site = req.headers['sec-fetch-site'];
    if (metodo === 'POST' && site !== undefined && site !== 'same-origin') return json(res, 403, { erro: 'Origem recusada.' });

    if (metodo === 'GET' && ESTATICOS[caminho]) {
      const e = ESTATICOS[caminho]!;
      res.writeHead(200, { 'Content-Type': e.tipo, ...CABECALHOS_SEGURANCA });
      res.end(readFileSync(join(PASTA_PAINEL, e.arquivo)));
      return;
    }
    if (metodo === 'GET' && caminho === '/painel') {
      res.writeHead(302, { Location: '/painel/', ...CABECALHOS_SEGURANCA });
      res.end();
      return;
    }
    if (!caminho.startsWith('/painel/api/')) return json(res, 404, { erro: 'Não encontrado.' });
    if (req.headers.authorization) return json(res, 403, { erro: 'O painel não aceita credencial de agente.' }); // DS3 regra 1
    const rota = caminho.slice('/painel/api/'.length);

    try {
      if (metodo === 'GET') return this.consultar(req, res, rota, consulta);
      if (metodo !== 'POST') return json(res, 405, { erro: 'Método não permitido.' });
      let corpo: Record<string, unknown> = {};
      try {
        const bruto = await lerCorpo(req, ctx.config.limites.bytesCorpo);
        corpo = bruto.length ? JSON.parse(bruto.toString('utf8')) : {};
        if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new Error();
      } catch (e) {
        if (e instanceof CorpoGrande) return json(res, 413, { erro: 'Pedido grande demais.' });
        return json(res, 400, { erro: 'Pedido inválido.' });
      }
      return await this.alterar(req, res, rota, corpo);
    } catch (e) {
      if (e instanceof ErroSenhaErrada) {
        // Atraso só nesta resposta (P-8 revisto): nunca para a próxima tentativa nem para a conta.
        await new Promise((r) => setTimeout(r, process.env.UAH_TESTE === '1' ? 5 : 1000));
        return json(res, 401, { erro: e.publico });
      }
      if (e instanceof ErroUAH) {
        const semSessao = e.codigo === 'sem_sessao' || e.codigo === 'outra_aba';
        return json(res, e.status, { erro: e.publico, ...(semSessao ? { sem_sessao: true } : {}) });
      }
      console.error('[uah] erro no painel:', (e as Error).message);
      return json(res, 500, { erro: 'Erro interno do hub.' });
    }
  }

  /** Cookie + id público da sessão (cabeçalho X-UAH-Sessao), que só a aba que entrou conhece. */
  private sessao(req: IncomingMessage, renovar = true): string {
    const id = req.headers['x-uah-sessao'];
    return exigirSessao(this.ctx, lerCookie(req), typeof id === 'string' ? id : undefined, renovar);
  }

  /** Como sessao(), mas devolve null em vez de recusar. */
  private sessaoOuNull(req: IncomingMessage): string | null {
    try {
      return this.sessao(req);
    } catch (e) {
      if (e instanceof ErroUAH) return null;
      throw e;
    }
  }

  private consultar(req: IncomingMessage, res: ServerResponse, rota: string, q: URLSearchParams): void {
    const ctx = this.ctx;
    if (rota === 'estado') {
      return json(res, 200, {
        configurado: !!chaveAtual(ctx), sessao: !!this.sessaoOuNull(req), modo: ctx.config.modo,
        somente_leitura: motivoSomenteLeitura(ctx), versao: VERSAO_HUB,
      });
    }
    // A sala ao vivo, o uso das assinaturas e as pastas a tela consulta sozinha: não renovam o prazo de sessão parada.
    this.sessao(req, !['sala', 'uso', 'pastas'].includes(rota));
    switch (rota) {
      case 'pastas':
        return json(res, 200, this.sala.conexoes.retrato());
      case 'uso':
        this.sala.uso.painelAberto();
        return json(res, 200, { vigia_ligado: this.sala.fila?.vigiaLigado ?? true, ...this.sala.uso.retrato() });
      case 'salas':
        return json(res, 200, {
          vigia_ligado: this.sala.fila?.vigiaLigado ?? true,
          vigia_cadastrado: listarAgentes(ctx).some((a) => a.tipo_cliente === TIPO_VIGIA_DA_SALA && !a.arquivado_em),
          salas: listarSalas(ctx, null),
          propostas: propostasPendentes(ctx),
          leitura: listarProjetos(ctx).map((p) => p.id).filter((id) => leituraLigada(ctx, id)),
          arquivos: listarProjetos(ctx).map((p) => p.id).filter((id) => arquivosLigados(ctx, id)),
        });
      case 'sala': {
        const sala = obterSala(ctx, q.get('id') ?? '');
        const depois = Math.max(0, Number(q.get('depois')) || 0);
        let parcial = this.sala.coordenador.parcial(sala.id);
        // O filtro de credencial vale também para o texto que ainda está chegando e não foi gravado.
        if (parcial && padraoDeSegredo(parcial.texto)) parcial = { ...parcial, texto: '[trecho escondido pelo hub: parecia conter uma credencial]' };
        const tarefa = sala.tarefa_id ? obterTarefa(ctx, sala.tarefa_id) : undefined;
        return json(res, 200, {
          sala, falas: falasDaSala(ctx, sala.id, depois), parcial,
          proposta: propostaDeTarefa(ctx, sala),
          tarefa_estado: tarefa?.estado ?? null,
          tarefa_bloqueio: tarefa ? motivoDoBloqueio(ctx, tarefa) : null,
          execucao: tarefa ? execucaoDaTarefa(ctx, tarefa.id) : [],
          responder: tarefa ? respostaDaTarefa(ctx, tarefa.id) : null,
        });
      }
      case 'inicio': {
        const anterior = ctx.banco.meta('visita_anterior') || null;
        const desde = anterior ?? '0000';
        const tentativas = ctx.banco.um<{ n: number }>("SELECT COUNT(*) AS n FROM eventos WHERE resultado = 'recusado' AND ator_tipo IN ('dono','anonimo') AND criado_em > ?", desde)!.n;
        const decisoes = ctx.banco.todos("SELECT a.tarefa_id, a.decisao, a.motivo, a.criado_em, t.titulo, t.projeto_id FROM aprovacoes a JOIN tarefas t ON t.id = a.tarefa_id WHERE a.criado_em > ? ORDER BY a.criado_em DESC LIMIT 50", desde);
        const trocada = ctx.banco.meta('senha_trocada_em');
        const agora = ctx.agora();
        const vencendo = ctx.banco.todos(
          'SELECT id, agente_id, expira_em FROM tokens WHERE revogado_em IS NULL AND expira_em > ? AND expira_em <= ? ORDER BY expira_em',
          new Date(agora).toISOString(), new Date(agora + AVISO_VENCIMENTO_MS).toISOString(),
        );
        return json(res, 200, {
          visita_anterior: anterior,
          desde_a_ultima_visita: { decisoes, tentativas_recusadas: Number(tentativas) },
          senha_trocada_recentemente: trocada && agora - Date.parse(trocada) < 7 * 24 * 3600_000 ? trocada : null,
          alertas: ctx.banco.todos('SELECT id, tipo, texto, criado_em FROM alertas WHERE visto_em IS NULL ORDER BY id DESC'),
          retornos: retornosNaoVistos(ctx),
          salas_propostas: propostasPendentes(ctx).length,
          pendentes: Number(ctx.banco.um<{ n: number }>("SELECT COUNT(*) AS n FROM tarefas WHERE estado = 'proposta'")!.n),
          somente_leitura: motivoSomenteLeitura(ctx),
          restauracao_pendente: ctx.banco.meta('restauracao_pendente') ? JSON.parse(ctx.banco.meta('restauracao_pendente')!) : null,
          tokens_vencendo: vencendo,
          modo: ctx.config.modo,
        });
      }
      case 'aprovacoes':
        return json(res, 200, { tarefas: tarefasDoProjeto(ctx, null, 'proposta') });
      case 'projetos':
        return json(res, 200, { projetos: listarProjetos(ctx), acessos: listarAcessos(ctx) });
      case 'agentes':
        return json(res, 200, { agentes: listarAgentes(ctx) });
      case 'projeto': {
        const id = q.get('id') ?? '';
        if (!RE_SLUG.test(id)) return json(res, 400, { erro: 'Projeto inválido.' });
        return json(res, 200, { mensagens: mensagensDoProjeto(ctx, id), tarefas: tarefasDoProjeto(ctx, id), retornos: retornosDoProjeto(ctx, id) });
      }
      case 'historico': {
        const projeto = q.get('projeto') || null;
        const antes = Number(q.get('antes_de') ?? '0') || null;
        const eventos = ctx.banco.todos(
          'SELECT seq, criado_em, ator_tipo, ator_id, projeto_id, acao, resultado, seguranca, detalhe, hash FROM eventos WHERE (? IS NULL OR projeto_id = ?) AND (? IS NULL OR seq < ?) ORDER BY seq DESC LIMIT 200',
          projeto, projeto, antes, antes,
        );
        return json(res, 200, { eventos });
      }
      case 'corrente':
        return json(res, 200, verificarCorrente(ctx.banco));
      case 'copias':
        return json(res, 200, situacaoDasCopias(ctx));
      default:
        return json(res, 404, { erro: 'Não encontrado.' });
    }
  }

  private async alterar(req: IncomingMessage, res: ServerResponse, rota: string, c: Record<string, unknown>): Promise<void> {
    const ctx = this.ctx;
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    switch (rota) {
      case 'login/desafio': {
        const chave = chaveAtual(ctx);
        if (!chave) return json(res, 409, { erro: 'A senha ainda não foi definida.' });
        const d = criarDesafioDeLogin(ctx, str(c.chave_sessao));
        return json(res, 200, { desafio: d.id, texto: d.texto, sal: chave.sal, iteracoes: chave.iteracoes });
      }
      case 'login': {
        const r = login(ctx, str(c.desafio), str(c.assinatura));
        const maxAge = ctx.config.limites.sessaoMaximaMin * 60;
        return json(res, 200, { ok: true, sessao: r.sessao }, { 'Set-Cookie': `${COOKIE}=${r.cookie}; HttpOnly; SameSite=Strict; Path=/painel; Max-Age=${maxAge}` });
      }
      case 'sair': {
        // Aba antiga saindo não derruba a sessão da aba nova (o cookie é o mesmo).
        const s = this.sessaoOuNull(req);
        if (!s) return json(res, 200, { ok: true });
        encerrarSessao(ctx, s);
        this.sala.uso.painelFechado();
        return json(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/painel; Max-Age=0` });
      }
      case 'configurar': {
        const codigos = definirSenhaComCodigoDeAcesso(ctx, str(c.codigo), str(c.chave_publica), str(c.sal), Number(c.iteracoes));
        return json(res, 200, { codigos_recuperacao: codigos, aviso: 'Anote estes códigos no papel. Eles aparecem só agora, redefinem a senha e nunca aprovam tarefas.' });
      }
      case 'recuperar': {
        const restantes = redefinirSenhaComRecuperacao(ctx, str(c.codigo), str(c.chave_publica), str(c.sal), Number(c.iteracoes));
        return json(res, 200, { ok: true, codigos_restantes: restantes });
      }
      // Botão "Atualizar" (F-32): só adianta uma leitura. Não altera dado nenhum, por isso não é ação assinada.
      case 'uso/atualizar': {
        this.sessao(req);
        return json(res, 200, { ok: true, pedido: this.sala.uso.atualizar() });
      }
      case 'acao/preparar': {
        const s = this.sessao(req);
        const entrada = c.entrada && typeof c.entrada === 'object' ? (c.entrada as Record<string, unknown>) : {};
        return json(res, 200, prepararAcao(ctx, s, str(c.acao), entrada, this.sala));
      }
      case 'acao/executar': {
        const s = this.sessao(req);
        const r = await executarAcao(ctx, s, str(c.desafio), str(c.assinatura), this.sala);
        return json(res, 200, r);
      }
      default:
        return json(res, 404, { erro: 'Não encontrado.' });
    }
  }
}

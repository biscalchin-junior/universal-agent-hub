// Servidor HTTP do hub: só 127.0.0.1 (D3), Host exato, /mcp sem Origin (DS4 regra 9), autenticação antes do SDK.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { toNodeHandler } from '@modelcontextprotocol/node';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { CorpoGrande, erroJsonRpc, json, lerCorpo, LogTecnico, CABECALHOS_SEGURANCA } from './borda.ts';
import { criarAdaptadorMcp } from './mcp.ts';
import { Painel } from './painel.ts';
import { atenderVigia } from './vigia.ts';
import type { FilaDeFalas } from '../dominio/fila-de-falas.ts';
import type { UsoDasAssinaturas } from '../dominio/uso.ts';
import { autenticar, FalhaDeAutenticacao } from '../dominio/agentes.ts';
import { ErroUAH, MSG } from '../dominio/erros.ts';
import { esperarResposta, registrarRetorno } from '../dominio/retornos.ts';
import type { Contexto } from '../dominio/contexto.ts';
import type { Conducao } from '../dominio/acoes.ts';

export const MAX_LOTE = 4;

export class ServidorHttp {
  private readonly ctx: Contexto;
  private readonly http: Server;
  private readonly log: LogTecnico;
  private readonly painel: Painel;
  private readonly fila: FilaDeFalas | null;
  private readonly uso: UsoDasAssinaturas;
  private readonly mcp;
  private readonly noMcp;
  private hostEsperado: string;

  constructor(ctx: Contexto, log: LogTecnico, sala: Conducao) {
    this.ctx = ctx;
    this.log = log;
    this.painel = new Painel(ctx, sala);
    this.fila = sala.fila ?? null;
    this.uso = sala.uso;
    this.hostEsperado = `127.0.0.1:${ctx.config.porta}`;
    this.mcp = criarAdaptadorMcp({
      ctx,
      antesDaFerramenta: (agenteId, ferramenta) => {
        if (!ctx.limitador.permitir(`chamadas:${agenteId}`, ctx.config.limites.chamadasPorMinuto, 60_000, ctx.agora())) {
          throw new ErroUAH('limite_chamadas', MSG.limite, 429);
        }
        if (ferramenta === 'uah_criar_tarefa' && !ctx.limitador.permitir(`tarefas:${agenteId}`, ctx.config.limites.tarefasPorHora, 3600_000, ctx.agora())) {
          throw new ErroUAH('limite_tarefas', MSG.limite, 429);
        }
        // Proposta de sala (F-38): conta à parte, com o mesmo teto por hora.
        if (ferramenta === 'uah_propor_sala' && !ctx.limitador.permitir(`propostas:${agenteId}`, ctx.config.limites.tarefasPorHora, 3600_000, ctx.agora())) {
          throw new ErroUAH('limite_tarefas', MSG.limite, 429);
        }
      },
      aoRecusar: (agenteId, ferramenta, e, projetoId) => {
        ctx.somador.recusa(ctx.agora(), {
          atorTipo: 'agente', atorId: agenteId, projetoId: projetoId ?? null, acao: ferramenta, resultado: e.status >= 500 ? 'erro' : 'recusado',
          seguranca: ['sem_acesso_projeto', 'sem_capacidade', 'segredo_detectado', 'limite_chamadas', 'limite_tarefas', 'nao_e_seu', 'sem_aprovacao_valida', 'sem_permissao_pastas'].includes(e.codigo),
          detalhe: { motivo: e.codigo },
        });
      },
    });
    this.noMcp = toNodeHandler(this.mcp, { maxRequestBodySize: ctx.config.limites.bytesCorpo });
    this.http = createServer((req, res) => {
      const inicio = Date.now();
      let agente: string | null = null;
      res.on('finish', () => this.log.registrar({ metodo: req.method, caminho: req.url ?? '', status: res.statusCode, ms: Date.now() - inicio, agente }));
      this.atender(req, res, (id) => (agente = id)).catch((e) => {
        console.error('[uah] erro inesperado:', (e as Error).message);
        if (!res.headersSent) json(res, 500, { erro: 'Erro interno do hub.' });
        else res.end();
      });
    });
    this.http.requestTimeout = 30_000;
    this.http.headersTimeout = 10_000;
  }

  private async atender(req: IncomingMessage, res: ServerResponse, marcarAgente: (id: string) => void): Promise<void> {
    // Host exato: barra troca de endereço (DNS rebinding) e "localhost" (P-9 controle 1).
    if (req.headers.host !== this.hostEsperado) return json(res, 403, { erro: 'Host recusado.' });
    const url = new URL(req.url ?? '/', `http://${this.hostEsperado}`);
    const caminho = url.pathname;
    if (caminho === '/mcp') return this.atenderMcp(req, res, url, marcarAgente);
    if (caminho.startsWith('/vigia/') && this.fila) return this.rotasDoVigia(req, res, url, this.fila, marcarAgente);
    if (caminho === '/retorno' || caminho === '/retorno/esperar') return this.rotaDoRetorno(req, res, url, marcarAgente);
    if (caminho === '/painel' || caminho.startsWith('/painel/')) return this.painel.atender(req, res, caminho, url.searchParams);
    if (caminho === '/' && req.method === 'GET') {
      res.writeHead(302, { Location: '/painel/', ...CABECALHOS_SEGURANCA });
      res.end();
      return;
    }
    return json(res, 404, { erro: 'Não encontrado.' });
  }

  /**
   * Porta comum do /mcp e do /vigia: Origin, consulta na URL, credencial e teto de pedidos. Devolve quem é, ou null se já
   * respondeu com a recusa.
   */
  private identificar(req: IncomingMessage, res: ServerResponse, url: URL, uso: 'mcp' | 'vigia', marcarAgente: (id: string) => void): string | null {
    const ctx = this.ctx;
    const recusar = (status: number, codigo: number, mensagem: string, extras?: Record<string, string>): null => {
      erroJsonRpc(res, status, codigo, mensagem, extras);
      return null;
    };
    // Clientes de agente não mandam Origin; navegador manda (DS4 regra 9).
    if (req.headers.origin !== undefined) return recusar(403, -32000, 'Origem recusada.');
    if (url.search) {
      const motivo = /uah_|token|bearer|auth/i.test(url.search) ? 'token_na_url' : 'consulta_na_url';
      ctx.somador.recusa(ctx.agora(), { atorTipo: 'anonimo', acao: `${uso}_autenticar`, resultado: 'recusado', seguranca: true, detalhe: { motivo } });
      return recusar(401, -32001, 'Não autorizado.', { 'WWW-Authenticate': 'Bearer error="invalid_request"' });
    }
    // Autenticação antes de tudo: sem token válido, nenhuma ferramenta é listada (DS4 regra 2).
    let agenteId: string;
    try {
      agenteId = autenticar(ctx, req.headers.authorization, uso).agente.id;
    } catch (e) {
      const motivo = e instanceof FalhaDeAutenticacao ? e.motivo : 'erro';
      ctx.somador.recusa(ctx.agora(), { atorTipo: 'anonimo', acao: `${uso}_autenticar`, resultado: 'recusado', seguranca: true,
        detalhe: { motivo, token_id: e instanceof FalhaDeAutenticacao ? e.tokenId : null } });
      return recusar(401, -32001, 'Não autorizado.', { 'WWW-Authenticate': 'Bearer error="invalid_token"' });
    }
    marcarAgente(agenteId);
    // Teto de pedidos HTTP por agente (reconexões frequentes ficam limitadas e registradas).
    if (!ctx.limitador.permitir(`http:${agenteId}`, ctx.config.limites.chamadasPorMinuto * 5, 60_000, ctx.agora())) {
      ctx.somador.recusa(ctx.agora(), { atorTipo: 'agente', atorId: agenteId, acao: `${uso}_pedido`, resultado: 'recusado', seguranca: true, detalhe: { motivo: 'limite_pedidos_http' } });
      return recusar(429, -32000, MSG.limite);
    }
    return agenteId;
  }

  /** Vigia da sala (F-28): só POST, credencial própria e as rotas de vigia.ts. */
  private async rotasDoVigia(req: IncomingMessage, res: ServerResponse, url: URL, fila: FilaDeFalas, marcarAgente: (id: string) => void): Promise<void> {
    const vigiaId = this.identificar(req, res, url, 'vigia', marcarAgente);
    if (!vigiaId) return;
    const rota = url.pathname.slice('/vigia/'.length);
    return this.atenderPost(req, res, vigiaId, 'vigia_pedido', (corpo) => atenderVigia(this.ctx, fila, this.uso, vigiaId, rota, corpo));
  }

  /**
   * Retorno da janela do Claude Code (F-36): mesma credencial do /mcp. /retorno só escreve, e nenhum agente lê de volta;
   * /retorno/esperar entrega a resposta do dono a quem mandou aquele retorno.
   */
  private async rotaDoRetorno(req: IncomingMessage, res: ServerResponse, url: URL, marcarAgente: (id: string) => void): Promise<void> {
    const agenteId = this.identificar(req, res, url, 'mcp', marcarAgente);
    if (!agenteId) return;
    // Fora do teto de chamadas: a espera pergunta de 3 em 3 segundos. O teto de pedidos HTTP continua valendo.
    if (url.pathname === '/retorno/esperar') return this.atenderPost(req, res, agenteId, 'retorno_esperar', (corpo) => ({ ...esperarResposta(this.ctx, agenteId, corpo) }));
    return this.atenderPost(req, res, agenteId, 'retorno', (corpo) => {
      if (!this.ctx.limitador.permitir(`chamadas:${agenteId}`, this.ctx.config.limites.chamadasPorMinuto, 60_000, this.ctx.agora())) {
        throw new ErroUAH('limite_chamadas', MSG.limite, 429);
      }
      return { ...registrarRetorno(this.ctx, agenteId, corpo) };
    });
  }

  /** POST com corpo JSON de quem já se identificou; recusa do domínio vai ao histórico. */
  private async atenderPost(req: IncomingMessage, res: ServerResponse, agenteId: string, acao: string, fn: (corpo: unknown) => Record<string, unknown>): Promise<void> {
    const ctx = this.ctx;
    if (req.method !== 'POST') return json(res, 405, { erro: 'Método não permitido.' });
    let corpo: unknown;
    try {
      corpo = JSON.parse((await lerCorpo(req, ctx.config.limites.bytesCorpo)).toString('utf8'));
    } catch (e) {
      if (e instanceof CorpoGrande) return json(res, 413, { erro: 'Pedido grande demais.' });
      return json(res, 400, { erro: 'Pedido inválido.' });
    }
    try {
      return json(res, 200, fn(corpo));
    } catch (e) {
      if (!(e instanceof ErroUAH)) throw e;
      ctx.somador.recusa(ctx.agora(), { atorTipo: 'agente', atorId: agenteId, acao, resultado: 'recusado',
        seguranca: ['sem_acesso_projeto', 'sem_capacidade'].includes(e.codigo), detalhe: { motivo: e.codigo } });
      return json(res, e.status, { erro: e.publico, codigo: e.codigo });
    }
  }

  private async atenderMcp(req: IncomingMessage, res: ServerResponse, url: URL, marcarAgente: (id: string) => void): Promise<void> {
    const ctx = this.ctx;
    const agenteId = this.identificar(req, res, url, 'mcp', marcarAgente);
    if (!agenteId) return;
    let corpo: unknown = undefined;
    if (req.method === 'POST') {
      try {
        const bruto = await lerCorpo(req, ctx.config.limites.bytesCorpo);
        corpo = JSON.parse(bruto.toString('utf8'));
      } catch (e) {
        if (e instanceof CorpoGrande) return erroJsonRpc(res, 413, -32600, 'Pedido grande demais.');
        return erroJsonRpc(res, 400, -32700, 'JSON inválido.');
      }
      if (Array.isArray(corpo) && (corpo.length === 0 || corpo.length > MAX_LOTE)) return erroJsonRpc(res, 400, -32600, 'Lote recusado.');
    }
    const auth: AuthInfo = { token: '[oculto]', clientId: agenteId, scopes: [] };
    (req as IncomingMessage & { auth?: AuthInfo }).auth = auth;
    await this.noMcp(req as never, res as never, corpo);
  }

  escutar(): Promise<number> {
    return new Promise((resolver, rejeitar) => {
      this.http.once('error', rejeitar);
      // D3: só 127.0.0.1, nunca 0.0.0.0.
      this.http.listen(this.ctx.config.porta, '127.0.0.1', () => {
        const end = this.http.address();
        const porta = typeof end === 'object' && end ? end.port : this.ctx.config.porta;
        // Porta 0 (testes): adota a porta sorteada para os conferentes de Host e Origin.
        this.ctx.config.porta = porta;
        this.hostEsperado = `127.0.0.1:${porta}`;
        resolver(porta);
      });
    });
  }

  async fechar(): Promise<void> {
    await this.mcp.close();
    await new Promise<void>((r) => this.http.close(() => r()));
    this.http.closeAllConnections();
  }
}

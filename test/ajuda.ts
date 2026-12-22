// Ajudantes dos testes: hub com dados FICTÍCIOS em pasta temporária, relógio simulado e clientes HTTP.
import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hub, type OpcoesHub, type ProvedoresDaSala } from '../src/hub.ts';
import { LIMITES_PADRAO, type Config, type Limites } from '../src/config.ts';
import { criarAgente } from '../src/dominio/agentes.ts';
import { criarProjeto, definirAcesso, type Capacidades } from '../src/dominio/projetos.ts';
import { gerarCodigoDeAcesso } from '../src/dominio/dono.ts';
// @ts-ignore módulo JS do navegador, usado igual nos testes
import { derivarChaves, criarChaveDaSessao, ehDesafioDeLogin, assinar, assinarAcao, novoSal } from '../src/painel/senha-que-assina.js';

process.env.UAH_TESTE = '1';

export const SENHA_TESTE = 'frase de teste ficticia para o painel 2026';
export const ITERACOES_TESTE = 100_000;

export interface Ambiente {
  hub: Hub;
  porta: number;
  pasta: string;
  entrega: string;
  config: Config;
  relogio: { t: number };
  fechar: (copiaFinal?: boolean) => Promise<void>;
  reiniciar: () => Promise<Ambiente>;
}

export async function criarAmbiente(limites: Partial<Limites> = {}, pastaExistente?: string, relogioExistente?: { t: number },
  provedoresDaSala?: ProvedoresDaSala, extras: Pick<OpcoesHub, 'silencioDoVigiaMs' | 'migracoes'> = {}): Promise<Ambiente> {
  const pasta = pastaExistente ?? mkdtempSync(join(tmpdir(), 'uah-teste-'));
  const entrega = join(pasta, 'entrega');
  const config: Config = {
    modo: 'desenvolvimento', porta: 0, pastaDados: join(pasta, 'dados'), pastaEntregaCopias: entrega, contaServico: 'uah-servico',
    limites: { ...LIMITES_PADRAO, iteracoesPbkdf2: ITERACOES_TESTE, ...limites },
  };
  const relogio = relogioExistente ?? { t: Date.parse('2026-12-18T12:00:00Z') };
  const { hub, porta } = await Hub.iniciar({ config, agora: () => relogio.t, semAgendador: true, semTrava: true, provedoresDaSala, ...extras });
  const amb: Ambiente = {
    hub, porta, pasta, entrega, config, relogio,
    fechar: async (copiaFinal = false) => {
      await hub.parar(copiaFinal);
    },
    reiniciar: async () => {
      await hub.parar(false);
      return criarAmbiente(limites, pasta, relogio, provedoresDaSala, extras);
    },
  };
  return amb;
}

export function apagarPasta(pasta: string): void {
  rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

// ---------- HTTP cru (permite Host, Origin e cabeçalhos arbitrários) ----------

export interface Resposta {
  status: number;
  cabecalhos: Record<string, string | string[] | undefined>;
  texto: string;
  json: any;
}

export function http(porta: number, metodo: string, caminho: string, cabecalhos: Record<string, string> = {}, corpo?: string): Promise<Resposta> {
  return new Promise((resolver, rejeitar) => {
    const req = request({ host: '127.0.0.1', port: porta, method: metodo, path: caminho, headers: { Host: `127.0.0.1:${porta}`, ...cabecalhos } }, (res) => {
      const partes: Buffer[] = [];
      res.on('data', (p) => partes.push(p));
      res.on('end', () => {
        const texto = Buffer.concat(partes).toString('utf8');
        let json: any = null;
        try {
          const linhaData = texto.split('\n').find((l) => l.startsWith('data: '));
          json = JSON.parse(linhaData ? linhaData.slice(6) : texto);
        } catch { /* não é JSON */ }
        resolver({ status: res.statusCode ?? 0, cabecalhos: res.headers, texto, json });
      });
    });
    req.on('error', rejeitar);
    if (corpo !== undefined) req.write(corpo);
    req.end();
  });
}

// ---------- cliente MCP (era antiga, como o ChatGPT Desktop, e era nova, como o Claude Code) ----------

export type Era = 'legacy' | 'modern';

export class ClienteMcp {
  readonly porta: number;
  readonly token: string;
  readonly era: Era;
  private id = 1;
  private iniciado = false;

  constructor(porta: number, token: string, era: Era = 'legacy') {
    this.porta = porta;
    this.token = token;
    this.era = era;
  }

  private cab(extra: Record<string, string> = {}): Record<string, string> {
    const base: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${this.token}` };
    if (this.era === 'modern') base['MCP-Protocol-Version'] = '2026-07-28';
    else if (this.iniciado) base['MCP-Protocol-Version'] = '2025-06-18';
    return { ...base, ...extra };
  }

  private meta() {
    return { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name: 'teste', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} };
  }

  async rpc(metodo: string, params: Record<string, unknown> = {}, extra: Record<string, string> = {}): Promise<Resposta> {
    if (this.era === 'legacy' && !this.iniciado && metodo !== 'initialize') await this.iniciar();
    const p = this.era === 'modern' ? { ...params, _meta: this.meta() } : params;
    const cab = this.era === 'modern' ? { 'Mcp-Method': metodo, ...(metodo === 'tools/call' ? { 'Mcp-Name': String(params.name) } : {}), ...extra } : extra;
    return http(this.porta, 'POST', '/mcp', this.cab(cab), JSON.stringify({ jsonrpc: '2.0', id: this.id++, method: metodo, params: p }));
  }

  async iniciar(): Promise<Resposta> {
    const r = await http(this.porta, 'POST', '/mcp', this.cab(), JSON.stringify({
      jsonrpc: '2.0', id: this.id++, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'teste', version: '1' } },
    }));
    if (r.status === 200) {
      this.iniciado = true;
      await http(this.porta, 'POST', '/mcp', this.cab(), JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }));
    }
    return r;
  }

  async ferramentas(): Promise<string[]> {
    const r = await this.rpc('tools/list');
    return (r.json?.result?.tools ?? []).map((t: { name: string }) => t.name);
  }

  /** Chama uma ferramenta. Devolve { ok, dados (JSON), texto, status }. */
  async chamar(nome: string, args: Record<string, unknown> = {}): Promise<{ ok: boolean; dados: any; texto: string; status: number; erroRpc?: any }> {
    const r = await this.rpc('tools/call', { name: nome, arguments: args });
    if (r.json?.error) return { ok: false, dados: null, texto: r.json.error.message, status: r.status, erroRpc: r.json.error };
    const res = r.json?.result;
    const texto: string = res?.content?.[0]?.text ?? r.texto;
    let dados: any = null;
    try { dados = JSON.parse(texto); } catch { /* texto simples */ }
    return { ok: !!res && !res.isError, dados, texto, status: r.status };
  }
}

// ---------- cenário padrão ----------

export interface Cenario {
  tokens: Record<string, string>;
}

/** Projetos A e B; agentes chatgpt, claude e um 3º fictício (codex-ficticio). */
export function montarCenario(amb: Ambiente): Cenario {
  const ctx = amb.hub.ctx;
  criarProjeto(ctx, { id: 'proj-a', nome: 'Projeto A' });
  criarProjeto(ctx, { id: 'proj-b', nome: 'Projeto B' });
  const tokens: Record<string, string> = {};
  for (const [id, tipo] of [['chatgpt', 'chatgpt'], ['claude', 'claude-code'], ['codex-ficticio', 'codex'], ['so-b', 'teste']]) {
    tokens[id] = criarAgente(ctx, { id: id!, nome: id!, tipoCliente: tipo! }).token;
  }
  const todas: Capacidades = { ler: true, enviar_mensagem: true, pedir_tarefa: true, executar_tarefa: true };
  definirAcesso(ctx, 'chatgpt', 'proj-a', todas, true);
  definirAcesso(ctx, 'claude', 'proj-a', todas, true);
  definirAcesso(ctx, 'codex-ficticio', 'proj-a', { ler: true, enviar_mensagem: true, pedir_tarefa: false, executar_tarefa: false }, true);
  definirAcesso(ctx, 'so-b', 'proj-b', todas, true);
  return { tokens };
}

// ---------- dono no painel ----------

export class Dono {
  readonly amb: Ambiente;
  cookie = '';
  /** Id público e chave temporária da sessão, como na memória da aba do painel. */
  sessao = '';
  chaveSessao: { privada: CryptoKey; publica: string } | null = null;
  private chaves = new Map<string, Promise<{ privada: CryptoKey; publica: string }>>();
  sal = '';

  constructor(amb: Ambiente) {
    this.amb = amb;
  }

  cab(extra: Record<string, string> = {}): Record<string, string> {
    return { Origin: `http://127.0.0.1:${this.amb.porta}`, 'Content-Type': 'application/json', ...this.credenciais(), ...extra };
  }

  private credenciais(): Record<string, string> {
    return { ...(this.cookie ? { Cookie: `uahs=${this.cookie}` } : {}), ...(this.sessao ? { 'X-UAH-Sessao': this.sessao } : {}) };
  }

  post(rota: string, corpo: unknown, extra: Record<string, string> = {}): Promise<Resposta> {
    return http(this.amb.porta, 'POST', `/painel/api/${rota}`, this.cab(extra), JSON.stringify(corpo));
  }

  get(rota: string): Promise<Resposta> {
    return http(this.amb.porta, 'GET', `/painel/api/${rota}`, this.credenciais());
  }

  chave(senha: string, sal: string): Promise<{ privada: CryptoKey; publica: string }> {
    const k = `${senha}|${sal}`;
    if (!this.chaves.has(k)) this.chaves.set(k, derivarChaves(senha, sal, ITERACOES_TESTE) as Promise<{ privada: CryptoKey; publica: string }>);
    return this.chaves.get(k)!;
  }

  async configurar(senha = SENHA_TESTE): Promise<string[]> {
    const codigo = gerarCodigoDeAcesso(this.amb.hub.ctx);
    this.sal = novoSal();
    const { publica } = await this.chave(senha, this.sal);
    const r = await this.post('configurar', { codigo, chave_publica: publica, sal: this.sal, iteracoes: ITERACOES_TESTE });
    if (r.status !== 200) throw new Error(`configurar: ${r.status} ${r.texto}`);
    return r.json.codigos_recuperacao;
  }

  async entrar(senha = SENHA_TESTE): Promise<Resposta> {
    const nova = await criarChaveDaSessao();
    const d = await this.post('login/desafio', { chave_sessao: nova.publica });
    const { privada } = await this.chave(senha, d.json.sal);
    const r = await this.post('login', { desafio: d.json.desafio, assinatura: await assinar(privada, d.json.texto) });
    const c = r.cabecalhos['set-cookie'];
    const linha = Array.isArray(c) ? c[0] : c;
    if (r.status === 200 && linha) {
      this.cookie = /uahs=([^;]*)/.exec(linha)![1]!;
      this.sessao = r.json.sessao;
      this.chaveSessao = nova;
    }
    return r;
  }

  async preparar(acao: string, entrada: Record<string, unknown>): Promise<Resposta> {
    return this.post('acao/preparar', { acao, entrada });
  }

  /** Assina direto com a chave da senha (só o login aceita). */
  async assinarComSenha(texto: string, sal = this.sal, senha = SENHA_TESTE): Promise<string> {
    const { privada } = await this.chave(senha, sal);
    return assinar(privada, texto);
  }

  /** Assina com a chave da sessão (as ações). */
  async assinarAcao(texto: string): Promise<string> {
    return assinar(this.chaveSessao!.privada, texto);
  }

  /** O que a tela mostra antes do clique, nas ações em que a aba confere isso ao assinar. */
  async naTela(acao: string, entrada: Record<string, unknown>): Promise<any> {
    if (acao === 'decidir_tarefa') return (await this.get('aprovacoes')).json.tarefas?.find((t: { id: string }) => t.id === entrada.tarefa);
    if (acao === 'proposta_aceitar') return (await this.get('salas')).json.propostas?.find((p: { id: string }) => p.id === entrada.proposta);
    if (acao === 'reancorar_corrente') return (await this.get('corrente')).json;
    if (acao === 'confirmar_restauracao') return (await this.get('inicio')).json.restauracao_pendente;
    return undefined;
  }

  /** Lê a tela, prepara, confere e assina com o código da aba do painel, e executa. */
  async acao(acao: string, entrada: Record<string, unknown> = {}): Promise<Resposta> {
    const naTela = await this.naTela(acao, entrada);
    const p = await this.preparar(acao, entrada);
    if (p.status !== 200) return p;
    const assinatura = await assinarAcao({ id: this.sessao, privada: this.chaveSessao!.privada }, p.json, acao, entrada, naTela);
    return this.post('acao/executar', { desafio: p.json.desafio, assinatura });
  }
}

export { derivarChaves, criarChaveDaSessao, ehDesafioDeLogin, assinar, assinarAcao, novoSal };

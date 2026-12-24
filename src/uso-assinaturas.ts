// Consulta do uso das assinaturas (F-32): roda no VIGIA, na conta do usuário, separada das falas da sala. Pergunta ao Claude Code
// ("/usage", comando interno, sem gastar cota) e ao Codex ("app-server") e manda ao hub só porcentagens e datas.
// Formatos vistos em 22/12/2026: Claude Code 2.1.356 e Codex 0.180.0-alpha.5 (docs/licoes-aprendidas.md, "Receitas provadas").
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { conferirLeitura, type FalhaDoUso, type JanelaDeCota, type LeituraDeUso, type LeiturasDeUso } from './dominio/uso.ts';
import type { Programa } from './dominio/fila-de-falas.ts';
import { acharPrograma, ambienteLimpo, chamarHub, classificar, encerrar, FalhaDaFala, HubRecusou, NEGAR_LEITURA, rodar, type AcharPrograma, type Executavel } from './vigia-sala.ts';
import { isoDe } from './util.ts';
import { VERSAO_HUB } from './versao.ts';

const INTERVALO_PERGUNTA_MS = 5_000;
const TEMPO_MAX_MS = 30_000;
const SAIDA_MAX_BYTES = 1024 * 1024;

export interface OpcoesUso {
  /** Só pesa se o "/usage" deixar de existir e virar pergunta: aí ela sai pelo modelo leve. */
  modeloLeve: string;
  achar?: AcharPrograma;
  env?: NodeJS.ProcessEnv;
  agora?: () => number;
  log?: (texto: string) => void;
  tempoMs?: number;
}

/** Sem --disable-slash-commands, que as falas usam: "/usage" é um comando desses. */
export function argumentosUsoClaude(modeloLeve: string): string[] {
  return ['-p', '/usage', '--tools', '', '--disallowedTools', 'Read', '--settings', NEGAR_LEITURA, '--setting-sources', '', '--strict-mcp-config',
    '--no-session-persistence', '--output-format', 'json', '--model', modeloLeve];
}

/** O login por chave de API, que é pago, fica de fora. */
export const ARGUMENTOS_USO_CODEX = ['app-server', '--stdio', '--forced-login-method', 'chatgpt'];

const desconhecida = (detalhe: string) => new FalhaDoPrograma('resposta_desconhecida', detalhe);

class FalhaDoPrograma extends Error {
  readonly motivo: FalhaDoUso;
  constructor(motivo: FalhaDoUso, detalhe: string) {
    super(detalhe);
    this.motivo = motivo;
  }
}

// ---------- Claude Code ----------

const MESES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Quanto o relógio de parede da zona está à frente do UTC naquele instante. */
function diferencaDaZona(t: number, zona: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zona, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric' }).formatToParts(t).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!) - Math.floor(t / 60_000) * 60_000;
}

/** "Dec 22, 10pm (America/Cuiaba)" ou só "10pm (...)". Não entendeu = null, nunca um palpite. */
export function lerRenovacao(texto: string, agora: number): string | null {
  const m = /resets (?:([A-Z][a-z]{2}) (\d{1,2})(?:,| at) )?(\d{1,2})(?::(\d{2}))?(am|pm) \(([\w/+-]+)\)/.exec(texto);
  if (!m) return null;
  const [, mes, dia, h, min, turno, zona] = m;
  const hora = Number(h) % 12 + (turno === 'pm' ? 12 : 0);
  try {
    const hoje = new Date(agora + diferencaDaZona(agora, zona!));
    const emUtc = (ano: number, mesN: number, diaN: number) => {
      const parede = Date.UTC(ano, mesN, diaN, hora, Number(min ?? 0));
      return parede - diferencaDaZona(parede - diferencaDaZona(parede, zona!), zona!);
    };
    const [ano, mesAtual, diaAtual] = [hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate()];
    if (!mes) return isoDe([0, 1].map((d) => emUtc(ano, mesAtual, diaAtual + d)).find((t) => t > agora)!);
    const mesN = MESES.indexOf(mes);
    if (mesN < 0) return null;
    // O texto não traz o ano: vale o que deixa a data mais perto de agora (virada de ano).
    const datas = [ano - 1, ano, ano + 1].map((a) => emUtc(a, mesN, Number(dia)));
    return isoDe(datas.sort((a, b) => Math.abs(a - agora) - Math.abs(b - agora))[0]!);
  } catch {
    return null; // zona que este Node não conhece
  }
}

/** Só as linhas "Current session" e "Current week": o resto do texto (habilidades, conexões, subagentes) nunca sai daqui. */
export function lerUsoClaude(resposta: any, agora: number): LeituraDeUso {
  if (resposta.is_error || typeof resposta.result !== 'string') throw desconhecida('Claude: sem o texto do uso');
  const janelas: JanelaDeCota[] = [];
  for (const linha of resposta.result.split(/\r?\n/)) {
    const m = /^Current (session|week)(?: \(([^)]*)\))?: (\d{1,3}(?:\.\d+)?)% used\b/.exec(linha);
    if (!m) continue;
    const [, tipo, qual, usado] = m;
    const extra = qual && qual !== 'all models' ? ` (${qual.replace(/[^\p{L}\p{N} .,-]/gu, '').slice(0, 25)})` : '';
    janelas.push({ nome: (tipo === 'session' ? 'sessão' : 'semana') + extra, usado: Number(usado), renova_em: lerRenovacao(linha, agora) });
  }
  return conferirLeitura({ janelas, login_vence_em: resposta.credential_expires_at ?? null }, agora);
}

// ---------- Codex ----------

function nomePelaDuracao(min: unknown): string {
  if (typeof min !== 'number' || !Number.isInteger(min) || min <= 0) return 'cota';
  if (min === 10_080) return 'semana';
  if (min % 1440 === 0) return min === 1440 ? '1 dia' : `${min / 1440} dias`;
  if (min % 60 === 0) return min === 60 ? '1 hora' : `${min / 60} horas`;
  return `${min} minutos`;
}

export function lerUsoCodex(resultado: any, agora: number): LeituraDeUso {
  const janelas = [resultado?.rateLimits?.primary, resultado?.rateLimits?.secondary].filter((j) => j !== null && j !== undefined).map((j) => ({
    nome: nomePelaDuracao(j.windowDurationMins), usado: j.usedPercent,
    // Em segundos, não em milissegundos.
    renova_em: typeof j.resetsAt === 'number' && Math.abs(j.resetsAt) < 1e11 ? isoDe(j.resetsAt * 1000) : null,
  }));
  return conferirLeitura({ janelas, login_vence_em: null }, agora);
}

/** Conversa de ida e volta, uma mensagem JSON por linha. Nenhuma conversa com modelo é aberta. */
function perguntarAoCodex(p: Executavel, pasta: string, env: NodeJS.ProcessEnv, tempoMs: number): Promise<any> {
  return new Promise((resolver, rejeitar) => {
    const filho = spawn(p.exe, [...(p.prefixo ?? []), ...ARGUMENTOS_USO_CODEX], { cwd: pasta, env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let resposta: any;
    let falha: Error | null = null;
    let sobra = '';
    let total = 0;
    const matar = () => encerrar(filho.pid, () => filho.kill());
    const parar = (e: Error) => { falha ??= e; matar(); };
    const relogio = setTimeout(() => parar(new FalhaDoPrograma('interrompido', 'Codex: demorou demais')), tempoMs);
    let saida: NodeJS.Timeout | undefined;
    const mandar = (o: unknown) => filho.stdin.write(`${JSON.stringify(o)}\n`);
    const receber = (m: any) => {
      // Avisos do programa vêm misturados: só interessa a resposta de cada pedido.
      if (!m || typeof m !== 'object' || m.method !== undefined || (m.id !== 1 && m.id !== 2) || resposta !== undefined) return;
      // "rate limits" é o nome da consulta, não o motivo: sem tirá-lo, login vencido passaria por cota esgotada.
      if (m.error) return parar(classificar(String(m.error.message ?? 'erro').replace(/rate.?limits?/gi, 'uso')));
      if (m.id === 1) {
        mandar({ method: 'initialized' });
        mandar({ id: 2, method: 'account/rateLimits/read' });
      } else {
        resposta = m.result ?? null;
        // Fechar a entrada faz o programa sair sozinho; se não sair, é encerrado.
        filho.stdin.end();
        saida = setTimeout(matar, 5_000);
      }
    };
    filho.stdout.setEncoding('utf8');
    filho.stdout.on('data', (t: string) => {
      total += t.length;
      if (total > SAIDA_MAX_BYTES) return parar(desconhecida('Codex: resposta grande demais'));
      const linhas = (sobra + t).split('\n');
      sobra = linhas.pop()!;
      for (const l of linhas) {
        if (!l.trim()) continue;
        let m: unknown;
        try { m = JSON.parse(l); } catch { return parar(desconhecida('Codex: resposta fora do formato')); }
        receber(m);
      }
    });
    filho.stdin.on('error', () => {});
    const limpar = () => { clearTimeout(relogio); clearTimeout(saida); };
    filho.on('error', (e: NodeJS.ErrnoException) => { limpar(); rejeitar(new FalhaDoPrograma(e.code === 'ENOENT' ? 'programa_ausente' : 'interrompido', String(e.code))); });
    filho.on('close', () => {
      limpar();
      if (falha) rejeitar(falha);
      else if (resposta === undefined) rejeitar(new FalhaDoPrograma('interrompido', 'Codex: saiu sem responder'));
      else resolver(resposta);
    });
    mandar({ id: 1, method: 'initialize', params: { clientInfo: { name: 'uah-vigia', title: null, version: VERSAO_HUB }, capabilities: null } });
  });
}

// ---------- os dois juntos ----------

/** Um por vigia aberto: guarda a trava contra gasto do Claude. */
export function criarConsulta(op: OpcoesUso): () => Promise<LeiturasDeUso> {
  const agora = op.agora ?? Date.now;
  const tempoMs = op.tempoMs ?? TEMPO_MAX_MS;
  let claudeTravado = false;

  const consultarClaude = async (p: Executavel, pasta: string, env: NodeJS.ProcessEnv): Promise<LeituraDeUso> => {
    if (claudeTravado) throw new FalhaDoPrograma('consulta_bloqueada', 'Claude: consulta parada até reabrir o vigia');
    // Trava antes e só solta com a prova de que nada foi gasto: qualquer outro fim (demora, formato novo) deixa travado.
    claudeTravado = true;
    let s;
    try {
      s = await rodar(p, argumentosUsoClaude(op.modeloLeve), '', { pasta, env, sinal: new AbortController().signal, tempoMs });
    } catch (e) {
      if (e instanceof FalhaDaFala && e.motivo === 'programa_ausente') claudeTravado = false; // nem chegou a rodar
      throw e;
    }
    let r: any = null;
    try { r = JSON.parse(s.texto); } catch { /* cai na trava */ }
    if (r?.local_command !== 'usage' || r.num_turns !== 0) {
      throw new FalhaDoPrograma('consulta_bloqueada', 'Claude: o "/usage" não respondeu como comando interno; não consulto mais até reabrir o vigia');
    }
    claudeTravado = false;
    return lerUsoClaude(r, agora());
  };

  const uma = async (programa: Programa): Promise<LeituraDeUso> => {
    let pasta: string | null = null;
    try {
      const p = (op.achar ?? acharPrograma)(programa);
      if (!p) return { motivo: 'programa_ausente' };
      pasta = mkdtempSync(join(tmpdir(), 'uah-uso-'));
      const env = ambienteLimpo(op.env ?? process.env);
      return programa === 'claude' ? await consultarClaude(p, pasta, env) : lerUsoCodex(await perguntarAoCodex(p, pasta, env, tempoMs), agora());
    } catch (e) {
      // Falha de um nunca derruba o outro. O detalhe fica na janela do vigia; ao hub vai só o motivo.
      const conhecidos: readonly string[] = ['programa_ausente', 'login_vencido', 'cota_esgotada', 'interrompido'];
      const motivo: FalhaDoUso = e instanceof FalhaDoPrograma ? e.motivo
        : e instanceof FalhaDaFala && conhecidos.includes(e.motivo) ? e.motivo as FalhaDoUso : 'resposta_desconhecida';
      op.log?.(`Uso das assinaturas: ${programa} não disponível (${motivo}: ${(e as Error).message}).`);
      return { motivo };
    } finally {
      try { if (pasta) rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* pasta vazia na TEMP */ }
    }
  };

  return async () => {
    const [claude, codex] = await Promise.all([uma('claude'), uma('codex')]);
    return { claude, codex };
  };
}

/** Pergunta ao hub se é hora; se for, consulta e entrega. */
export async function atenderUso(base: string, token: string, consultar: () => Promise<LeiturasDeUso>): Promise<boolean> {
  const r = await chamarHub(base, token, 'uso-buscar', {});
  if (r.consultar !== true) return false;
  await chamarHub(base, token, 'uso-entregar', { programas: await consultar() });
  return true;
}

/** Laço próprio, ao lado de vigiarSala: não atrasa as falas nem espera por elas. */
export async function vigiarUso(op: OpcoesUso & { base: string; token: string }): Promise<never> {
  const consultar = criarConsulta(op);
  let ultimoErro = '';
  for (;;) {
    let espera = INTERVALO_PERGUNTA_MS;
    try {
      await atenderUso(op.base, op.token, consultar);
      ultimoErro = '';
    } catch (e) {
      const m = (e as Error).message;
      // Hub desligado já aparece pelo laço da sala.
      const desligado = e instanceof HubRecusou && e.status === 0;
      if (m !== ultimoErro && !desligado) op.log?.(`Uso das assinaturas: ${m} Continuo tentando.`);
      ultimoErro = m;
      espera = desligado ? INTERVALO_PERGUNTA_MS : 30_000;
    }
    await new Promise((r) => setTimeout(r, espera));
  }
}

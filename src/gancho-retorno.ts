// Gancho das janelas que o vigia abre (F-36): o Claude Code chama este programa quando para, pergunta ou espera uma permissão,
// e ele leva o texto ao hub. Nunca atrapalha a janela: sai com 0 e, sem o hub, só avisa na tela dela. Chamado com "esperar", fica
// aguardando a resposta do dono pelo painel e a entrega à janela.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** Variáveis que o vigia põe na janela. A do token guarda o NOME da variável, nunca o valor. */
export const VARIAVEIS_DO_RETORNO = {
  base: 'UAH_RETORNO_BASE', variavel: 'UAH_RETORNO_VARIAVEL', projeto: 'UAH_RETORNO_PROJETO', tarefas: 'UAH_RETORNO_TAREFAS',
} as const;

/** Abaixo do limite de conteúdo do hub (64 KB), com folga para o aviso de corte. */
const MAX_BYTES = 60_000;
const ESPERAS_MS = [0, 1500, 4000];

export interface Retorno {
  /** "dono" é o que o usuário respondeu ou escreveu na janela; "resposta" é do Claude Code. */
  origem: 'resposta' | 'andamento' | 'pergunta' | 'permissao' | 'erro' | 'fechou' | 'dono';
  texto: string;
}

/** Corta por bytes sem partir um caractere no meio. */
function caber(texto: string): string {
  const b = Buffer.from(texto, 'utf8');
  if (b.length <= MAX_BYTES) return texto;
  return `${b.subarray(0, MAX_BYTES).toString('utf8').replace(/\uFFFD+$/, '')}\n\n[texto cortado: o resto está na janela do Claude Code]`;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function textoDasPerguntas(entrada: unknown): string {
  const perguntas = (entrada as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(perguntas)) return '';
  return perguntas.map((p) => {
    const opcoes = Array.isArray(p?.options) ? p.options : [];
    return [str(p?.question), ...opcoes.map((o: any) => `- ${str(o?.label)}${str(o?.description) ? `: ${str(o.description)}` : ''}`)].join('\n');
  }).join('\n\n');
}

/** As respostas escolhidas na pergunta com opções. Com uma só, basta ela: a pergunta já foi ao hub. */
function textoDasRespostas(respostas: unknown): string {
  if (!respostas || typeof respostas !== 'object') return '';
  const pares = Object.entries(respostas).map(([p, r]) => [p, Array.isArray(r) ? r.join(', ') : str(r)] as const).filter(([, r]) => r);
  return pares.length === 1 ? pares[0]![1] : pares.map(([p, r]) => `${p}\n→ ${r}`).join('\n\n');
}

/** O que mandar ao hub para cada aviso do Claude Code; null = nada. `pedidoDoVigia` abre a janela e não é fala do dono. */
export function lerEvento(e: Record<string, any>, pedidoDoVigia = ''): Retorno | null {
  const montar = (origem: Retorno['origem'], texto: string): Retorno | null => (texto.trim() ? { origem, texto: caber(texto) } : null);
  switch (e.hook_event_name) {
    case 'Stop':
      // Com trabalho em segundo plano, ele ainda volta sozinho: não é hora de chamar o dono.
      return montar(Array.isArray(e.background_tasks) && e.background_tasks.length ? 'andamento' : 'resposta', str(e.last_assistant_message));
    case 'StopFailure':
      return montar('erro', str(e.last_assistant_message) || str(e.error_details) || str(e.error) || 'erro sem detalhe');
    case 'PreToolUse':
      return e.tool_name === 'AskUserQuestion' ? montar('pergunta', textoDasPerguntas(e.tool_input)) : null;
    case 'PostToolUse':
      return e.tool_name === 'AskUserQuestion' ? montar('dono', textoDasRespostas(e.tool_response?.answers ?? e.tool_input?.answers)) : null;
    case 'UserPromptSubmit': {
      const texto = str(e.prompt).trim();
      // Aviso automático de trabalho em segundo plano também entra por aqui.
      return texto === pedidoDoVigia.trim() || texto.startsWith('<task-notification') ? null : montar('dono', texto);
    }
    case 'Notification':
      if (e.notification_type !== 'permission_prompt') return null;
      // O aviso vem em inglês ("Claude needs your permission to use X"), e às vezes sem dizer para quê.
      return montar('permissao', `Uma janela de confirmação está aberta${/ to use (.+)$/.exec(str(e.message))?.[1]?.replace(/^/, ' para usar: ') ?? ''}.`);
    default:
      return null;
  }
}

/** Entrega ao hub. Tenta de novo só quando ele não respondeu; recusa é definitiva. `aoGravar` recebe o número do retorno. */
export async function enviarRetorno(base: string, token: string, projeto: string, tarefas: string[], r: Retorno, esperas = ESPERAS_MS,
  janela?: string, aoGravar?: (retorno: number) => void): Promise<boolean> {
  for (const ms of esperas) {
    if (ms) await new Promise((f) => setTimeout(f, ms));
    try {
      const resp = await fetch(`${base}/retorno`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ projeto, tarefas, origem: r.origem, texto: r.texto, janela }),
        signal: AbortSignal.timeout(5000),
      });
      const corpo = await resp.text();
      if (resp.ok) {
        const numero = aoGravar ? JSON.parse(corpo).retorno : null;
        if (Number.isInteger(numero)) aoGravar!(numero);
        return true;
      }
      if (resp.status !== 429 && resp.status < 500) return false;
    } catch { /* hub desligado: tenta de novo */ }
  }
  return false;
}

// ---------- resposta do dono pelo painel (Etapa 2) ----------

/** Começo do texto que chega à janela. O pedido fixo do vigia avisa que só vale vindo do gancho (AVISO_DA_RESPOSTA em vigia.ts). */
export const PREFIXO_DA_RESPOSTA = 'RESPOSTA DO DONO PELO PAINEL DO UAH: ';
const INTERVALO_DA_ESPERA_MS = 3000;
const BILHETE_MAX_MS = 20_000;

const impressao = (texto: string): string => createHash('sha256').update(texto).digest('hex').slice(0, 32);
const dorme = (ms: number) => new Promise((f) => setTimeout(f, ms));

/**
 * O gancho que grava o retorno e o que espera a resposta são processos separados, chamados com o mesmo aviso: um deixa para o
 * outro, neste arquivo, o número que o hub deu. Só o número: quem confere de quem ele é é o hub.
 */
const bilhete = (sessao: string, texto: string): string => join(tmpdir(), `uah-espera-${impressao(`${sessao}\0${texto}`)}`);

async function lerBilhete(arquivo: string): Promise<number | null> {
  for (let i = 0; i < BILHETE_MAX_MS / 200; i++) {
    try {
      const numero = Number(readFileSync(arquivo, 'utf8'));
      if (Number.isInteger(numero) && numero > 0) {
        rmSync(arquivo, { force: true });
        return numero;
      }
    } catch { /* ainda não gravou */ }
    await dorme(200);
  }
  return null;
}

/** Pergunta ao hub até a resposta chegar. null = a conversa seguiu na janela, ou o hub recusou. Hub desligado: continua tentando. */
export async function esperarResposta(base: string, token: string, projeto: string, retorno: number, intervalo = INTERVALO_DA_ESPERA_MS): Promise<string | null> {
  const espera = randomBytes(16).toString('hex');
  for (;;) {
    try {
      const resp = await fetch(`${base}/retorno/esperar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ projeto, retorno, espera }),
        signal: AbortSignal.timeout(5000),
      });
      const corpo = await resp.text();
      if (resp.ok) {
        const r = JSON.parse(corpo);
        if (r.estado === 'resposta') return str(r.texto);
        if (r.estado !== 'espera') return null;
      } else if (resp.status !== 429 && resp.status < 500) return null;
    } catch { /* hub desligado: tenta de novo */ }
    await dorme(intervalo);
  }
}

/** Resposta da pergunta com opções. Com várias perguntas, o mesmo texto vai em todas: o painel tem um campo só. */
export function saidaDaPergunta(entrada: Record<string, any>, texto: string): Record<string, unknown> {
  const perguntas: any[] = Array.isArray(entrada?.questions) ? entrada.questions : [];
  const valor = perguntas.length > 1 ? `Resposta única do dono para todas as perguntas: ${texto}` : texto;
  return { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow',
    updatedInput: { ...entrada, answers: Object.fromEntries(perguntas.map((p) => [str(p?.question), valor])) } } } };
}

const v = (nome: string): string => process.env[nome] ?? '';

/** Endereço, credencial e projeto da janela; null se algo falta ou se o endereço não é o hub deste computador. */
function ligacao(): { base: string; token: string; projeto: string } | null {
  const base = v(VARIAVEIS_DO_RETORNO.base);
  const token = v(v(VARIAVEIS_DO_RETORNO.variavel));
  return token && /^http:\/\/127\.0\.0\.1:\d+$/.test(base) ? { base, token, projeto: v(VARIAVEIS_DO_RETORNO.projeto) } : null;
}

/** `gancho-retorno.ts esperar`: na parada, roda em segundo plano (asyncRewake); na pergunta, ao lado dela, que segue na janela. */
async function esperar(e: Record<string, any>): Promise<void> {
  const daPergunta = e.hook_event_name === 'PermissionRequest';
  const r = lerEvento(daPergunta ? { ...e, hook_event_name: 'PreToolUse' } : e);
  const l = ligacao();
  if (!l || (r?.origem !== 'resposta' && r?.origem !== 'pergunta')) return;
  const numero = await lerBilhete(bilhete(str(e.session_id), r.texto));
  const texto = numero === null ? null : await esperarResposta(l.base, l.token, l.projeto, numero);
  if (!texto) return;
  if (daPergunta) {
    console.log(JSON.stringify(saidaDaPergunta(e.tool_input, texto)));
  } else {
    // Saída 2 com o texto no stderr é o que acorda a janela.
    process.stderr.write(PREFIXO_DA_RESPOSTA + texto);
    process.exitCode = 2;
  }
}

async function principal(): Promise<void> {
  const e = JSON.parse(readFileSync(0, 'utf8'));
  if (process.argv[2] === 'esperar') return esperar(e);
  const r = lerEvento(e, v('UAH_PEDIDO'));
  if (!r) return;
  const l = ligacao();
  const tarefas = v(VARIAVEIS_DO_RETORNO.tarefas).split(',').filter(Boolean);
  const sessao = str(e.session_id);
  const deixar = sessao && (r.origem === 'resposta' || r.origem === 'pergunta')
    ? (numero: number) => { try { writeFileSync(bilhete(sessao, r.texto), String(numero)); } catch { /* sem bilhete, responde-se na janela */ } } : undefined;
  const ok = !!l && await enviarRetorno(l.base, l.token, l.projeto, tarefas, r,
    r.origem === 'dono' ? ESPERAS_MS.slice(0, 2) : ESPERAS_MS, // o Claude Code só segue depois do gancho: sem o hub, não o segura
    sessao ? impressao(sessao) : undefined, deixar);
  if (!ok) console.log(JSON.stringify({ systemMessage: 'O hub do UAH não recebeu este texto: ele só está nesta janela. Confira se o hub está ligado.' }));
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  principal().catch(() => { /* formato inesperado: a janela segue como se o gancho não existisse */ });
}

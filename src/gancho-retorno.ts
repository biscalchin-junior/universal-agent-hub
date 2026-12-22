// Gancho das janelas que o vigia abre (F-36): o Claude Code chama este programa quando para, pergunta ou espera uma permissão,
// e ele leva o texto ao hub. Nunca atrapalha a janela: sai sempre com 0 e, sem o hub, só avisa na tela dela.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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

/** Entrega ao hub. Tenta de novo só quando ele não respondeu; recusa é definitiva. */
export async function enviarRetorno(base: string, token: string, projeto: string, tarefas: string[], r: Retorno, esperas = ESPERAS_MS): Promise<boolean> {
  for (const ms of esperas) {
    if (ms) await new Promise((f) => setTimeout(f, ms));
    try {
      const resp = await fetch(`${base}/retorno`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ projeto, tarefas, origem: r.origem, texto: r.texto }),
        signal: AbortSignal.timeout(5000),
      });
      await resp.arrayBuffer();
      if (resp.ok) return true;
      if (resp.status !== 429 && resp.status < 500) return false;
    } catch { /* hub desligado: tenta de novo */ }
  }
  return false;
}

async function principal(): Promise<void> {
  const v = (nome: string) => process.env[nome] ?? '';
  const r = lerEvento(JSON.parse(readFileSync(0, 'utf8')), v('UAH_PEDIDO'));
  if (!r) return;
  const base = v(VARIAVEIS_DO_RETORNO.base);
  const token = v(v(VARIAVEIS_DO_RETORNO.variavel));
  const tarefas = v(VARIAVEIS_DO_RETORNO.tarefas).split(',').filter(Boolean);
  const ok = !!token && /^http:\/\/127\.0\.0\.1:\d+$/.test(base) && await enviarRetorno(base, token, v(VARIAVEIS_DO_RETORNO.projeto), tarefas, r,
    r.origem === 'dono' ? ESPERAS_MS.slice(0, 2) : ESPERAS_MS); // o Claude Code só segue depois do gancho: sem o hub, não o segura
  if (!ok) console.log(JSON.stringify({ systemMessage: 'O hub do UAH não recebeu este texto: ele só está nesta janela. Confira se o hub está ligado.' }));
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  principal().catch(() => { /* formato inesperado: a janela segue como se o gancho não existisse */ });
}

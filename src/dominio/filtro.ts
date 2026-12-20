// Filtro de vazamento (DS5 regra 6, com os prefixos do P-10) e validação por lista do que é permitido.
import { ErroUAH, MSG } from './erros.ts';

const PADROES_SEGREDO: RegExp[] = [
  /uah_[A-Za-z0-9]{6,}_[A-Za-z0-9_-]{20,}/, // token de agente do UAH
  /uah(rc|ac|bk)[-_][A-Za-z0-9-]{8,}/i, // código de recuperação, código de acesso, chave das cópias
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bsk-(proj-|ant-)?[A-Za-z0-9_-]{20,}/, // chaves de API comuns (OpenAI, Anthropic)
  /\bgh[pousr]_[A-Za-z0-9]{30,}/, // GitHub
  /\bgithub_pat_[A-Za-z0-9_]{30,}/,
  /\bAKIA[0-9A-Z]{16}\b/, // AWS
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/, // Slack
  /\bAIza[0-9A-Za-z_-]{35}\b/, // Google
  /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, // JWT
];

/** Devolve o nome do padrão encontrado (nunca o valor), ou null. */
export function padraoDeSegredo(texto: string): string | null {
  for (let i = 0; i < PADROES_SEGREDO.length; i++) {
    if (PADROES_SEGREDO[i]!.test(texto)) return `padrao_${i + 1}`;
  }
  return null;
}

export function exigirSemSegredo(...textos: string[]): void {
  for (const t of textos) {
    const p = padraoDeSegredo(t);
    if (p) throw new ErroUAH('segredo_detectado', MSG.segredo);
  }
}

export const RE_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
export const RE_ID_MENSAGEM = /^m_[A-Za-z0-9]{12,40}$/;
export const RE_ID_TAREFA = /^t_[A-Za-z0-9]{12,40}$/;

export const TIPOS_MENSAGEM = ['pergunta', 'resposta', 'revisao', 'decisao', 'resultado', 'aviso'] as const;
export type TipoMensagem = (typeof TIPOS_MENSAGEM)[number];

export function exigirTamanho(texto: string, maxBytes: number, campo: string): void {
  if (Buffer.byteLength(texto, 'utf8') > maxBytes) {
    throw new ErroUAH('tamanho', `O campo "${campo}" passou do limite de ${maxBytes} bytes.`);
  }
}

/** Texto livre: sem caracteres de controle além de quebra de linha e tabulação. */
export function exigirTextoLimpo(texto: string, campo: string): void {
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(texto)) {
    throw new ErroUAH('texto_invalido', `O campo "${campo}" tem caracteres de controle.`);
  }
}

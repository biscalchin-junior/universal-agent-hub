// Utilidades sem dependência: JSON canônico, impressões digitais, identificadores e base32.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** JSON com chaves em ordem alfabética, para que a mesma informação gere sempre os mesmos bytes. */
export function jsonCanonico(valor: unknown): string {
  return JSON.stringify(ordenar(valor));
}

function ordenar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor && typeof valor === 'object') {
    const saida: Record<string, unknown> = {};
    for (const chave of Object.keys(valor as Record<string, unknown>).sort()) {
      const v = (valor as Record<string, unknown>)[chave];
      if (v !== undefined) saida[chave] = ordenar(v);
    }
    return saida;
  }
  return valor;
}

export function sha256Hex(dados: string | Uint8Array): string {
  return createHash('sha256').update(dados).digest('hex');
}

export function sha256(dados: string | Uint8Array): Buffer {
  return createHash('sha256').update(dados).digest();
}

export function b64url(dados: Uint8Array): string {
  return Buffer.from(dados).toString('base64url');
}

export function deB64url(texto: string): Buffer {
  return Buffer.from(texto, 'base64url');
}

/** Identificador aleatório com prefixo (não secreto). */
export function novoId(prefixo: string, bytes = 12): string {
  return `${prefixo}_${randomBytes(bytes).toString('base64url').replace(/[-_]/g, 'x')}`;
}

export function iguaisTempoConstante(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

// Base32 de Crockford (sem I, L, O, U), usada na chave de papel.
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function base32(dados: Uint8Array): string {
  let bits = 0;
  let valor = 0;
  let saida = '';
  for (const byte of dados) {
    valor = (valor << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      saida += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) saida += ALFABETO[(valor << (5 - bits)) & 31];
  return saida;
}

export function deBase32(texto: string, bytes: number): Buffer {
  const limpo = texto.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');
  let bits = 0;
  let valor = 0;
  const saida: number[] = [];
  for (const c of limpo) {
    const i = ALFABETO.indexOf(c);
    if (i < 0) throw new Error('caractere inválido');
    valor = ((valor << 5) | i) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      saida.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  if (saida.length < bytes) throw new Error('chave curta');
  return Buffer.from(saida.slice(0, bytes));
}

/** Dígito de conferência de um bloco (soma ponderada módulo 32). */
export function digitoConferencia(bloco: string): string {
  let soma = 0;
  for (let i = 0; i < bloco.length; i++) soma += (i + 1) * ALFABETO.indexOf(bloco[i]!);
  return ALFABETO[soma % 32]!;
}

export function isoDe(ms: number): string {
  return new Date(ms).toISOString();
}

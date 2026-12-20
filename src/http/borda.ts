// Utilidades da borda HTTP: leitura limitada do corpo, respostas e log sem segredos (obrigação 8 da arquitetura).
import type { IncomingMessage, ServerResponse } from 'node:http';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export class CorpoGrande extends Error {}

export async function lerCorpo(req: IncomingMessage, limite: number): Promise<Buffer> {
  const partes: Buffer[] = [];
  let total = 0;
  for await (const p of req) {
    const b = p as Buffer;
    total += b.length;
    if (total > limite) throw new CorpoGrande();
    partes.push(b);
  }
  return Buffer.concat(partes);
}

export const CABECALHOS_SEGURANCA: Record<string, string> = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export function json(res: ServerResponse, status: number, corpo: unknown, extras: Record<string, string> = {}): void {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...CABECALHOS_SEGURANCA, ...extras });
  res.end(JSON.stringify(corpo));
}

export function erroJsonRpc(res: ServerResponse, status: number, codigo: number, mensagem: string, extras: Record<string, string> = {}): void {
  json(res, status, { jsonrpc: '2.0', error: { code: codigo, message: mensagem }, id: null }, extras);
}

/** Log técnico: só método, caminho SEM consulta, status, duração e o id curto do agente. Nunca cabeçalhos. */
export class LogTecnico {
  private readonly arquivo: string | null;
  constructor(arquivo: string | null) {
    this.arquivo = arquivo;
    if (arquivo) mkdirSync(dirname(arquivo), { recursive: true });
  }
  registrar(linha: { metodo?: string; caminho: string; status: number; ms: number; agente?: string | null; nota?: string }): void {
    if (!this.arquivo) return;
    const caminho = linha.caminho.split('?')[0]!.slice(0, 120);
    appendFileSync(this.arquivo, JSON.stringify({ em: new Date().toISOString(), ...linha, caminho }) + '\n');
  }
}

// Atalho "Ligar o vigia" (F-24): o endereço uah-vigia: registrado no Windows do usuário, para o botão do painel.
// Quem abre o programa é o Windows. O que chegar no endereço é IGNORADO: nada dele entra em comando nenhum, e este
// programa só sabe abrir o vigiar-uah.cmd (que já impede dois vigias). O hub continua sem executar nada (DS1).
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

export const ESQUEMA_DO_ATALHO = 'uah-vigia';
const CHAVE = `HKCU\\Software\\Classes\\${ESQUEMA_DO_ATALHO}`;
const RAIZ = join(import.meta.dirname, '..');

/** Argumentos do reg.exe para criar o atalho. Só mexe na conta do usuário (HKCU), sem pedir administrador. */
export function registroDoAtalho(node = process.execPath, raiz = RAIZ): string[][] {
  const comando = `"${node}" "${join(raiz, 'src', 'atalho-do-vigia.ts')}" ligar`;
  return [
    ['add', CHAVE, '/ve', '/d', 'URL:UAH - ligar o vigia', '/f'],
    ['add', CHAVE, '/v', 'URL Protocol', '/d', '', '/f'],
    ['add', `${CHAVE}\\shell\\open\\command`, '/ve', '/d', comando, '/f'],
  ];
}

export const remocaoDoAtalho = (): string[][] => [['delete', CHAVE, '/f']];

export function gravarNoRegistro(passos: string[][]): void {
  if (process.platform !== 'win32') throw new Error('Este atalho é só para Windows. Em outro sistema, rode "npm run vigia".');
  for (const passo of passos) {
    const r = spawnSync('reg.exe', passo, { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) throw new Error(`O Windows recusou: ${(r.stderr ?? '').trim() || 'sem detalhe'}`);
  }
}

/** Argumentos fixos e caminho relativo à pasta do hub: nenhum caminho passa pelas regras de aspas do cmd. */
export const ARGUMENTOS_DE_LIGAR = ['/d', '/c', 'start', 'UAH - Vigia', 'cmd.exe', '/d', '/c', '.\\vigiar-uah.cmd'];

if (process.argv[1] && import.meta.filename === resolve(process.argv[1]) && process.argv[2] === 'ligar') {
  spawnSync('cmd.exe', ARGUMENTOS_DE_LIGAR, { cwd: RAIZ, stdio: 'inherit' });
}

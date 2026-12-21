// O mapa do código (skill mapa-do-codigo) não pode citar arquivo ou nome que não existe mais, nem esquecer arquivo.
// Falhou? Corrija o mapa em .claude/skills/mapa-do-codigo/SKILL.md, no mesmo commit da mudança no código.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..');
const mapa = readFileSync(join(RAIZ, '.claude/skills/mapa-do-codigo/SKILL.md'), 'utf8');
const RE_CAMINHO = /\b(?:src|test|scripts|docs)\/[\w./-]+\.(?:ts|js|html|css|md)\b/g;

const caminhosEm = (texto: string): string[] => [...new Set(texto.match(RE_CAMINHO) ?? [])];
const ler = (caminho: string): string => readFileSync(join(RAIZ, caminho), 'utf8');

function contem(codigo: string, nome: string): boolean {
  // Identificador: palavra inteira, para "criarSessao" não passar por causa de "criarSessaoNova".
  return /^\w+$/.test(nome) ? new RegExp(`\\b${nome}\\b`).test(codigo) : codigo.includes(nome);
}

test('mapa do código: todo arquivo citado existe', () => {
  const citados = caminhosEm(mapa);
  assert.ok(citados.length > 20, 'o formato do mapa mudou: quase nenhum caminho foi reconhecido');
  assert.deepEqual(citados.filter((c) => !existsSync(join(RAIZ, c))), []);
});

test('mapa do código: todo nome de "Buscar por" existe num dos arquivos da mesma linha', () => {
  const sumidos: string[] = [];
  let conferidos = 0;
  for (const linha of mapa.split(/\r?\n/)) {
    const [, , onde, buscar] = linha.split('|');
    if (!linha.startsWith('|') || !onde || !buscar) continue;
    const codigo = caminhosEm(linha).filter((c) => existsSync(join(RAIZ, c))).map(ler).join('\n');
    for (const [, nome] of buscar.matchAll(/`([^`]+)`/g)) {
      if (!nome || nome.includes('<')) continue; // modelo, como "async function <aba>"
      conferidos++;
      if (!contem(codigo, nome)) sumidos.push(`${nome} (${onde.trim()})`);
    }
  }
  assert.ok(conferidos > 40, 'o formato do mapa mudou: quase nenhum nome foi reconhecido');
  assert.deepEqual(sumidos, []);
});

test('mapa do código: todo arquivo de src, test e scripts está no mapa', () => {
  const citados = new Set(caminhosEm(mapa));
  const existentes = ['src', 'test', 'scripts'].flatMap((pasta) =>
    readdirSync(join(RAIZ, pasta), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name).slice(RAIZ.length + 1).replaceAll('\\', '/')));
  assert.deepEqual(existentes.filter((c) => !citados.has(c)), []);
});

// O que o VIGIA lembra das pastas (F-24): a pasta principal escolhida pelo dono, as conectadas e onde a janela deve abrir.
// Fica num arquivo na conta do usuário, fora do git, que só o vigia lê e grava. Os caminhos nunca vão ao hub.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { manifestoDaPasta, MAX_PASTAS, subpastas } from './dominio/pastas.ts';
import { RE_SLUG } from './dominio/filtro.ts';
import { caminhoReal } from './janela-de-pasta.ts';

export interface Conectada {
  caminho: string;
  projeto: string;
}
export interface Lembradas {
  /** Pasta cujas subpastas são listadas. null = o dono ainda não escolheu e a configuração não tem "pastaProjetos". */
  raiz: string | null;
  /** Só a escolhida pela janela; a do arquivo de configuração não é copiada para cá. */
  escolhida: string | null;
  conectadas: Conectada[];
  /** Onde a janela abre da próxima vez. */
  ultima: string | null;
}

export const mesmoCaminho = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

const real = (caminho: string): string => {
  const r = caminhoReal(caminho);
  return 'caminho' in r ? r.caminho : caminho;
};

/** Sem arquivo, ou com arquivo estragado, vale a configuração, como antes desta função existir. */
export function lerLembradas(arquivo: string | null | undefined, raizDaConfig: string | null): Lembradas {
  let bruto: any = null;
  try {
    if (arquivo) bruto = JSON.parse(readFileSync(arquivo, 'utf8'));
  } catch { /* ainda não existe */ }
  const texto = (v: unknown) => (typeof v === 'string' && v ? v : null);
  const escolhida = texto(bruto?.escolhida);
  const conectadas: Conectada[] = Array.isArray(bruto?.conectadas)
    ? bruto.conectadas.filter((c: any) => texto(c?.caminho) && typeof c?.projeto === 'string' && RE_SLUG.test(c.projeto))
      .map((c: any) => ({ caminho: c.caminho, projeto: c.projeto }))
    : [];
  const raiz = escolhida ?? raizDaConfig;
  return { raiz: raiz && real(raiz), escolhida, conectadas, ultima: texto(bruto?.ultima) };
}

export function gravarLembradas(arquivo: string, l: Lembradas): void {
  mkdirSync(dirname(arquivo), { recursive: true });
  const temporario = `${arquivo}.novo`;
  writeFileSync(temporario, JSON.stringify({ escolhida: l.escolhida, ultima: l.ultima, conectadas: l.conectadas }, null, 2) + '\n');
  renameSync(temporario, arquivo);
}

/** Um projeto, uma pasta: entra no lugar do que havia para o mesmo projeto ou o mesmo caminho. */
export function lembrar(l: Lembradas, nova: Conectada): void {
  l.conectadas = [...l.conectadas.filter((c) => c.projeto !== nova.projeto && !mesmoCaminho(c.caminho, nova.caminho)), nova];
}

/** Subpastas da principal, ou null se ela não abre. */
function daPrincipal(raiz: string) {
  try {
    return subpastas(raiz, Number.MAX_SAFE_INTEGER).pastas;
  } catch {
    return null;
  }
}

/**
 * Projeto → pasta. As conectadas valem primeiro, para uma cópia do uah-projeto.json em outra pasta não tomar o lugar da que o
 * dono conectou; depois, as subpastas da principal. Projeto repetido: vale a primeira.
 */
export function pastasLigadas(l: Pick<Lembradas, 'raiz' | 'conectadas'>): { mapa: Map<string, string>; repetidos: string[] } {
  const mapa = new Map<string, string>();
  const repetidos: string[] = [];
  for (const c of l.conectadas) {
    if (manifestoDaPasta(c.caminho) === c.projeto && !mapa.has(c.projeto)) mapa.set(c.projeto, c.caminho);
  }
  for (const p of (l.raiz && daPrincipal(l.raiz)) || []) {
    if (!p.projeto) continue;
    const atual = mapa.get(p.projeto);
    if (atual === undefined) mapa.set(p.projeto, p.caminho);
    else if (!mesmoCaminho(atual, p.caminho)) repetidos.push(p.nome);
  }
  return { mapa, repetidos };
}

export interface PastaDoCatalogo {
  nome: string;
  caminho: string;
  projeto: string | null;
  /** Fora da pasta principal. */
  fora: boolean;
  /** Conectada que foi movida ou apagada. */
  sumida: boolean;
  /** A principal tem outra pasta com este mesmo nome, que ficou de fora. */
  homonima: boolean;
  /** Aponta para o projeto de outra pasta. */
  copia: boolean;
}

/**
 * Tudo o que o dono pode ver e conectar, com um nome para cada pasta (é só o nome que o hub conhece): a escolhida agora na
 * janela, as conectadas e as subpastas da principal. Nome repetido: fica a primeira.
 */
export function catalogo(l: Lembradas, avulsa: string | null = null): { pastas: PastaDoCatalogo[]; cortado: boolean; semRaiz: boolean } {
  const subs = l.raiz ? daPrincipal(l.raiz) : null;
  const ligadas = pastasLigadas(l).mapa;
  const porNome = new Map<string, PastaDoCatalogo>();
  const incluir = (caminho: string, projeto: string | null, sumida: boolean) => {
    const nome = basename(caminho);
    if (!nome) return;
    const fora = !l.raiz || !mesmoCaminho(dirname(caminho), l.raiz);
    const atual = porNome.get(nome.toLowerCase());
    if (atual) {
      if (!fora && !mesmoCaminho(atual.caminho, caminho)) atual.homonima = true;
      return;
    }
    const dona = projeto ? ligadas.get(projeto) : undefined;
    const copia = !sumida && !!dona && !mesmoCaminho(dona, caminho);
    porNome.set(nome.toLowerCase(), { nome, caminho, projeto, fora, sumida, homonima: false, copia });
  };
  if (avulsa && existsSync(avulsa)) incluir(avulsa, manifestoDaPasta(avulsa), false);
  for (const c of l.conectadas) {
    if (existsSync(c.caminho)) incluir(c.caminho, manifestoDaPasta(c.caminho), false);
    // Já ligado em outra pasta que existe: a antiga não tem o que dizer.
    else if (!ligadas.has(c.projeto)) incluir(c.caminho, c.projeto, true);
  }
  for (const s of subs ?? []) incluir(join(l.raiz!, s.nome), s.projeto, false);
  const todas = [...porNome.values()];
  // As de fora nunca são cortadas: são poucas, e o dono as escolheu uma a uma.
  const fora = todas.filter((p) => p.fora).slice(0, MAX_PASTAS);
  const dentro = todas.filter((p) => !p.fora);
  const pastas = [...fora, ...dentro.slice(0, MAX_PASTAS - fora.length)].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return { pastas, cortado: dentro.length > MAX_PASTAS - fora.length, semRaiz: !!l.raiz && !subs };
}

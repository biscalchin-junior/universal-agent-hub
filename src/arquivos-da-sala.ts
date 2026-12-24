// O ChatGPT confere os arquivos (F-45): o vigia atende pedidos de listar, procurar e ler, e devolve o trecho original. Nenhum
// modelo participa e o Codex continua sem ferramenta. O pedido é texto de modelo (DADO): só estes três comandos, nunca
// expressão regular, nunca fora da pasta do projeto, nunca arquivo proibido, nunca atalho.
import { closeSync, fstatSync, openSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { padraoDeSegredo } from './dominio/filtro.ts';

/** Teto de uma resposta (o hub corta em 24 KB). Não há teto de consultas: o que não coube, o modelo pede de novo. */
const RESPOSTA_MAX_BYTES = 22 * 1024;
const COMANDOS_POR_PEDIDO = 8;
const ARQUIVO_MAX_BYTES = 2 * 1024 * 1024;
const LINHAS_POR_LEITURA = 400;
const ACHADOS_MAX = 60;
const ITENS_MAX = 300;
const ARQUIVOS_VARRIDOS_MAX = 5_000;

export type Proibido = (caminhoRelativo: string) => boolean;

/** `*` vale qualquer trecho de um nome; "pasta/**" barra a pasta inteira. Sem diferença de maiúsculas (Windows). */
export function proibidoPor(padroes: string[]): Proibido {
  const res = padroes.map((p) => {
    const nome = p.replace(/\/\*\*$/, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*');
    return new RegExp(`^${nome}$`, 'i');
  });
  return (caminho) => caminho.split(/[\\/]+/).some((parte) => res.some((r) => r.test(parte)));
}

/** ":" abre fluxo alternativo, e ponto ou espaço no fim o Windows ignora: os dois disfarçam um nome proibido. */
function caminhoSuspeito(c: string): boolean {
  return isAbsolute(c) || /[\u0000-\u001F:*?"<>|]/.test(c) || c.split(/[\\/]+/).some((p) => p !== '.' && /[. ]$/.test(p));
}

/** O caminho real (atalhos e nomes curtos resolvidos) tem de continuar dentro da pasta e fora da lista. */
function resolver(raiz: string, pedido: string, proibido: Proibido): { real: string; rel: string } | null {
  if (caminhoSuspeito(pedido) || proibido(pedido)) return null;
  try {
    const real = realpathSync.native(resolve(raiz, pedido));
    const rel = relative(raiz, real);
    if (rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel) || proibido(rel)) return null;
    return { real, rel: rel.replaceAll('\\', '/') };
  } catch { return null; }
}

/** Texto do arquivo, ou null: grande demais, binário, pasta ou com outro nome no disco (poderia ser um proibido). */
function lerTexto(real: string): string | null {
  let fd: number | null = null;
  try {
    fd = openSync(real, 'r');
    const s = fstatSync(fd);
    if (!s.isFile() || s.nlink > 1 || s.size > ARQUIVO_MAX_BYTES) return null;
    const texto = readFileSync(fd, 'utf8');
    return texto.includes('\u0000') ? null : texto;
  } catch {
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

/** Pastas geradas: a busca não entra, a não ser que peçam a pasta pelo nome. */
const GERADAS = new Set(['dist', 'build', 'out', 'coverage', 'target', '.next']);

/** Arquivos comuns abaixo de `inicio`, sem entrar em atalho nem em pasta proibida. `aviso` diz o que ficou de fora. */
function* varrer(raiz: string, inicio: string, proibido: Proibido, aviso: { cortada?: boolean; puladas?: boolean } = {}, pular = false): Generator<string> {
  const fila = [inicio];
  let vistos = 0;
  while (fila.length) {
    const pasta = fila.shift()!;
    let itens;
    try { itens = readdirSync(pasta, { withFileTypes: true }); } catch { continue; }
    for (const i of itens.sort((a, b) => a.name.localeCompare(b.name))) {
      const completo = join(pasta, i.name);
      if (i.isSymbolicLink() || proibido(relative(raiz, completo))) continue;
      if (i.isDirectory()) {
        if (pular && GERADAS.has(i.name.toLowerCase())) aviso.puladas = true;
        else fila.push(completo);
      } else if (i.isFile()) {
        if (++vistos > ARQUIVOS_VARRIDOS_MAX) { aviso.cortada = true; return; }
        yield completo;
      }
    }
  }
}

const RETIRADA = '[linha retirada: parecia uma credencial]';
const INICIO_DE_CHAVE = /-----BEGIN[A-Z0-9 ]*PRIVATE KEY/;
const FIM_DE_CHAVE = /-----END[A-Z0-9 ]*PRIVATE KEY/;

/**
 * As linhas que LER e PROCURAR podem ver, na mesma numeração. A troca vem ANTES de qualquer busca: procurar no original
 * revelaria o valor pelos acertos. Chave privada sai inteira, do BEGIN ao END (sem END, até o fim do arquivo).
 */
function linhasSeguras(texto: string): string[] {
  let naChave = false;
  return texto.split(/\r?\n/).map((linha) => {
    const comeca = INICIO_DE_CHAVE.test(linha);
    if (!naChave && !comeca) return padraoDeSegredo(linha) ? RETIRADA : linha;
    naChave = !FIM_DE_CHAVE.test(linha);
    return RETIRADA;
  });
}

const relativoDe = (raiz: string, c: string) => relative(raiz, c).replaceAll('\\', '/');

function listar(raiz: string, pasta: string, proibido: Proibido): string {
  const r = resolver(raiz, pasta || '.', proibido);
  if (!r) return 'Sem acesso a essa pasta.';
  const nomes: string[] = [];
  for (const a of varrer(raiz, r.real, proibido)) {
    if (nomes.length >= ITENS_MAX) { nomes.push('… há mais arquivos: liste uma subpasta.'); break; }
    nomes.push(relativoDe(raiz, a));
  }
  return nomes.join('\n') || 'Nenhum arquivo.';
}

function procurar(raiz: string, termo: string, pasta: string, proibido: Proibido): string {
  if (termo.length < 2) return 'Escreva pelo menos 2 caracteres.';
  const inicio = pasta ? resolver(raiz, pasta, proibido) : null;
  if (pasta && !inicio) return 'Sem acesso a essa pasta.';
  const alvo = termo.toLowerCase();
  const achados: string[] = [];
  const aviso: { cortada?: boolean; puladas?: boolean } = {};
  for (const a of varrer(raiz, inicio?.real ?? raiz, proibido, aviso, !inicio)) {
    const texto = lerTexto(a);
    const linhas = texto === null ? [] : linhasSeguras(texto);
    for (let n = 0; n < linhas.length; n++) {
      if (!linhas[n]!.toLowerCase().includes(alvo)) continue;
      if (achados.length >= ACHADOS_MAX) return [...achados, '… há mais: procure um texto mais específico.'].join('\n');
      achados.push(`${relativoDe(raiz, a)}:${n + 1}: ${linhas[n]!.trim().slice(0, 240)}`);
    }
  }
  // Busca incompleta nunca pode soar como "não existe".
  const faltou = [
    aviso.cortada ? `ATENÇÃO: busca INCOMPLETA, parou em ${ARQUIVOS_VARRIDOS_MAX} arquivos. Use PROCURAR[pasta] texto.` : '',
    aviso.puladas ? `Não olhei as pastas geradas (${[...GERADAS].join(', ')}).` : '',
  ].filter(Boolean);
  return [achados.join('\n') || (aviso.cortada ? 'Nada no que foi olhado.' : 'Nada encontrado.'), ...faltou].join('\n');
}

function ler(raiz: string, argumento: string, proibido: Proibido): string {
  const m = /^(.*?)(?:\s+(\d{1,7})(?:\s*-\s*(\d{1,7}))?)?$/.exec(argumento)!;
  const r = resolver(raiz, m[1]!.trim(), proibido);
  const texto = r && lerTexto(r.real);
  if (texto === null) return 'Sem acesso a esse arquivo (não existe, é bloqueado, é grande demais ou não é texto).';
  const linhas = linhasSeguras(texto);
  const de =Math.max(1, Number(m[2] ?? 1));
  const ate = Math.min(linhas.length, Number(m[3] ?? de + LINHAS_POR_LEITURA - 1), de + LINHAS_POR_LEITURA - 1);
  const trecho = linhas.slice(de - 1, ate).map((l, k) => `${de + k}| ${l}`);
  return [`(linhas ${de} a ${ate} de ${linhas.length})`, ...trecho].join('\n');
}

function recortar(texto: string, max: number): string {
  const b = Buffer.from(texto, 'utf8');
  if (b.length <= max) return texto;
  return `${b.subarray(0, max).toString('utf8').replace(/\uFFFD+$/, '')}\n… [cortado: peça o resto pelo número da linha]`;
}

/** Atende um pedido inteiro. `pasta` é a do projeto, pelo uah-projeto.json; o caminho nunca vem do hub. */
export function atenderArquivos(pasta: string, pedido: string, proibido: Proibido): string {
  const raiz = realpathSync.native(pasta);
  const linhas = pedido.split(/\r?\n/).map((l) => l.replace(/^[\s\-*`]+|[\s`]+$/g, '')).filter(Boolean);
  const comandos = linhas.map((l) => /^(LISTAR|PROCURAR|LER)(?:\[([^\]]*)\])?(?:\s+(.*))?$/i.exec(l)).filter((m) => m !== null);
  if (!comandos.length) return 'Pedido não entendido. Use uma linha por comando: LISTAR pasta, PROCURAR texto, LER caminho 10-80.';
  const partes: string[] = [];
  let sobra = RESPOSTA_MAX_BYTES;
  for (const [i, m] of comandos.entries()) {
    const nome = m[1]!.toUpperCase();
    const pasta = (m[2] ?? '').trim();
    const argumento = (m[3] ?? '').trim();
    if (i >= COMANDOS_POR_PEDIDO || sobra < 200) {
      partes.push('[os demais comandos ficaram de fora deste pedido: peça de novo]');
      break;
    }
    const saida = nome === 'LISTAR' ? listar(raiz, argumento, proibido)
      : nome === 'PROCURAR' ? procurar(raiz, argumento, pasta, proibido) : ler(raiz, argumento, proibido);
    const parte = recortar(`### ${nome} ${argumento}\n${saida}`, sobra);
    sobra -= Buffer.byteLength(parte, 'utf8') + 2;
    partes.push(parte);
  }
  return partes.join('\n\n');
}

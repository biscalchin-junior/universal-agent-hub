// Conexão de pastas pelo painel (F-24), o lado do VIGIA: roda na conta do usuário, lista nomes e ramos e cria os arquivos de
// ligação na pasta que o dono assinou. Recebe do hub só o nome da pasta e o projeto, nunca caminho, conteúdo ou comando.
import { execFileSync } from 'node:child_process';
import { copyFileSync, constants, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import type { AvisoDaConexao, FalhaDaConexao, PastaVista, ResultadoDaConexao } from './dominio/conexoes.ts';
import { ARQUIVO_MANIFESTO, manifestoDaPasta, servidorMcp, subpastas, textoDoManifesto } from './dominio/pastas.ts';
import { jsonCanonico } from './util.ts';
import { chamarHub, HubRecusou } from './vigia-sala.ts';

const INTERVALO_MS = 3_000;
const ARQUIVO_MCP = '.mcp.json';
const COPIA_DO_MCP = '.mcp.json.antes-do-uah';
const TEMPORARIO = '.mcp.json.uah-novo';
const MAX_BYTES = 1024 * 1024;
const REGRAS_DO_GIT = [`/${ARQUIVO_MANIFESTO}`, `/${ARQUIVO_MCP}`, `/${COPIA_DO_MCP}*`, `/${TEMPORARIO}`];

class Falha extends Error {
  readonly motivo: FalhaDaConexao;
  constructor(motivo: FalhaDaConexao) {
    super(motivo);
    this.motivo = motivo;
  }
}

/** Texto de um arquivo comum e pequeno. null = não existe. Atalho, pasta ou arquivo enorme lança. */
function lerComum(arquivo: string, max = MAX_BYTES): string | null {
  const info = lstatSync(arquivo, { throwIfNoEntry: false });
  if (!info) return null;
  if (!info.isFile() || info.size > max) throw new Error('não é um arquivo comum');
  return readFileSync(arquivo, 'utf8');
}

// ---------- git, só lendo os arquivos dele ----------

/** Pasta de controle do git. Numa pasta de trabalho ligada (worktree), ".git" é um arquivo que aponta para ela. */
function pastaDoGit(pasta: string): string | null {
  const ponto = join(pasta, '.git');
  const info = lstatSync(ponto, { throwIfNoEntry: false });
  if (info?.isDirectory()) return ponto;
  if (!info?.isFile()) return null;
  const destino = /^gitdir: (.+)$/m.exec(lerComum(ponto, 4096) ?? '')?.[1]?.trim();
  return destino ? localizar(pasta, destino) : null;
}

/** Caminho de rede fica de fora: abrir um mandaria o login do Windows para outro computador. */
function localizar(base: string, destino: string): string | null {
  const caminho = isAbsolute(destino) ? resolve(destino) : resolve(base, destino);
  return /^[\\/]{2}/.test(caminho) || /^[\\/]{2}/.test(destino) ? null : caminho;
}

function ramoDaPasta(pasta: string): string | null {
  try {
    const git = pastaDoGit(pasta);
    const cabeca = git && lerComum(join(git, 'HEAD'), 4096)?.trim();
    if (!cabeca) return null;
    const ramo = /^ref: refs\/heads\/(.+)$/.exec(cabeca)?.[1] ?? `sem ramo (${cabeca.slice(0, 7)})`;
    return ramo.replace(/[\u0000-\u001F\u007F]/g, '').slice(0, 200) || null;
  } catch {
    return null;
  }
}

/** Regra que vale só neste computador; pastas de trabalho do mesmo repositório a compartilham. Falso = pasta sem git. */
function tirarDoGit(pasta: string): boolean {
  const git = pastaDoGit(pasta);
  if (!git) return false;
  const comum = lerComum(join(git, 'commondir'), 4096)?.trim();
  const raiz = comum ? localizar(git, comum) : git;
  if (!raiz) return false;
  const arquivo = join(raiz, 'info', 'exclude');
  const atual = lerComum(arquivo) ?? '';
  const linhas = new Set(atual.split(/\r?\n/).map((l) => l.trim()));
  const faltam = REGRAS_DO_GIT.filter((r) => !linhas.has(r));
  if (faltam.length) {
    mkdirSync(dirname(arquivo), { recursive: true });
    const comeco = atual && !atual.endsWith('\n') ? '\n' : '';
    writeFileSync(arquivo, `${comeco}# ligação com o UAH, só neste computador\n${faltam.join('\n')}\n`, { flag: 'a' });
  }
  return true;
}

/** Arquivos de ligação que já estão no git, onde a regra local não vale. Sem o programa git, nada a dizer. */
function noGit(pasta: string): AvisoDaConexao[] {
  try {
    // Sem fsmonitor: ele é um programa que o repositório escolhe. Sem cwd: o Windows procuraria o git dentro da pasta.
    const saida = execFileSync('git', ['-c', 'core.fsmonitor=false', '-C', pasta, 'ls-files', '--', ARQUIVO_MCP, ARQUIVO_MANIFESTO],
      { encoding: 'utf8', timeout: 5_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/);
    return [...(saida.includes(ARQUIVO_MCP) ? ['mcp_no_git' as const] : []), ...(saida.includes(ARQUIVO_MANIFESTO) ? ['manifesto_no_git' as const] : [])];
  } catch {
    return [];
  }
}

// ---------- lista ----------

export function listarParaOPainel(raiz: string): { pastas: PastaVista[]; cortado: boolean } {
  const { pastas, cortado } = subpastas(raiz);
  return { pastas: pastas.map((p) => ({ nome: p.nome, ramo: ramoDaPasta(p.caminho), projeto: p.projeto })), cortado };
}

// ---------- conexão ----------

const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Texto novo do .mcp.json, ou null se ele já tem o mesmo "uah". As outras conexões ficam com os mesmos valores. */
function acrescentarUah(atual: string, servidor: object): string | null {
  const bom = atual.startsWith('\uFEFF') ? '\uFEFF' : '';
  let json: unknown;
  try {
    json = JSON.parse(atual.slice(bom.length));
  } catch {
    throw new Falha('mcp_com_defeito');
  }
  if (!ehObjeto(json) || (Object.hasOwn(json, 'mcpServers') && !ehObjeto(json.mcpServers))) throw new Falha('mcp_com_defeito');
  const servidores = (json.mcpServers ?? {}) as Record<string, unknown>;
  if (Object.hasOwn(servidores, 'uah')) {
    if (jsonCanonico(servidores.uah) !== jsonCanonico(servidor)) throw new Falha('uah_diferente');
    return null;
  }
  const recuo = /^\s*\{\r?\n([ \t]+)"/.exec(atual.slice(bom.length))?.[1] ?? 2;
  const novo = JSON.stringify({ ...json, mcpServers: { ...servidores, uah: servidor } }, null, recuo) + '\n';
  return bom + (atual.includes('\r\n') ? novo.replaceAll('\n', '\r\n') : novo);
}

/** Nome livre para a cópia: nunca por cima de uma cópia anterior. */
function guardarCopia(pasta: string): void {
  for (let n = 1; n <= 50; n++) {
    try {
      copyFileSync(join(pasta, ARQUIVO_MCP), join(pasta, n === 1 ? COPIA_DO_MCP : `${COPIA_DO_MCP}-${n}`), constants.COPYFILE_EXCL);
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
  }
  throw new Error('cópias demais');
}

export interface OpcoesConexao {
  raiz: string;
  porta: number;
  /** NOME da variável do token, nunca o token. */
  variavel: string;
}

/** Repetir é seguro. O manifesto vai por último: é ele que marca a pasta como ligada. */
export function conectarPasta(op: OpcoesConexao, nome: string, projeto: string): ResultadoDaConexao {
  try {
    const pastas = subpastas(op.raiz, Number.MAX_SAFE_INTEGER).pastas;
    const pasta = pastas.find((p) => p.nome === nome)?.caminho;
    if (!pasta) throw new Falha('pasta_ausente');
    if (pastas.some((p) => p.nome !== nome && p.projeto === projeto)) throw new Falha('projeto_em_outra_pasta');

    // Tudo o que pode ser recusado é conferido antes da primeira gravação.
    const manifesto = join(pasta, ARQUIVO_MANIFESTO);
    const temManifesto = !!lstatSync(manifesto, { throwIfNoEntry: false });
    const declarado = manifestoDaPasta(pasta);
    if (temManifesto && !declarado) throw new Falha('manifesto_com_defeito');
    if (declarado && declarado !== projeto) throw new Falha('pasta_de_outro_projeto');
    const mcp = join(pasta, ARQUIVO_MCP);
    const servidor = servidorMcp(op.porta, op.variavel);
    let atual: string | null;
    try {
      atual = lerComum(mcp);
    } catch {
      throw new Falha('mcp_com_defeito');
    }
    const novo = atual === null ? JSON.stringify({ mcpServers: { uah: servidor } }, null, 2) + '\n' : acrescentarUah(atual, servidor);

    // A regra do git vem primeiro: a cópia pode ter uma senha de outra conexão e não deve entrar num commit.
    const avisos: AvisoDaConexao[] = tirarDoGit(pasta) ? [] : ['sem_git'];
    if (atual === null) {
      writeFileSync(mcp, novo!, { flag: 'wx' });
    } else if (novo !== null) {
      guardarCopia(pasta);
      avisos.push('copia_do_mcp');
      const temporario = join(pasta, TEMPORARIO);
      rmSync(temporario, { force: true });
      writeFileSync(temporario, novo, { flag: 'wx' });
      renameSync(temporario, mcp);
    }
    if (!temManifesto) writeFileSync(manifesto, textoDoManifesto(projeto), { flag: 'wx' });
    if (!avisos.includes('sem_git')) avisos.push(...noGit(pasta));
    return { ok: true, avisos };
  } catch (e) {
    return { ok: false, motivo: e instanceof Falha ? e.motivo : 'falha_ao_gravar' };
  }
}

// ---------- conversa com o hub ----------

export type OpcoesDoLaco = OpcoesConexao & { base: string; token: string; log?: (texto: string) => void };

/** Uma pergunta ao hub, com o que ela pedir. */
export async function atenderConexoes(op: OpcoesDoLaco): Promise<void> {
  const r = await chamarHub(op.base, op.token, 'pastas-buscar', {});
  const c = r.conectar;
  if (c) {
    if ([c.id, c.pasta, c.projeto].some((v) => typeof v !== 'string' || !v)) throw new HubRecusou(200, 'O hub mandou um pedido que este vigia não entende.');
    const resultado = conectarPasta(op, c.pasta, c.projeto);
    op.log?.(resultado.ok ? `Pasta "${c.pasta}" ligada ao projeto ${c.projeto}.` : `Pasta "${c.pasta}" não foi ligada (${resultado.motivo}).`);
    await chamarHub(op.base, op.token, 'pastas-resultado', { id: c.id, ...resultado });
  }
  if (r.listar === true) await chamarHub(op.base, op.token, 'pastas-entregar', listarParaOPainel(op.raiz));
}

export async function vigiarConexoes(op: OpcoesDoLaco): Promise<never> {
  let ultimoErro = '';
  for (;;) {
    try {
      await atenderConexoes(op);
      ultimoErro = '';
    } catch (e) {
      const m = (e as Error).message;
      // Hub desligado já aparece pelo laço da sala.
      if (m !== ultimoErro && !(e instanceof HubRecusou && e.status === 0)) op.log?.(`Conexão de pastas: ${m} Continuo tentando.`);
      ultimoErro = m;
    }
    await new Promise((r) => setTimeout(r, INTERVALO_MS));
  }
}

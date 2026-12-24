// Conexão de pastas pelo painel (F-24), o lado do VIGIA: roda na conta do usuário, lista nomes e ramos e cria os arquivos de
// ligação na pasta que o dono assinou. Recebe do hub só o nome da pasta e o projeto, nunca caminho, conteúdo ou comando. As
// pastas em si o dono escolhe numa janela do Windows aberta aqui, e o caminho não sai deste programa.
import { execFileSync } from 'node:child_process';
import { copyFileSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import {
  MODOS_DE_ESCOLHA, type AvisoDaConexao, type FalhaDaConexao, type ListaDePastas, type ModoDeEscolha, type ResultadoDaConexao,
  type ResultadoDaEscolha,
} from './dominio/conexoes.ts';
import { ARQUIVO_MANIFESTO, manifestoDaPasta, servidorMcp, textoDoManifesto } from './dominio/pastas.ts';
import { abrirJanelaDoWindows, caminhoReal, recusaDeProjeto, type AbrirJanelaDePasta } from './janela-de-pasta.ts';
import { catalogo, gravarLembradas, lembrar, lerLembradas, mesmoCaminho, pastasLigadas, type Lembradas } from './pastas-lembradas.ts';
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

/** O que o vigia sabe agora: a configuração mais o que ele lembra das escolhas do dono. */
const lembradas = (op: OpcoesConexao): Lembradas => lerLembradas(op.arquivo, op.raiz);

/** Só nomes, ramos e marcas: nenhum caminho sai daqui para o hub. */
export function listarParaOPainel(op: OpcoesConexao): ListaDePastas {
  const l = lembradas(op);
  const { pastas, cortado, semRaiz } = catalogo(l, op.estado?.avulsa?.caminho);
  return {
    pastas: pastas.map((p) => ({
      nome: p.nome, ramo: p.sumida ? null : ramoDaPasta(p.caminho), projeto: p.projeto,
      ...(p.fora ? { fora: true } : {}), ...(p.sumida ? { sumida: true } : {}),
      ...(p.homonima ? { homonima: true } : {}), ...(p.copia ? { copia: true } : {}),
    })),
    cortado,
    ...(l.raiz ? {} : { sem_principal: true }),
    ...(semRaiz ? { principal_sumida: true } : {}),
  };
}

// ---------- escolha pela janela do Windows ----------

const TITULOS: Record<ModoDeEscolha, string> = {
  principal: 'UAH: escolha a pasta onde ficam os seus projetos',
  uma: 'UAH: escolha a pasta do projeto a conectar',
  localizar: 'UAH: onde está esta pasta agora?',
};

/** O que o dono escolheu passa a valer. Nada é gravado em pasta de projeto aqui: conectar é outro passo, assinado. */
function aceitarEscolha(op: OpcoesConexao, modo: ModoDeEscolha, alvo: string | null, escolhida: string): ResultadoDaEscolha {
  const estado = op.estado!;
  const r = caminhoReal(escolhida);
  if ('motivo' in r) return { situacao: 'falhou', motivo: r.motivo };
  const caminho = r.caminho;
  // Lido depois da janela fechar: a lista pode ter mudado enquanto ela estava aberta.
  const l = lembradas(op);
  const nome = basename(caminho);
  const outraComEsteNome = (menos: string | null) => catalogo(l).pastas.some((p) =>
    !p.sumida && p.nome.toLowerCase() === nome.toLowerCase() && !mesmoCaminho(p.caminho, caminho) && !(menos && mesmoCaminho(p.caminho, menos)));
  let pareceProjeto = false;

  if (modo === 'principal') {
    const anterior = l.escolhida;
    if (!l.raiz || !mesmoCaminho(l.raiz, caminho)) {
      // Trocar de pasta não desliga nada: o que estava ligado na anterior passa a ser lembrado.
      for (const [projeto, pasta] of pastasLigadas(l).mapa) lembrar(l, { projeto, caminho: pasta });
    }
    l.raiz = l.escolhida = caminho;
    l.ultima = caminho;
    // Escolhida de novo antes de conectar: a principal de antes continua sendo a guardada, não ela mesma.
    const jaAvulsa = estado.avulsa && mesmoCaminho(estado.avulsa.caminho, caminho) ? estado.avulsa : null;
    estado.avulsa = null;
    const temLigacao = existsSync(join(caminho, '.git')) || manifestoDaPasta(caminho) !== null;
    if (temLigacao && !recusaDeProjeto(caminho, op.casa) && !outraComEsteNome(null)) {
      pareceProjeto = true;
      estado.avulsa = { caminho, principalAnterior: jaAvulsa ? jaAvulsa.principalAnterior ?? null : anterior };
    }
    gravarLembradas(op.arquivo!, l);
    return { situacao: 'feita', ...(pareceProjeto ? { pasta: nome, parece_projeto: true } : {}) };
  }

  const recusa = recusaDeProjeto(caminho, op.casa);
  if (recusa) return { situacao: 'falhou', motivo: recusa };
  if (modo === 'uma') {
    if (outraComEsteNome(null)) return { situacao: 'falhou', motivo: 'nome_repetido' };
    estado.avulsa = { caminho };
  } else {
    const antiga = l.conectadas.find((c) => basename(c.caminho) === alvo && !existsSync(c.caminho));
    if (!antiga) return { situacao: 'falhou', motivo: 'pasta_ausente' };
    if (manifestoDaPasta(caminho) !== antiga.projeto) return { situacao: 'falhou', motivo: 'nao_e_esta_pasta' };
    if (outraComEsteNome(antiga.caminho)) return { situacao: 'falhou', motivo: 'nome_repetido' };
    lembrar(l, { projeto: antiga.projeto, caminho });
  }
  l.ultima = dirname(caminho);
  gravarLembradas(op.arquivo!, l);
  return { situacao: 'feita', pasta: nome };
}

/** Abre a janela e diz como foi. Cancelar não muda nada. */
export async function escolherPasta(op: OpcoesConexao, modo: ModoDeEscolha, alvo: string | null): Promise<ResultadoDaEscolha> {
  try {
    const l = lembradas(op);
    const inicial = [l.ultima, l.raiz].find((c) => c && existsSync(c)) ?? null;
    const escolhida = await (op.abrirJanela ?? abrirJanelaDoWindows)(inicial, TITULOS[modo]);
    return escolhida === null ? { situacao: 'cancelada' } : aceitarEscolha(op, modo, alvo, escolhida);
  } catch (e) {
    op.log?.(`Escolha de pasta: ${(e as Error).message}.`);
    return { situacao: 'falhou', motivo: 'janela_nao_abriu' };
  }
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

export interface EstadoDaConexao {
  /** Pasta escolhida agora na janela, ainda não conectada. Se o vigia fechar, o dono escolhe de novo. */
  avulsa: { caminho: string; principalAnterior?: string | null } | null;
  /** A janela aberta, uma de cada vez. */
  janela: Promise<void> | null;
}
export const novoEstadoDaConexao = (): EstadoDaConexao => ({ avulsa: null, janela: null });

export interface OpcoesConexao {
  /** "pastaProjetos" da configuração; a escolhida pela janela vale mais. */
  raiz: string | null;
  porta: number;
  /** NOME da variável do token, nunca o token. */
  variavel: string;
  /** Onde o vigia lembra as pastas. Sem ele, só a configuração vale e nada é lembrado. */
  arquivo?: string;
  estado?: EstadoDaConexao;
  abrirJanela?: AbrirJanelaDePasta;
  /** Testes: outra pasta de usuário. */
  casa?: string;
  log?: (texto: string) => void;
}

/** Repetir é seguro. O manifesto vai por último: é ele que marca a pasta como ligada. */
export function conectarPasta(op: OpcoesConexao, nome: string, projeto: string): ResultadoDaConexao {
  try {
    const l = lembradas(op);
    const pastas = catalogo(l, op.estado?.avulsa?.caminho).pastas.filter((p) => !p.sumida);
    const pasta = pastas.find((p) => p.nome === nome)?.caminho;
    if (!pasta) throw new Falha('pasta_ausente');
    if (recusaDeProjeto(pasta, op.casa)) throw new Falha('pasta_proibida');
    const ligada = pastasLigadas(l).mapa.get(projeto);
    if ((ligada && !mesmoCaminho(ligada, pasta)) || pastas.some((p) => p.nome !== nome && p.projeto === projeto)) {
      throw new Falha('projeto_em_outra_pasta');
    }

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
    if (op.arquivo) {
      lembrar(l, { projeto, caminho: pasta });
      const avulsa = op.estado?.avulsa;
      // Era um projeto escolhido como se fosse a pasta de todos, e o dono ficou só com ele: a principal de antes volta.
      if (avulsa?.principalAnterior !== undefined && mesmoCaminho(avulsa.caminho, pasta)) l.escolhida = avulsa.principalAnterior;
      gravarLembradas(op.arquivo, l);
      if (op.estado) op.estado.avulsa = null;
    }
    return { ok: true, avisos };
  } catch (e) {
    return { ok: false, motivo: e instanceof Falha ? e.motivo : 'falha_ao_gravar' };
  }
}

// ---------- conversa com o hub ----------

export type OpcoesDoLaco = OpcoesConexao & { base: string; token: string };

const naoEntendi = () => new HubRecusou(200, 'O hub mandou um pedido que este vigia não entende.');

/** A janela fica aberta enquanto o dono escolhe: ela corre à parte, para o vigia continuar dando notícia ao hub. */
function atenderEscolha(op: OpcoesDoLaco, pedido: any): Promise<unknown> | void {
  const { id, modo, pasta } = pedido;
  if (typeof id !== 'string' || !id || !(MODOS_DE_ESCOLHA as readonly unknown[]).includes(modo)) throw naoEntendi();
  if (pasta !== null && typeof pasta !== 'string') throw naoEntendi();
  const estado = op.estado!;
  const responder = (r: ResultadoDaEscolha) => chamarHub(op.base, op.token, 'pastas-escolhida', { id, ...r });
  if (estado.janela) return responder({ situacao: 'falhou', motivo: 'janela_ja_aberta' });
  estado.janela = (async () => {
    const r = await escolherPasta(op, modo as ModoDeEscolha, pasta);
    op.log?.(r.situacao === 'feita' ? 'Pasta escolhida na janela.' : `Escolha de pasta: ${r.motivo ?? r.situacao}.`);
    // A lista vai antes, para a tela já achar a pasta quando souber do resultado.
    await chamarHub(op.base, op.token, 'pastas-entregar', listarParaOPainel(op));
    await responder(r);
  })().catch((e) => op.log?.(`Escolha de pasta: ${(e as Error).message}`)).finally(() => { estado.janela = null; });
}

/** Uma pergunta ao hub, com o que ela pedir. */
export async function atenderConexoes(op: OpcoesDoLaco): Promise<void> {
  op.estado ??= novoEstadoDaConexao();
  const r = await chamarHub(op.base, op.token, 'pastas-buscar', {});
  if (r.escolher) await atenderEscolha(op, r.escolher);
  const c = r.conectar;
  if (c) {
    if ([c.id, c.pasta, c.projeto].some((v) => typeof v !== 'string' || !v)) throw naoEntendi();
    const resultado = conectarPasta(op, c.pasta, c.projeto);
    op.log?.(resultado.ok ? `Pasta "${c.pasta}" ligada ao projeto ${c.projeto}.` : `Pasta "${c.pasta}" não foi ligada (${resultado.motivo}).`);
    await chamarHub(op.base, op.token, 'pastas-resultado', { id: c.id, ...resultado });
  }
  if (r.listar === true || c) await chamarHub(op.base, op.token, 'pastas-entregar', listarParaOPainel(op));
}

export async function vigiarConexoes(op: OpcoesDoLaco): Promise<never> {
  op.estado ??= novoEstadoDaConexao();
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

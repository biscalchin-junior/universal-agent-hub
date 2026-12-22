// Configuração do hub. Nenhum segredo mora aqui (DS5 regra 7; DS7 condição 2).
import { existsSync, readFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RE_SLUG as RE_AGENTE } from './dominio/filtro.ts';

export type Modo = 'desenvolvimento' | 'producao';

export interface Limites {
  chamadasPorMinuto: number;
  tarefasPorHora: number;
  bytesConteudo: number;
  bytesCorpo: number;
  sessaoOciosaMin: number;
  sessaoMaximaMin: number;
  desafioMin: number;
  janelaRecusasMin: number;
  pedidosPainelPorMinuto: number;
  iteracoesPbkdf2: number;
}

export interface Config {
  modo: Modo;
  porta: number;
  pastaDados: string;
  /** Pasta de entrega das cópias cifradas (destino da DS7 ainda a decidir: F-10). */
  pastaEntregaCopias: string | null;
  /** Conta Windows exclusiva do hub (DS1). Só vale no modo produção. */
  contaServico: string;
  limites: Limites;
  /** Pasta-mãe dos projetos do usuário (F-23). null = ninguém lista pastas. */
  pastaProjetos?: string | null;
  /** Agentes que podem ver os nomes das subpastas de pastaProjetos (F-23). Vazio por padrão. */
  agentesQueVeemPastas?: string[];
  /** Modelos que o vigia pede aos programas das assinaturas (F-28). codex null = o padrão do próprio Codex. */
  modelosVigia?: ModelosDoVigia;
}

export interface ModelosDoVigia {
  codex: string | null;
  claude: string;
  /** O modelo leve. Desde a F-37 não há mais resumo: só faz a prova da isca. O nome ficou para não quebrar configurações. */
  resumo: string;
}

export const MODELOS_VIGIA_PADRAO: ModelosDoVigia = { codex: null, claude: 'claude-sonnet-5-5', resumo: 'claude-haiku-5-5' };
const RE_MODELO = /^[a-z0-9][a-z0-9._-]{2,63}$/;

/** Valores do P-8 aprovados em 21/12/2026, com os limites rígidos do "P-8 revisto". */
export const LIMITES_PADRAO: Limites = {
  chamadasPorMinuto: 120,
  tarefasPorHora: 30,
  bytesConteudo: 64 * 1024,
  bytesCorpo: 128 * 1024,
  sessaoOciosaMin: 30,
  sessaoMaximaMin: 480,
  desafioMin: 3,
  janelaRecusasMin: 5,
  pedidosPainelPorMinuto: 240,
  iteracoesPbkdf2: 600_000,
};

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function raizDoProjeto(): string {
  return RAIZ;
}

export function carregarConfig(caminho?: string): Config {
  const arquivo = caminho ?? process.env.UAH_CONFIG;
  let bruto: Partial<Config> & { limites?: Partial<Limites> } = {};
  if (arquivo) {
    if (!existsSync(arquivo)) throw new Error(`Arquivo de configuração não encontrado: ${arquivo}`);
    bruto = JSON.parse(readFileSync(arquivo, 'utf8'));
  }
  const modo: Modo = bruto.modo === 'producao' ? 'producao' : 'desenvolvimento';
  const pastaPadrao =
    modo === 'producao' ? join(homedir(), 'AppData', 'Local', 'UAH') : join(RAIZ, '.local', 'dados-dev');
  const config: Config = {
    modo,
    porta: bruto.porta ?? 3070,
    pastaDados: resolve(bruto.pastaDados ?? pastaPadrao),
    pastaEntregaCopias: bruto.pastaEntregaCopias ? resolve(bruto.pastaEntregaCopias) : null,
    contaServico: bruto.contaServico ?? 'uah-servico',
    limites: completarLimites(bruto.limites ?? {}),
    pastaProjetos: typeof bruto.pastaProjetos === 'string' && bruto.pastaProjetos.trim() ? resolve(bruto.pastaProjetos) : null,
    agentesQueVeemPastas: bruto.agentesQueVeemPastas ?? [],
    modelosVigia: { ...MODELOS_VIGIA_PADRAO, ...(bruto.modelosVigia ?? {}) },
  };
  for (const [quem, modelo] of Object.entries(config.modelosVigia!)) {
    if (!Object.hasOwn(MODELOS_VIGIA_PADRAO, quem)) throw new Error(`"modelosVigia.${quem}" não existe: use codex, claude e resumo.`);
    if (quem === 'codex' && modelo === null) continue;
    if (typeof modelo !== 'string' || !RE_MODELO.test(modelo)) throw new Error(`"modelosVigia.${quem}" precisa ser o nome de um modelo (letras minúsculas, números, ponto, hífen).`);
  }
  validarLimites(config.limites);
  const agentes = config.agentesQueVeemPastas;
  if (!Array.isArray(agentes) || agentes.some((a) => typeof a !== 'string' || !RE_AGENTE.test(a))) {
    throw new Error('"agentesQueVeemPastas" precisa ser uma lista de identificadores de agente, por exemplo ["chatgpt-desktop"].');
  }
  if (!Number.isInteger(config.porta) || config.porta < 1024 || config.porta > 65535) {
    throw new Error('Porta inválida na configuração.');
  }
  return config;
}

/**
 * Junta o que o dono escreveu com o padrão. Um limite que ele NÃO escreveu se ajusta ao teto que ele escreveu: um
 * padrão novo do hub não pode invalidar um arquivo que já funcionava.
 */
function completarLimites(escritos: Partial<Limites>): Limites {
  const l: Limites = { ...LIMITES_PADRAO, ...escritos };
  const ajustar = (campo: keyof Limites, teto: keyof Limites) => {
    if (!Object.hasOwn(escritos, campo) && Number.isInteger(l[teto])) l[campo] = Math.min(l[campo], l[teto]);
  };
  ajustar('sessaoOciosaMin', 'sessaoMaximaMin');
  ajustar('bytesConteudo', 'bytesCorpo');
  return l;
}

/** Limites rígidos que nem o dono ultrapassa (P-8 revisto). */
export function validarLimites(l: Limites): void {
  // Texto no lugar de número ("30 minutos") desligaria o limite em silêncio: toda comparação com ele é falsa.
  for (const [nome, valor] of Object.entries(l)) {
    if (!Object.hasOwn(LIMITES_PADRAO, nome)) throw new Error(`Limite desconhecido na configuração: "${nome}".`);
    if (!Number.isInteger(valor)) throw new Error(`O limite "${nome}" precisa ser um número inteiro, sem aspas nem unidade.`);
  }
  if (l.janelaRecusasMin < 1 || l.pedidosPainelPorMinuto < 1) throw new Error('Limites de recusas e de pedidos ao painel não podem ser desligados.');
  if (l.sessaoMaximaMin > 480 || l.sessaoMaximaMin < 1) throw new Error('Sessão máxima fora do limite (até 8 horas).');
  if (l.sessaoOciosaMin < 1 || l.sessaoOciosaMin > l.sessaoMaximaMin) throw new Error('Sessão ociosa inválida.');
  if (l.desafioMin < 1 || l.desafioMin > 10) throw new Error('Validade do desafio fora do limite (1 a 10 minutos).');
  if (l.chamadasPorMinuto < 1 || l.tarefasPorHora < 1) throw new Error('Limites por agente não podem ser desligados.');
  if (l.bytesConteudo < 1024 || l.bytesConteudo > 256 * 1024) throw new Error('Tamanho de conteúdo fora do limite.');
  if (l.bytesCorpo < l.bytesConteudo) throw new Error('Tamanho do corpo menor que o do conteúdo.');
  if (l.iteracoesPbkdf2 < 100_000) throw new Error('Derivação da senha fraca demais.');
}

/**
 * DS1 complemento 2: os dados reais só abrem na conta do serviço.
 * Devolve a mensagem de recusa, ou null se pode seguir.
 */
export function conferirContaDoServico(config: Config, usuarioAtual = userInfo().username): string | null {
  if (config.modo !== 'producao') return null;
  if (usuarioAtual.toLowerCase() !== config.contaServico.toLowerCase()) {
    return `Modo produção recusado: o hub precisa rodar na conta "${config.contaServico}" (DS1), não em "${usuarioAtual}".`;
  }
  return null;
}

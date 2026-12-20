// Configuração do hub. Nenhum segredo mora aqui (DS5 regra 7; DS7 condição 2).
import { existsSync, readFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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
}

/** Valores iniciais do P-8 (proposta), com os limites rígidos do "P-8 revisto". */
export const LIMITES_PADRAO: Limites = {
  chamadasPorMinuto: 60,
  tarefasPorHora: 10,
  bytesConteudo: 32 * 1024,
  bytesCorpo: 64 * 1024,
  sessaoOciosaMin: 15,
  sessaoMaximaMin: 120,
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
    limites: { ...LIMITES_PADRAO, ...(bruto.limites ?? {}) },
  };
  validarLimites(config.limites);
  if (!Number.isInteger(config.porta) || config.porta < 1024 || config.porta > 65535) {
    throw new Error('Porta inválida na configuração.');
  }
  return config;
}

/** Limites rígidos que nem o dono ultrapassa (P-8 revisto). */
export function validarLimites(l: Limites): void {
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

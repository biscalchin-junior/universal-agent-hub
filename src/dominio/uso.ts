// Uso das assinaturas (F-32): o último resultado que o vigia trouxe e se vale a pena consultar de novo. O hub não executa
// programa: só guarda, na memória, porcentagens e datas já conferidas. Nada vai para o banco, o histórico nem os agentes.
import { ErroUAH } from './erros.ts';
import type { Programa } from './fila-de-falas.ts';
import { isoDe } from '../util.ts';

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
export const INTERVALO_USO_MS = 5 * MINUTO;
export const MINIMO_ENTRE_CONSULTAS_MS = 30_000;
/** Sem pedido do painel por este tempo, ele está fechado. Folga para o navegador, que atrasa a aba escondida. */
export const PAINEL_ABERTO_MS = 2.5 * MINUTO;
const LEITURA_ANTIGA_MS = 15 * MINUTO;
/** A consulta só traz a data mais tardia do vencimento; o login pode acabar uns 3 dias antes dela. */
const AVISO_LOGIN_MS = 7 * DIA;
const MAX_JANELAS = 6;
const RE_NOME = /^[\p{L}\p{N} ().,-]{1,40}$/u;

export const FALHAS_DO_USO = ['programa_ausente', 'login_vencido', 'cota_esgotada', 'resposta_desconhecida', 'consulta_bloqueada', 'interrompido'] as const;
export type FalhaDoUso = (typeof FALHAS_DO_USO)[number];

export interface JanelaDeCota {
  nome: string;
  usado: number;
  renova_em: string | null;
}
export type LeituraDeUso = { janelas: JanelaDeCota[]; login_vence_em: string | null } | { motivo: FalhaDoUso };
export type LeiturasDeUso = Record<Programa, LeituraDeUso>;

const invalido = (o: string) => new ErroUAH('entrada', `Uso das assinaturas: ${o} inválido.`);

function data(v: unknown, agora: number): string | null {
  if (v === null || v === undefined) return null;
  const t = typeof v === 'string' && v.length <= 40 ? Date.parse(v) : NaN;
  if (!(Math.abs(t - agora) <= 400 * DIA)) throw invalido('data');
  return isoDe(t);
}

/** Copia só os campos conhecidos: o que vier a mais (conta, habilidades, conexões) fica para trás. O vigia usa a mesma conferência. */
export function conferirLeitura(v: unknown, agora: number): LeituraDeUso {
  if (!v || typeof v !== 'object') throw invalido('programa');
  const c = v as Record<string, unknown>;
  if (c.motivo !== undefined) {
    if (!(FALHAS_DO_USO as readonly unknown[]).includes(c.motivo)) throw invalido('motivo');
    return { motivo: c.motivo as FalhaDoUso };
  }
  if (!Array.isArray(c.janelas) || !c.janelas.length || c.janelas.length > MAX_JANELAS) throw invalido('lista de janelas');
  const janelas = c.janelas.map((j: any): JanelaDeCota => {
    if (typeof j?.nome !== 'string' || !RE_NOME.test(j.nome)) throw invalido('nome da janela');
    if (typeof j.usado !== 'number' || !(j.usado >= 0 && j.usado <= 100)) throw invalido('porcentagem');
    return { nome: j.nome, usado: j.usado, renova_em: data(j.renova_em, agora) };
  });
  return { janelas, login_vence_em: data(c.login_vence_em, agora) };
}

/** Relógio que voltou conta como prazo vencido: senão a consulta poderia ficar horas parada. */
const passou = (agora: number, desde: number | null, prazo: number) => desde === null || agora < desde || agora - desde >= prazo;

export class UsoDasAssinaturas {
  private readonly agora: () => number;
  private leituras: LeiturasDeUso | null = null;
  private lidoEm = 0;
  private painelEm: number | null = null;
  private consultaEm: number | null = null;
  /** Vigia que recebeu a consulta e ainda não respondeu: só ele entrega, e uma vez. */
  private esperando: string | null = null;
  private pediuAgora = false;

  constructor(agora: () => number) {
    this.agora = agora;
  }

  /** O painel, com o dono logado, está olhando. */
  painelAberto(): void {
    this.painelEm = this.agora();
  }

  painelFechado(): void {
    this.painelEm = null;
    this.pediuAgora = false;
  }

  /** Botão "Atualizar". Falso = acabou de consultar. */
  atualizar(): boolean {
    this.painelAberto();
    if (!passou(this.agora(), this.consultaEm, MINIMO_ENTRE_CONSULTAS_MS)) return false;
    this.pediuAgora = true;
    return true;
  }

  /** O vigia pergunta se é hora de consultar. */
  buscar(vigia: string): boolean {
    const agora = this.agora();
    if (passou(agora, this.painelEm, PAINEL_ABERTO_MS)) return false;
    if (!passou(agora, this.consultaEm, this.pediuAgora ? MINIMO_ENTRE_CONSULTAS_MS : INTERVALO_USO_MS)) return false;
    this.consultaEm = agora;
    this.esperando = vigia;
    this.pediuAgora = false;
    return true;
  }

  entregar(vigia: string, programas: unknown): void {
    if (this.esperando !== vigia) throw new ErroUAH('uso_nao_esperado', 'Esta consulta não é mais esperada.', 409);
    const agora = this.agora();
    const p = (programas ?? {}) as Record<string, unknown>;
    this.leituras = { claude: conferirLeitura(p.claude, agora), codex: conferirLeitura(p.codex, agora) };
    this.lidoEm = agora;
    this.esperando = null;
  }

  /** O que o painel mostra. Cor, idade e avisos são decididos aqui. */
  retrato(): Record<string, unknown> {
    const agora = this.agora();
    const de = (programa: Programa) => {
      const l = this.leituras?.[programa];
      if (!l) return { situacao: 'sem_leitura' };
      if ('motivo' in l) return { situacao: 'indisponivel', motivo: l.motivo };
      return {
        situacao: 'ok',
        janelas: l.janelas.map((j) => {
          const renovada = j.renova_em !== null && Date.parse(j.renova_em) <= agora;
          return { nome: j.nome, usado: renovada ? null : j.usado, renova_em: j.renova_em, renovada,
            nivel: renovada || j.usado < 80 ? 'normal' : j.usado < 95 ? 'amarelo' : 'vermelho' };
        }),
        login_vence_em: l.login_vence_em,
        login_vencendo: l.login_vence_em !== null && Date.parse(l.login_vence_em) - agora <= AVISO_LOGIN_MS,
      };
    };
    return {
      lido_em: this.leituras ? isoDe(this.lidoEm) : null,
      antiga: !!this.leituras && passou(agora, this.lidoEm, LEITURA_ANTIGA_MS),
      consultando: this.pediuAgora || this.esperando !== null && !passou(agora, this.consultaEm, MINIMO_ENTRE_CONSULTAS_MS * 2),
      claude: de('claude'), codex: de('codex'),
    };
  }
}

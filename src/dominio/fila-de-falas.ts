// Fila de falas da sala (F-28, Etapa 2 das assinaturas): a ponte entre o coordenador e o vigia. O hub não chama modelo
// nenhum: deixa o pedido aqui, o vigia (na conta do usuário) busca, fala com o Codex ou o Claude Code e entrega o texto.
// Só na memória, de propósito: se o hub cair, a sala volta pausada e o pedido perdido não tem mais quem o espere.
import { ErroUAH } from './erros.ts';
import { ErroProvedor, type PedidoProvedor, type Provedor, type RespostaProvedor, type TipoErroProvedor } from './coordenador.ts';
import { novoId } from '../util.ts';

export type Programa = 'codex' | 'claude';
/** `pesquisa` (F-33): o Claude Code lê a pasta do projeto, só leitura, para responder a uma pergunta. */
/** `arquivos` (F-45): o vigia abre o que o ChatGPT pediu, sem chamar modelo. */
export type Papel = 'fala' | 'pesquisa' | 'arquivos';

/** O que o vigia recebe. Não leva modelo, opção nem caminho: nada do hub entra na linha de comando dos programas. */
export interface PedidoDeFala {
  id: string;
  /** Só na pesquisa e nos arquivos. A pasta quem sabe é o vigia, pelo uah-projeto.json. */
  projeto?: string;
  programa: Programa;
  papel: Papel;
  sistema: string;
  entrada: string;
}

/** Motivos de falha que o vigia pode informar. Qualquer outro é recusado. */
export const FALHAS_DO_VIGIA = ['cota_esgotada', 'login_vencido', 'programa_ausente', 'acesso_indevido', 'pasta_nao_ligada', 'interrompido'] as const;
export type FalhaDoVigia = (typeof FALHAS_DO_VIGIA)[number];

/** Sem notícia do vigia por este tempo, a sala pausa. Ele deve dar sinal bem antes disso, também enquanto o modelo pensa. */
export const SILENCIO_MAX_MS = 45_000;
const RE_MODELO = /^[A-Za-z0-9][A-Za-z0-9._:[\]-]{0,79}$/;

interface Item {
  pedido: PedidoDeFala;
  /** Quem buscou (null = ainda na fila). Só ele pode entregar. */
  comQuem: string | null;
  resolver: (r: RespostaProvedor) => void;
  falhar: (tipo: TipoErroProvedor) => void;
  darSinal: () => void;
}

export class FilaDeFalas {
  private readonly itens = new Map<string, Item>();
  private readonly silencioMs: number;
  /** Última vez que o vigia falou com o hub, no relógio que não volta atrás. null = nenhuma desde que o hub ligou. */
  private vistoEm: number | null = null;

  constructor(silencioMs = SILENCIO_MAX_MS) {
    this.silencioMs = silencioMs;
  }

  /** Para a tela dizer se dá para começar: o vigia deu notícia dentro do mesmo prazo que faz a sala pausar. */
  get vigiaLigado(): boolean {
    return this.vistoEm !== null && performance.now() - this.vistoEm < this.silencioMs;
  }

  /** Provedor que o coordenador usa: espera o vigia responder. */
  provedor(programa: Programa, papel: Papel = 'fala'): Provedor {
    return { falar: (p) => this.pedir(programa, papel, p) };
  }

  private pedir(programa: Programa, papel: Papel, p: PedidoProvedor): Promise<RespostaProvedor> {
    return new Promise((resolver, rejeitar) => {
      if (p.sinal.aborted) return rejeitar(new Error('cancelado'));
      const id = novoId('p', 18);
      let relogio: NodeJS.Timeout;
      const sair = () => {
        clearTimeout(relogio);
        p.sinal.removeEventListener('abort', cancelar);
        this.itens.delete(id);
      };
      const cancelar = () => { sair(); rejeitar(new Error('cancelado')); };
      const falhar = (tipo: TipoErroProvedor) => { sair(); rejeitar(new ErroProvedor(tipo)); };
      const darSinal = () => {
        clearTimeout(relogio);
        relogio = setTimeout(() => falhar('vigia_desligado'), this.silencioMs);
        relogio.unref();
      };
      p.sinal.addEventListener('abort', cancelar, { once: true });
      this.itens.set(id, {
        pedido: { id, programa, papel, sistema: p.sistema, entrada: p.entrada, ...(papel !== 'fala' ? { projeto: p.projeto } : {}) },
        comQuem: null, falhar, darSinal,
        resolver: (r) => { sair(); resolver(r); },
      });
      darSinal();
    });
  }

  /**
   * O vigia pergunta "tem fala para mim?". Quem pergunta está livre: se um pedido já tinha ido para ele, a resposta se
   * perdeu (vigia religado, por exemplo). A cota pode já ter sido gasta, então não repete: a sala pausa.
   */
  buscar(vigia: string): PedidoDeFala | null {
    this.vistoEm = performance.now();
    for (const i of [...this.itens.values()]) if (i.comQuem === vigia) i.falhar('interrompido');
    for (const i of this.itens.values()) {
      if (i.comQuem) continue;
      i.comQuem = vigia;
      i.darSinal();
      return { ...i.pedido };
    }
    return null;
  }

  /** O vigia avisa que ainda trabalha no pedido. Falso = ninguém espera mais (o dono pausou): pode parar o programa. */
  continua(vigia: string, id: string): boolean {
    this.vistoEm = performance.now();
    const i = this.itens.get(id);
    if (!i || i.comQuem !== vigia) return false;
    i.darSinal();
    return true;
  }

  private exigir(vigia: string, id: string): Item {
    const i = this.itens.get(id);
    if (!i || i.comQuem !== vigia) throw new ErroUAH('fala_nao_esperada', 'Esta fala não é mais esperada.', 409);
    return i;
  }

  entregar(vigia: string, id: string, texto: string, modelo?: string): void {
    const i = this.exigir(vigia, id);
    if (modelo !== undefined && !RE_MODELO.test(modelo)) throw new ErroUAH('entrada', 'Nome de modelo inválido.');
    // Texto de modelo é dado: some com os caracteres de controle (menos quebra de linha e tabulação).
    i.resolver({ texto: texto.toWellFormed().replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ''), modelo });
  }

  informarFalha(vigia: string, id: string, motivo: string): void {
    const i = this.exigir(vigia, id);
    if (!(FALHAS_DO_VIGIA as readonly string[]).includes(motivo)) throw new ErroUAH('entrada', 'Motivo de falha inválido.');
    i.falhar(motivo as FalhaDoVigia);
  }
}

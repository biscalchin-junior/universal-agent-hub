// Coordenador da sala de discussão (F-28, conversa livre desde a F-37): dá a vez a cada modelo, guarda o que ele diz e
// reconhece quando os dois chegaram à mesma solução final. Os textos e a leitura das respostas ficam em conversa.ts.
// Os provedores entram de fora, como objetos com um único método: no hub é a fila do vigia (fila-de-falas.ts), e os
// testes usam um provedor falso.
// Regras que valem aqui: texto de modelo é DADO; o hub nunca declara acordo por conta própria; confirmar a solução só leva
// a sala até a decisão do dono, nunca cria tarefa; toda fala completa vira registro imutável.
import { ErroUAH } from './erros.ts';
import { padraoDeSegredo } from './filtro.ts';
import { evento, motivoSomenteLeitura, type Contexto } from './contexto.ts';
import {
  arquivosLigados, contarChamada, encerrarSala, falasCompletas, falasDaSala, gravarFala, leituraLigada, LIMITES_SALA, MARCA_ARQUIVOS,
  mudarEstado, obterSala, pausarSala, pesquisaDaSala, quemFalaAgora, solucaoDaSala, type Fala, type Sala,
} from './salas.ts';
import {
  aindaNaoFalou, entradaDaPesquisa,freioDaSolucao, lerFala, montarEntrada, similaridade, SISTEMA_PESQUISA, sistemaDe, type VozDeModelo,
} from './conversa.ts';
import { limpar, tamanhoMaximoDaSolucao } from './sintese.ts';

export interface PedidoProvedor {
  autor: VozDeModelo;
  /** Instruções fixas do hub (papel, formato, aviso de que o que vem dos outros é dado). */
  sistema: string;
  /** Tudo o que o modelo recebe de contexto, já montado e conferido pelo hub. */
  entrada: string;
  sinal: AbortSignal;
  /** O provedor chama isto com o texto ACUMULADO até agora, para a tela mostrar a fala se formando. */
  aoReceberTexto: (acumulado: string) => void;
  /** Só na pesquisa (F-33): de qual projeto é a pasta a ler. */
  projeto?: string;
}

export interface RespostaProvedor {
  texto: string;
  modelo?: string;
  /** O provedor parou no teto de tamanho: o texto não está inteiro. */
  cortada?: boolean;
}

export interface Provedor {
  falar(pedido: PedidoProvedor): Promise<RespostaProvedor>;
}

/**
 * Falhas do caminho pelas assinaturas (fila-de-falas.ts). O dono resolve e continua: a sala pausa com o próprio tipo como
 * motivo, sem repetir. `acesso_indevido`: o programa mostrou ferramenta que devia estar desligada; a resposta é descartada.
 */
const FALHAS_DA_ASSINATURA = ['vigia_desligado', 'cota_esgotada', 'login_vencido', 'programa_ausente', 'acesso_indevido', 'pasta_nao_ligada'] as const;

/** `recusado`: o provedor não aceitou o pedido. Repetir não adianta. */
export type TipoErroProvedor = 'limite_taxa' | 'rede' | 'servidor' | 'recusado' | 'interrompido' | (typeof FALHAS_DA_ASSINATURA)[number];

const REPETIVEIS: TipoErroProvedor[] = ['limite_taxa', 'rede', 'servidor'];

/**
 * Erro de provedor já classificado. Nunca leva corpo de resposta nem chave; `codigo` é um código curto e seguro.
 * `interrompido`: algo falhou DEPOIS de o provedor aceitar o pedido (conexão caiu, tempo esgotado, erro no meio da fala,
 * resposta vazia). A cota pode já ter sido gasta, então o hub não repete sozinho: guarda o texto parcial, pausa a sala e
 * deixa o dono decidir.
 */
export class ErroProvedor extends Error {
  readonly tipo: TipoErroProvedor;
  readonly codigo: string | null;

  constructor(tipo: TipoErroProvedor, mensagem = '', codigo?: string | null) {
    super(mensagem || tipo);
    this.tipo = tipo;
    this.codigo = codigo ?? null;
  }
}

export interface OpcoesCoordenador {
  /** Repetições depois da primeira tentativa, só para erro que vale repetir. */
  repeticoes?: number;
  /** Troque nos testes para não esperar de verdade. */
  espera?: (ms: number) => Promise<void>;
  tempoLimiteMs?: number;
  /** O Claude Code lendo a pasta do projeto (F-33). Sem ele, ou com a leitura desligada, ninguém pergunta ao projeto. */
  pesquisador?: Provedor;
  /** O computador abrindo os arquivos que o ChatGPT pede (F-45). Não é modelo: não conta como pedido. */
  leitor?: Provedor;
}

const ESPERAS_MS = [1000, 4000];

function recortarBytes(texto: string, max: number): string {
  return Buffer.from(texto, 'utf8').subarray(0, max).toString('utf8').replace(/\uFFFD+$/, '');
}

interface Controle {
  ac: AbortController;
  motivo: 'dono' | 'tempo' | null;
}

/** De quem é a vez e o que fazer com a resposta. */
interface Vez {
  autor: VozDeModelo;
  provedor: Provedor;
  sistema: string;
  entrada: string;
  /** Só na pesquisa e na entrega de arquivos. */
  projeto?: string;
  /** Entrega de arquivos (F-45): nenhum modelo é chamado. */
  semModelo?: boolean;
  concluir: (r: RespostaProvedor) => void;
}

export interface Parcial {
  autor: VozDeModelo;
  texto: string;
  /** O Claude Code está lendo o projeto, não preparando uma fala. */
  pesquisa?: boolean;
  /** O computador está abrindo os arquivos que o ChatGPT pediu. */
  arquivos?: boolean;
}

export class Coordenador {
  readonly ctx: Contexto;
  private readonly provedores: Record<VozDeModelo, Provedor>;
  private readonly repeticoes: number;
  private readonly espera: (ms: number) => Promise<void>;
  private readonly tempoLimiteMs: number;
  private readonly rodando = new Map<string, Promise<void>>();
  private desligando = false;
  private readonly controles = new Map<string, Controle>();
  private readonly pesquisador: Provedor | null;
  private readonly leitor: Provedor | null;
  private readonly parciais = new Map<string, Parcial>();
  /** Perguntas cuja primeira resposta foi barrada pelo filtro de credencial: a segunda barrada encerra a pergunta. */
  private readonly barradas = new Set<string>();

  constructor(ctx: Contexto, provedores: Record<VozDeModelo, Provedor>, opcoes: OpcoesCoordenador = {}) {
    this.ctx = ctx;
    this.provedores = provedores;
    this.repeticoes = opcoes.repeticoes ?? 2;
    this.espera = opcoes.espera ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.tempoLimiteMs = opcoes.tempoLimiteMs ?? 120_000;
    this.pesquisador = opcoes.pesquisador ?? null;
    this.leitor = opcoes.leitor ?? null;
  }

  /** A fala que está se formando agora (só na memória; vira registro quando termina). */
  parcial(salaId: string): Parcial | null {
    const p = this.parciais.get(salaId);
    return p ? { ...p } : null;
  }

  estaRodando(salaId: string): boolean {
    return this.rodando.has(salaId);
  }

  /** Pausa e interrompe a chamada em andamento. A fala parcial fica gravada como incompleta. */
  pausar(salaId: string): Sala {
    const s = pausarSala(this.ctx, salaId);
    this.cancelar(salaId);
    return s;
  }

  encerrar(salaId: string): Sala {
    const s = encerrarSala(this.ctx, salaId);
    this.cancelar(salaId);
    return s;
  }

  /**
   * Hub desligando: nenhuma chamada nova, interrompe as em andamento e espera tudo terminar de gravar (o banco fecha em
   * seguida). As salas ficam "discutindo" e voltam pausadas quando o hub subir.
   */
  async parar(): Promise<void> {
    this.desligando = true;
    for (const id of [...this.controles.keys()]) this.cancelar(id);
    await Promise.allSettled([...this.rodando.values()]);
  }

  /** Começa a conduzir sem esperar (rotas do painel). Se a sala já está sendo conduzida, não faz nada. */
  conduzir(salaId: string): void {
    if (this.desligando || this.rodando.has(salaId)) return;
    this.rodar(salaId).catch((e) => {
      console.error('[uah] erro na sala:', e instanceof Error ? e.constructor.name : 'desconhecido');
    });
  }

  cancelar(salaId: string): void {
    const c = this.controles.get(salaId);
    if (c) {
      c.motivo = 'dono';
      c.ac.abort();
    }
  }

  /** Conduz a sala até ela sair de "discutindo". Uma só execução por sala: a segunda é recusada. */
  async rodar(salaId: string): Promise<Sala> {
    if (motivoSomenteLeitura(this.ctx)) throw new ErroUAH('somente_leitura', 'Hub em modo somente leitura.', 423);
    if (this.rodando.has(salaId)) throw new ErroUAH('ja_em_execucao', 'Esta sala já está sendo conduzida.', 409);
    obterSala(this.ctx, salaId);
    let terminar!: () => void;
    this.rodando.set(salaId, new Promise<void>((r) => { terminar = r; }));
    try {
      while (!this.desligando && !motivoSomenteLeitura(this.ctx) && this.discutindo(salaId)) await this.umaFala(salaId);
      return obterSala(this.ctx, salaId);
    } finally {
      this.rodando.delete(salaId);
      this.parciais.delete(salaId);
      terminar();
    }
  }

  private discutindo(salaId: string): boolean {
    return obterSala(this.ctx, salaId).estado === 'discutindo';
  }

  /** Só mexe na sala se ela ainda estiver discutindo (o dono pode ter pausado no meio). */
  private sair(salaId: string, para: 'pausada' | 'aguardando_decisao' | 'falhou', motivo: string): void {
    if (this.discutindo(salaId)) mudarEstado(this.ctx, salaId, para, { tipo: 'hub' }, motivo);
  }

  /** Pergunta sem resposta vem antes de tudo; senão, a fala de quem está na vez (que pode virar pergunta). */
  private aVez(sala: Sala): Vez {
    const falas = falasDaSala(this.ctx, sala.id);
    const lendo = !!this.pesquisador && leituraLigada(this.ctx, sala.projeto_id);
    const { pendente } = pesquisaDaSala(falas);
    const comArquivos = !!this.leitor && arquivosLigados(this.ctx, sala.projeto_id);
    if (comArquivos && pendente?.riscos.includes(MARCA_ARQUIVOS)) {
      return {
        autor: 'openai', provedor: this.leitor!, sistema: 'arquivos', projeto: sala.projeto_id, semModelo: true,
        entrada: pendente.proposta!,
        concluir: (r) => this.concluirArquivos(sala.id, r),
      };
    }
    if (lendo && pendente && !pendente.riscos.includes(MARCA_ARQUIVOS)) {
      return {
        autor: 'claude', provedor: this.pesquisador!, sistema: SISTEMA_PESQUISA, projeto: sala.projeto_id,
        entrada: entradaDaPesquisa(sala, falas, pendente, this.barradas.has(pendente.id),
          comArquivos && aindaNaoFalou(falas, pendente.autor as VozDeModelo)),
        concluir: (r) => this.concluirPesquisa(sala.id, pendente, r),
      };
    }
    const autor = quemFalaAgora(falasCompletas(this.ctx, sala.id));
    const visto = falas.at(-1)?.ordem ?? 0;
    const arquivos = comArquivos && autor === 'openai';
    const cego = comArquivos && aindaNaoFalou(falas, autor);
    return {
      autor, provedor: this.provedores[autor],
      sistema: sistemaDe(autor, { lendo, primeira: !falas.some((f) => f.autor === 'openai' || f.autor === 'claude'), restantes: sala.max_chamadas - sala.chamadas,
        semNovaVersao: freioDaSolucao(falas, autor), arquivos, cego: cego && autor === 'claude' }),
      entrada: montarEntrada(sala, falas, autor, cego),
      concluir: (r) => this.concluirFala(sala.id, autor, r, visto, lendo, arquivos, cego),
    };
  }

  /** O que o computador abriu. A marca impede que pareça resposta de um modelo. */
  private concluirArquivos(salaId: string, r: RespostaProvedor): void {
    const sala = obterSala(this.ctx, salaId);
    const max = LIMITES_SALA.bytesDaResposta;
    const longa = Buffer.byteLength(r.texto, 'utf8') > max;
    gravarFala(this.ctx, sala, { autor: 'openai', tipo: 'aviso', riscos: [MARCA_ARQUIVOS],
      conteudo: longa ? `${recortarBytes(r.texto, max)}… [cortado pelo hub]` : r.texto.trim() });
  }

  /** Resposta que parece levar credencial não é gravada nem segue para os modelos: pede outra uma vez, depois desiste. */
  private concluirPesquisa(salaId: string, pergunta: Fala, r: RespostaProvedor): void {
    const sala = obterSala(this.ctx, salaId);
    const barrada = !!padraoDeSegredo(r.texto);
    if (barrada) {
      evento(this.ctx, { atorTipo: 'hub', projetoId: sala.projeto_id, acao: 'sala_segredo_barrado', resultado: 'recusado', seguranca: true,
        detalhe: { sala: salaId, onde: 'pesquisa_no_projeto' } });
      if (!this.barradas.has(pergunta.id)) {
        this.barradas.add(pergunta.id);
        return;
      }
    }
    this.barradas.delete(pergunta.id);
    const max = LIMITES_SALA.bytesDaResposta;
    const longa = Buffer.byteLength(r.texto, 'utf8') > max;
    gravarFala(this.ctx, sala, { autor: 'claude', tipo: 'aviso', modelo: r.modelo?.slice(0, 80) ?? null,
      conteudo: barrada ? '[resposta barrada pelo hub: parecia conter uma credencial. Siga sem ela ou pergunte de outro jeito.]'
        : longa ? `${recortarBytes(r.texto, max)}… [cortado pelo hub]` : r.texto.trim() });
  }

  /**
   * Guarda o que o modelo disse e o que ele quis fazer. `visto`: até que fala ele recebeu. Confirmar só vale para a última
   * solução, escrita pelo OUTRO, e se o dono não escreveu nada enquanto a resposta era preparada.
   */
  private concluirFala(salaId: string, autor: VozDeModelo, r: RespostaProvedor, visto: number, lendo: boolean, arquivos: boolean, cego: boolean): void {
    const sala = obterSala(this.ctx, salaId);
    const max = this.ctx.config.limites.bytesConteudo;
    const base = { autor, modelo: r.modelo?.slice(0, 80) ?? null };
    if (Buffer.byteLength(r.texto, 'utf8') > max) {
      gravarFala(this.ctx, sala, { ...base, tipo: 'fala', conteudo: recortarBytes(r.texto, max), incompleta: true });
      this.sair(salaId, 'pausada', 'fala_cortada');
      return;
    }
    // Confere o texto inteiro antes de separar: solução ou pergunta barrada não pode virar um texto pela metade.
    if (padraoDeSegredo(r.texto)) {
      gravarFala(this.ctx, sala, { ...base, tipo: 'fala', conteudo: r.texto });
      return;
    }
    const f = lerFala(r.texto);
    const avisar = (conteudo: string) => gravarFala(this.ctx, sala, { autor: 'sistema', tipo: 'aviso', conteudo });
    this.ctx.banco.transacao(() => {
      if (f.arquivos) {
        if (arquivos) {
          gravarFala(this.ctx, sala, { ...base, tipo: 'aviso', conteudo: f.texto || '(sem comentário)', proposta: f.arquivos, riscos: [MARCA_ARQUIVOS] });
        } else {
          gravarFala(this.ctx, sala, { ...base, tipo: 'fala', conteudo: `${f.texto}\n\n${f.arquivos}`.trim() });
          avisar('Os arquivos não estão liberados para quem pediu: nada foi aberto.');
        }
        return;
      }
      if (f.pergunta) {
        if (lendo) {
          gravarFala(this.ctx, sala, { ...base, tipo: 'aviso', conteudo: f.texto || '(sem comentário)', proposta: f.pergunta });
        } else {
          gravarFala(this.ctx, sala, { ...base, tipo: 'fala', conteudo: `${f.texto}\n\n${f.pergunta}`.trim() });
          avisar('A leitura do projeto está desligada: ninguém pode responder a essa pergunta com os arquivos.');
        }
        return;
      }
      const falas = falasDaSala(this.ctx, salaId);
      // Pergunta ao dono (F-42): a sala para e espera. O aviso é o que a tela põe em destaque.
      if (f.perguntaDono) {
        gravarFala(this.ctx, sala, { ...base, tipo: 'fala', conteudo: f.texto || '(tem uma pergunta para você)' });
        avisar(`PERGUNTA PARA VOCÊ, do ${autor === 'openai' ? 'ChatGPT' : 'Claude'}:\n${f.perguntaDono}`);
        this.sair(salaId, 'pausada', 'pergunta_ao_dono');
        return;
      }
      // Freio da reescrita (F-42): sem confirmar quando já não cabe versão nova, a decisão volta para o dono.
      const freio = freioDaSolucao(falas, autor);
      if (freio && !f.confirma) {
        gravarFala(this.ctx, sala, { ...base, tipo: 'fala', conteudo: [f.texto, f.solucao].filter(Boolean).join('\n\n') || r.texto.trim() });
        avisar('Sem acordo depois da versão nova: a sala parou para o dono decidir. O que separa os dois está na fala acima.');
        this.sair(salaId, 'pausada', 'sem_acordo');
        return;
      }
      if (f.solucao) {
        const solucao = limpar(f.solucao, Infinity);
        const cabe = Buffer.byteLength(solucao, 'utf8') <= tamanhoMaximoDaSolucao(sala, max);
        gravarFala(this.ctx, sala, { ...base, tipo: 'fala', conteudo: cabe ? f.texto || '(escreveu a solução final)' : `${f.texto}\n\n${f.solucao}`.trim() });
        if (cabe) gravarFala(this.ctx, sala, { ...base, tipo: 'sintese', conteudo: solucao });
        else avisar('Essa solução final não valeu: passou do tamanho que cabe numa tarefa. Escreva uma versão mais curta.');
        return;
      }
      const solucao = solucaoDaSala(falas);
      const donoFalou = falas.some((x) => x.tipo === 'intervencao' && x.ordem > visto);
      // Às cegas ele não viu solução nenhuma: confirmar seria um acordo que não houve.
      const vale = f.confirma && !cego && !!solucao && solucao.autor !== autor && !donoFalou;
      gravarFala(this.ctx, sala, { ...base, tipo: 'fala', conteudo: f.texto || (f.confirma ? '(confirmou a solução final)' : r.texto.trim()), posicao: vale ? 'concorda' : null });
      if (vale) this.sair(salaId, 'aguardando_decisao', 'solucao_confirmada');
      else if (f.confirma) {
        avisar(cego && solucao && solucao.autor !== autor ? 'Essa confirmação não valeu: quem confirmou ainda não tinha visto a solução do outro.'
          : donoFalou ?'Essa confirmação não valeu: o dono escreveu enquanto ela era preparada. Leiam o que ele disse.'
          : 'Essa confirmação não valeu: não há solução final escrita pelo outro participante.');
      } else if (this.repetiu(falas, autor, f.texto)) this.sair(salaId, 'pausada', 'sem_progresso');
    });
  }

  /** O modelo disse quase o mesmo que na vez anterior dele: a conversa parou de andar. */
  private repetiu(falas: Fala[], autor: VozDeModelo, texto: string): boolean {
    const antes = falas.filter((f) => f.tipo === 'fala' && f.autor === autor && !f.incompleta).at(-1);
    return !!antes && texto.split(/\s+/).length >= 8 && similaridade(antes.conteudo, texto) >= 0.85;
  }

  private async umaFala(salaId: string): Promise<void> {
    const sala = obterSala(this.ctx, salaId);
    const { autor, provedor, sistema, entrada, projeto, semModelo, concluir } = this.aVez(sala);
    const vazia: Parcial = semModelo ? { autor, texto: '', arquivos: true } : projeto ? { autor, texto: '', pesquisa: true } : { autor, texto: '' };
    if (padraoDeSegredo(entrada)) {
      evento(this.ctx, { atorTipo: 'hub', projetoId: sala.projeto_id, acao: 'sala_segredo_barrado', resultado: 'recusado', seguranca: true,
        detalhe: { sala: salaId, onde: 'contexto_antes_de_enviar' } });
      this.sair(salaId, 'pausada', 'segredo_no_contexto');
      return;
    }
    let ultimoErro: ErroProvedor | null = null;
    for (let tentativa = 0; tentativa <= this.repeticoes; tentativa++) {
      const atual = obterSala(this.ctx, salaId);
      if (atual.estado !== 'discutindo') return;
      // Abrir arquivo não gasta cota; quem pediu gastou, e é esse pedido que o aviso de gasto conta.
      if (!semModelo && atual.chamadas >= atual.max_chamadas) {
        this.sair(salaId, 'pausada', 'aviso_de_gasto');
        return;
      }
      if (tentativa > 0) await this.espera(ESPERAS_MS[Math.min(tentativa - 1, ESPERAS_MS.length - 1)]!);
      if (this.desligando || !this.discutindo(salaId)) return;
      if (!semModelo) contarChamada(this.ctx, salaId);
      const controle: Controle = { ac: new AbortController(), motivo: null };
      this.controles.set(salaId, controle);
      const relogio = setTimeout(() => { controle.motivo = 'tempo'; controle.ac.abort(); }, this.tempoLimiteMs);
      relogio.unref();
      this.parciais.set(salaId, vazia);
      try {
        const r = await provedor.falar({
          autor, sistema, entrada, sinal: controle.ac.signal, projeto,
          aoReceberTexto: (acumulado) => { this.parciais.set(salaId, { ...vazia, texto: acumulado }); },
        });
        if (r.cortada) {
          // Fala pela metade não vale como a vez de ninguém, e pedir de novo sozinho gastaria a cota outra vez: o dono decide.
          this.guardarParcial(salaId, autor, r.texto);
          this.sair(salaId, 'pausada', 'fala_cortada');
          return;
        }
        if (!r.texto.trim()) throw new ErroProvedor('interrompido', 'resposta_vazia');
        concluir(r);
        return;
      } catch (e) {
        const parcial = this.parciais.get(salaId)?.texto ?? '';
        if (controle.ac.signal.aborted && controle.motivo === 'dono') {
          this.guardarParcial(salaId, autor, parcial);
          return;
        }
        // Estourou o tempo ou a fala já tinha começado: o pedido foi aceito e pode ter gasto cota. Não repete.
        const erro = controle.motivo === 'tempo' ? new ErroProvedor('interrompido', 'tempo_esgotado')
          : !(e instanceof ErroProvedor) ? null
            : parcial.trim() && REPETIVEIS.includes(e.tipo) ? new ErroProvedor('interrompido', e.message, e.codigo) : e;
        if (!erro) {
          // Defeito nosso ou do adaptador: não esconde, não repete às cegas. Pausa e deixa rastro (só o tipo do erro).
          this.guardarParcial(salaId, autor, parcial);
          evento(this.ctx, { atorTipo: 'hub', projetoId: sala.projeto_id, acao: 'sala_falha_interna', resultado: 'erro',
            detalhe: { sala: salaId, autor, erro: e instanceof Error ? e.constructor.name : 'desconhecido' } });
          this.sair(salaId, 'pausada', 'erro_interno');
          return;
        }
        ultimoErro = erro;
        if (erro.tipo === 'interrompido') this.guardarParcial(salaId, autor, parcial);
        if (!REPETIVEIS.includes(erro.tipo)) break;
      } finally {
        clearTimeout(relogio);
        this.controles.delete(salaId);
        this.parciais.delete(salaId);
      }
    }
    // Esgotou as tentativas (ou o erro não vale repetir).
    const erro = ultimoErro ?? new ErroProvedor('servidor');
    evento(this.ctx, { atorTipo: 'hub', projetoId: sala.projeto_id, acao: 'sala_falha_provedor', resultado: 'erro', seguranca: erro.tipo === 'acesso_indevido',
      detalhe: { sala: salaId, autor, tipo_erro: erro.tipo, codigo_provedor: erro.codigo } });
    if (erro.tipo === 'interrompido') this.sair(salaId, 'pausada', 'erro_provedor_interrompido');
    else if ((FALHAS_DA_ASSINATURA as readonly string[]).includes(erro.tipo)) this.sair(salaId, 'pausada', erro.tipo);
    else if (REPETIVEIS.includes(erro.tipo)) this.sair(salaId, 'pausada', 'erro_provedor');
    else this.sair(salaId, 'falhou', `erro_provedor_${erro.tipo}`);
  }

  private guardarParcial(salaId: string, autor: VozDeModelo, texto: string): void {
    const limpo = texto.trim();
    if (!limpo) return;
    const max = this.ctx.config.limites.bytesConteudo;
    gravarFala(this.ctx, obterSala(this.ctx, salaId), { autor, tipo: 'fala', conteudo: recortarBytes(limpo, max), incompleta: true });
  }
}

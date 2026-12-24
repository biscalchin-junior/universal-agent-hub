// Conexão de pastas pelo painel (F-24). O hub não abre as pastas do usuário: guarda na memória o pedido assinado pelo dono,
// o vigia (na conta do usuário) cria os arquivos e só então o projeto nasce e os acessos são liberados.
import { obterAgente, recusarAgenteInterno, TIPO_VIGIA_DA_SALA } from './agentes.ts';
import { evento, motivoSomenteLeitura, type Contexto } from './contexto.ts';
import { ErroUAH, MSG } from './erros.ts';
import { RE_SLUG } from './filtro.ts';
import { MAX_PASTAS } from './pastas.ts';
import { criarProjeto, definirAcesso, obterProjeto, type Capacidades } from './projetos.ts';
import { isoDe, novoId } from '../util.ts';

/** O vigia pergunta a cada 3 segundos; sem notícia por este tempo, está desligado (ou é de uma versão antiga). */
export const SILENCIO_DO_VIGIA_MS = 15_000;
/** Pedido sem resposta por este tempo falha, e a resposta atrasada não libera nada. */
export const PRAZO_DA_CONEXAO_MS = 60_000;
const LISTA_VELHA_MS = 10_000;
/** Sem o painel olhando, a lista ainda é renovada: é dela que saem os nomes que o ChatGPT vê. */
const LISTA_VELHA_SEM_PAINEL_MS = 60_000;
const MAX_ACESSOS = 10;

export const FALHAS_DA_CONEXAO = [
  'pasta_ausente', 'pasta_de_outro_projeto', 'projeto_em_outra_pasta', 'manifesto_com_defeito', 'mcp_com_defeito', 'uah_diferente',
  'falha_ao_gravar', 'pasta_proibida',
] as const;
export type FalhaDaConexao = (typeof FALHAS_DA_CONEXAO)[number];
/** principal = a pasta dos projetos; uma = um projeto específico; localizar = uma conectada que mudou de lugar. */
export const MODOS_DE_ESCOLHA = ['principal', 'uma', 'localizar'] as const;
export type ModoDeEscolha = (typeof MODOS_DE_ESCOLHA)[number];
export const FALHAS_DA_ESCOLHA = [
  'pasta_ausente', 'pasta_de_rede', 'raiz_do_disco', 'pasta_do_usuario', 'nome_repetido', 'nao_e_esta_pasta', 'janela_ja_aberta',
  'janela_nao_abriu',
] as const;
export type FalhaDaEscolha = (typeof FALHAS_DA_ESCOLHA)[number];
export interface ResultadoDaEscolha {
  situacao: 'feita' | 'cancelada' | 'falhou';
  motivo?: FalhaDaEscolha;
  /** Nome da pasta a conectar em seguida. */
  pasta?: string;
  /** A escolhida como pasta de todos tem cara de projeto: a tela oferece conectar só ela. */
  parece_projeto?: boolean;
}
/** Quanto o dono pode ficar na janela do Windows, com folga sobre o prazo que o vigia dá a ela. */
export const PRAZO_DA_ESCOLHA_MS = 660_000;
export const AVISOS_DA_CONEXAO = ['copia_do_mcp', 'mcp_no_git', 'manifesto_no_git', 'sem_git'] as const;
export type AvisoDaConexao = (typeof AVISOS_DA_CONEXAO)[number];

export interface PastaVista {
  nome: string;
  ramo: string | null;
  projeto: string | null;
  /** Fora da pasta principal. */
  fora?: boolean;
  /** Conectada que foi movida ou apagada. */
  sumida?: boolean;
  /** A principal tem outra pasta com este mesmo nome, que ficou de fora. */
  homonima?: boolean;
  /** Aponta para o projeto de outra pasta. */
  copia?: boolean;
}
export interface ListaDePastas {
  pastas: PastaVista[];
  cortado: boolean;
  sem_principal?: boolean;
  principal_sumida?: boolean;
}
interface Escolha {
  id: string;
  modo: ModoDeEscolha;
  alvo: string | null;
  comQuem: string | null;
  pedidaEm: number;
  situacao: 'andando' | 'feita' | 'cancelada' | 'falhou';
  motivo: FalhaDaEscolha | 'vigia_desligado' | null;
  pasta: string | null;
  pareceProjeto: boolean;
}
export type AcessoPedido = { agente: string } & Capacidades;
export interface DadosDaConexao {
  pasta: string;
  projeto: string;
  nome: string;
  acessos: AcessoPedido[];
}
export type ResultadoDaConexao = { ok: true; avisos: AvisoDaConexao[] } | { ok: false; motivo: FalhaDaConexao };

interface Conexao {
  id: string;
  dados: DadosDaConexao;
  comQuem: string | null;
  pedidaEm: number;
  situacao: 'andando' | 'conectada' | 'falhou';
  motivo: FalhaDaConexao | 'vigia_desligado' | 'recusada_pelo_hub' | null;
  avisos: AvisoDaConexao[];
}

const invalido = (o: string) => new ErroUAH('entrada', `Conexão de pasta: ${o} inválido.`);

function textoSimples(v: unknown, max: number, campo: string): string {
  if (typeof v !== 'string' || !v || v.length > max || /[\u0000-\u001F\u007F]/.test(v)) throw invalido(campo);
  return v;
}

export class ConexoesDePastas {
  private readonly ctx: Contexto;
  private vistoEm: number | null = null;
  private querListaDesde: number | null = null;
  private pastas: PastaVista[] | null = null;
  private cortado = false;
  private listaEm = 0;
  private semPrincipal = false;
  private principalSumida = false;
  private atual: Conexao | null = null;
  private escolha: Escolha | null = null;

  constructor(ctx: Contexto) {
    this.ctx = ctx;
  }

  /** Relógio que voltou conta como prazo vencido. */
  private dentro(desde: number | null, prazo: number): boolean {
    const agora = this.ctx.agora();
    return desde !== null && agora >= desde && agora - desde < prazo;
  }

  get vigiaLigado(): boolean {
    return this.dentro(this.vistoEm, SILENCIO_DO_VIGIA_MS);
  }

  private vencer(): void {
    const c = this.atual;
    if (c?.situacao === 'andando' && !this.dentro(c.pedidaEm, PRAZO_DA_CONEXAO_MS)) this.falhar(c, 'vigia_desligado');
    const e = this.escolha;
    if (e?.situacao === 'andando' && (!this.vigiaLigado || !this.dentro(e.pedidaEm, PRAZO_DA_ESCOLHA_MS))) {
      this.encerrarEscolha(e, 'falhou', 'vigia_desligado');
    }
  }

  private encerrarEscolha(e: Escolha, situacao: Escolha['situacao'], motivo: Escolha['motivo']): void {
    e.situacao = situacao;
    e.motivo = motivo;
    // Sem nome de pasta no histórico: só o que foi pedido e como terminou.
    evento(this.ctx, { atorTipo: 'hub', acao: 'pasta_escolha', resultado: situacao === 'falhou' ? 'erro' : 'ok', seguranca: true,
      detalhe: { escolha: e.id, modo: e.modo, situacao, motivo } });
  }

  private falhar(c: Conexao, motivo: NonNullable<Conexao['motivo']>): void {
    c.situacao = 'falhou';
    c.motivo = motivo;
    evento(this.ctx, { atorTipo: 'hub', acao: 'pasta_nao_conectada', resultado: 'erro', seguranca: true, detalhe: { conexao: c.id, motivo } });
  }

  // ---------- painel ----------

  /** O que o dono vê. Pedir isto também faz o vigia trazer a lista de novo. */
  retrato(): Record<string, unknown> {
    this.vencer();
    this.querListaDesde = this.ctx.agora();
    const c = this.atual;
    const e = this.escolha;
    const pastas = this.pastas?.map((p) => ({ ...p, situacao: p.sumida ? 'nao_encontrada' : p.copia ? 'repetida' : this.situacao(p.projeto) }));
    return {
      vigia_ligado: this.vigiaLigado, pastas: pastas ?? null, cortado: this.cortado, lista_em: pastas ? isoDe(this.listaEm) : null,
      sem_principal: this.semPrincipal, principal_sumida: this.principalSumida,
      conexao: c && { id: c.id, pasta: c.dados.pasta, projeto: c.dados.projeto, situacao: c.situacao, motivo: c.motivo, avisos: c.avisos },
      escolha: e && { id: e.id, modo: e.modo, situacao: e.situacao, motivo: e.motivo, pasta: e.pasta, parece_projeto: e.pareceProjeto },
    };
  }

  /**
   * Nomes da pasta principal, para a ferramenta uah_listar_pastas. null = o vigia está desligado ou ainda não mandou a
   * lista. "semPrincipal" = o dono ainda não escolheu a pasta.
   */
  nomesDaPrincipal(): { pastas: { nome: string; projeto: string | null }[]; cortado: boolean; semPrincipal: boolean; principalSumida: boolean } | null {
    if (!this.vigiaLigado || !this.pastas) return null;
    const pastas = this.pastas.filter((p) => !p.sumida && (!p.fora || p.homonima))
      .map((p) => ({ nome: p.nome, projeto: p.fora ? null : p.projeto }));
    return { pastas, cortado: this.cortado, semPrincipal: this.semPrincipal, principalSumida: this.principalSumida };
  }

  /** Calcula o que o dono vai assinar antes de o vigia abrir a janela. Nunca leva caminho. */
  conferirEscolha(e: Record<string, unknown>): { modo: ModoDeEscolha; pasta: string | null } {
    this.vencer();
    if (!this.vigiaLigado) throw new ErroUAH('vigia_desligado', 'O vigia não está ligado, ou é de uma versão antiga: feche a janela dele, abra o vigiar-uah.cmd e tente de novo.', 409);
    if (this.escolha?.situacao === 'andando') throw new ErroUAH('escolha_andando', 'Já há uma janela de pasta aberta. Termine nela primeiro.', 409);
    const modo = e.modo as ModoDeEscolha;
    if (!MODOS_DE_ESCOLHA.includes(modo)) throw invalido('modo');
    if (modo !== 'localizar') return { modo, pasta: null };
    const pasta = textoSimples(e.pasta, 255, 'nome da pasta');
    if (!this.pastas?.some((p) => p.nome === pasta && p.sumida)) {
      throw new ErroUAH('nao_encontrado', 'Esta pasta não está como não encontrada. Atualize a tela.', 404);
    }
    return { modo, pasta };
  }

  /** Só com a assinatura do dono já conferida. */
  pedirEscolha(dados: { modo: ModoDeEscolha; pasta: string | null }): string {
    const d = this.conferirEscolha({ ...dados });
    this.escolha = { id: novoId('e', 18), modo: d.modo, alvo: d.pasta, comQuem: null, pedidaEm: this.ctx.agora(), situacao: 'andando',
      motivo: null, pasta: null, pareceProjeto: false };
    return this.escolha.id;
  }

  /** `incompleta`: a pasta tem o arquivo, mas o projeto não existe ou nenhuma IA tem acesso. Conectar de novo resolve. */
  private situacao(projeto: string | null): 'livre' | 'conectada' | 'incompleta' | 'projeto_arquivado' {
    if (!projeto) return 'livre';
    const p = obterProjeto(this.ctx, projeto);
    if (p?.arquivado_em) return 'projeto_arquivado';
    return p && this.ctx.banco.um('SELECT 1 FROM acessos WHERE projeto_id = ? AND ativo = 1', projeto) ? 'conectada' : 'incompleta';
  }

  /** Calcula o que o dono vai assinar. Só pasta que o vigia acabou de listar. */
  conferir(e: Record<string, unknown>): DadosDaConexao {
    this.vencer();
    if (!this.vigiaLigado) throw new ErroUAH('vigia_desligado', 'O vigia não está ligado, ou é de uma versão antiga: feche a janela dele, abra o vigiar-uah.cmd e tente de novo.', 409);
    if (this.atual?.situacao === 'andando') throw new ErroUAH('conexao_andando', 'Já há uma pasta sendo conectada. Espere terminar.', 409);
    const pasta = textoSimples(e.pasta, 255, 'nome da pasta');
    const projeto = textoSimples(e.projeto, 48, 'identificador do projeto');
    if (!RE_SLUG.test(projeto)) throw invalido('identificador do projeto');
    const nome = textoSimples(e.nome, 120, 'nome do projeto').trim();
    if (!nome) throw invalido('nome do projeto');
    const vista = this.pastas?.find((p) => p.nome === pasta);
    if (!vista) throw new ErroUAH('nao_encontrado', 'Esta pasta não está na lista. Atualize a tela e escolha de novo.', 404);
    if (vista.projeto && vista.projeto !== projeto) throw new ErroUAH('pasta_ligada', `Esta pasta já está ligada ao projeto "${vista.projeto}".`, 409);
    if (vista.sumida) throw new ErroUAH('pasta_sumida', 'Esta pasta não foi encontrada. Localize onde ela está antes de conectar.', 409);
    if (this.pastas!.some((p) => p.nome !== pasta && !p.sumida && p.projeto === projeto)) {
      throw new ErroUAH('projeto_ligado', 'Este projeto já está ligado a outra pasta. Use um identificador diferente.', 409);
    }
    if (obterProjeto(this.ctx, projeto)?.arquivado_em) throw new ErroUAH('projeto_arquivado', 'Este projeto está arquivado. Use outro identificador.', 409);
    return { pasta, projeto, nome, acessos: this.conferirAcessos(e.acessos) };
  }

  private conferirAcessos(v: unknown): AcessoPedido[] {
    if (!Array.isArray(v) || !v.length || v.length > MAX_ACESSOS) throw new ErroUAH('entrada', 'Escolha pelo menos uma IA para o projeto.');
    const vistos = new Set<string>();
    return v.map((a: any) => {
      const agente = typeof a?.agente === 'string' ? a.agente : '';
      if (!RE_SLUG.test(agente) || vistos.has(agente)) throw invalido('agente');
      vistos.add(agente);
      const ag = obterAgente(this.ctx, agente);
      if (!ag || ag.arquivado_em) throw new ErroUAH('nao_encontrado', `Agente "${agente}" não encontrado.`, 404);
      recusarAgenteInterno(ag);
      if (ag.tipo_cliente === TIPO_VIGIA_DA_SALA) throw invalido('agente');
      const caps = {
        ler: a.ler === true, enviar_mensagem: a.enviar_mensagem === true, pedir_tarefa: a.pedir_tarefa === true, executar_tarefa: a.executar_tarefa === true,
      };
      if (!Object.values(caps).some(Boolean)) throw new ErroUAH('entrada', `Marque pelo menos uma permissão para "${agente}".`);
      return { agente, ...caps };
    });
  }

  /** Só com a assinatura do dono já conferida. A tela pode ter mudado desde o preparo: confere de novo. */
  pedir(dados: DadosDaConexao): string {
    const d = this.conferir({ ...dados });
    this.atual = { id: novoId('c', 18), dados: d, comQuem: null, pedidaEm: this.ctx.agora(), situacao: 'andando', motivo: null, avisos: [] };
    return this.atual.id;
  }

  // ---------- vigia ----------

  /** "Tem algo para mim?" O pedido vai uma vez para um vigia; se ele cair no meio, o prazo vence e o dono repete. */
  buscar(vigia: string): {
    listar: boolean;
    conectar: { id: string; pasta: string; projeto: string } | null;
    escolher: { id: string; modo: ModoDeEscolha; pasta: string | null } | null;
  } {
    this.vistoEm = this.ctx.agora();
    this.vencer();
    const prazo = this.dentro(this.querListaDesde, SILENCIO_DO_VIGIA_MS) ? LISTA_VELHA_MS : LISTA_VELHA_SEM_PAINEL_MS;
    const listar = !this.pastas || !this.dentro(this.listaEm, prazo);
    const parado = motivoSomenteLeitura(this.ctx);
    let conectar = null;
    const c = this.atual;
    if (c?.situacao === 'andando' && !c.comQuem && !parado) {
      c.comQuem = vigia;
      conectar = { id: c.id, pasta: c.dados.pasta, projeto: c.dados.projeto };
    }
    let escolher = null;
    const e = this.escolha;
    if (e?.situacao === 'andando' && !e.comQuem && !parado) {
      e.comQuem = vigia;
      escolher = { id: e.id, modo: e.modo, pasta: e.alvo };
    }
    return { listar, conectar, escolher };
  }

  /** Como terminou a janela. Só de quem recebeu o pedido. */
  escolhida(vigia: string, id: string, r: Record<string, unknown>): void {
    this.vencer();
    const e = this.escolha;
    if (!e || e.id !== id || e.comQuem !== vigia || e.situacao !== 'andando') throw new ErroUAH('escolha_nao_esperada', 'Esta escolha não é mais esperada.', 409);
    if (r.situacao === 'cancelada') return this.encerrarEscolha(e, 'cancelada', null);
    if (r.situacao === 'falhou') {
      if (!(FALHAS_DA_ESCOLHA as readonly unknown[]).includes(r.motivo)) throw invalido('motivo');
      return this.encerrarEscolha(e, 'falhou', r.motivo as FalhaDaEscolha);
    }
    if (r.situacao !== 'feita') throw invalido('situação');
    if (r.pasta !== undefined) {
      const pasta = textoSimples(r.pasta, 255, 'nome da pasta');
      if (/[\\/]/.test(pasta)) throw invalido('nome da pasta');
      e.pasta = pasta;
    }
    e.pareceProjeto = r.parece_projeto === true;
    this.encerrarEscolha(e, 'feita', null);
  }

  /** Copia só os campos conhecidos. */
  entregarLista(v: unknown, cortado: unknown, marcas: { sem_principal?: unknown; principal_sumida?: unknown } = {}): void {
    if (!Array.isArray(v) || v.length > MAX_PASTAS) throw invalido('lista de pastas');
    this.pastas = v.map((p: any): PastaVista => {
      const nome = textoSimples(p?.nome, 255, 'nome da pasta');
      if (/[\\/]/.test(nome)) throw invalido('nome da pasta');
      const projeto = p.projeto ?? null;
      if (projeto !== null && (typeof projeto !== 'string' || !RE_SLUG.test(projeto))) throw invalido('projeto da pasta');
      const vista: PastaVista = { nome, ramo: p.ramo === null || p.ramo === undefined ? null : textoSimples(p.ramo, 200, 'ramo'), projeto };
      for (const marca of ['fora', 'sumida', 'homonima', 'copia'] as const) if (p[marca] === true) vista[marca] = true;
      return vista;
    });
    this.cortado = cortado === true;
    this.semPrincipal = marcas.sem_principal === true;
    this.principalSumida = marcas.principal_sumida === true;
    this.listaEm = this.ctx.agora();
  }

  /** O vigia diz como foi. Ele só responde ao pedido que o dono assinou: projeto e acessos saem daqui, nunca dele. */
  resultado(vigia: string, id: string, r: Record<string, unknown>): void {
    this.vencer();
    const c = this.atual;
    if (!c || c.id !== id || c.comQuem !== vigia || c.situacao !== 'andando') throw new ErroUAH('conexao_nao_esperada', 'Esta conexão não é mais esperada.', 409);
    if (motivoSomenteLeitura(this.ctx)) throw new ErroUAH('somente_leitura', MSG.somenteLeitura, 423);
    if (r.ok !== true) {
      if (!(FALHAS_DA_CONEXAO as readonly unknown[]).includes(r.motivo)) throw invalido('motivo');
      return this.falhar(c, r.motivo as FalhaDaConexao);
    }
    if (!Array.isArray(r.avisos) || r.avisos.some((a) => !(AVISOS_DA_CONEXAO as readonly unknown[]).includes(a))) throw invalido('aviso');
    const avisos = [...new Set(r.avisos as AvisoDaConexao[])];
    const d = c.dados;
    try {
      this.ctx.banco.transacao(() => {
        if (!obterProjeto(this.ctx, d.projeto)) criarProjeto(this.ctx, { id: d.projeto, nome: d.nome });
        for (const { agente, ...caps } of d.acessos) definirAcesso(this.ctx, agente, d.projeto, caps, true);
        evento(this.ctx, { atorTipo: 'hub', projetoId: d.projeto, acao: 'pasta_conectada', resultado: 'ok', seguranca: true, detalhe: { conexao: id, avisos } });
      });
    } catch (e) {
      // Agente ou projeto arquivado entre a assinatura e agora: nada foi gravado.
      if (!(e instanceof ErroUAH)) throw e;
      return this.falhar(c, 'recusada_pelo_hub');
    }
    c.situacao = 'conectada';
    c.avisos = avisos;
    const vista = this.pastas?.find((p) => p.nome === d.pasta);
    if (vista) vista.projeto = d.projeto;
  }
}

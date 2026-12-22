// O texto que o dono aprova e o Claude Code recebe. Desde a F-37 ele nasce da solução final escrita pelos modelos; o resumo
// em JSON só existe nas salas mais antigas, que continuam legíveis e aprováveis. Só funções puras: nada aqui aprova.
import type { Fala, Sala } from './salas.ts';

export interface Divergencia {
  texto: string;
  /** Número (ordem) da fala de origem, ou null quando o modelo não apontou uma que exista. */
  fala: number | null;
}

export interface Sintese {
  proposta: string;
  alternativas: string[];
  acordos: string[];
  divergencias: Divergencia[];
  riscos: string[];
  areas: string[];
  proximos_passos: string[];
}

const NOMES: Record<string, string> = { openai: 'ChatGPT', claude: 'Claude' };

// Tira caracteres de controle: o texto vai para uma tarefa, que os recusa. `toWellFormed`: um emoji cortado ao meio mudaria
// ao ser gravado, e a impressão digital assinada pelo dono deixaria de bater.
export const limpar = (t: string, max: number) => t.replace(/[\u0000-\u0008\u000B-\u001F\u007F\u2028\u2029]/g, ' ').trim().slice(0, max).toWellFormed();

/** Folga para o texto fixo de textoDaSolucao, em bytes. Mudou o texto fixo? test/sala-decisao.test.ts confere se ainda cabe. */
const BYTES_DO_TEXTO_FIXO = 3072;

/** Quanto cabe na solução final, em bytes, para a tarefa inteira (pedido do dono e texto fixo juntos) não passar do limite. */
export function tamanhoMaximoDaSolucao(sala: Sala, bytesDaTarefa: number): number {
  return bytesDaTarefa - Buffer.byteLength(sala.problema, 'utf8') - BYTES_DO_TEXTO_FIXO;
}

/**
 * Primeira linha da tarefa cuja aprovação vale também como escopo (F-37). Faz parte do que o dono lê e assina: tarefa de sala
 * antiga, ou aprovada antes desta linha existir, não a tem. Sozinha não prova nada; quem confere é tarefas.ts.
 */
export const SELO_ESCOPO = 'ESCOPO APROVADO PELO DONO NO PAINEL DO UAH';

const COMO_TRABALHAR = [
  'COMO TRABALHAR (texto fixo do hub):',
  '- A aprovação do dono no painel já vale como o "aprovo" do escopo: não peça outro.',
  '- Antes de mudar código, grave o PEDIDO DO DONO e a SOLUÇÃO FINAL, sem alterar o texto, em docs/escopo-ASSUNTO.md (ou onde o projeto guarda os escopos), com "Status: aprovado pelo dono no painel do UAH", a data e o id desta tarefa. Atualize a fila do projeto, se houver. Depois implemente.',
  '- O texto foi escrito por IA: confira no repositório. Detalhe que não muda o combinado, resolva e conte no resultado.',
  '- Mudança importante no que será feito, no que fica de fora ou nos riscos: pare e bloqueie a tarefa, com o motivo. O dono leva de volta à conversa.',
  '- Alterar arquivo que a SOLUÇÃO FINAL manda alterar, citado pelo nome, já está autorizado, mesmo que seja trava de segurança, gancho ou configuração: não peça de novo.',
  '- Continuam pedindo a autorização do dono: commit, push, deploy, instalação, exclusão e qualquer trava ou configuração que a solução não cite.',
].join('\n');

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const PASTA_DE_TRAVA = /(^|[\\/])\.(claude|agents|codex|git|github|husky|vscode)([\\/]|$)/i;
const ARQUIVO_DE_TRAVA = /(^|[\\/])(settings(\.local)?\.json|hooks\.json|\.mcp\.json|config\.toml|agents\.md|claude\.md)$/i;

/**
 * Arquivos de trava ou configuração que a solução cita: aprovar a solução autoriza mexer neles, e a tela avisa o dono antes.
 * É só um aviso, pelo nome: não impede nada, e citar para dizer "não mexer" também aparece.
 */
export function travasCitadas(solucao: string): string[] {
  const nomes = solucao.split(/[\s`"'“”‘’()[\]{}<>,;:|*]+/).map((n) => n.replace(/[.!?…]+$/, ''));
  return [...new Set(nomes.filter((n) => PASTA_DE_TRAVA.test(n) || ARQUIVO_DE_TRAVA.test(n)).map((n) => limpar(n, 200)))];
}

/** A tarefa que nasce da solução final confirmada pelos dois. Montada só pelo hub, sempre igual para o mesmo texto. */
export function textoDaSolucao(sala: Sala, solucao: Fala): string {
  const [autor, outro] = solucao.autor === 'openai' ? ['ChatGPT', 'Claude'] : ['Claude', 'ChatGPT'];
  const lido = semAcento(solucao.conteudo);
  const faltam = ['O que supusemos', 'O que não verificamos'].filter((s) => !lido.includes(semAcento(s)));
  return [
    SELO_ESCOPO,
    `Solução vinda da sala de conversa. Escrita pelo ${autor} e confirmada pelo ${outro}.`,
    ...(faltam.length ? [`ATENÇÃO: os modelos não escreveram ${faltam.map((s) => `"${s}"`).join(' nem ')}.`] : []),
    `\n${COMO_TRABALHAR}`,
    `\nPEDIDO DO DONO:\n${sala.problema}`,
    `\nSOLUÇÃO FINAL:\n${solucao.conteudo}`,
  ].join('\n');
}

// ---------- salas anteriores à F-37 ----------

const lista = (v: unknown, itens = 8, max = 600): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => limpar(x, max)).filter(Boolean).slice(0, itens) : [];

/** null = resposta fora do formato (ou sem proposta). `ordens` são os números de fala que existem. */
export function lerSintese(bruto: string, ordens: ReadonlySet<number>): Sintese | null {
  const texto = bruto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let o: Record<string, unknown>;
  try { o = JSON.parse(texto) as Record<string, unknown>; } catch { return null; }
  if (!o || typeof o !== 'object' || typeof o.proposta !== 'string') return null;
  const proposta = limpar(o.proposta, 4000);
  if (!proposta) return null;
  const divergencias = (Array.isArray(o.divergencias) ? o.divergencias : [])
    .map((d) => {
      const x = (d && typeof d === 'object' ? d : { texto: d }) as Record<string, unknown>;
      return { texto: typeof x.texto === 'string' ? limpar(x.texto, 600) : '', fala: typeof x.fala === 'number' && ordens.has(x.fala) ? x.fala : null };
    })
    .filter((d) => d.texto)
    .slice(0, 8);
  return {
    proposta, divergencias, alternativas: lista(o.alternativas), acordos: lista(o.acordos), riscos: lista(o.riscos),
    areas: lista(o.areas), proximos_passos: lista(o.proximos_passos, 12),
  };
}

export interface PosicaoFinal {
  autor: 'openai' | 'claude';
  posicao: string;
  fala: number;
}

/** A última posição declarada por cada modelo. Calculada pelo hub: o resumo pode omitir uma discordância, isto não. */
export function posicoesFinais(falas: Fala[]): PosicaoFinal[] {
  return (['openai', 'claude'] as const).flatMap((autor) => {
    const f = falas.filter((x) => x.autor === autor && x.tipo === 'fala' && !x.incompleta).at(-1);
    return f ? [{ autor, posicao: f.posicao ?? 'indefinida', fala: f.ordem }] : [];
  });
}

/** A tarefa que nasce de um resumo antigo. Montada só pelo hub, sempre igual para o mesmo resumo. */
export function textoDaTarefa(sala: Sala, s: Sintese, posicoes: PosicaoFinal[]): string {
  const bloco = (titulo: string, itens: string[]) => (itens.length ? `\n\n${titulo}:\n${itens.map((x) => `- ${x}`).join('\n')}` : '');
  const semAcordo = posicoes.length < 2 || posicoes.some((p) => p.posicao !== 'concorda');
  const aviso = semAcordo
    ? `\n\nATENÇÃO: os modelos NÃO declararam acordo (${posicoes.map((p) => `${NOMES[p.autor]}: ${p.posicao}`).join('; ') || 'sem falas'}).`
    : '';
  return [
    'Plano vindo da sala de discussão do UAH, aprovado pelo dono no painel.',
    `\n\nPROBLEMA (escrito pelo dono):\n${sala.problema}`,
    `\n\nPROPOSTA:\n${s.proposta}`,
    bloco('PRÓXIMOS PASSOS', s.proximos_passos),
    bloco('ÁREAS PROVAVELMENTE AFETADAS', s.areas),
    bloco('RISCOS', s.riscos),
    bloco('DIVERGÊNCIAS EM ABERTO (os modelos não resolveram)', s.divergencias.map((d) => d.texto)),
    aviso,
    '\n\nO resumo foi escrito por IA: confira no repositório antes de mudar qualquer coisa.',
  ].join('');
}

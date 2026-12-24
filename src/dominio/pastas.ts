// Pastas de projeto do usuário (F-23): só NOMES das subpastas diretas da pasta-mãe configurada pelo dono.
// O hub não abre nenhum arquivo além do manifesto uah-projeto.json, não guarda caminho e não executa nada.
import { lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ErroUAH } from './erros.ts';
import { RE_SLUG } from './filtro.ts';
import { evento, type Contexto } from './contexto.ts';
import { acessoDe } from './projetos.ts';

export const ARQUIVO_MANIFESTO = 'uah-projeto.json';
export const MAX_PASTAS = 200;
const MAX_BYTES_MANIFESTO = 4096;

export interface PastaLocal {
  nome: string;
  caminho: string;
  /** Projeto declarado no uah-projeto.json da pasta, se válido. */
  projeto: string | null;
}

/** Projeto do uah-projeto.json da pasta, ou null se não existe, é grande demais, é atalho ou é inválido. */
export function manifestoDaPasta(pasta: string): string | null {
  try {
    const arquivo = join(pasta, ARQUIVO_MANIFESTO);
    const info = lstatSync(arquivo);
    if (!info.isFile() || info.size > MAX_BYTES_MANIFESTO) return null;
    const projeto: unknown = JSON.parse(readFileSync(arquivo, 'utf8'))?.projeto;
    return typeof projeto === 'string' && RE_SLUG.test(projeto) ? projeto : null;
  } catch {
    return null;
  }
}

/**
 * Subpastas diretas, em ordem alfabética: sem arquivos, sem atalhos e junções (o Windows as entrega como link, não como
 * pasta), sem ocultas ("." no começo) e sem pastas do sistema ("$" no começo). Lança se a pasta-mãe não abrir.
 */
export function subpastas(raiz: string, maximo = MAX_PASTAS): { pastas: PastaLocal[]; cortado: boolean } {
  const nomes = readdirSync(raiz, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.') && !e.name.startsWith('$'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const pastas = nomes.slice(0, maximo).map((nome) => {
    const caminho = join(raiz, nome);
    return { nome, caminho, projeto: manifestoDaPasta(caminho) };
  });
  return { pastas, cortado: nomes.length > maximo };
}

export const VARIAVEL_TOKEN_PADRAO = 'UAH_TOKEN_CLAUDE';
const RE_VARIAVEL = /^[A-Z][A-Z0-9_]{0,63}$/;

/** Conexão "uah" do .mcp.json: leva só o NOME da variável do token, nunca o token. */
export function servidorMcp(porta: number, variavel: string) {
  if (!RE_VARIAVEL.test(variavel)) throw new Error('Nome de variável inválido (maiúsculas, números e "_", por exemplo UAH_TOKEN_CLAUDE).');
  return { type: 'http', url: `http://127.0.0.1:${porta}/mcp`, headers: { Authorization: `Bearer \${${variavel}}` } };
}

export function textoDoManifesto(projeto: string): string {
  return JSON.stringify({ projeto }, null, 2) + '\n';
}

/**
 * Comando ligar-pasta (roda o usuário, na conta dele): cria uah-projeto.json e .mcp.json numa subpasta da pasta-mãe.
 * Nunca sobrescreve. O .mcp.json leva só o NOME da variável do token, nunca o token.
 */
export function ligarPasta(op: { raiz: string; nome: string; projeto: string; porta: number; variavel?: string }) {
  const variavel = op.variavel ?? VARIAVEL_TOKEN_PADRAO;
  if (!RE_SLUG.test(op.projeto)) throw new Error('Identificador do projeto inválido (minúsculas, números e hífen).');
  const servidor = servidorMcp(op.porta, variavel);
  const pasta = subpastas(op.raiz, Number.MAX_SAFE_INTEGER).pastas.find((p) => p.nome === op.nome);
  if (!pasta) throw new Error(`"${op.nome}" não é uma subpasta comum de ${op.raiz} (atalhos, pastas ocultas e caminhos não valem).`);
  const arquivos: [string, string][] = [
    [ARQUIVO_MANIFESTO, textoDoManifesto(op.projeto)],
    ['.mcp.json', JSON.stringify({ mcpServers: { uah: servidor } }, null, 2) + '\n'],
  ];
  const criados: string[] = [];
  const mantidos: string[] = [];
  for (const [nome, conteudo] of arquivos) {
    try {
      writeFileSync(join(pasta.caminho, nome), conteudo, { flag: 'wx' });
      criados.push(nome);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      mantidos.push(nome);
    }
  }
  const declarado = manifestoDaPasta(pasta.caminho);
  return { pasta: pasta.caminho, criados, mantidos, projetoNoManifesto: declarado, divergente: declarado !== op.projeto };
}

export function podeVerPastas(ctx: Contexto, agenteId: string): boolean {
  return (ctx.config.agentesQueVeemPastas ?? []).includes(agenteId);
}

/** O que o vigia disse da pasta principal (conexoes.ts). null = desligado, ou ainda sem lista. */
export type NomesDoVigia = { pastas: { nome: string; projeto: string | null }[]; cortado: boolean; semPrincipal: boolean; principalSumida?: boolean } | null;

const semVigia = () => new ErroUAH('vigia_desligado', 'O vigia está desligado, e é ele que sabe qual pasta o dono escolheu. Avise o dono para abrir o vigiar-uah.cmd.', 409);

/** Sem o vigia, só a pasta do arquivo de configuração, que o próprio hub consegue listar. */
function daConfiguracao(pasta: string | null | undefined) {
  if (!pasta) throw semVigia();
  try {
    const { pastas, cortado } = subpastas(pasta);
    return { pastas, cortado };
  } catch {
    throw new ErroUAH('pasta_inacessivel', 'A pasta de projetos configurada não existe ou o hub não tem acesso a ela. Avise o dono.', 409);
  }
}

/**
 * Ferramenta uah_listar_pastas. O projeto só aparece quando o agente tem acesso a ele: pasta de projeto alheio sai
 * igual a uma pasta comum (isolamento entre projetos). O caminho completo nunca sai do hub.
 */
export function listarPastas(ctx: Contexto, agenteId: string, vigia: NomesDoVigia = null) {
  if (!podeVerPastas(ctx, agenteId)) {
    throw new ErroUAH('sem_permissao_pastas', 'Listar pastas está desligado para este agente. Quem liga é o dono, no arquivo de configuração do hub.', 403);
  }
  if (vigia?.semPrincipal) throw new ErroUAH('sem_pasta', 'O dono ainda não escolheu a pasta dos projetos. Hoje ela se define em "pastaProjetos", na configuração.', 409);
  if (vigia?.principalSumida) throw new ErroUAH('pasta_inacessivel', 'A pasta dos projetos não existe mais (foi movida ou renomeada?). Avise o dono.', 409);
  const lista = vigia ?? daConfiguracao(ctx.config.pastaProjetos);
  const pastas = lista.pastas.map((p) => {
    const projeto = p.projeto && acessoDe(ctx, agenteId, p.projeto) ? p.projeto : null;
    return { nome: p.nome, projeto_do_hub: projeto };
  });
  evento(ctx, {
    atorTipo: 'agente', atorId: agenteId, acao: 'pastas_listadas', resultado: 'ok', seguranca: true,
    detalhe: { quantidade: pastas.length, cortado: lista.cortado },
  });
  return {
    pastas,
    cortado: lista.cortado,
    observacao: (vigia ? '' : 'ATENÇÃO: o vigia está desligado; a lista é da pasta do arquivo de configuração e pode não ser a última que o dono escolheu. ') +
      'Só os nomes das pastas. "projeto_do_hub" aparece quando a pasta já está ligada a um projeto seu. ' +
      'Para ligar uma pasta nova, o dono usa "Conectar uma pasta" no painel.',
  };
}

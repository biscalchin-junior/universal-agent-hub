// Cópias de segurança (DS7 + P-1): só o hub copia, cifrado para a chave de papel e assinado.
// O painel diz "entregue à pasta local", nunca "na nuvem" (DS7 condição 6).
import { backup } from 'node:sqlite';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Banco } from '../db/banco.ts';
import { ancoraExiste, ponta, verificarCorrente } from '../dominio/auditoria.ts';
import { agoraIso, criarAlerta, entrarSomenteLeitura, evento, type Contexto } from '../dominio/contexto.ts';
import { ErroUAH } from '../dominio/erros.ts';
import { cifrarCopia, conferirCopia, gerarParDeAssinatura, gerarParDeCifra, impressaoDigitalDaAssinatura } from './cifra.ts';
import { isoDe, sha256Hex } from '../util.ts';
import { VERSAO_HUB } from '../versao.ts';

export const RE_ARQUIVO_COPIA = /^uah-copia-(\d{6})-(\d{8}T\d{6}Z)\.uahbk$/;
const RE_ARQUIVO = RE_ARQUIVO_COPIA;

export function caminhos(ctx: Contexto) {
  const d = ctx.config.pastaDados;
  return {
    banco: join(d, 'uah.db'),
    segredos: join(d, 'segredos'),
    chaveAssinatura: join(d, 'segredos', 'assinatura-copias.der'),
    retratos: join(d, 'retratos'),
    ultimoRetrato: join(d, 'retratos', 'ultimo-retrato.db'),
    quarentena: join(d, 'quarentena'),
    restauracao: join(d, 'restauracao'),
    logs: join(d, 'logs'),
  };
}

/** Chave de assinatura das cópias: gerada na conta do serviço, nunca no banco nem no repositório (P-1). */
export function garantirChaveDeAssinatura(ctx: Contexto): string {
  const c = caminhos(ctx);
  const publicaNoBanco = ctx.banco.meta('copias_assinatura_publica');
  if (existsSync(c.chaveAssinatura) && publicaNoBanco) return publicaNoBanco;
  mkdirSync(c.segredos, { recursive: true });
  const par = gerarParDeAssinatura();
  writeFileSync(c.chaveAssinatura, par.privadaDer, { mode: 0o600 });
  par.privadaDer.fill(0);
  ctx.banco.definirMeta('copias_assinatura_publica', par.publica);
  evento(ctx, { atorTipo: 'hub', acao: 'chave_assinatura_copias_gerada', resultado: 'ok', seguranca: true,
    detalhe: { impressao_digital: impressaoDigitalDaAssinatura(par.publica), substituiu_anterior: !!publicaNoBanco } });
  if (publicaNoBanco) criarAlerta(ctx, 'chave_assinatura', 'A chave de assinatura das cópias sumiu e foi gerada outra. Anote a nova impressão digital no papel.');
  return par.publica;
}

export function infoChaves(ctx: Contexto) {
  const assinatura = ctx.banco.meta('copias_assinatura_publica');
  const cifra = ctx.banco.um<{ id: string; criada_em: string }>('SELECT id, criada_em FROM chaves_copia WHERE substituida_em IS NULL ORDER BY criada_em DESC LIMIT 1');
  return {
    assinatura_impressao_digital: assinatura ? impressaoDigitalDaAssinatura(assinatura) : null,
    chave_cifra: cifra ?? null,
  };
}

/** Gera o par de cifra: guarda só a pública; a privada volta UMA vez para o papel (P-1). */
export function gerarChaveDeCifra(ctx: Contexto): { id: string; papel: string } {
  const par = gerarParDeCifra();
  ctx.banco.transacao(() => {
    ctx.banco.executar('UPDATE chaves_copia SET substituida_em = ? WHERE substituida_em IS NULL', agoraIso(ctx));
    ctx.banco.executar('INSERT INTO chaves_copia (id, chave_publica, criada_em) VALUES (?, ?, ?)', par.id, par.publica, agoraIso(ctx));
    evento(ctx, { atorTipo: 'dono', acao: 'chave_cifra_copias_gerada', resultado: 'ok', seguranca: true, detalhe: { chave_cifra_id: par.id } });
  });
  return { id: par.id, papel: par.papel };
}

function contagens(b: Banco): Record<string, number> {
  const r: Record<string, number> = {};
  for (const t of ['eventos', 'projetos', 'agentes', 'mensagens', 'tarefas', 'aprovacoes']) {
    r[t] = Number(b.um<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n);
  }
  return r;
}

function carimbo(ms: number): string {
  return isoDe(ms).replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export interface ResultadoCopia {
  ok: boolean;
  numero?: number;
  arquivo?: string;
  motivo?: string;
}

/** Confere a cópia anterior: assinatura, impressão digital e âncora na corrente atual (DS6 ressalva 2). */
export function conferirCopiaAnterior(ctx: Contexto): { ok: boolean; motivo?: string } {
  const ant = ctx.banco.um<{ numero: number; arquivo: string; impressao_digital: string; ponta_seq: number; ponta_hash: string }>(
    'SELECT numero, arquivo, impressao_digital, ponta_seq, ponta_hash FROM copias ORDER BY numero DESC LIMIT 1',
  );
  if (!ant) return { ok: true };
  if (!ancoraExiste(ctx.banco, { seq: Number(ant.ponta_seq), hash: ant.ponta_hash })) {
    entrarSomenteLeitura(ctx, `a ponta registrada na cópia ${ant.numero} não existe mais no histórico (eventos apagados ou alterados)`);
    return { ok: false, motivo: 'ancora_ausente' };
  }
  const pasta = ctx.config.pastaEntregaCopias;
  const caminho = pasta ? join(pasta, ant.arquivo) : null;
  if (!caminho || !existsSync(caminho)) {
    criarAlerta(ctx, 'copia_sumiu', `A cópia anterior (${ant.arquivo}) não está na pasta de entrega.`);
    evento(ctx, { atorTipo: 'hub', acao: 'copia_anterior_conferida', resultado: 'erro', seguranca: true, detalhe: { numero: ant.numero, motivo: 'arquivo_ausente' } });
    return { ok: false, motivo: 'arquivo_ausente' };
  }
  try {
    const conf = conferirCopia(readFileSync(caminho), ctx.banco.meta('copias_assinatura_publica'));
    if (conf.impressaoDigital !== ant.impressao_digital) throw new Error('impressão digital diferente da registrada');
  } catch (e) {
    criarAlerta(ctx, 'copia_invalida', `A cópia anterior (${ant.arquivo}) foi alterada ou trocada: ${(e as Error).message}.`);
    evento(ctx, { atorTipo: 'hub', acao: 'copia_anterior_conferida', resultado: 'erro', seguranca: true, detalhe: { numero: ant.numero, motivo: 'invalida' } });
    return { ok: false, motivo: 'invalida' };
  }
  return { ok: true };
}

export async function fazerCopia(ctx: Contexto, motivo: string): Promise<ResultadoCopia> {
  const c = caminhos(ctx);
  const pasta = ctx.config.pastaEntregaCopias;
  if (!pasta) {
    criarAlerta(ctx, 'copia_sem_destino', 'Cópias desligadas: falta definir a pasta de entrega (destino da DS7, item F-10).');
    return { ok: false, motivo: 'sem_pasta_de_entrega' };
  }
  const chave = ctx.banco.um<{ id: string; chave_publica: string }>('SELECT id, chave_publica FROM chaves_copia WHERE substituida_em IS NULL ORDER BY criada_em DESC LIMIT 1');
  if (!chave) {
    criarAlerta(ctx, 'copia_sem_chave', 'Cópias desligadas: gere a chave de papel das cópias no painel (Cópias).');
    return { ok: false, motivo: 'sem_chave_de_cifra' };
  }
  const corrente = verificarCorrente(ctx.banco);
  if (!corrente.ok) {
    entrarSomenteLeitura(ctx, `corrente do histórico quebrada no evento ${corrente.quebraEm} (${corrente.motivo})`);
    return { ok: false, motivo: 'corrente_quebrada' };
  }
  const anterior = conferirCopiaAnterior(ctx);
  if (!anterior.ok && anterior.motivo === 'ancora_ausente') return { ok: false, motivo: 'ancora_ausente' };
  garantirChaveDeAssinatura(ctx);
  mkdirSync(c.retratos, { recursive: true });
  mkdirSync(pasta, { recursive: true });
  const temp = join(c.retratos, `retrato-${Date.now()}.tmp`);
  try {
    await backup(ctx.banco.db, temp);
    const retrato = new Banco({ caminho: temp, modo: ctx.config.modo, somenteLeitura: true });
    let meta: { ponta: { seq: number; hash: string }; contagens: Record<string, number> };
    try {
      const vc = verificarCorrente(retrato);
      if (!vc.ok) throw new Error('corrente do retrato inválida');
      meta = { ponta: ponta(retrato), contagens: contagens(retrato) };
    } finally {
      retrato.fechar();
    }
    // Número novo acima do maior registrado e do maior arquivo presente: nunca sobrescreve uma cópia existente.
    const maiorArquivo = Math.max(0, ...readdirSync(pasta).map((n) => Number(RE_ARQUIVO.exec(n)?.[1] ?? 0)));
    const numero = Math.max(Number(ctx.banco.um<{ n: number }>('SELECT COALESCE(MAX(numero), 0) AS n FROM copias')!.n), maiorArquivo) + 1;
    const agora = ctx.agora();
    const nome = `uah-copia-${String(numero).padStart(6, '0')}-${carimbo(agora)}.uahbk`;
    const dados = readFileSync(temp);
    const cifrado = cifrarCopia(dados, {
      numero, criada_em: isoDe(agora), hub_versao: VERSAO_HUB, instalacao_id: ctx.banco.meta('instalacao_id')!,
      ponta: meta.ponta, chave_cifra_id: chave.id, contagens: meta.contagens,
    }, chave.chave_publica, readFileSync(c.chaveAssinatura));
    const destino = join(pasta, nome);
    writeFileSync(destino + '.parcial', cifrado);
    renameSync(destino + '.parcial', destino);
    // Validação ao criar (P-1): relê, recalcula e confere a própria assinatura.
    const conf = conferirCopia(readFileSync(destino), ctx.banco.meta('copias_assinatura_publica'));
    if (conf.impressaoDigital !== sha256Hex(cifrado)) throw new Error('cópia gravada difere da gerada');
    ctx.banco.transacao(() => {
      ctx.banco.executar('INSERT INTO copias (numero, arquivo, criada_em, impressao_digital, ponta_seq, ponta_hash, chave_cifra_id, contagens, tamanho) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        numero, nome, isoDe(agora), conf.impressaoDigital, meta.ponta.seq, meta.ponta.hash, chave.id, JSON.stringify(meta.contagens), cifrado.length);
      ctx.banco.definirMeta('ultima_copia_em', isoDe(agora));
      evento(ctx, { atorTipo: 'hub', acao: 'copia_criada', resultado: 'ok', detalhe: { numero, motivo, impressao_digital: conf.impressaoDigital, ponta: meta.ponta, entregue: 'pasta_local' } });
    });
    // Mantém o retrato em claro só na conta do serviço, para o ensaio semanal (P-1: o hub não abre a cópia cifrada).
    rmSync(c.ultimoRetrato, { force: true });
    renameSync(temp, c.ultimoRetrato);
    aplicarRetencao(ctx);
    return { ok: true, numero, arquivo: nome };
  } catch (e) {
    rmSync(temp, { force: true });
    criarAlerta(ctx, 'copia_falhou', `A cópia falhou: ${(e as Error).message}`);
    evento(ctx, { atorTipo: 'hub', acao: 'copia_criada', resultado: 'erro', detalhe: { motivo: (e as Error).message.slice(0, 200) } });
    return { ok: false, motivo: (e as Error).message };
  }
}

/** Retenção 48 horárias, 30 diárias, 12 mensais (DS7). A mais nova nunca sai. */
export function aplicarRetencao(ctx: Contexto): string[] {
  const pasta = ctx.config.pastaEntregaCopias;
  if (!pasta || !existsSync(pasta)) return [];
  const arquivos = readdirSync(pasta)
    .map((nome) => ({ nome, m: RE_ARQUIVO.exec(nome) }))
    .filter((a): a is { nome: string; m: RegExpExecArray } => !!a.m)
    .map((a) => ({ nome: a.nome, numero: Number(a.m[1]), carimbo: a.m[2]! }))
    .sort((a, b) => b.numero - a.numero);
  const manter = new Set<string>();
  if (arquivos[0]) manter.add(arquivos[0].nome);
  const guardar = (tam: number, quantos: number) => {
    const vistos = new Set<string>();
    for (const a of arquivos) {
      const balde = a.carimbo.slice(0, tam);
      if (vistos.has(balde)) continue;
      if (vistos.size >= quantos) break;
      vistos.add(balde);
      manter.add(a.nome);
    }
  };
  guardar(11, 48); // AAAAMMDDTHH
  guardar(8, 30); // AAAAMMDD
  guardar(6, 12); // AAAAMM
  const removidos: string[] = [];
  for (const a of arquivos) {
    if (!manter.has(a.nome)) {
      rmSync(join(pasta, a.nome), { force: true });
      removidos.push(a.nome);
    }
  }
  if (removidos.length) evento(ctx, { atorTipo: 'hub', acao: 'copias_retencao', resultado: 'ok', detalhe: { removidas: removidos.length } });
  return removidos;
}

/** Ensaio semanal: confere as cópias guardadas e restaura o último retrato num banco temporário (DS7; P-1). */
export function ensaioDeRestauracao(ctx: Contexto): { ok: boolean; motivo?: string } {
  const c = caminhos(ctx);
  const falhar = (motivo: string) => {
    criarAlerta(ctx, 'ensaio_falhou', `Ensaio de restauração falhou: ${motivo}`);
    evento(ctx, { atorTipo: 'hub', acao: 'ensaio_restauracao', resultado: 'erro', detalhe: { motivo } });
    ctx.banco.definirMeta('ultimo_ensaio_em', agoraIso(ctx));
    ctx.banco.definirMeta('ultimo_ensaio_ok', '0');
    return { ok: false, motivo };
  };
  const ultima = ctx.banco.um<{ numero: number; contagens: string }>('SELECT numero, contagens FROM copias ORDER BY numero DESC LIMIT 1');
  if (!ultima || !existsSync(c.ultimoRetrato)) return falhar('nenhuma cópia feita ainda');
  mkdirSync(c.restauracao, { recursive: true });
  const temp = join(c.restauracao, `ensaio-${Date.now()}.tmp`);
  try {
    writeFileSync(temp, readFileSync(c.ultimoRetrato));
    const b = new Banco({ caminho: temp, modo: ctx.config.modo, somenteLeitura: true });
    try {
      const vc = verificarCorrente(b);
      if (!vc.ok) return falhar('corrente do retrato inválida');
      const esperadas = JSON.parse(ultima.contagens) as Record<string, number>;
      const obtidas = contagens(b);
      for (const k of Object.keys(esperadas)) if (esperadas[k] !== obtidas[k]) return falhar(`contagem de ${k} diferente`);
    } finally {
      b.fechar();
    }
    const pasta = ctx.config.pastaEntregaCopias;
    const publica = ctx.banco.meta('copias_assinatura_publica');
    let conferidas = 0;
    if (pasta && existsSync(pasta)) {
      for (const nome of readdirSync(pasta).filter((n) => RE_ARQUIVO.test(n))) {
        const reg = ctx.banco.um<{ impressao_digital: string }>('SELECT impressao_digital FROM copias WHERE arquivo = ?', nome);
        try {
          const conf = conferirCopia(readFileSync(join(pasta, nome)), publica);
          if (reg && reg.impressao_digital !== conf.impressaoDigital) throw new Error('impressão digital diferente');
          if (!reg) throw new Error('cópia de origem não reconhecida');
          conferidas++;
        } catch (e) {
          return falhar(`cópia ${nome}: ${(e as Error).message}`);
        }
      }
    }
    evento(ctx, { atorTipo: 'hub', acao: 'ensaio_restauracao', resultado: 'ok', detalhe: { numero: ultima.numero, copias_conferidas: conferidas } });
    ctx.banco.definirMeta('ultimo_ensaio_em', agoraIso(ctx));
    ctx.banco.definirMeta('ultimo_ensaio_ok', '1');
    return { ok: true };
  } finally {
    rmSync(temp, { force: true });
  }
}

export function situacaoDasCopias(ctx: Contexto) {
  const pasta = ctx.config.pastaEntregaCopias;
  const ultimas = ctx.banco.todos('SELECT numero, arquivo, criada_em, impressao_digital, ponta_seq, chave_cifra_id, tamanho FROM copias ORDER BY numero DESC LIMIT 20');
  const presentes = pasta && existsSync(pasta) ? readdirSync(pasta).filter((n) => RE_ARQUIVO.test(n)) : [];
  return {
    pasta_de_entrega: pasta,
    situacao_entrega: 'entregue à pasta local (o hub não confirma a chegada na nuvem)',
    ultima_copia_em: ctx.banco.meta('ultima_copia_em'),
    ultimo_ensaio_em: ctx.banco.meta('ultimo_ensaio_em'),
    ultimo_ensaio_ok: ctx.banco.meta('ultimo_ensaio_ok') === '1',
    arquivos_na_pasta: presentes.length,
    ...infoChaves(ctx),
    ultimas,
  };
}

export function tamanhoDoArquivo(caminho: string): number {
  return statSync(caminho).size;
}

export function exigirPastaDeEntrega(ctx: Contexto): string {
  if (!ctx.config.pastaEntregaCopias) throw new ErroUAH('sem_pasta', 'Defina "pastaEntregaCopias" na configuração do hub.');
  return ctx.config.pastaEntregaCopias;
}

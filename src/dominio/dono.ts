// Dono: senha que assina (DS3 revista), sessões curtas, desafios de uso único, códigos de recuperação (DS5).
import { createPublicKey, verify, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { ErroUAH } from './erros.ts';
import { ConfirmarELancar } from '../db/banco.ts';
import { agoraIso, criarAlerta, evento, type Contexto } from './contexto.ts';
import { ponta, ancoraExiste, type Ponta } from './auditoria.ts';
import { base32, deB64url, isoDe, jsonCanonico, novoId, sha256Hex } from '../util.ts';

export interface ChaveDono {
  versao: number;
  chave_publica: string;
  sal: string;
  iteracoes: number;
  criada_em: string;
}

export function chaveAtual(ctx: Contexto): ChaveDono | undefined {
  return ctx.banco.um<ChaveDono>('SELECT versao, chave_publica, sal, iteracoes, criada_em FROM dono_chaves WHERE substituida_em IS NULL ORDER BY versao DESC LIMIT 1');
}

export function chavePorVersao(ctx: Contexto, versao: number): ChaveDono | undefined {
  return ctx.banco.um<ChaveDono>('SELECT versao, chave_publica, sal, iteracoes, criada_em FROM dono_chaves WHERE versao = ?', versao);
}

export function assinaturaValida(chavePublica: string, texto: string, assinatura: string): boolean {
  try {
    const chave = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: chavePublica }, format: 'jwk' });
    const sig = deB64url(assinatura);
    if (sig.length !== 64) return false;
    return verify(null, Buffer.from(texto, 'utf8'), chave, sig);
  } catch {
    return false;
  }
}

function validarChavePublica(chavePublica: string, sal: string, iteracoes: number, ctx: Contexto): void {
  if (!/^[A-Za-z0-9_-]{43}$/.test(chavePublica)) throw new ErroUAH('chave_invalida', 'Chave pública inválida.');
  if (!/^[A-Za-z0-9_-]{22,64}$/.test(sal)) throw new ErroUAH('sal_invalido', 'Sal inválido.');
  if (!Number.isInteger(iteracoes) || iteracoes < ctx.config.limites.iteracoesPbkdf2 || iteracoes > 10_000_000) {
    throw new ErroUAH('iteracoes', 'Parâmetro de derivação inválido.');
  }
  try {
    createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: chavePublica }, format: 'jwk' });
  } catch {
    throw new ErroUAH('chave_invalida', 'Chave pública inválida.');
  }
}

// ---------- códigos (recuperação e acesso) ----------

const SCRYPT = { N: 1 << 14, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function formatarCodigo(prefixo: string): string {
  const corpo = base32(randomBytes(13)).slice(0, 20);
  return `${prefixo}-${corpo.match(/.{5}/g)!.join('-')}`;
}

function normalizarCodigo(c: string): string {
  return c.trim().toUpperCase().replace(/[\s-]/g, '');
}

function hashCodigo(codigo: string, sal: Buffer): string {
  return scryptSync(normalizarCodigo(codigo), sal, 32, SCRYPT).toString('hex');
}

function inserirCodigo(ctx: Contexto, tipo: 'recuperacao' | 'acesso', codigo: string, expiraEm: string | null): void {
  const sal = randomBytes(16);
  ctx.banco.executar('INSERT INTO codigos (id, tipo, hash, sal, criado_em, expira_em) VALUES (?, ?, ?, ?, ?, ?)',
    novoId('c'), tipo, hashCodigo(codigo, sal), sal.toString('hex'), agoraIso(ctx), expiraEm);
}

/** Confere e consome um código (uso único). Devolve true se valeu. */
function consumirCodigo(ctx: Contexto, tipo: 'recuperacao' | 'acesso', codigo: string): boolean {
  const agora = agoraIso(ctx);
  const candidatos = ctx.banco.todos<{ id: string; hash: string; sal: string; expira_em: string | null }>(
    'SELECT id, hash, sal, expira_em FROM codigos WHERE tipo = ? AND usado_em IS NULL AND invalidado_em IS NULL', tipo,
  );
  for (const c of candidatos) {
    if (c.expira_em && c.expira_em <= agora) continue;
    const calc = Buffer.from(hashCodigo(codigo, Buffer.from(c.sal, 'hex')), 'hex');
    if (timingSafeEqual(calc, Buffer.from(c.hash, 'hex'))) {
      ctx.banco.executar('UPDATE codigos SET usado_em = ? WHERE id = ? AND usado_em IS NULL', agora, c.id);
      return true;
    }
  }
  return false;
}

/**
 * Código de acesso de uso único (15 minutos) para definir a senha pela primeira vez ou redefini-la.
 * Só a linha de comando gera, e ela precisa abrir o banco: em produção, só a conta do serviço ou
 * um administrador (janela de permissão do Windows) conseguem (DS3 revista, regra 8).
 */
export function gerarCodigoDeAcesso(ctx: Contexto): string {
  const codigo = formatarCodigo('UAHAC');
  ctx.banco.transacao(() => {
    ctx.banco.executar("UPDATE codigos SET invalidado_em = ? WHERE tipo = 'acesso' AND usado_em IS NULL AND invalidado_em IS NULL", agoraIso(ctx));
    inserirCodigo(ctx, 'acesso', codigo, isoDe(ctx.agora() + 15 * 60_000));
    evento(ctx, { atorTipo: 'hub', acao: 'codigo_de_acesso_gerado', resultado: 'ok', seguranca: true, detalhe: { origem: 'linha_de_comando' } });
  });
  return codigo;
}

function novaChave(ctx: Contexto, chavePublica: string, sal: string, iteracoes: number): number {
  const agora = agoraIso(ctx);
  ctx.banco.executar('UPDATE dono_chaves SET substituida_em = ? WHERE substituida_em IS NULL', agora);
  const r = ctx.banco.executar('INSERT INTO dono_chaves (chave_publica, sal, iteracoes, criada_em) VALUES (?, ?, ?, ?)', chavePublica, sal, iteracoes, agora);
  // Trocar a senha derruba todas as sessões (DS3 regra 8).
  ctx.banco.executar('UPDATE sessoes SET encerrada_em = ? WHERE encerrada_em IS NULL', agora);
  ctx.banco.definirMeta('senha_trocada_em', agora);
  return Number(r.lastInsertRowid);
}

function gerarCodigosRecuperacao(ctx: Contexto): string[] {
  ctx.banco.executar("UPDATE codigos SET invalidado_em = ? WHERE tipo = 'recuperacao' AND usado_em IS NULL AND invalidado_em IS NULL", agoraIso(ctx));
  const codigos: string[] = [];
  for (let i = 0; i < 10; i++) {
    const c = formatarCodigo('UAHRC');
    inserirCodigo(ctx, 'recuperacao', c, null);
    codigos.push(c);
  }
  return codigos;
}

/** Define (ou redefine) a senha com um código de acesso. Devolve os códigos de recuperação, mostrados uma vez. */
export function definirSenhaComCodigoDeAcesso(ctx: Contexto, codigo: string, chavePublica: string, sal: string, iteracoes: number): string[] {
  validarChavePublica(chavePublica, sal, iteracoes, ctx);
  return ctx.banco.transacao(() => {
    if (!consumirCodigo(ctx, 'acesso', codigo)) {
      evento(ctx, { atorTipo: 'anonimo', acao: 'senha_definir', resultado: 'recusado', seguranca: true, detalhe: { motivo: 'codigo_de_acesso_invalido' } });
      throw new ConfirmarELancar(new ErroUAH('codigo_invalido', 'Código de acesso inválido ou vencido.', 401));
    }
    const primeira = !chaveAtual(ctx);
    const versao = novaChave(ctx, chavePublica, sal, iteracoes);
    const codigos = gerarCodigosRecuperacao(ctx);
    evento(ctx, { atorTipo: 'dono', acao: primeira ? 'senha_definida' : 'senha_redefinida_por_codigo_de_acesso', resultado: 'ok', seguranca: true, detalhe: { chave_versao: versao } });
    if (!primeira) criarAlerta(ctx, 'senha_trocada', 'A senha do painel foi redefinida pela ferramenta de redefinição.');
    return codigos;
  });
}

/** Código de recuperação redefine a senha; nunca aprova tarefa (DS3 regra 8). */
export function redefinirSenhaComRecuperacao(ctx: Contexto, codigo: string, chavePublica: string, sal: string, iteracoes: number): number {
  validarChavePublica(chavePublica, sal, iteracoes, ctx);
  return ctx.banco.transacao(() => {
    if (!chaveAtual(ctx)) throw new ErroUAH('sem_dono', 'A senha ainda não foi definida.', 409);
    if (!consumirCodigo(ctx, 'recuperacao', codigo)) {
      evento(ctx, { atorTipo: 'anonimo', acao: 'senha_recuperar', resultado: 'recusado', seguranca: true, detalhe: { motivo: 'codigo_de_recuperacao_invalido' } });
      throw new ConfirmarELancar(new ErroUAH('codigo_invalido', 'Código de recuperação inválido ou já usado.', 401));
    }
    const versao = novaChave(ctx, chavePublica, sal, iteracoes);
    evento(ctx, { atorTipo: 'dono', acao: 'senha_redefinida_por_codigo_de_recuperacao', resultado: 'ok', seguranca: true, detalhe: { chave_versao: versao } });
    criarAlerta(ctx, 'senha_trocada', 'A senha do painel foi redefinida com um código de recuperação.');
    return ctx.banco.um<{ n: number }>("SELECT COUNT(*) AS n FROM codigos WHERE tipo = 'recuperacao' AND usado_em IS NULL AND invalidado_em IS NULL")!.n;
  });
}

/** Troca de senha assinada com a senha atual (ação do painel, P-6). */
export function trocarSenha(ctx: Contexto, chavePublica: string, sal: string, iteracoes: number): number {
  validarChavePublica(chavePublica, sal, iteracoes, ctx);
  const versao = novaChave(ctx, chavePublica, sal, iteracoes);
  criarAlerta(ctx, 'senha_trocada', 'A senha do painel foi trocada.');
  return versao;
}

// ---------- desafios ----------

export type TipoDesafio = 'login' | 'acao';

export function textoDoDesafio(campos: { tipo: TipoDesafio; id: string; emitido: string; validade: string; ponta?: Ponta; acao?: string; dados?: unknown }): string {
  const linhas = ['UAH-ASSINATURA-1', `tipo: ${campos.tipo}`, `desafio: ${campos.id}`, `emitido: ${campos.emitido}`, `validade: ${campos.validade}`];
  if (campos.ponta) linhas.push(`ponta: ${campos.ponta.seq}:${campos.ponta.hash}`);
  if (campos.acao) linhas.push(`acao: ${campos.acao}`);
  if (campos.dados !== undefined) linhas.push(`dados: ${jsonCanonico(campos.dados)}`);
  return linhas.join('\n');
}

export function lerTextoDoDesafio(texto: string): { tipo: string; id: string; validade: string; ponta?: Ponta; acao?: string; dados?: unknown } {
  const campos: Record<string, string> = {};
  for (const linha of texto.split('\n').slice(1)) {
    const i = linha.indexOf(': ');
    campos[linha.slice(0, i)] = linha.slice(i + 2);
  }
  const p = campos.ponta?.split(':');
  return {
    tipo: campos.tipo!, id: campos.desafio!, validade: campos.validade!,
    ponta: p ? { seq: Number(p[0]), hash: p[1]! } : undefined,
    acao: campos.acao, dados: campos.dados ? JSON.parse(campos.dados) : undefined,
  };
}

export function criarDesafio(ctx: Contexto, tipo: TipoDesafio, sessaoHash: string | null, acao?: string, dados?: unknown): { id: string; texto: string } {
  const id = novoId('d', 18);
  const agora = ctx.agora();
  const validade = isoDe(agora + ctx.config.limites.desafioMin * 60_000);
  const texto = textoDoDesafio({ tipo, id, emitido: isoDe(agora), validade, ponta: tipo === 'acao' ? ponta(ctx.banco) : undefined, acao, dados });
  ctx.banco.executar('INSERT INTO desafios (id, tipo, sessao_hash, texto, criado_em, expira_em) VALUES (?, ?, ?, ?, ?, ?)', id, tipo, sessaoHash, texto, isoDe(agora), validade);
  return { id, texto };
}

export interface DesafioAssinado {
  texto: string;
  assinatura: string;
  chaveVersao: number;
  acao?: string;
  dados?: unknown;
  ponta?: Ponta;
}

/**
 * Consome o desafio (uso único, mesmo se a assinatura falhar) e confere a assinatura com a chave atual.
 * Assinatura errada: evento de segurança e alerta a partir de 5 erros seguidos (sem bloqueio total: P-8 revisto).
 */
export function conferirDesafio(ctx: Contexto, tipo: TipoDesafio, desafioId: string, assinatura: string, sessaoHash: string | null): DesafioAssinado {
  return ctx.banco.transacao(() => {
    const d = ctx.banco.um<{ id: string; tipo: string; sessao_hash: string | null; texto: string; expira_em: string; usado_em: string | null }>(
      'SELECT id, tipo, sessao_hash, texto, expira_em, usado_em FROM desafios WHERE id = ?', String(desafioId),
    );
    const recusar = (motivo: string, publico: string): never => {
      evento(ctx, { atorTipo: 'dono', acao: tipo === 'login' ? 'login' : 'acao_assinada', resultado: 'recusado', seguranca: true, detalhe: { motivo } });
      throw new ConfirmarELancar(new ErroUAH(motivo, publico, 401));
    };
    if (!d || d.tipo !== tipo) return recusar('desafio_inexistente', 'Desafio inválido. Recarregue e tente de novo.');
    if (d.usado_em) return recusar('desafio_reaproveitado', 'Desafio já usado. Recarregue e tente de novo.');
    if (d.expira_em <= agoraIso(ctx)) return recusar('desafio_vencido', 'Desafio vencido. Tente de novo.');
    if (tipo === 'acao' && d.sessao_hash !== sessaoHash) return recusar('desafio_de_outra_sessao', 'Desafio inválido.');
    ctx.banco.executar('UPDATE desafios SET usado_em = ? WHERE id = ?', agoraIso(ctx), d.id);
    const chave = chaveAtual(ctx);
    if (!chave) return recusar('sem_dono', 'A senha ainda não foi definida.');
    if (!assinaturaValida(chave.chave_publica, d.texto, String(assinatura))) {
      const falhas = Number(ctx.banco.meta('falhas_seguidas') ?? '0') + 1;
      ctx.banco.definirMeta('falhas_seguidas', String(falhas));
      if (falhas >= 5) criarAlerta(ctx, 'senha_errada', `${falhas} tentativas seguidas com a senha errada no painel.`);
      evento(ctx, { atorTipo: 'dono', acao: tipo === 'login' ? 'login' : 'acao_assinada', resultado: 'recusado', seguranca: true, detalhe: { motivo: 'senha_errada', falhas_seguidas: falhas } });
      throw new ConfirmarELancar(new ErroSenhaErrada());
    }
    ctx.banco.definirMeta('falhas_seguidas', '0');
    const lido = lerTextoDoDesafio(d.texto);
    if (lido.ponta && !ancoraExiste(ctx.banco, lido.ponta)) return recusar('ponta_inexistente', 'A assinatura cita um ponto do histórico que não existe.');
    return { texto: d.texto, assinatura: String(assinatura), chaveVersao: chave.versao, acao: lido.acao, dados: lido.dados, ponta: lido.ponta };
  });
}

/** Senha errada não desfaz o registro da tentativa: a transação é confirmada e o erro sobe depois. */
export class ErroSenhaErrada extends ErroUAH {
  constructor() {
    super('senha_errada', 'Senha incorreta.', 401);
  }
}

// ---------- sessões ----------

export function criarSessao(ctx: Contexto, chaveVersao: number): { cookie: string; anterior: string | null } {
  const valor = randomBytes(32).toString('base64url');
  const agora = ctx.agora();
  ctx.banco.executar('INSERT INTO sessoes (id_hash, criada_em, ultimo_uso, expira_max, chave_versao) VALUES (?, ?, ?, ?, ?)',
    sha256Hex(valor), isoDe(agora), isoDe(agora), isoDe(agora + ctx.config.limites.sessaoMaximaMin * 60_000), chaveVersao);
  const anterior = ctx.banco.meta('ultima_visita');
  ctx.banco.definirMeta('ultima_visita', isoDe(agora));
  ctx.banco.definirMeta('visita_anterior', anterior ?? '');
  return { cookie: valor, anterior };
}

/** Confere a sessão (só consulta: P-6 regra 3). Devolve o hash da sessão ou null. */
export function conferirSessao(ctx: Contexto, cookie: string | undefined): string | null {
  if (!cookie || !/^[A-Za-z0-9_-]{43}$/.test(cookie)) return null;
  const h = sha256Hex(cookie);
  const s = ctx.banco.um<{ ultimo_uso: string; expira_max: string; chave_versao: number; encerrada_em: string | null }>(
    'SELECT ultimo_uso, expira_max, chave_versao, encerrada_em FROM sessoes WHERE id_hash = ?', h,
  );
  if (!s || s.encerrada_em) return null;
  const agora = ctx.agora();
  if (isoDe(agora) >= s.expira_max) return null;
  if (agora - Date.parse(s.ultimo_uso) > ctx.config.limites.sessaoOciosaMin * 60_000) return null;
  const chave = chaveAtual(ctx);
  if (!chave || chave.versao !== Number(s.chave_versao)) return null;
  ctx.banco.executar('UPDATE sessoes SET ultimo_uso = ? WHERE id_hash = ?', isoDe(agora), h);
  return h;
}

export function encerrarSessao(ctx: Contexto, sessaoHash: string): void {
  ctx.banco.executar('UPDATE sessoes SET encerrada_em = ? WHERE id_hash = ? AND encerrada_em IS NULL', agoraIso(ctx), sessaoHash);
}

export function login(ctx: Contexto, desafioId: string, assinatura: string): { cookie: string } {
  const d = conferirDesafio(ctx, 'login', desafioId, assinatura, null);
  const s = criarSessao(ctx, d.chaveVersao);
  evento(ctx, { atorTipo: 'dono', acao: 'login', resultado: 'ok', seguranca: true });
  return { cookie: s.cookie };
}

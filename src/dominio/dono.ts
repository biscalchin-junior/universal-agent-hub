// Dono: senha que assina o login (DS3 revista), chave de sessão que assina as ações (P-6 revista),
// desafios de uso único e códigos de recuperação (DS5).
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
  if (!/^[A-Za-z0-9_-]{22,64}$/.test(sal)) throw new ErroUAH('sal_invalido', 'Sal inválido.');
  if (!Number.isInteger(iteracoes) || iteracoes < ctx.config.limites.iteracoesPbkdf2 || iteracoes > 10_000_000) {
    throw new ErroUAH('iteracoes', 'Parâmetro de derivação inválido.');
  }
  validarEd25519(chavePublica);
}

function validarEd25519(chavePublica: string): void {
  if (!/^[A-Za-z0-9_-]{43}$/.test(chavePublica)) throw new ErroUAH('chave_invalida', 'Chave pública inválida.');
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

/** Troca de senha autorizada pela sessão aberta (ação do painel, P-6 revista). Encerra todas as sessões. */
export function trocarSenha(ctx: Contexto, chavePublica: string, sal: string, iteracoes: number): number {
  validarChavePublica(chavePublica, sal, iteracoes, ctx);
  const versao = novaChave(ctx, chavePublica, sal, iteracoes);
  criarAlerta(ctx, 'senha_trocada', 'A senha do painel foi trocada.');
  return versao;
}

// ---------- desafios ----------

export type TipoDesafio = 'login' | 'acao';

export interface CamposDoDesafio {
  tipo: TipoDesafio;
  id: string;
  emitido: string;
  validade: string;
  /** Login: chave pública da sessão que a senha está autorizando, e até quando ela vale. */
  chaveSessao?: string;
  sessaoAte?: string;
  /** Ação: id público da sessão cuja chave vai assinar. Ausente nas aprovações antigas, assinadas pela senha. */
  sessao?: string;
  ponta?: Ponta;
  acao?: string;
  dados?: unknown;
}

export function textoDoDesafio(campos: CamposDoDesafio): string {
  const linhas = ['UAH-ASSINATURA-1', `tipo: ${campos.tipo}`, `desafio: ${campos.id}`, `emitido: ${campos.emitido}`, `validade: ${campos.validade}`];
  if (campos.chaveSessao) linhas.push(`chave_sessao: ${campos.chaveSessao}`, `sessao_ate: ${campos.sessaoAte}`);
  if (campos.sessao) linhas.push(`sessao: ${campos.sessao}`);
  if (campos.ponta) linhas.push(`ponta: ${campos.ponta.seq}:${campos.ponta.hash}`);
  if (campos.acao) linhas.push(`acao: ${campos.acao}`);
  if (campos.dados !== undefined) linhas.push(`dados: ${jsonCanonico(campos.dados)}`);
  return linhas.join('\n');
}

/** Campos crus, sem interpretar nada: seguro para usar ANTES de conferir a assinatura. */
function camposDoTexto(texto: string): Record<string, string | undefined> {
  const campos: Record<string, string> = {};
  for (const linha of texto.split('\n').slice(1)) {
    const i = linha.indexOf(': ');
    campos[linha.slice(0, i)] = linha.slice(i + 2);
  }
  return campos;
}

export function lerTextoDoDesafio(texto: string): { tipo: string; id: string; validade: string; ponta?: Ponta; acao?: string; dados?: unknown } {
  const campos = camposDoTexto(texto);
  const p = campos.ponta?.split(':');
  return {
    tipo: campos.tipo!, id: campos.desafio!, validade: campos.validade!,
    ponta: p ? { seq: Number(p[0]), hash: p[1]! } : undefined,
    acao: campos.acao, dados: campos.dados ? JSON.parse(campos.dados) : undefined,
  };
}

function gravarDesafio(ctx: Contexto, tipo: TipoDesafio, sessaoHash: string | null, extras: Partial<CamposDoDesafio>): { id: string; texto: string } {
  const id = novoId('d', 18);
  const emitido = agoraIso(ctx);
  const validade = isoDe(ctx.agora() + ctx.config.limites.desafioMin * 60_000);
  const texto = textoDoDesafio({ tipo, id, emitido, validade, ...extras });
  ctx.banco.executar('INSERT INTO desafios (id, tipo, sessao_hash, texto, criado_em, expira_em) VALUES (?, ?, ?, ?, ?, ?)', id, tipo, sessaoHash, texto, emitido, validade);
  return { id, texto };
}

/** Desafio de login: a senha assina a chave pública da sessão e o prazo máximo dela (P-6 revista). */
export function criarDesafioDeLogin(ctx: Contexto, chaveSessao: string): { id: string; texto: string } {
  validarEd25519(chaveSessao);
  return gravarDesafio(ctx, 'login', null, { chaveSessao, sessaoAte: isoDe(ctx.agora() + ctx.config.limites.sessaoMaximaMin * 60_000) });
}

/** Desafio de ação: preso à sessão, à ponta do histórico e ao conteúdo exato da ação. */
export function criarDesafioDeAcao(ctx: Contexto, sessaoHash: string, acao: string, dados: unknown): { id: string; texto: string } {
  const k = chaveDaSessao(ctx, sessaoHash);
  if (!k) throw new ErroUAH('sem_sessao', 'Sessão vencida. Entre de novo.', 401);
  return gravarDesafio(ctx, 'acao', sessaoHash, { sessao: k.id, ponta: ponta(ctx.banco), acao, dados });
}

// ---------- chave da sessão ----------

interface ChaveSessao {
  id: string;
  sessao_hash: string;
  chave_publica: string;
  texto_login: string;
  assinatura_login: string;
  chave_versao: number;
}

function chaveDaSessao(ctx: Contexto, sessaoHash: string): ChaveSessao | undefined {
  return ctx.banco.um<ChaveSessao>('SELECT id, sessao_hash, chave_publica, texto_login, assinatura_login, chave_versao FROM chaves_sessao WHERE sessao_hash = ?', sessaoHash);
}

/**
 * Chave pública que pode ter assinado o texto de uma ação, ou null.
 * Com "sessao" no texto, confere a cadeia: a senha daquela época assinou o login, o login traz a chave da sessão
 * e a ação foi emitida dentro do prazo assinado. Sem "sessao" é aprovação antiga, assinada direto pela senha.
 */
export function chaveQueAssinou(ctx: Contexto, textoDaAcao: string, chaveVersao: number): string | null {
  const senha = chavePorVersao(ctx, chaveVersao);
  if (!senha) return null;
  const acao = camposDoTexto(textoDaAcao);
  if (acao.sessao === undefined) return senha.chave_publica;
  const k = ctx.banco.um<ChaveSessao>('SELECT id, sessao_hash, chave_publica, texto_login, assinatura_login, chave_versao FROM chaves_sessao WHERE id = ?', acao.sessao);
  if (!k || Number(k.chave_versao) !== chaveVersao || !assinaturaValida(senha.chave_publica, k.texto_login, k.assinatura_login)) return null;
  const login = camposDoTexto(k.texto_login);
  if (login.tipo !== 'login' || login.chave_sessao !== k.chave_publica || !login.emitido || !login.sessao_ate) return null;
  if (!acao.emitido || acao.emitido < login.emitido || acao.emitido >= login.sessao_ate) return null;
  return k.chave_publica;
}

export interface DesafioAssinado {
  texto: string;
  assinatura: string;
  chaveVersao: number;
  /** Id público da sessão que assinou (só nas ações). */
  sessao?: string;
  acao?: string;
  dados?: unknown;
  ponta?: Ponta;
}

/**
 * Consome o desafio (uso único, mesmo se a assinatura falhar) e confere a assinatura: a do login com a chave da
 * senha, a da ação com a chave da sessão (P-6 revista).
 * Senha errada no login: evento de segurança e alerta a partir de 5 erros seguidos (sem bloqueio total: P-8 revisto).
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
    if (tipo === 'acao') {
      const publica = chaveQueAssinou(ctx, d.texto, chave.versao);
      // Todo desafio de ação cita a sessão: a assinatura direta da senha não serve aqui.
      if (!camposDoTexto(d.texto).sessao || !publica || !assinaturaValida(publica, d.texto, String(assinatura))) {
        return recusar('assinatura_invalida', 'Assinatura inválida. Saia e entre de novo.');
      }
    } else if (!assinaturaValida(chave.chave_publica, d.texto, String(assinatura))) {
      const falhas = Number(ctx.banco.meta('falhas_seguidas') ?? '0') + 1;
      ctx.banco.definirMeta('falhas_seguidas', String(falhas));
      if (falhas >= 5) criarAlerta(ctx, 'senha_errada', `${falhas} tentativas seguidas com a senha errada no painel.`);
      evento(ctx, { atorTipo: 'dono', acao: 'login', resultado: 'recusado', seguranca: true, detalhe: { motivo: 'senha_errada', falhas_seguidas: falhas } });
      throw new ConfirmarELancar(new ErroSenhaErrada());
    } else {
      ctx.banco.definirMeta('falhas_seguidas', '0');
    }
    const lido = lerTextoDoDesafio(d.texto);
    if (lido.ponta && !ancoraExiste(ctx.banco, lido.ponta)) return recusar('ponta_inexistente', 'A assinatura cita um ponto do histórico que não existe.');
    return { texto: d.texto, assinatura: String(assinatura), chaveVersao: chave.versao, sessao: camposDoTexto(d.texto).sessao, acao: lido.acao, dados: lido.dados, ponta: lido.ponta };
  });
}

/** Senha errada não desfaz o registro da tentativa: a transação é confirmada e o erro sobe depois. */
export class ErroSenhaErrada extends ErroUAH {
  constructor() {
    super('senha_errada', 'Senha incorreta.', 401);
  }
}

// ---------- sessões ----------

/** Cria a sessão a partir do login assinado. Uma aba por vez: as outras sessões abertas são encerradas (P-6 revista). */
function criarSessao(ctx: Contexto, assinado: DesafioAssinado): { cookie: string; sessao: string } {
  const login = camposDoTexto(assinado.texto);
  // Desafio emitido por versão anterior do hub, sem a chave da sessão.
  if (!login.chave_sessao || !login.sessao_ate) throw new ErroUAH('desafio_antigo', 'Desafio inválido. Recarregue e tente de novo.', 401);
  const valor = randomBytes(32).toString('base64url');
  const hash = sha256Hex(valor);
  const id = novoId('s');
  const agora = agoraIso(ctx);
  ctx.banco.executar('UPDATE sessoes SET encerrada_em = ? WHERE encerrada_em IS NULL', agora);
  ctx.banco.executar('INSERT INTO sessoes (id_hash, criada_em, ultimo_uso, expira_max, chave_versao) VALUES (?, ?, ?, ?, ?)',
    hash, agora, agora, login.sessao_ate, assinado.chaveVersao);
  ctx.banco.executar('INSERT INTO chaves_sessao (id, sessao_hash, chave_publica, texto_login, assinatura_login, chave_versao, criada_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, hash, login.chave_sessao, assinado.texto, assinado.assinatura, assinado.chaveVersao, agora);
  ctx.banco.definirMeta('visita_anterior', ctx.banco.meta('ultima_visita') ?? '');
  ctx.banco.definirMeta('ultima_visita', agora);
  return { cookie: valor, sessao: id };
}

/**
 * Exige a sessão viva E o id público dela, que só a aba que entrou conhece. Outra aba do mesmo navegador manda o
 * mesmo cookie com o id antigo (ou nenhum): é recusada antes de renovar o tempo parado da sessão nova.
 */
export function exigirSessao(ctx: Contexto, cookie: string | undefined, idPublico: string | undefined, renovar = true): string {
  const k = cookie ? chaveDaSessao(ctx, sha256Hex(cookie)) : undefined;
  if (k && idPublico && k.id !== idPublico) {
    throw new ErroUAH('outra_aba', 'O painel foi aberto em outra aba. Para continuar aqui, entre de novo.', 401);
  }
  const s = k && k.id === idPublico ? conferirSessao(ctx, cookie, renovar) : null;
  if (!s) throw new ErroUAH('sem_sessao', 'Sessão vencida. Entre de novo.', 401);
  return s;
}

/** Confere o cookie (sozinho, ele não altera nada). Devolve o hash da sessão ou null. */
function conferirSessao(ctx: Contexto, cookie: string | undefined, renovar = true): string | null {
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
  // A consulta que a tela repete sozinha (sala ao vivo) não conta como uso: senão a sessão nunca venceria parada.
  if (renovar) ctx.banco.executar('UPDATE sessoes SET ultimo_uso = ? WHERE id_hash = ?', isoDe(agora), h);
  return h;
}

export function encerrarSessao(ctx: Contexto, sessaoHash: string): void {
  ctx.banco.executar('UPDATE sessoes SET encerrada_em = ? WHERE id_hash = ? AND encerrada_em IS NULL', agoraIso(ctx), sessaoHash);
}

export function login(ctx: Contexto, desafioId: string, assinatura: string): { cookie: string; sessao: string } {
  const d = conferirDesafio(ctx, 'login', desafioId, assinatura, null);
  return ctx.banco.transacao(() => {
    const s = criarSessao(ctx, d);
    evento(ctx, { atorTipo: 'dono', acao: 'login', resultado: 'ok', seguranca: true, detalhe: { sessao: s.sessao } });
    return s;
  });
}

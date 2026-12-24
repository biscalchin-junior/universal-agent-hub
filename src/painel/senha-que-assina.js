// "Senha que assina" (DS3 revista, alternativa A2). Roda no navegador do painel e nos testes (Node).
// A senha nunca sai daqui: vira um par de chaves Ed25519 por PBKDF2-SHA-256 com o sal guardado pelo hub.
// Só recursos nativos do WebCrypto, sem biblioteca.

const PREFIXO_PKCS8_ED25519 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);
export const TAMANHO_MINIMO_SENHA = 14;

function paraB64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deB64url(texto) {
  const b = atob(texto.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((texto.length + 3) % 4));
  const saida = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) saida[i] = b.charCodeAt(i);
  return saida;
}

export function novoSal() {
  return paraB64url(crypto.getRandomValues(new Uint8Array(16)));
}

/** Deriva o par de chaves. Devolve a chave privada (não exportável) e a pública em base64url. */
export async function derivarChaves(senha, sal, iteracoes) {
  if (typeof senha !== 'string' || senha.length < TAMANHO_MINIMO_SENHA) {
    throw new Error(`A senha precisa ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`);
  }
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const semente = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deB64url(sal), iterations: iteracoes }, base, 256),
  );
  const pkcs8 = new Uint8Array(PREFIXO_PKCS8_ED25519.length + 32);
  pkcs8.set(PREFIXO_PKCS8_ED25519);
  pkcs8.set(semente, PREFIXO_PKCS8_ED25519.length);
  const exportavel = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, true, ['sign']);
  const jwk = await crypto.subtle.exportKey('jwk', exportavel);
  const privada = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, false, ['sign']);
  semente.fill(0);
  pkcs8.fill(0);
  return { privada, publica: jwk.x };
}

export async function assinar(privada, texto) {
  const assinatura = await crypto.subtle.sign({ name: 'Ed25519' }, privada, new TextEncoder().encode(texto));
  return paraB64url(new Uint8Array(assinatura));
}

/**
 * Chave temporária da sessão (P-6 revista): sorteada no login, não exportável e só na memória da aba.
 * A senha assina a parte pública; depois é esta chave que assina cada ação.
 */
export async function criarChaveDaSessao() {
  const par = await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']);
  const publica = await crypto.subtle.exportKey('raw', par.publicKey);
  return { privada: par.privateKey, publica: paraB64url(new Uint8Array(publica)) };
}

const FORMATO_DO_LOGIN = [
  /^UAH-ASSINATURA-1$/, /^tipo: login$/, /^desafio: \S+$/, /^emitido: \S+$/, /^validade: \S+$/, /^chave_sessao: \S+$/, /^sessao_ate: \S+$/,
];

/**
 * A senha só assina o texto de login, no formato exato e com a chave criada nesta aba. Assim, um programa que se
 * passe pelo hub não consegue embutir uma aprovação no que a senha assina.
 */
export function ehDesafioDeLogin(texto, chavePublica) {
  const linhas = String(texto).split('\n');
  return linhas.length === FORMATO_DO_LOGIN.length && FORMATO_DO_LOGIN.every((f, i) => f.test(linhas[i]))
    && linhas[5] === `chave_sessao: ${chavePublica}`;
}

/** Igual ao jsonCanonico do hub (src/util.ts): a mesma informação gera sempre os mesmos bytes. */
function jsonCanonico(valor) {
  const ordenar = (v) => {
    if (Array.isArray(v)) return v.map(ordenar);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, ordenar(v[k])]));
  };
  return JSON.stringify(ordenar(valor));
}

/** Impressão digital do texto que está na tela, calculada aqui: a informada pelo hub não basta. */
async function impressaoDaTarefa(t) {
  const texto = jsonCanonico({ projeto: t.projeto_id, de: t.de_agente, para: t.para_agente, titulo: t.titulo, descricao: t.descricao });
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * O que o texto da ação tem de dizer, calculado só com o que o dono digitou (e) e com o que a tela mostrou (naTela:
 * a tarefa, a restauração ou a corrente). Acompanha o dadosDaAcao do hub (src/dominio/acoes.ts).
 */
export async function dadosEsperados(acao, e, naTela) {
  switch (acao) {
    case 'sala_criar': return { projeto: e.projeto, titulo: e.titulo.trim(), problema: e.problema.trim() };
    // naTela = a proposta que o dono leu: a sala nasce com esse texto.
    case 'proposta_aceitar': return { proposta: e.proposta, projeto: naTela.projeto_id, titulo: naTela.titulo, problema: naTela.resumo };
    case 'proposta_recusar': return { proposta: e.proposta, motivo: e.motivo.trim() };
    case 'sala_arquivos':
    case 'sala_leitura': return{ projeto: e.projeto, ligar: e.ligar === true };
    case 'sala_pausar':
    case 'sala_encerrar':
    case 'sala_recusar': return { sala: e.sala };
    // naTela = o texto da tarefa que o dono leu, com o destinatário escolhido.
    case 'sala_aprovar':
      return {
        sala: e.sala, projeto: naTela.projeto_id, de: naTela.de_agente, para: e.para, titulo: naTela.titulo,
        hash_conteudo: await impressaoDaTarefa({ ...naTela, para_agente: e.para }),
      };
    case 'sala_intervir': return { sala: e.sala, texto: e.texto.trim() };
    case 'sala_continuar': return { sala: e.sala, orientacao: e.orientacao.trim() };
    case 'decidir_tarefa':
      return {
        tarefa: naTela.id, projeto: naTela.projeto_id, de: naTela.de_agente, para: naTela.para_agente, titulo: naTela.titulo,
        hash_conteudo: await impressaoDaTarefa(naTela), decisao: e.decisao,
        motivo: e.decisao === 'recusar' ? e.motivo.trim().slice(0, 500) : '',
      };
    case 'criar_projeto': return { id: e.id, nome: e.nome.trim() };
    case 'arquivar_projeto': return { id: e.id };
    case 'criar_agente': return { id: e.id, nome: e.nome.trim(), tipo_cliente: e.tipo_cliente };
    case 'trocar_token': return { agente: e.agente };
    case 'revogar_token': return { token: e.token, motivo: e.motivo.trim() };
    case 'revogar_agente':
    case 'arquivar_agente': return { agente: e.agente, motivo: e.motivo.trim() };
    case 'definir_acesso':
      return {
        agente: e.agente, projeto: e.projeto, ler: e.ler === true, enviar_mensagem: e.enviar_mensagem === true,
        pedir_tarefa: e.pedir_tarefa === true, executar_tarefa: e.executar_tarefa === true, ativo: e.ativo === true,
      };
    case 'conectar_pasta':
      return {
        pasta: e.pasta, projeto: e.projeto, nome: e.nome.trim(),
        acessos: e.acessos.map((a) => ({
          agente: a.agente, ler: a.ler === true, enviar_mensagem: a.enviar_mensagem === true,
          pedir_tarefa: a.pedir_tarefa === true, executar_tarefa: a.executar_tarefa === true,
        })),
      };
    case 'escolher_pasta': return { modo: e.modo, pasta: e.modo === 'localizar' ? e.pasta : null };
    case 'marcar_alerta_visto': return { alerta: e.alerta };
    case 'marcar_retorno_visto': return { retorno: e.retorno };
    case 'responder_retorno': return { retorno: e.retorno, texto: e.texto.trim() };
    case 'trocar_senha': return { chave_publica: e.chave_publica, sal: e.sal, iteracoes: e.iteracoes };
    case 'gerar_chave_copias':
    case 'copia_agora':
    case 'ensaio_restauracao':
    case 'verificar_corrente': return {};
    case 'reancorar_corrente': return { seq_quebra: naTela.quebraEm, hash_encontrado: naTela.hashEncontrado, motivo: naTela.motivo };
    case 'confirmar_restauracao':
      return { numero: naTela.numero, ponta: naTela.ponta, ponta_quarentena: naTela.ponta_quarentena, computador_novo: naTela.computador_novo };
    default: throw new Error(`Ação desconhecida: ${acao}`);
  }
}

const FORMATO_DA_ACAO = [
  /^UAH-ASSINATURA-1$/, /^tipo: acao$/, /^desafio: \S+$/, /^emitido: \S+$/, /^validade: \S+$/, /^sessao: \S+$/,
  /^ponta: \d+:[0-9a-f]{64}$/, /^acao: \S+$/, /^dados: [^\n]+$/, // não `.`: ele para em U+2028/U+2029, que podem vir num texto colado
];

/** O texto é da ação clicada, desta aba (id da sessão) e com exatamente os dados esperados? */
export function ehDesafioDeAcao(texto, { desafio, sessao, acao, dados }) {
  const linhas = String(texto).split('\n');
  return linhas.length === FORMATO_DA_ACAO.length && FORMATO_DA_ACAO.every((f, i) => f.test(linhas[i]))
    && linhas[2] === `desafio: ${desafio}` && linhas[5] === `sessao: ${sessao}` && linhas[7] === `acao: ${acao}`
    && linhas[8] === `dados: ${jsonCanonico(dados)}`;
}

/**
 * Única forma de a aba assinar uma ação: confere o texto antes. Assim, uma tarefa trocada entre a leitura e o clique,
 * ou um programa que responda no lugar do hub, não consegue a assinatura de algo que o dono não viu.
 */
export async function assinarAcao(sessao, preparado, acao, entrada, naTela) {
  const dados = await dadosEsperados(acao, entrada, naTela);
  if (!ehDesafioDeAcao(preparado.texto, { desafio: preparado.desafio, sessao: sessao.id, acao, dados })) {
    throw new Error('o texto a assinar não corresponde ao que está na tela. Nada foi assinado nem executado. Abra esta tela de novo e confira antes de repetir.');
  }
  return assinar(sessao.privada, preparado.texto);
}

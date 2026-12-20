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

/** Atalho: deriva e assina numa só chamada (a chave some da memória ao fim). */
export async function assinarComSenha(senha, sal, iteracoes, texto) {
  const { privada } = await derivarChaves(senha, sal, iteracoes);
  return assinar(privada, texto);
}

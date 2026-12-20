// Cifra e assinatura das cópias (P-1 aprovada): X25519 + HKDF-SHA-256 + AES-256-GCM em blocos de 1 MiB,
// com assinatura Ed25519. Só recursos nativos do Node. A chave que ABRE as cópias só existe no papel.
import {
  createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync,
  hkdfSync, randomBytes, sign, verify, type KeyObject,
} from 'node:crypto';
import { base32, deBase32, digitoConferencia, jsonCanonico, sha256, sha256Hex } from '../util.ts';

export const MAGICO = Buffer.from('UAHBK1\n', 'utf8');
export const MAGICO_ASSINATURA = Buffer.from('UAHSIG1', 'utf8');
export const TAMANHO_BLOCO = 1024 * 1024;

const PKCS8_X25519 = Buffer.from('302e020100300506032b656e04220420', 'hex');

export function publicaX25519(raw: Buffer): KeyObject {
  return createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: raw.toString('base64url') }, format: 'jwk' });
}

export function privadaX25519(raw: Buffer): KeyObject {
  return createPrivateKey({ key: Buffer.concat([PKCS8_X25519, raw]), format: 'der', type: 'pkcs8' });
}

function rawPublica(k: KeyObject): Buffer {
  return Buffer.from(k.export({ format: 'jwk' }).x!, 'base64url');
}

function rawPrivada(k: KeyObject): Buffer {
  return Buffer.from(k.export({ format: 'jwk' }).d!, 'base64url');
}

// ---------- chave de papel ----------

/** Gera o par de cifra. A privada volta formatada para o papel e não é guardada em lugar nenhum. */
export function gerarParDeCifra(): { id: string; publica: string; papel: string } {
  const { publicKey, privateKey } = generateKeyPairSync('x25519');
  const pub = rawPublica(publicKey);
  const priv = rawPrivada(privateKey);
  const id = sha256Hex(pub).slice(0, 8).toUpperCase();
  const papel = formatarPapel(id, priv);
  priv.fill(0);
  return { id, publica: pub.toString('base64url'), papel };
}

/** uahbk-<ID>-XXXXY-XXXXY-...: 52 caracteres base32 em blocos de 4 + 1 dígito de conferência. */
export function formatarPapel(id: string, priv: Buffer): string {
  const corpo = base32(priv);
  const blocos = corpo.match(/.{1,4}/g)!.map((b) => b + digitoConferencia(b));
  return `UAHBK-${id}-${blocos.join('-')}`;
}

export function lerPapel(texto: string): { id: string; privada: Buffer } {
  const limpo = texto.trim().toUpperCase().replace(/\s+/g, '');
  const m = /^UAHBK-([0-9A-F]{8})-(.+)$/.exec(limpo);
  if (!m) throw new Error('Formato da chave de papel inválido (esperado UAHBK-<ID>-...).');
  const blocos = m[2]!.split('-');
  let corpo = '';
  blocos.forEach((b, i) => {
    const dados = b.slice(0, -1);
    if (digitoConferencia(dados.replace(/O/g, '0').replace(/[IL]/g, '1')) !== b.slice(-1)) {
      throw new Error(`Erro de transcrição no bloco ${i + 1} da chave de papel.`);
    }
    corpo += dados;
  });
  return { id: m[1]!, privada: deBase32(corpo, 32) };
}

// ---------- chave de assinatura (fica na conta do serviço) ----------

export function gerarParDeAssinatura(): { privadaDer: Buffer; publica: string } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { privadaDer: privateKey.export({ format: 'der', type: 'pkcs8' }) as Buffer, publica: rawPublica(publicKey).toString('base64url') };
}

export function impressaoDigitalDaAssinatura(publica: string): string {
  return sha256Hex(Buffer.from(publica, 'base64url')).slice(0, 32).toUpperCase().match(/.{4}/g)!.join('-');
}

function chaveAssinaturaDeDer(der: Buffer): KeyObject {
  return createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
}

export function publicaEd25519(raw: string): KeyObject {
  return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw }, format: 'jwk' });
}

// ---------- formato do arquivo ----------

export interface CabecalhoCopia {
  formato: 1;
  numero: number;
  criada_em: string;
  hub_versao: string;
  instalacao_id: string;
  ponta: { seq: number; hash: string };
  chave_cifra_id: string;
  assinatura_publica: string;
  efemera: string;
  sal: string;
  tamanho_bloco: number;
  total_bytes: number;
  contagens: Record<string, number>;
}

function derivarChave(compartilhado: Buffer, sal: Buffer, efemera: Buffer, destinatario: Buffer): Buffer {
  const info = Buffer.concat([Buffer.from('UAHBK1 AES-256-GCM'), efemera, destinatario]);
  return Buffer.from(hkdfSync('sha256', compartilhado, sal, info, 32));
}

function nonce(indice: number): Buffer {
  const n = Buffer.alloc(12);
  n.writeBigUInt64BE(BigInt(indice), 4);
  return n;
}

function aad(hashCabecalho: Buffer, indice: number, ultimo: boolean): Buffer {
  const b = Buffer.alloc(5);
  b.writeUInt32BE(indice, 0);
  b.writeUInt8(ultimo ? 1 : 0, 4);
  return Buffer.concat([hashCabecalho, b]);
}

/** Cifra os bytes do retrato do banco e assina o arquivo inteiro. */
export function cifrarCopia(
  dados: Buffer,
  meta: Omit<CabecalhoCopia, 'formato' | 'efemera' | 'sal' | 'tamanho_bloco' | 'total_bytes' | 'assinatura_publica'>,
  publicaCifra: string,
  assinaturaDer: Buffer,
): Buffer {
  const destinatario = Buffer.from(publicaCifra, 'base64url');
  const efemera = generateKeyPairSync('x25519');
  const efemeraRaw = rawPublica(efemera.publicKey);
  const sal = randomBytes(32);
  const compartilhado = diffieHellman({ privateKey: efemera.privateKey, publicKey: publicaX25519(destinatario) });
  const chave = derivarChave(compartilhado, sal, efemeraRaw, destinatario);
  compartilhado.fill(0);
  const chaveAss = chaveAssinaturaDeDer(assinaturaDer);
  const cab: CabecalhoCopia = {
    ...meta, formato: 1, efemera: efemeraRaw.toString('base64url'), sal: sal.toString('base64url'),
    tamanho_bloco: TAMANHO_BLOCO, total_bytes: dados.length,
    assinatura_publica: rawPublica(createPublicKey(chaveAss)).toString('base64url'),
  };
  const cabBytes = Buffer.from(jsonCanonico(cab), 'utf8');
  const hashCab = sha256(cabBytes);
  const partes: Buffer[] = [MAGICO, u32(cabBytes.length), cabBytes];
  const total = Math.max(1, Math.ceil(dados.length / TAMANHO_BLOCO));
  for (let i = 0; i < total; i++) {
    const bloco = dados.subarray(i * TAMANHO_BLOCO, (i + 1) * TAMANHO_BLOCO);
    const ultimo = i === total - 1;
    const c = createCipheriv('aes-256-gcm', chave, nonce(i));
    c.setAAD(aad(hashCab, i, ultimo));
    const cifrado = Buffer.concat([c.update(bloco), c.final(), c.getAuthTag()]);
    partes.push(u32(cifrado.length), cifrado);
  }
  chave.fill(0);
  const corpo = Buffer.concat(partes);
  const assinatura = sign(null, Buffer.concat([Buffer.from('UAHBK-ASSINATURA-1'), sha256(corpo)]), chaveAss);
  return Buffer.concat([corpo, MAGICO_ASSINATURA, assinatura]);
}

function u32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n, 0);
  return b;
}

export interface CopiaConferida {
  cabecalho: CabecalhoCopia;
  impressaoDigital: string;
  corpo: Buffer;
}

/** Confere estrutura e assinatura SEM abrir (a privada de cifra não existe no notebook). */
export function conferirCopia(arquivo: Buffer, assinaturaPublicaConfiavel: string | null): CopiaConferida {
  if (arquivo.length < MAGICO.length + 4 + MAGICO_ASSINATURA.length + 64 || !arquivo.subarray(0, MAGICO.length).equals(MAGICO)) {
    throw new Error('Arquivo não é uma cópia do UAH.');
  }
  const fimCorpo = arquivo.length - 64 - MAGICO_ASSINATURA.length;
  if (!arquivo.subarray(fimCorpo, fimCorpo + MAGICO_ASSINATURA.length).equals(MAGICO_ASSINATURA)) throw new Error('Cópia sem assinatura.');
  const corpo = arquivo.subarray(0, fimCorpo);
  const assinatura = arquivo.subarray(fimCorpo + MAGICO_ASSINATURA.length);
  const tamCab = corpo.readUInt32BE(MAGICO.length);
  const cabBytes = corpo.subarray(MAGICO.length + 4, MAGICO.length + 4 + tamCab);
  let cab: CabecalhoCopia;
  try {
    cab = JSON.parse(cabBytes.toString('utf8'));
  } catch {
    throw new Error('Cabeçalho da cópia ilegível.');
  }
  const publica = assinaturaPublicaConfiavel ?? cab.assinatura_publica;
  if (assinaturaPublicaConfiavel && cab.assinatura_publica !== assinaturaPublicaConfiavel) {
    throw new Error('Cópia assinada por outra chave (origem não reconhecida).');
  }
  const ok = verify(null, Buffer.concat([Buffer.from('UAHBK-ASSINATURA-1'), sha256(corpo)]), publicaEd25519(publica), assinatura);
  if (!ok) throw new Error('Assinatura da cópia inválida.');
  return { cabecalho: cab, impressaoDigital: sha256Hex(arquivo), corpo };
}

/** Abre a cópia com a chave de papel, bloco a bloco; qualquer bloco fora do lugar aborta. */
export function decifrarCopia(arquivo: Buffer, papel: string, assinaturaPublicaConfiavel: string | null): { cabecalho: CabecalhoCopia; dados: Buffer } {
  const { cabecalho: cab, corpo } = conferirCopia(arquivo, assinaturaPublicaConfiavel);
  const { id, privada } = lerPapel(papel);
  if (id !== cab.chave_cifra_id) throw new Error(`Esta cópia abre com a chave de papel ${cab.chave_cifra_id}, não com a ${id}.`);
  const priv = privadaX25519(privada);
  privada.fill(0);
  const efemera = Buffer.from(cab.efemera, 'base64url');
  const destinatario = rawPublica(createPublicKey(priv));
  const compartilhado = diffieHellman({ privateKey: priv, publicKey: publicaX25519(efemera) });
  const chave = derivarChave(compartilhado, Buffer.from(cab.sal, 'base64url'), efemera, destinatario);
  compartilhado.fill(0);
  const tamCab = corpo.readUInt32BE(MAGICO.length);
  const cabBytes = corpo.subarray(MAGICO.length + 4, MAGICO.length + 4 + tamCab);
  const hashCab = sha256(cabBytes);
  let pos = MAGICO.length + 4 + tamCab;
  const total = Math.max(1, Math.ceil(cab.total_bytes / cab.tamanho_bloco));
  const saida: Buffer[] = [];
  try {
    for (let i = 0; i < total; i++) {
      if (pos + 4 > corpo.length) throw new Error('Cópia cortada.');
      const tam = corpo.readUInt32BE(pos);
      pos += 4;
      const bloco = corpo.subarray(pos, pos + tam);
      pos += tam;
      if (bloco.length !== tam || tam < 16) throw new Error('Bloco incompleto.');
      const d = createDecipheriv('aes-256-gcm', chave, nonce(i));
      d.setAAD(aad(hashCab, i, i === total - 1));
      d.setAuthTag(bloco.subarray(tam - 16));
      saida.push(Buffer.concat([d.update(bloco.subarray(0, tam - 16)), d.final()]));
    }
    if (pos !== corpo.length) throw new Error('Dados sobrando depois do último bloco.');
  } catch (e) {
    throw new Error(`Cópia não abre: ${(e as Error).message.includes('auth') ? 'chave errada ou bloco alterado' : (e as Error).message}`);
  } finally {
    chave.fill(0);
  }
  const dados = Buffer.concat(saida);
  if (dados.length !== cab.total_bytes) throw new Error('Tamanho decifrado diferente do cabeçalho.');
  return { cabecalho: cab, dados };
}

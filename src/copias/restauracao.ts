// Restauração (DS7): iniciada pelo dono na linha de comando (exige acesso aos dados do serviço),
// com a chave de papel. O banco atual vai para a quarentena e NUNCA é apagado. O hub sobe em
// somente leitura até o dono entrar no painel e confirmar (DS6 ressalva 1).
import { chmodSync, copyFileSync, existsSync,mkdirSync, readdirSync, renameSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Banco, BancoDeOutroModo, BancoMaisNovo } from '../db/banco.ts';
import type { Migracao } from '../db/schema.ts';
import type { Config } from '../config.ts';
import { ancoraExiste, ponta, registrar, verificarCorrente } from '../dominio/auditoria.ts';
import { decifrarCopia, impressaoDigitalDaAssinatura, conferirCopia } from './cifra.ts';
import { isoDe } from '../util.ts';
import { RE_ARQUIVO_COPIA } from './copias.ts';

export interface PedidoRestauracao {
  config: Config;
  arquivo: string;
  papel: string;
  computadorNovo: boolean;
  /** Impressão digital da chave de assinatura anotada no papel (obrigatória se o banco atual não abrir). */
  impressaoDigitalPapel?: string;
  aceitarDivergencia?: boolean;
  agora?: number;
  /** Testes: passos de atualização do banco de mentira (F-20). */
  migracoes?: readonly Migracao[];
  /** Testes: troca a marcação "somente leitura" dos arquivos da quarentena (F-18). */
  proteger?: (arquivo: string) => void;
}

export interface ResultadoRestauracao {
  numero: number;
  ponta: { seq: number; hash: string };
  quarentena: string | null;
  avisos: string[];
}

export function restaurar(p: PedidoRestauracao): ResultadoRestauracao {
  const agora = p.agora ?? Date.now();
  const pastaDados = p.config.pastaDados;
  const caminhoBanco = join(pastaDados, 'uah.db');
  const avisos: string[] = [];
  const bruto = readFileSync(p.arquivo);

  // 1. Autenticidade antes de abrir (P-1): chave de assinatura do banco atual ou a impressão digital do papel.
  let atual: Banco | null = null;
  let publicaConfiavel: string | null = null;
  if (existsSync(caminhoBanco)) {
    try {
      // Só leitura: o banco que vai para a quarentena não é atualizado nem alterado.
      atual = new Banco({ caminho: caminhoBanco, modo: p.config.modo, somenteLeitura: true, migracoes: p.migracoes });
      publicaConfiavel = atual.meta('copias_assinatura_publica');
    } catch (e) {
      // Banco são, só que de outro hub: não é corrompido, então nada de quarentena (F-20).
      if (e instanceof BancoMaisNovo || e instanceof BancoDeOutroModo) throw e;
      avisos.push(`O banco atual não abre (${(e as Error).message}); a comparação usa só a impressão digital do papel.`);
      atual = null;
    }
  }
  const conf = conferirCopia(bruto, publicaConfiavel);
  if (!publicaConfiavel) {
    if (!p.impressaoDigitalPapel) throw new Error('Sem banco atual: informe a impressão digital da chave de assinatura anotada no papel.');
    const fp = impressaoDigitalDaAssinatura(conf.cabecalho.assinatura_publica);
    if (fp.replace(/-/g, '') !== p.impressaoDigitalPapel.toUpperCase().replace(/[-\s]/g, '')) {
      throw new Error('A impressão digital da cópia não confere com a do papel: origem não reconhecida.');
    }
  }

  // 2. Decifra bloco a bloco num temporário da conta do serviço.
  const pastaTemp = join(pastaDados, 'restauracao');
  mkdirSync(pastaTemp, { recursive: true });
  const temp = join(pastaTemp, `restaurado-${agora}.db`);
  const original = join(pastaTemp, `original-${agora}.db`);
  const retratos = join(pastaDados, 'retratos');
  const { cabecalho, dados } = decifrarCopia(bruto, p.papel, publicaConfiavel);
  writeFileSync(temp, dados);
  dados.fill(0);

  try {
    // 3. Integridade do SQLite e corrente da cópia. Só leitura: atualizar grava um evento e mudaria a ponta (F-20).
    const restaurado = new Banco({ caminho: temp, modo: p.config.modo, somenteLeitura: true, migracoes: p.migracoes });
    const vc = verificarCorrente(restaurado);
    const pontaRest = ponta(restaurado);
    restaurado.fechar();
    if (!vc.ok) throw new Error(`A corrente do histórico dentro da cópia está quebrada (evento ${vc.quebraEm}).`);
    if (pontaRest.seq !== cabecalho.ponta.seq || pontaRest.hash !== cabecalho.ponta.hash) throw new Error('A ponta da cópia difere do cabeçalho assinado.');

    // 4. Retrocesso: a corrente da cópia tem de ser o começo da corrente atual.
    let pontaAtual: { seq: number; hash: string } | null = null;
    if (atual) {
      pontaAtual = ponta(atual);
      if (!ancoraExiste(atual, pontaRest)) {
        const msg = 'A corrente da cópia NÃO é o começo da corrente atual: o banco atual foi mexido ou a cópia não é deste histórico.';
        if (!p.aceitarDivergencia) throw new Error(`${msg} Use --aceitar-divergencia só se tiver certeza.`);
        avisos.push(msg);
      }
      const fora = pontaAtual.seq - pontaRest.seq;
      if (fora > 0) avisos.push(`${fora} evento(s) posteriores à cópia ficarão só na quarentena.`);
      atual.fechar();
      atual = null;
    }

    // 4b. Cópia de versão antiga é atualizada antes da troca: se falhar, nada foi trocado (F-20).
    copyFileSync(temp, original);
    new Banco({ caminho: temp, modo: p.config.modo, migracoes: p.migracoes, atualizar: { pastaRetratos: retratos, agora } }).fechar();

    // 5. Quarentena primeiro (nada é apagado), depois a troca.
    let quarentena: string | null = null;
    // F-18: o banco antigo fica só para leitura. Falhar nisso não desfaz a restauração: vira alerta no painel.
    const desprotegidos: string[] = [];
    const proteger = p.proteger ?? ((arquivo: string) => chmodSync(arquivo, 0o444));
    if (existsSync(caminhoBanco)) {
      quarentena = join(pastaDados, 'quarentena', isoDe(agora).replace(/[:.]/g, '-'));
      mkdirSync(quarentena, { recursive: true });
      for (const suf of ['', '-wal', '-shm']) {
        if (!existsSync(caminhoBanco + suf)) continue;
        const guardado = join(quarentena, 'uah.db' + suf);
        renameSync(caminhoBanco + suf, guardado);
        try { proteger(guardado); } catch { desprotegidos.push(guardado); }
      }
    }
    const alertaDeProtecao = desprotegidos.length
      ? `O banco antigo não pôde ser marcado como somente leitura: ${desprotegidos.join(', ')}. Marque nas propriedades do arquivo.`
      : null;
    if (alertaDeProtecao) avisos.push(alertaDeProtecao);
    // O retrato em claro do ensaio semanal passa a ser o da cópia restaurada (o anterior era da linha que saiu).
    mkdirSync(retratos, { recursive: true });
    renameSync(original, join(retratos, 'ultimo-retrato.db'));
    renameSync(temp, caminhoBanco);

    // 5b. Cópias posteriores à restaurada pertencem à linha do tempo que foi para a quarentena:
    // saem da pasta de entrega para uma subpasta (nada é apagado) e não confundem a numeração nem o ensaio.
    const pastaEntrega = p.config.pastaEntregaCopias;
    if (pastaEntrega && existsSync(pastaEntrega)) {
      const posteriores = readdirSync(pastaEntrega).filter((n) => {
        const m = RE_ARQUIVO_COPIA.exec(n);
        return !!m && Number(m[1]) > cabecalho.numero;
      });
      if (posteriores.length) {
        const destino = join(pastaEntrega, `quarentena-${isoDe(agora).replace(/[:.]/g, '-')}`);
        mkdirSync(destino, { recursive: true });
        for (const n of posteriores) renameSync(join(pastaEntrega, n), join(destino, n));
        avisos.push(`${posteriores.length} cópia(s) posteriores à restaurada foram movidas para ${destino}.`);
      }
    }

    // 6. Hub em somente leitura até a confirmação assinada do dono.
    const novo = new Banco({ caminho: caminhoBanco, modo: p.config.modo, migracoes: p.migracoes });
    try {
      // O retrato foi tirado antes de a própria cópia ser registrada: registra agora, para a âncora e o ensaio.
      if (!novo.um('SELECT 1 FROM copias WHERE numero = ?', cabecalho.numero)) {
        novo.executar('INSERT INTO copias (numero, arquivo, criada_em, impressao_digital, ponta_seq, ponta_hash, chave_cifra_id, contagens, tamanho) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          cabecalho.numero, basename(p.arquivo), cabecalho.criada_em, conf.impressaoDigital, cabecalho.ponta.seq, cabecalho.ponta.hash,
          cabecalho.chave_cifra_id, JSON.stringify(cabecalho.contagens), bruto.length);
        novo.definirMeta('ultima_copia_em', cabecalho.criada_em);
      }
      const pendente = {
        numero: cabecalho.numero, arquivo: p.arquivo.split(/[\\/]/).pop(), ponta: pontaRest, quarentena,
        ponta_quarentena: pontaAtual, computador_novo: p.computadorNovo, avisos,
      };
      // A restauração roda com o hub parado: o alerta fica gravado para o painel mostrar depois.
      if (alertaDeProtecao) novo.executar('INSERT INTO alertas (tipo, texto, criado_em) VALUES (?, ?, ?)', 'quarentena_sem_protecao', alertaDeProtecao, isoDe(agora));
      novo.definirMeta('restauracao_pendente',JSON.stringify(pendente));
      novo.definirMeta('somente_leitura', 'restauração aplicada: aguardando a confirmação do dono no painel');
      novo.executar('UPDATE sessoes SET encerrada_em = ? WHERE encerrada_em IS NULL', isoDe(agora));
      registrar(novo, agora, { atorTipo: 'hub', acao: 'restauracao_aplicada', resultado: 'ok', seguranca: true,
        detalhe: { numero: cabecalho.numero, ponta_copia: pontaRest, ponta_quarentena: pontaAtual, quarentena: quarentena ? 'sim' : 'nao', computador_novo: p.computadorNovo } });
    } finally {
      novo.fechar();
    }
    return { numero: cabecalho.numero, ponta: pontaRest, quarentena, avisos };
  } finally {
    atual?.fechar();
    for (const f of [original, temp, `${temp}-wal`, `${temp}-shm`]) rmSync(f, { force: true });
  }
}

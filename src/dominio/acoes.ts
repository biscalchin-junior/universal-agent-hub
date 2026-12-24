// Ações do painel (P-6 revista): TODA ação que altera o estado exige assinatura nova, feita pela chave da sessão
// que a senha autorizou no login e vinculada ao conteúdo exato da ação. O que executa é o que foi assinado
// (os "dados" do texto assinado).
import { ErroUAH, MSG } from './erros.ts';
import { evento, motivoSomenteLeitura, sairSomenteLeitura, type Contexto } from './contexto.ts';
import { conferirDesafio, criarDesafioDeAcao, trocarSenha, chaveAtual } from './dono.ts';
import { criarProjeto, arquivarProjeto, definirAcesso, obterProjeto } from './projetos.ts';
import { criarAgente, trocarToken, revogarToken, revogarTodosDoAgente, arquivarAgente } from './agentes.ts';
import { dadosDaDecisao, gravarDecisao } from './tarefas.ts';
import { conferirResposta, gravarResposta, haRetornoNaoVisto, marcarRetornoVisto } from './retornos.ts';
import { verificarCorrente, ponta as pontaAtual } from './auditoria.ts';
import { fazerCopia, ensaioDeRestauracao, gerarChaveDeCifra } from '../copias/copias.ts';
import { RE_SLUG } from './filtro.ts';
import type { Coordenador } from './coordenador.ts';
import type { FilaDeFalas } from './fila-de-falas.ts';
import type { UsoDasAssinaturas } from './uso.ts';
import type { ConexoesDePastas, DadosDaConexao, ModoDeEscolha } from './conexoes.ts';
import {
  conferirNovaSala, conferirOrientacao, continuarSala, criarSala, definirArquivos, definirLeitura,encerrarSalasDoProjeto, obterSala, pausarSala,
  recuperarSalas, registrarIntervencao,
} from './salas.ts';
import { aceitarProposta, conferirMotivo, propostaPendente, recusarProposta, recusarPropostasDoProjeto } from './propostas.ts';
import { aprovarSala, dadosDaAprovacao, encerrarSalaETarefa, recusarSala } from './decisao.ts';

type Entrada = Record<string, unknown>;

/** O que as ações da sala precisam do hub: o condutor e a fila por onde o vigia busca e entrega as falas. */
export interface Conducao {
  coordenador: Coordenador;
  /** Ausente só nos testes com provedores falsos. */
  fila?: FilaDeFalas;
  /** Uso das assinaturas (F-32), que chega pelo mesmo vigia. */
  uso: UsoDasAssinaturas;
  /** Conexão de pastas (F-24), também pelo vigia. */
  conexoes: ConexoesDePastas;
}

/** Estas pedem fala a um modelo: sem o vigia, a sala só pausaria. */
function exigirVigia(sala: Conducao): void {
  if (sala.fila && !sala.fila.vigiaLigado) {
    throw new ErroUAH('vigia_desligado', 'O vigia não está ligado: abra o vigiar-uah.cmd, espere alguns segundos e tente de novo.', 409);
  }
}

const PERMITIDAS_EM_SOMENTE_LEITURA = new Set(['confirmar_restauracao', 'reancorar_corrente', 'verificar_corrente', 'marcar_alerta_visto']);

function texto(v: unknown, campo: string, max = 300): string {
  if (typeof v !== 'string') throw new ErroUAH('entrada', `Campo "${campo}" ausente.`);
  if (v.length > max) throw new ErroUAH('entrada', `Campo "${campo}" grande demais.`);
  return v;
}

function slug(v: unknown, campo: string): string {
  const s = texto(v, campo, 48);
  if (!RE_SLUG.test(s)) throw new ErroUAH('entrada', `Campo "${campo}" inválido.`);
  return s;
}

function booleano(v: unknown): boolean {
  return v === true;
}

/** Calcula, no servidor, os dados exatos que o dono vai assinar. */
function dadosDaAcao(ctx: Contexto, acao: string, e: Entrada, sala: Conducao): unknown {
  switch (acao) {
    case 'sala_criar': {
      exigirVigia(sala);
      const n = conferirNovaSala(ctx, {
        projeto: slug(e.projeto, 'projeto'), titulo: texto(e.titulo, 'titulo'), problema: texto(e.problema, 'problema', 20_000),
      });
      return { projeto: n.projeto, titulo: n.titulo, problema: n.problema };
    }
    case 'proposta_aceitar': {
      exigirVigia(sala);
      const p = propostaPendente(ctx, texto(e.proposta, 'proposta', 48));
      const n = conferirNovaSala(ctx, { projeto: p.projeto_id, titulo: p.titulo, problema: p.resumo });
      return { proposta: p.id, projeto: n.projeto, titulo: n.titulo, problema: n.problema };
    }
    case 'proposta_recusar':
      return { proposta: propostaPendente(ctx, texto(e.proposta, 'proposta', 48)).id, motivo: conferirMotivo(texto(e.motivo, 'motivo', 1000)) };
    case 'sala_arquivos':
    case 'sala_leitura': {
      const p = obterProjeto(ctx, slug(e.projeto, 'projeto'));
      if (!p || p.arquivado_em) throw new ErroUAH('nao_encontrado', MSG.projeto, 404);
      return { projeto: p.id, ligar: booleano(e.ligar) };
    }
    case 'sala_pausar':
    case 'sala_encerrar':
    case 'sala_recusar':
      return { sala: obterSala(ctx, texto(e.sala, 'sala', 48)).id };
    case 'sala_aprovar':
      return dadosDaAprovacao(ctx, texto(e.sala, 'sala', 48), slug(e.para, 'para'));
    case 'sala_intervir':
      return { sala: obterSala(ctx, texto(e.sala, 'sala', 48)).id, texto: conferirOrientacao(texto(e.texto, 'texto', 10_000)) };
    case 'sala_continuar': {
      exigirVigia(sala);
      const orientacao = texto(e.orientacao, 'orientacao', 10_000);
      return { sala: obterSala(ctx, texto(e.sala, 'sala', 48)).id, orientacao: orientacao.trim() ? conferirOrientacao(orientacao) : '' };
    }
    case 'decidir_tarefa': {
      const decisao = e.decisao === 'aprovar' ? 'aprovar' : e.decisao === 'recusar' ? 'recusar' : null;
      if (!decisao) throw new ErroUAH('entrada', 'Decisão inválida.');
      return dadosDaDecisao(ctx, texto(e.tarefa, 'tarefa', 64), decisao, typeof e.motivo === 'string' ? e.motivo : '');
    }
    case 'criar_projeto':
      return { id: slug(e.id, 'id'), nome: texto(e.nome, 'nome', 120).trim() };
    case 'arquivar_projeto':
      return { id: slug(e.id, 'id') };
    case 'criar_agente':
      return { id: slug(e.id, 'id'), nome: texto(e.nome, 'nome', 80).trim(), tipo_cliente: slug(e.tipo_cliente, 'tipo_cliente') };
    case 'trocar_token':
      return { agente: slug(e.agente, 'agente') };
    case 'revogar_token':
      return { token: texto(e.token, 'token', 16), motivo: texto(e.motivo, 'motivo').trim() };
    case 'revogar_agente':
    case 'arquivar_agente':
      return { agente: slug(e.agente, 'agente'), motivo: texto(e.motivo, 'motivo').trim() };
    case 'definir_acesso':
      return {
        agente: slug(e.agente, 'agente'), projeto: slug(e.projeto, 'projeto'),
        ler: booleano(e.ler), enviar_mensagem: booleano(e.enviar_mensagem), pedir_tarefa: booleano(e.pedir_tarefa),
        executar_tarefa: booleano(e.executar_tarefa), ativo: booleano(e.ativo),
      };
    case 'conectar_pasta':
      return sala.conexoes.conferir(e);
    case 'escolher_pasta':
      return sala.conexoes.conferirEscolha(e);
    case 'marcar_alerta_visto': {
      const id = Number(e.alerta);
      if (!Number.isInteger(id) || !ctx.banco.um('SELECT 1 FROM alertas WHERE id = ? AND visto_em IS NULL', id)) throw new ErroUAH('entrada', 'Alerta inválido.');
      return { alerta: id };
    }
    case 'marcar_retorno_visto': {
      const id = Number(e.retorno);
      if (!haRetornoNaoVisto(ctx, id)) throw new ErroUAH('entrada', 'Este aviso já foi visto ou não existe.');
      return { retorno: id };
    }
    case 'responder_retorno':
      return conferirResposta(ctx, Number(e.retorno), texto(e.texto, 'texto', 20_000));
    case 'trocar_senha':
      return { chave_publica: texto(e.chave_publica, 'chave_publica', 64), sal: texto(e.sal, 'sal', 64), iteracoes: Number(e.iteracoes) };
    case 'gerar_chave_copias':
    case 'copia_agora':
    case 'ensaio_restauracao':
    case 'verificar_corrente':
      return {};
    case 'reancorar_corrente': {
      const v = verificarCorrente(ctx.banco);
      if (v.ok || !v.quebraEm) throw new ErroUAH('entrada', 'A corrente está íntegra: nada a reancorar.');
      const linha = ctx.banco.um<{ hash: string }>('SELECT hash FROM eventos WHERE seq = ?', v.quebraEm);
      if (!linha) throw new ErroUAH('entrada', 'A quebra é um buraco na sequência: só a restauração resolve.');
      return { seq_quebra: v.quebraEm, hash_encontrado: linha.hash, motivo: v.motivo };
    }
    case 'confirmar_restauracao': {
      const p = ctx.banco.meta('restauracao_pendente');
      if (!p) throw new ErroUAH('entrada', 'Não há restauração aguardando confirmação.');
      const r = JSON.parse(p);
      return { numero: r.numero, ponta: r.ponta, ponta_quarentena: r.ponta_quarentena, computador_novo: r.computador_novo };
    }
    default:
      throw new ErroUAH('acao_desconhecida', 'Ação desconhecida.');
  }
}

export function prepararAcao(ctx: Contexto, sessaoHash: string, acao: string, entrada: Entrada, sala: Conducao): { desafio: string; texto: string } {
  if (motivoSomenteLeitura(ctx) && !PERMITIDAS_EM_SOMENTE_LEITURA.has(acao)) {
    throw new ErroUAH('somente_leitura', 'Hub em modo somente leitura: só verificação, reancoragem e confirmação de restauração.', 423);
  }
  const dados = dadosDaAcao(ctx, acao, entrada, sala);
  const d = criarDesafioDeAcao(ctx, sessaoHash, acao, dados);
  return { desafio: d.id, texto: d.texto };
}

export async function executarAcao(ctx: Contexto, sessaoHash: string, desafioId: string, assinatura: string, sala: Conducao): Promise<Record<string, unknown>> {
  const a = conferirDesafio(ctx, 'acao', desafioId, assinatura, sessaoHash);
  const acao = a.acao!;
  if (motivoSomenteLeitura(ctx) && !PERMITIDAS_EM_SOMENTE_LEITURA.has(acao)) {
    throw new ErroUAH('somente_leitura', 'Hub em modo somente leitura.', 423);
  }
  const d = a.dados as Record<string, any>;
  const registro = (extra: Record<string, unknown> = {}, projetoId?: string) =>
    evento(ctx, { atorTipo: 'dono', projetoId: projetoId ?? null, acao: `painel_${acao}`, resultado: 'ok', seguranca: true,
      detalhe: { desafio: desafioId, assinatura: a.assinatura, origem: 'chave_da_sessao', sessao: a.sessao, chave_versao: a.chaveVersao, ...extra } });

  /** Ato do dono sobre uma sala: grava a ação e o registro juntos e só depois mexe nas chamadas em andamento. */
  const naSala = (fn: () => string): string =>
    ctx.banco.transacao(() => {
      const s = obterSala(ctx, fn());
      registro({ sala: s.id }, s.projeto_id);
      return s.id;
    });

  /** Sala que parou no meio por causa do modo somente leitura volta pausada, para o dono poder continuar. */
  const voltarAEscrever = () => {
    sairSomenteLeitura(ctx);
    recuperarSalas(ctx, 'somente_leitura', (id) => sala.coordenador.estaRodando(id));
  };

  switch (acao) {
    case 'sala_criar': {
      const id = naSala(() => criarSala(ctx, { projeto: d.projeto, titulo: d.titulo, problema: d.problema }).id);
      sala.coordenador.conduzir(id);
      return { sala: id };
    }
    case 'proposta_aceitar': {
      const id = naSala(() => aceitarProposta(ctx, d.proposta, { projeto: d.projeto, titulo: d.titulo, problema: d.problema }).id);
      sala.coordenador.conduzir(id);
      return { sala: id };
    }
    case 'proposta_recusar':
      return ctx.banco.transacao(() => {
        const projeto = propostaPendente(ctx, d.proposta).projeto_id;
        recusarProposta(ctx, d.proposta, d.motivo);
        registro({ proposta: d.proposta }, projeto);
        return { ok: true };
      });
    case 'sala_leitura':
      return ctx.banco.transacao(() => {
        definirLeitura(ctx, d.projeto, d.ligar === true);
        registro({ ligar: d.ligar === true }, d.projeto);
        return { ok: true };
      });
    case 'sala_arquivos':
      return ctx.banco.transacao(() => {
        definirArquivos(ctx, d.projeto, d.ligar === true);
        registro({ ligar: d.ligar === true }, d.projeto);
        return { ok: true };
      });
    case 'sala_continuar': {
      const id = naSala(() => continuarSala(ctx, d.sala, d.orientacao).id);
      sala.coordenador.conduzir(id);
      return { sala: id };
    }
    case 'sala_pausar':
    case 'sala_encerrar': {
      const id = naSala(() => (acao === 'sala_pausar' ? pausarSala(ctx, d.sala) : encerrarSalaETarefa(ctx, d.sala)).id);
      sala.coordenador.cancelar(id);
      return { sala: id };
    }
    case 'sala_recusar':
      return { sala: naSala(() => recusarSala(ctx, d.sala).id) };
    case 'sala_aprovar':
      return ctx.banco.transacao(() => {
        const r = aprovarSala(ctx, d as ReturnType<typeof dadosDaAprovacao>, { desafioId, texto: a.texto, assinatura: a.assinatura, chaveVersao: a.chaveVersao, ponta: a.ponta! });
        registro({ sala: r.sala, tarefa: r.tarefa }, d.projeto);
        return r;
      });
    case 'sala_intervir':
      return { sala: naSala(() => registrarIntervencao(ctx, d.sala, d.texto).sala_id) };
    case 'decidir_tarefa':
      return ctx.banco.transacao(() => {
        const r = gravarDecisao(ctx, d as ReturnType<typeof dadosDaDecisao>, { desafioId, texto: a.texto, assinatura: a.assinatura, chaveVersao: a.chaveVersao, ponta: a.ponta! });
        registro({ tarefa: d.tarefa, decisao: d.decisao, motivo: d.motivo || undefined }, d.projeto);
        return r;
      });
    case 'criar_projeto':
      return ctx.banco.transacao(() => { const p = criarProjeto(ctx, d as { id: string; nome: string }); registro({ projeto: p.id }, p.id); return { projeto: p }; });
    case 'arquivar_projeto': {
      const salas = ctx.banco.transacao(() => {
        arquivarProjeto(ctx, d.id);
        const ids = encerrarSalasDoProjeto(ctx, d.id);
        recusarPropostasDoProjeto(ctx, d.id);
        registro({ projeto: d.id }, d.id);
        return ids;
      });
      for (const id of salas) sala.coordenador.cancelar(id);
      return { ok: true };
    }
    case 'criar_agente':
      return ctx.banco.transacao(() => {
        const r = criarAgente(ctx, { id: d.id, nome: d.nome, tipoCliente: d.tipo_cliente });
        registro({ agente: d.id, token_id: r.tokenId });
        return { agente: r.agente, token: r.token, token_id: r.tokenId, aviso: 'Este token aparece só agora. Guarde-o na configuração do cliente; o hub não mostra de novo.' };
      });
    case 'trocar_token':
      return ctx.banco.transacao(() => {
        const r = trocarToken(ctx, d.agente);
        registro({ agente: d.agente, token_id: r.tokenId });
        return { token: r.token, token_id: r.tokenId, aviso: 'Token novo: aparece só agora. O antigo vale até o primeiro uso do novo ou por no máximo 24 horas.' };
      });
    case 'revogar_token':
      return ctx.banco.transacao(() => { revogarToken(ctx, d.token, d.motivo); registro({ token_id: d.token }); return { ok: true }; });
    case 'revogar_agente':
      return ctx.banco.transacao(() => { const n = revogarTodosDoAgente(ctx, d.agente, d.motivo); registro({ agente: d.agente, revogados: n }); return { revogados: n }; });
    case 'arquivar_agente':
      return ctx.banco.transacao(() => { arquivarAgente(ctx, d.agente, d.motivo); registro({ agente: d.agente }); return { ok: true }; });
    case 'definir_acesso':
      return ctx.banco.transacao(() => {
        definirAcesso(ctx, d.agente, d.projeto, { ler: d.ler, enviar_mensagem: d.enviar_mensagem, pedir_tarefa: d.pedir_tarefa, executar_tarefa: d.executar_tarefa }, d.ativo);
        registro({ agente: d.agente }, d.projeto);
        return { ok: true };
      });
    // Projeto e acessos só nascem quando o vigia disser que os arquivos estão na pasta (conexoes.ts).
    case 'conectar_pasta':
      return ctx.banco.transacao(() => {
        registro({ pasta: d.pasta, projeto: d.projeto, acessos: d.acessos });
        return { conexao: sala.conexoes.pedir(d as DadosDaConexao) };
      });
    // A janela quem abre é o vigia; o dono escolhe nela, e o caminho não chega ao hub.
    case 'escolher_pasta':
      return ctx.banco.transacao(() => {
        registro({ modo: d.modo });
        return { escolha: sala.conexoes.pedirEscolha(d as { modo: ModoDeEscolha; pasta: string | null }) };
      });
    case 'marcar_alerta_visto':
      return ctx.banco.transacao(() => {
        ctx.banco.executar('UPDATE alertas SET visto_em = ? WHERE id = ? AND visto_em IS NULL', new Date(ctx.agora()).toISOString(), d.alerta);
        registro({ alerta: d.alerta });
        return { ok: true };
      });
    case 'marcar_retorno_visto':
      return ctx.banco.transacao(() => { marcarRetornoVisto(ctx, d.retorno); registro({ retorno: d.retorno }); return { ok: true }; });
    case 'responder_retorno':
      return ctx.banco.transacao(() => { const projeto = gravarResposta(ctx, d.retorno, d.texto); registro({ retorno: d.retorno }, projeto); return { ok: true }; });
    case 'trocar_senha':
      return ctx.banco.transacao(() => {
        const versao = trocarSenha(ctx, d.chave_publica, d.sal, d.iteracoes);
        registro({ nova_chave_versao: versao });
        return { ok: true, aviso: 'Senha trocada: todas as sessões foram encerradas. Entre de novo.' };
      });
    case 'gerar_chave_copias': {
      const r = gerarChaveDeCifra(ctx);
      registro({ chave_cifra_id: r.id });
      return { chave_cifra_id: r.id, papel: r.papel, aviso: 'Anote esta chave no papel (duas vias). Ela aparece só agora e é a ÚNICA forma de abrir as cópias.' };
    }
    case 'copia_agora': {
      const r = await fazerCopia(ctx, 'pedido_do_dono');
      registro({ resultado: r.ok ? 'ok' : r.motivo });
      return { ...r };
    }
    case 'ensaio_restauracao': {
      const r = ensaioDeRestauracao(ctx);
      registro({ resultado: r.ok ? 'ok' : r.motivo });
      return { ...r };
    }
    case 'verificar_corrente': {
      const v = verificarCorrente(ctx.banco);
      registro({ corrente_ok: v.ok, total: v.total });
      return { ...v };
    }
    case 'reancorar_corrente':
      return ctx.banco.transacao(() => {
        ctx.banco.executar('INSERT INTO reancoragens (seq_quebra, hash_encontrado, criado_em, texto_assinado, assinatura, chave_versao) VALUES (?, ?, ?, ?, ?, ?)',
          d.seq_quebra, d.hash_encontrado, new Date(ctx.agora()).toISOString(), a.texto, a.assinatura, a.chaveVersao);
        const v = verificarCorrente(ctx.banco);
        if (v.ok && ctx.banco.meta('somente_leitura')?.startsWith('corrente')) voltarAEscrever();
        registro({ seq_quebra: d.seq_quebra, corrente_ok_depois: v.ok });
        return { corrente_ok: v.ok, quebra_seguinte: v.quebraEm ?? null };
      });
    case 'confirmar_restauracao':
      return ctx.banco.transacao(() => {
        const pendente = JSON.parse(ctx.banco.meta('restauracao_pendente')!);
        let revogados = 0;
        if (pendente.computador_novo) {
          for (const ag of ctx.banco.todos<{ id: string }>('SELECT id FROM agentes')) revogados += revogarTodosDoAgente(ctx, ag.id, 'restauração em computador novo');
          ctx.banco.executar('UPDATE sessoes SET encerrada_em = ? WHERE encerrada_em IS NULL AND id_hash <> ?', new Date(ctx.agora()).toISOString(), sessaoHash);
        }
        ctx.banco.apagarMeta('restauracao_pendente');
        voltarAEscrever();
        registro({ restaurado_da_copia: pendente.numero, ponta_copia: pendente.ponta, ponta_quarentena: pendente.ponta_quarentena, tokens_revogados: revogados });
        return { ok: true, tokens_revogados: revogados, aviso: 'Restauração confirmada. Faça uma cópia nova agora (Cópias → Copiar agora).' };
      });
    default:
      throw new ErroUAH('acao_desconhecida', 'Ação desconhecida.');
  }
}

export function existeDono(ctx: Contexto): boolean {
  return !!chaveAtual(ctx);
}

export { pontaAtual };

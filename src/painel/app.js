// Painel do dono. Todo conteúdo vindo do hub entra como TEXTO (textContent), nunca como HTML (DS3 regra 6; P-9).
// A senha é digitada só ao entrar. Ela autoriza uma chave temporária, que assina o texto exato de cada ação (P-6 revista).
import { derivarChaves, criarChaveDaSessao, ehDesafioDeLogin, assinar, assinarAcao, novoSal, TAMANHO_MINIMO_SENHA } from '/painel/senha-que-assina.js';
import { criarUmaPorVez } from '/painel/uma-por-vez.js';
import { avisoDoLogin, avisosDeCota, linhasDoUso, rodapeDoUso } from '/painel/uso.js';
import { AVISOS_DA_CONEXAO, MOTIVOS_DA_CONEXAO, MOTIVOS_DA_ESCOLHA, SITUACOES_DA_PASTA,agentesDaConexao, sugerirProjeto } from '/painel/pastas.js';

const $ = (id) => document.getElementById(id);
const conteudo = $('conteudo');

// { id, privada }: só na memória desta aba. Recarregar (F5), sair ou abrir o painel em outra aba pede a senha de novo.
let sessao = null;

function el(tag, atributos = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (k === 'onclick' || k === 'onchange' || k === 'onsubmit') e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v !== undefined && v !== null) e.setAttribute(k, String(v));
  }
  for (const f of filhos.flat()) {
    if (f === null || f === undefined || f === false) continue;
    e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return e;
}

function senhaInput(id, rotulo) {
  const i = el('input', { id, type: 'password', autocomplete: 'off', spellcheck: 'false' });
  i.addEventListener('paste', (ev) => ev.preventDefault()); // regra 9 da DS3: não colar
  i.addEventListener('drop', (ev) => ev.preventDefault());
  return el('label', {}, rotulo, i);
}

async function api(metodo, rota, corpo) {
  const r = await fetch(`/painel/api/${rota}`, {
    method: metodo,
    headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(sessao ? { 'X-UAH-Sessao': sessao.id } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
    credentials: 'same-origin',
  });
  const dados = await r.json().catch(() => ({}));
  if (dados.sem_sessao) {
    sessao = null;
    telaLogin(dados.erro); // sessão vencida ou painel aberto em outra aba
    throw new Error(dados.erro);
  }
  if (!r.ok) throw new Error(dados.erro || `Erro ${r.status}`);
  return dados;
}

function quando(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR');
}

// ---------- assinatura de ações ----------

/** Prepara a ação no hub, confere se o texto é o que a tela mostra, assina com a chave da sessão e executa. */
async function acaoAssinada(acao, entrada, naTela) {
  const p = await api('POST', 'acao/preparar', { acao, entrada });
  if (!sessao) throw new Error('Sessão encerrada. Entre de novo.');
  return api('POST', 'acao/executar', { desafio: p.desafio, assinatura: await assinarAcao(sessao, p, acao, entrada, naTela) });
}

const umaPorVez = criarUmaPorVez((aviso) => alert(aviso));

/**
 * entrada: os dados da ação, ou uma função que os calcula quando chegar a vez dela.
 * naTela: o que o dono leu antes de clicar (tarefa, restauração ou corrente), para conferir antes de assinar.
 */
async function executar(acao, entrada, titulo, depois, naTela) {
  const calculada = typeof entrada === 'function';
  try {
    await umaPorVez(calculada ? acao : `${acao} ${JSON.stringify(entrada)}`, titulo, async () => {
      const r = await acaoAssinada(acao, calculada ? await entrada() : entrada, naTela);
      if (depois) await depois(r);
      else await mostrar(abaAtual);
    });
  } catch (e) {
    if (sessao) alert(`${titulo}: ${e.message}`); // sem sessão, a tela de entrar já mostra o motivo
  }
}

// ---------- entrada ----------

async function iniciar() {
  const estado = await api('GET', 'estado');
  $('faixa-modo').replaceChildren(el('span', { class: `selo ${estado.modo === 'producao' ? 'prod' : 'dev'}` }, estado.modo === 'producao' ? 'produção' : 'desenvolvimento — dados de teste'),
    el('span', { class: 'versao', title: 'Versão do hub. Compare com as Novidades do README no GitHub.' }, `v${estado.versao}`));
  const leitura = $('faixa-leitura');
  leitura.hidden = !estado.somente_leitura;
  leitura.textContent = estado.somente_leitura ? `Modo somente leitura: ${estado.somente_leitura}` : '';
  if (!estado.configurado) return telaConfigurar();
  if (!sessao || !estado.sessao) { sessao = null; return telaLogin(); }
  montarNavegacao();
  ligarUso();
  mostrar('inicio');
}

// ---------- uso das assinaturas (F-32) ----------

const USO_NORMAL_MS = 30_000; // o hub dá o painel por fechado depois de 2 minutos e meio sem este pedido
const USO_RAPIDO_MS = 3_000;
const USO_RAPIDAS_MAX = 20;
let relogioDoUso = null;
let rapidas = 0;
const linhasDoTopo = el('div');
const rodapeDoTopo = el('span');
/** Aviso de cota perto do fim, na aba Sala. Um só elemento, que a leitura atualiza sem redesenhar a tela. */
const cotaNaSala = el('div');
const botaoDoUso = el('button', { type: 'button', onclick: async () => {
  try {
    const r = await api('POST', 'uso/atualizar', {});
    if (!r.pedido) { rodapeDoTopo.textContent = 'acabou de ser lido; tente em meio minuto'; return; }
    rapidas = 0;
    await lerUso();
  } catch (e) { if (sessao) rodapeDoTopo.textContent = e.message; }
} }, 'Atualizar');

function pararUso() {
  clearTimeout(relogioDoUso);
  $('uso').hidden = true;
  linhasDoTopo.replaceChildren();
  rodapeDoTopo.replaceChildren();
  cotaNaSala.replaceChildren();
}

function ligarUso() {
  pararUso();
  rapidas = 0;
  $('uso').replaceChildren(linhasDoTopo, el('div', {}, rodapeDoTopo, botaoDoUso));
  $('uso').hidden = false;
  lerUso();
}

/** Repete sozinha e não conta como uso do painel: a sessão parada continua vencendo. */
async function lerUso() {
  clearTimeout(relogioDoUso);
  const minha = sessao;
  let espera = USO_NORMAL_MS;
  try {
    const d = await api('GET', 'uso');
    if (sessao !== minha) return;
    const agora = Date.now();
    linhasDoTopo.replaceChildren(...linhasDoUso(d, agora).map((l) => el('div', {}, el('strong', {}, `${l.nome}: `),
      l.partes.flatMap((p, i) => [i ? ' · ' : null, el('span', { class: p.nivel }, p.texto)]))));
    const login = avisoDoLogin(d);
    if (login) linhasDoTopo.append(el('div', { class: 'aviso' }, login));
    const rodape = rodapeDoUso(d, agora);
    rodapeDoTopo.className = rodape.atencao ? 'aviso' : 'mudo';
    rodapeDoTopo.textContent = rodape.texto;
    cotaNaSala.replaceChildren(...avisosDeCota(d).map((a) => el('p', {}, el('span', { class: a.nivel }, a.texto))));
    // Leitura a caminho: olha mais vezes, mas não para sempre.
    if (d.vigia_ligado && (d.consultando || !d.lido_em) && rapidas < USO_RAPIDAS_MAX) { rapidas++; espera = USO_RAPIDO_MS; }
    else if (!d.consultando) rapidas = 0;
  } catch {
    if (!sessao || sessao !== minha) return;
    rodapeDoTopo.className = 'aviso';
    rodapeDoTopo.textContent = 'o hub não respondeu';
  }
  clearTimeout(relogioDoUso); // duas leituras ao mesmo tempo (relógio e botão) deixam um relógio só
  relogioDoUso = setTimeout(lerUso, espera);
}

function telaConfigurar(recuperar = false) {
  $('navegacao').hidden = true;
  pararUso();
  const erro = el('p', { class: 'erro' });
  const codigo = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false' });
  conteudo.replaceChildren(el('section', {},
    el('h1', {}, recuperar ? 'Redefinir a senha com um código de recuperação' : 'Definir a senha do painel'),
    el('p', {}, recuperar
      ? 'Digite um dos códigos de recuperação anotados no papel. Ele só redefine a senha: nunca aprova tarefas.'
      : 'Gere o código de acesso com "npm run uah -- codigo-acesso" na conta do hub e digite-o aqui.'),
    el('label', {}, recuperar ? 'Código de recuperação (UAHRC-...)' : 'Código de acesso (UAHAC-...)', codigo),
    senhaInput('nova-senha', `Senha nova (mínimo ${TAMANHO_MINIMO_SENHA} caracteres; frase de 4+ palavras; exclusiva deste painel)`),
    senhaInput('nova-senha-2', 'Repita a senha'),
    el('p', { class: 'mudo' }, 'A senha não sai deste navegador: vira uma chave que assina. Não salve no navegador nem em gerenciador de senhas.'),
    erro,
    el('div', { class: 'botoes' },
      el('button', { class: 'principal', onclick: async () => {
        erro.textContent = '';
        const s1 = $('nova-senha').value, s2 = $('nova-senha-2').value;
        if (s1 !== s2) { erro.textContent = 'As senhas não conferem.'; return; }
        if (s1.length < TAMANHO_MINIMO_SENHA) { erro.textContent = `A senha precisa de pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`; return; }
        try {
          const sal = novoSal();
          const iteracoes = 600000;
          const { publica } = await derivarChaves(s1, sal, iteracoes);
          const r = await api('POST', recuperar ? 'recuperar' : 'configurar', { codigo: codigo.value, chave_publica: publica, sal, iteracoes });
          if (recuperar) { alert(`Senha redefinida. Restam ${r.codigos_restantes} códigos de recuperação.`); return iniciar(); }
          conteudo.replaceChildren(el('section', {},
            el('h1', {}, 'Códigos de recuperação'),
            el('p', { class: 'aviso' }, r.aviso),
            el('pre', { class: 'segredo' }, r.codigos_recuperacao.join('\n')),
            el('button', { class: 'principal', onclick: iniciar }, 'Já anotei no papel — entrar')));
        } catch (e) { erro.textContent = e.message; }
      } }, recuperar ? 'Redefinir' : 'Definir senha'),
      recuperar ? el('button', { onclick: () => iniciar() }, 'Voltar') : null)));
}

function telaLogin(motivo = '') {
  $('navegacao').hidden = true;
  pararUso();
  const erro = el('p', { class: 'erro' }, motivo);
  const entrar = async () => {
    erro.textContent = '';
    try {
      const nova = await criarChaveDaSessao();
      const d = await api('POST', 'login/desafio', { chave_sessao: nova.publica });
      if (!ehDesafioDeLogin(d.texto, nova.publica)) throw new Error('O hub devolveu um texto de login fora do padrão. Não entre.');
      const { privada } = await derivarChaves($('senha-login').value, d.sal, d.iteracoes);
      $('senha-login').value = '';
      const r = await api('POST', 'login', { desafio: d.desafio, assinatura: await assinar(privada, d.texto) });
      sessao = { id: r.sessao, privada: nova.privada };
      await iniciar();
    } catch (e) { erro.textContent = e.message; }
  };
  conteudo.replaceChildren(el('section', {},
    el('h1', {}, 'Entrar'),
    el('p', { class: 'mudo' }, 'Antes de digitar: confira que o endereço é http://127.0.0.1 com a porta do hub, aberto pelo favorito do perfil dedicado.'),
    el('p', { class: 'mudo' }, 'A senha é pedida só aqui. Depois de entrar, cada botão vale no primeiro clique: ao terminar, clique em Sair.'),
    senhaInput('senha-login', 'Senha do painel'),
    erro,
    el('div', { class: 'botoes' },
      el('button', { class: 'principal', onclick: entrar }, 'Entrar'),
      el('button', { onclick: () => telaConfigurar(true) }, 'Esqueci a senha'))));
  $('senha-login').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') entrar(); });
  $('senha-login').focus();
}

// ---------- navegação ----------

const ABAS = [
  ['inicio', 'Início'], ['aprovacoes', 'Aprovações'], ['projetos', 'Projetos e acessos'], ['pastas', 'Conectar uma pasta'], ['agentes', 'Agentes'],
  ['conversas', 'Mensagens e tarefas'], ['sala', 'Sala'], ['historico', 'Histórico'], ['copias', 'Cópias'], ['conta', 'Conta'],
];
let abaAtual = 'inicio';

function montarNavegacao() {
  const nav = $('navegacao');
  nav.hidden = false;
  nav.replaceChildren(...ABAS.map(([id, nome]) => el('button', { 'data-aba': id, onclick: () => mostrar(id) }, nome)),
    el('button', { onclick: async () => {
      try { await api('POST', 'sair', {}); } finally { sessao = null; telaLogin(); }
    } }, 'Sair'));
}

async function mostrar(aba) {
  abaAtual = aba;
  for (const b of $('navegacao').querySelectorAll('button[data-aba]')) b.classList.toggle('ativo', b.dataset.aba === aba);
  try {
    conteudo.replaceChildren(el('p', {}, 'Carregando…'));
    const telas = { inicio, aprovacoes, projetos, pastas, agentes, conversas, sala, historico, copias, conta };
    const tela = await telas[aba]();
    if (sessao) conteudo.replaceChildren(tela);
  } catch (e) {
    if (sessao) conteudo.replaceChildren(el('p', { class: 'erro' }, e.message));
  }
}

// ---------- telas ----------

/** O que o Claude Code disse na janela aberta pelo vigia (F-36). */
const TITULOS_DO_RETORNO = {
  perguntou: 'O Claude Code perguntou', terminou: 'O Claude Code terminou a tarefa', parou: 'O Claude Code parou',
  andamento: 'O Claude Code continua trabalhando', permissao: 'O Claude Code espera uma permissão sua',
  erro: 'O Claude Code parou por um erro', fechou: 'A janela fechou e a tarefa não terminou',
  respondeu: 'Você respondeu na janela dele', respondeu_painel: 'Você respondeu pelo painel',
  // Passos da tarefa, na execução mostrada dentro da sala.
  aprovada: 'Você aprovou a solução', aceitou: 'O Claude Code recebeu a tarefa', iniciou: 'O Claude Code começou',
  retomou: 'O Claude Code retomou', bloqueou: 'O Claude Code bloqueou a tarefa', concluiu: 'O Claude Code deu a tarefa por concluída',
  cancelada: 'A tarefa foi cancelada',
};
const DICAS_DO_RETORNO = {
  permissao: 'Aceite ou recuse na janela dele.',
  fechou: 'O vigia não reabre a mesma tarefa sozinho: abra o Claude Code na pasta do projeto e peça para ele continuar a tarefa do UAH.',
};

function cartaoDoRetorno(r, ...extras) {
  const urgente = ['perguntou', 'permissao', 'erro', 'fechou'].includes(r.tipo);
  return el('div', { class: `cartao fala ${['respondeu', 'respondeu_painel', 'aprovada', 'cancelada'].includes(r.tipo) ? 'dono' : 'claude'}` },
    el('strong', { class: urgente ? 'aviso' : '' }, TITULOS_DO_RETORNO[r.tipo] ?? r.tipo),
    el('span', { class: 'mudo' }, ` · ${quando(r.criado_em)}${r.projeto_id ? ` · projeto ${r.projeto_id} · ${r.agente_id}` : ''}${r.titulo ? ` · ${r.titulo}` : ''}`),
    r.conteudo ? el('div', { class: 'texto-agente' }, r.conteudo) : null,
    DICAS_DO_RETORNO[r.tipo] ? el('p', { class: 'mudo' }, DICAS_DO_RETORNO[r.tipo]) : null,
    extras);
}

/** Campo para responder ao Claude Code sem ir à janela dele, ou o que houve com a resposta. O hub diz a situação. */
function respostaAoClaude(retorno, situacao, depois) {
  if (situacao === 'enviando') return el('p', { class: 'ok' }, 'Resposta enviada. Chega à janela dele em alguns segundos.');
  if (situacao === 'perdida') return el('p', { class: 'aviso' }, 'A sua resposta não chegou: a janela dele parou de esperar. Responda na janela, se ainda estiver aberta.');
  if (situacao !== 'esperando') return null;
  const texto = el('textarea', { rows: 3, placeholder: 'Escreva a resposta; em pergunta com opções, o nome da opção ou outro texto' });
  return el('div', {}, el('label', {}, 'Responder ao Claude Code', texto),
    el('p', { class: 'mudo' }, 'Autorizar commit, envio ao GitHub, publicação, instalação ou exclusão continua sendo na janela dele.'),
    el('div', { class: 'botoes' }, el('button', { class: 'principal', onclick: () => {
      if (!texto.value.trim()) { alert('Escreva a resposta antes.'); return; }
      executar('responder_retorno', { retorno, texto: texto.value }, 'Responder', depois);
    } }, 'Responder')));
}

async function inicio() {
  const d = await api('GET', 'inicio');
  const caixa = el('div');
  if (d.restauracao_pendente) {
    const r = d.restauracao_pendente;
    caixa.append(el('section', {}, el('h2', { class: 'erro' }, 'Restauração aguardando a sua confirmação'),
      el('pre', {}, JSON.stringify(r, null, 2)),
      el('button', { class: 'principal', onclick: () => executar('confirmar_restauracao', {}, 'Confirmar restauração', null, r) }, 'Confirmar restauração')));
  }
  if (d.retornos.length) {
    caixa.append(el('section', {}, el('h2', { class: 'aviso' }, `O Claude Code falou com você (${d.retornos.length})`),
      d.retornos.map((r) => cartaoDoRetorno(r, respostaAoClaude(r.id, r.resposta), el('div', { class: 'botoes' },
        r.sala_id ? el('button', { class: 'principal', onclick: async () => { salaAberta = r.sala_id; await mostrar('sala'); $('execucao')?.lastElementChild?.scrollIntoView(); } }, 'Ver na sala') : null,
        el('button', { onclick: () => executar('marcar_retorno_visto', { retorno: r.id }, 'Marcar como visto') }, 'Marcar como visto'))))));
  }
  if (d.salas_propostas) {
    caixa.append(el('section', {}, el('h2', { class: 'aviso' }, `Salas aguardando seu aceite: ${d.salas_propostas}`),
      el('button', { class: 'principal', onclick: () => { salaAberta = null; return mostrar('sala'); } }, 'Ver as propostas')));
  }
  caixa.append(el('section', {}, el('h2', {}, 'Desde a sua última visita'),
    el('p', {}, `Última visita: ${quando(d.visita_anterior)} · Tentativas recusadas desde então: ${d.desde_a_ultima_visita.tentativas_recusadas}`),
    d.desde_a_ultima_visita.decisoes.length
      ? el('table', {}, el('tr', {}, el('th', {}, 'Quando'), el('th', {}, 'Decisão'), el('th', {}, 'Projeto'), el('th', {}, 'Tarefa')),
        d.desde_a_ultima_visita.decisoes.map((x) => el('tr', {}, el('td', {}, quando(x.criado_em)), el('td', {}, x.decisao), el('td', {}, x.projeto_id), el('td', {}, x.titulo))))
      : el('p', { class: 'mudo' }, 'Nenhuma decisão registrada desde a última visita.'),
    el('p', { class: 'mudo' }, 'Se não reconhecer alguma decisão ou tentativa, troque a senha (Conta) e confira o Histórico.'),
    d.senha_trocada_recentemente ? el('p', { class: 'aviso' }, `Senha trocada em ${quando(d.senha_trocada_recentemente)}.`) : null));
  caixa.append(el('section', {}, el('h2', {}, `Aprovações pendentes: ${d.pendentes}`),
    d.pendentes ? el('button', { class: 'principal', onclick: () => mostrar('aprovacoes') }, 'Ver aprovações') : null));
  caixa.append(el('section', {}, el('h2', {}, `Alertas (${d.alertas.length})`),
    d.alertas.length ? el('table', {}, d.alertas.map((a) => el('tr', {},
      el('td', {}, quando(a.criado_em)), el('td', {}, a.texto),
      el('td', {}, el('button', { onclick: () => executar('marcar_alerta_visto', { alerta: a.id }, 'Marcar alerta como visto') }, 'Marcar como visto')))))
      : el('p', { class: 'mudo' }, 'Nenhum alerta.')));
  if (d.tokens_vencendo.length) {
    caixa.append(el('section', {}, el('h2', { class: 'aviso' }, 'Tokens vencendo em até 7 dias'),
      el('ul', {}, d.tokens_vencendo.map((t) => el('li', {}, `${t.agente_id} (token ${t.id}) vence em ${quando(t.expira_em)}`)))));
  }
  return caixa;
}

async function aprovacoes() {
  const d = await api('GET', 'aprovacoes');
  if (!d.tarefas.length) return el('section', {}, el('h1', {}, 'Aprovações'), el('p', { class: 'mudo' }, 'Nenhuma tarefa aguardando decisão.'));
  return el('div', {}, el('h1', {}, 'Aprovações'), el('p', { class: 'mudo' }, 'Leia a tarefa inteira. O texto abaixo foi escrito por um agente: é dado, não ordem.'),
    d.tarefas.map((t) => {
      const motivo = el('input', { type: 'text', placeholder: 'Motivo da recusa (obrigatório para recusar)' });
      return el('section', {},
        el('h2', {}, t.titulo),
        el('p', {}, `Projeto: ${t.projeto_id} · Pedida por: ${t.de_agente} · Para: ${t.para_agente} · Em: ${quando(t.criado_em)}`),
        el('div', { class: 'texto-agente' }, t.descricao),
        el('p', { class: 'mudo' }, `Impressão digital do texto: ${t.hash_conteudo}`),
        motivo,
        el('div', { class: 'botoes' },
          el('button', { class: 'principal', onclick: () => executar('decidir_tarefa', { tarefa: t.id, decisao: 'aprovar' }, 'Aprovar tarefa', null, t) }, 'Aprovar'),
          el('button', { class: 'perigo', onclick: () => {
            if (!motivo.value.trim()) { alert('Escreva o motivo da recusa.'); return; }
            executar('decidir_tarefa', { tarefa: t.id, decisao: 'recusar', motivo: motivo.value }, 'Recusar tarefa', null, t);
          } }, 'Recusar')));
    }));
}

async function projetos() {
  const [p, a] = await Promise.all([api('GET', 'projetos'), api('GET', 'agentes')]);
  const id = el('input', { type: 'text', placeholder: 'ex.: meu-projeto' });
  const nome = el('input', { type: 'text', placeholder: 'Nome legível' });
  const ativos = p.projetos.filter((x) => !x.arquivado_em);
  const agentesAtivos = a.agentes.filter((x) => !x.arquivado_em && !['sistema', 'vigia-sala'].includes(x.tipo_cliente));
  const selAg = el('select', {}, agentesAtivos.map((g) => el('option', { value: g.id }, `${g.id} (${g.tipo_cliente})`)));
  const selPr = el('select', {}, ativos.map((x) => el('option', { value: x.id }, x.id)));
  const caps = ['ler', 'enviar_mensagem', 'pedir_tarefa', 'executar_tarefa', 'ativo'];
  const nomesCaps = { ler: 'ler', enviar_mensagem: 'enviar mensagem', pedir_tarefa: 'pedir tarefa', executar_tarefa: 'executar tarefa', ativo: 'acesso ativo' };
  const marcas = Object.fromEntries(caps.map((c) => [c, el('input', { type: 'checkbox' })]));
  // Trocar agente ou projeto recarrega as marcações; se havia mudança não salva, avisa em vez de descartar calado (F-12).
  const avisoMarcas = el('p', { class: 'aviso', hidden: true });
  let alterado = false;
  for (const c of caps) marcas[c].addEventListener('change', () => { alterado = true; });
  const preencher = () => {
    const atual = p.acessos.find((x) => x.agente_id === selAg.value && x.projeto_id === selPr.value);
    const padrao = { ler: 1, enviar_mensagem: 1, pedir_tarefa: 0, executar_tarefa: 0, ativo: 1 };
    for (const c of caps) marcas[c].checked = !!(atual ?? padrao)[c];
    avisoMarcas.hidden = !alterado;
    avisoMarcas.textContent = alterado
      ? `As marcações foram recarregadas com o acesso ${atual ? 'atual' : 'padrão'} de ${selAg.value} em ${selPr.value}. O que você tinha marcado não foi salvo: marque de novo.`
      : '';
    alterado = false;
  };
  selAg.addEventListener('change', preencher);
  selPr.addEventListener('change', preencher);
  preencher();
  return el('div', {},
    el('section', {}, el('h1', {}, 'Projetos'),
      el('table', {}, el('tr', {}, el('th', {}, 'Id'), el('th', {}, 'Nome'), el('th', {}, 'Criado'), el('th', {}, '')),
        p.projetos.map((x) => el('tr', {}, el('td', {}, x.id), el('td', {}, x.nome), el('td', {}, quando(x.criado_em)),
          el('td', {}, x.arquivado_em ? `arquivado em ${quando(x.arquivado_em)}` :
            el('button', { onclick: () => executar('arquivar_projeto', { id: x.id }, 'Arquivar projeto') }, 'Arquivar'))))),
      el('h2', {}, 'Novo projeto'), el('label', {}, 'Identificador (minúsculas, números e hífen; é o que vai no manifesto)', id), el('label', {}, 'Nome', nome),
      el('button', { class: 'principal', onclick: () => executar('criar_projeto', { id: id.value, nome: nome.value }, 'Criar projeto') }, 'Criar projeto')),
    el('section', {}, el('h1', {}, 'Acesso de agente a projeto'),
      el('p', { class: 'mudo' }, 'Sem acesso global: cada agente só vê os projetos marcados aqui. Padrão mínimo: ler e enviar mensagem.'),
      el('label', {}, 'Agente', selAg), el('label', {}, 'Projeto', selPr),
      el('div', {}, caps.map((c) => el('label', { class: 'caixa' }, marcas[c], nomesCaps[c]))),
      avisoMarcas,
      el('button', { class: 'principal', onclick: () => executar('definir_acesso',
        { agente: selAg.value, projeto: selPr.value, ...Object.fromEntries(caps.map((c) => [c, marcas[c].checked])) }, 'Definir acesso') }, 'Salvar acesso'),
      el('table', {}, el('tr', {}, el('th', {}, 'Projeto'), el('th', {}, 'Agente'), el('th', {}, 'Capacidades'), el('th', {}, 'Ativo')),
        p.acessos.map((x) => el('tr', {}, el('td', {}, x.projeto_id), el('td', {}, x.agente_id),
          el('td', {}, caps.slice(0, 4).filter((c) => x[c]).map((c) => nomesCaps[c]).join(', ') || '—'), el('td', {}, x.ativo ? 'sim' : 'não'))))));
}

/** Conectar uma pasta (F-24). A lista vem do vigia e a tela se atualiza sozinha, sem apagar o que está sendo preenchido. */
async function pastas() {
  const [p, a] = await Promise.all([api('GET', 'projetos'), api('GET', 'agentes')]);
  const ias = agentesDaConexao(a.agentes);
  const vigia = el('div');
  const andamento = el('div');
  const janela = el('div');
  const lista = el('div');
  const formulario = el('div');
  const falhaDeLeitura = el('p', { class: 'erro' });
  const raiz = el('div', {}, el('section', {}, el('h1', {}, 'Conectar uma pasta'),
    el('p', { class: 'mudo' }, 'Escolha a pasta de um projeto seu. O vigia grava nela os dois arquivos de ligação, e só depois o projeto é criado e as IAs ganham acesso. A leitura do projeto pela sala continua desligada.'),
    vigia, janela, andamento, falhaDeLeitura), formulario, lista);
  /** Última escolha pela janela já tratada: a confirmação abre uma vez só. */
  let tratada;
  const abrirJanela = (modo, pasta, titulo) => executar('escolher_pasta', { modo, ...(pasta ? { pasta } : {}) }, titulo, () => ler());
  const vistos = new Map(); // última versão desenhada de cada bloco
  let ultimo = null;
  let relogio = null;

  const redesenhar = (alvo, dados, montar) => {
    const marca = JSON.stringify(dados);
    if (vistos.get(alvo) === marca) return;
    vistos.set(alvo, marca);
    alvo.replaceChildren(...[montar()].flat().filter(Boolean));
  };

  function escolher(pasta) {
    const existente = p.projetos.find((x) => x.id === pasta.projeto);
    const id = el('input', { type: 'text', maxlength: 48, value: pasta.projeto ?? sugerirProjeto(pasta.nome), readonly: !!pasta.projeto });
    const nome = el('input', { type: 'text', maxlength: 120, value: existente?.nome ?? pasta.nome });
    const jaExiste = el('p', { class: 'aviso' });
    const conferirId = () => {
      const x = p.projetos.find((y) => y.id === id.value);
      jaExiste.textContent = !x ? '' : x.arquivado_em ? 'Este projeto está arquivado: use outro identificador.'
        : 'Este projeto já existe no hub: as permissões marcadas abaixo passam a valer para ele.';
    };
    id.addEventListener('input', conferirId);
    conferirId();
    const caps = [['ler', 'ler'], ['enviar_mensagem', 'enviar mensagem'], ['pedir_tarefa', 'pedir tarefa'], ['executar_tarefa', 'executar tarefa']];
    const linhas = ias.map((g) => ({ g, marcas: caps.map(([c, rotulo]) => [c, rotulo, el('input', { type: 'checkbox', checked: g.marcado })]) }));
    formulario.replaceChildren(el('section', {},
      el('h2', {}, `Conectar a pasta "${pasta.nome}"`),
      el('p', {}, pasta.ramo ? `Ramo do git: ${pasta.ramo}` : 'Pasta sem git.'),
      el('label', {}, 'Identificador do projeto (minúsculas, números e hífen)', id),
      jaExiste,
      el('label', {}, 'Nome do projeto', nome),
      el('p', {}, el('strong', {}, 'O que cada IA pode fazer neste projeto. '), 'Cada tarefa continua pedindo a sua aprovação.'),
      linhas.length
        ? linhas.map((l) => el('div', {}, el('strong', {}, `${l.g.id}: `), l.marcas.map(([, rotulo, m]) => el('label', { class: 'caixa' }, m, rotulo))))
        : el('p', { class: 'aviso' }, 'Nenhuma IA cadastrada: cadastre antes na aba Agentes.'),
      el('div', { class: 'botoes' },
        el('button', { class: 'principal', onclick: () => {
          const acessos = linhas.map((l) => ({ agente: l.g.id, ...Object.fromEntries(l.marcas.map(([c, , m]) => [c, m.checked])) }))
            .filter((x) => caps.some(([c]) => x[c]));
          if (!acessos.length) { alert('Marque pelo menos uma permissão para uma IA.'); return; }
          executar('conectar_pasta', { pasta: pasta.nome, projeto: id.value, nome: nome.value, acessos }, 'Conectar a pasta',
            async () => { formulario.replaceChildren(); await ler(); });
        } }, 'Conectar'),
        el('button', { onclick: () => formulario.replaceChildren() }, 'Cancelar'))));
    formulario.scrollIntoView({ behavior: 'smooth' });
  }

  function desenhar(d) {
    redesenhar(vigia, d.vigia_ligado, () => (d.vigia_ligado ? el('p', { class: 'ok' }, 'Vigia ligado.') : [
      el('p', { class: 'aviso' }, 'O vigia não está ligado. É ele que vê as suas pastas e grava os arquivos.'),
      el('div', { class: 'botoes' }, el('a', { class: 'botao principal', href: 'uah-vigia:ligar' }, 'Ligar o vigia')),
      el('p', { class: 'mudo' }, 'O navegador pergunta se pode abrir o programa: aceite. Se nada acontecer, o atalho ainda não foi instalado (na pasta do hub: npm run uah -- atalho-vigia); enquanto isso, abra o vigiar-uah.cmd com dois cliques. Se a janela do vigia já estava aberta, feche e abra de novo. Ele precisa do token do vigia guardado (veja a aba Sala).'),
    ]));
    const c = d.conexao;
    redesenhar(andamento, c, () => {
      if (!c) return null;
      if (c.situacao === 'andando') return el('p', {}, `Conectando "${c.pasta}"…`);
      if (c.situacao === 'falhou') return el('p', { class: 'erro' }, `A pasta "${c.pasta}" não foi conectada. ${MOTIVOS_DA_CONEXAO[c.motivo] ?? c.motivo}`);
      return [el('p', { class: 'ok' }, `Pasta "${c.pasta}" conectada ao projeto ${c.projeto}. Abra o Claude Code nela (se já estava aberto, feche e abra) e aceite o servidor "uah".`),
        c.avisos.map((x) => el('p', { class: x.endsWith('_no_git') ? 'aviso' : 'mudo' }, AVISOS_DA_CONEXAO[x] ?? x))];
    });
    const e = d.escolha;
    redesenhar(janela, [d.vigia_ligado, d.sem_principal, d.principal_sumida, e], () => {
      if (!d.vigia_ligado) return null;
      const aberta = e?.situacao === 'andando';
      return [
        d.principal_sumida ? el('p', { class: 'erro' }, 'A pasta dos seus projetos não foi encontrada: foi movida ou renomeada? Escolha de novo.') : null,
        d.sem_principal ? el('p', { class: 'aviso' }, 'Comece escolhendo a pasta onde ficam os seus projetos.') : null,
        el('div', { class: 'botoes' },
          el('button', { class: d.sem_principal || d.principal_sumida ? 'principal' : '', disabled: aberta, onclick: () => abrirJanela('principal', null, 'Escolher a pasta dos projetos') }, 'Escolher a pasta dos meus projetos'),
          el('button', { disabled: aberta, onclick: () => abrirJanela('uma', null, 'Escolher uma pasta') }, 'Conectar uma pasta específica')),
        aberta ? el('p', { class: 'aviso' }, 'Há uma janela do Windows aberta para você escolher a pasta. Se não aparecer, procure na barra de tarefas.') : null,
        e?.situacao === 'falhou' ? el('p', { class: 'erro' }, MOTIVOS_DA_ESCOLHA[e.motivo] ?? e.motivo) : null,
        e?.parece_projeto ? el('p', { class: 'aviso' }, `"${e.pasta}" parece ser um projeto, e não a pasta de todos. Se era só ele, confirme abaixo, sem perder a pasta anterior.`) : null,
      ];
    });
    // Escolha de um projeto específico: a confirmação abre sozinha assim que a pasta aparece na lista.
    if (tratada === undefined) tratada = e && e.situacao !== 'andando' ? e.id : null;
    if (e?.situacao === 'feita' && e.id !== tratada && e.pasta) {
      const escolhida = d.pastas?.find((x) => x.nome === e.pasta);
      if (escolhida) {
        tratada = e.id;
        if (['livre', 'incompleta'].includes(escolhida.situacao)) escolher(escolhida);
      }
    }
    redesenhar(lista, [d.pastas, d.cortado, d.vigia_ligado, d.sem_principal], ()=> el('section', {}, el('h2', {}, 'As suas pastas'),
      !d.pastas
        ? el('p', { class: 'mudo' }, d.vigia_ligado ? 'Buscando as pastas…' : 'A lista aparece quando o vigia ligar.')
        : el('table', {}, el('tr', {}, ['Pasta', 'Ramo', 'Projeto', 'Situação', ''].map((t) => el('th', {}, t))),
          d.pastas.map((x) => el('tr', {}, el('td', {}, x.nome), el('td', {}, x.ramo ?? '—'), el('td', {}, x.projeto ?? '—'),
            el('td', {}, `${SITUACOES_DA_PASTA[x.situacao] ?? x.situacao}${x.fora && !d.sem_principal ? ' · fora da pasta dos projetos' : ''}${x.homonima ? ' · há outra pasta com este nome, que ficou de fora' : ''}`),
            el('td', {}, !d.vigia_ligado ? null
              : x.situacao === 'nao_encontrada' ? el('button', { onclick: () => abrirJanela('localizar', x.nome, 'Localizar a pasta') }, 'Localizar')
                : ['livre', 'incompleta'].includes(x.situacao) ? el('button', { onclick: () => escolher(x) }, 'Conectar') : null)))),
      d.cortado ? el('p', { class: 'aviso' }, 'Há pastas demais: a lista mostra só as primeiras.') : null));
  }

  async function ler() {
    clearTimeout(relogio);
    try {
      const d = await api('GET', 'pastas');
      // Conexão que terminou muda a lista de projetos.
      if (ultimo?.conexao?.situacao === 'andando' && d.conexao?.situacao === 'conectada') p.projetos = (await api('GET', 'projetos')).projetos;
      ultimo = d;
      desenhar(d);
      falhaDeLeitura.textContent = '';
    } catch (e) {
      falhaDeLeitura.textContent = `Não consegui atualizar: ${e.message}`;
    }
    // Para sozinho ao sair da tela ou da sessão (na primeira leitura a tela ainda não entrou na página).
    if (sessao) relogio = setTimeout(() => { if (raiz.isConnected && sessao) ler(); }, 2000);
  }

  await ler();
  return raiz;
}

function mostrarSegredo(titulo, valor, aviso) {
  conteudo.replaceChildren(el('section', {}, el('h1', {}, titulo), el('p', { class: 'aviso' }, aviso), el('div', { class: 'segredo' }, valor),
    el('div', { class: 'botoes' },
      el('button', { onclick: () => navigator.clipboard.writeText(valor).then(() => alert('Copiado. Cole na configuração do cliente e limpe a área de transferência.')) }, 'Copiar'),
      el('button', { class: 'principal', onclick: () => mostrar(abaAtual) }, 'Já guardei — continuar'))));
}

async function agentes() {
  const a = await api('GET', 'agentes');
  const id = el('input', { type: 'text', placeholder: 'ex.: chatgpt-desktop' });
  const nome = el('input', { type: 'text', placeholder: 'ex.: ChatGPT Desktop' });
  const tipo = el('input', { type: 'text', placeholder: 'ex.: chatgpt, claude-code, codex' });
  const agora = new Date().toISOString();
  return el('div', {},
    el('section', {}, el('h1', {}, 'Novo agente'),
      el('label', {}, 'Identificador', id), el('label', {}, 'Nome', nome), el('label', {}, 'Tipo de cliente', tipo),
      el('button', { class: 'principal', onclick: () => executar('criar_agente', { id: id.value, nome: nome.value, tipo_cliente: tipo.value }, 'Cadastrar agente',
        (r) => mostrarSegredo(`Token do agente ${r.agente.id}`, r.token, r.aviso)) }, 'Cadastrar e gerar token')),
    a.agentes.map((g) => el('section', {},
      el('h2', {}, `${g.nome} — ${g.id} (${g.tipo_cliente})${g.arquivado_em ? ' — arquivado' : ''}`),
      el('table', {}, el('tr', {}, el('th', {}, 'Token'), el('th', {}, 'Criado'), el('th', {}, 'Vence'), el('th', {}, 'Primeiro uso'), el('th', {}, 'Situação'), el('th', {}, '')),
        g.tokens.map((t) => {
          const situacao = t.revogado_em ? `revogado em ${quando(t.revogado_em)}: ${t.motivo_revogacao}` : t.expira_em <= agora ? 'vencido' : 'ativo';
          return el('tr', {}, el('td', {}, t.id), el('td', {}, quando(t.criado_em)), el('td', {}, quando(t.expira_em)), el('td', {}, quando(t.primeiro_uso_em)), el('td', {}, situacao),
            el('td', {}, !t.revogado_em ? el('button', { class: 'perigo', onclick: () => {
              const motivo = prompt('Motivo da revogação (fica no histórico):');
              if (motivo) executar('revogar_token', { token: t.id, motivo }, 'Revogar token');
            } }, 'Revogar') : null));
        })),
      g.tipo_cliente === 'sistema' ? el('p', { class: 'mudo' }, 'Interno do hub: assina as tarefas vindas da sala. Não tem token nem acesso.') : null,
      g.tipo_cliente === 'vigia-sala' ? el('p', { class: 'mudo' }, 'Vigia da sala: só busca e entrega as falas. Não acessa projetos nem aprova nada.') : null,
      g.arquivado_em || g.tipo_cliente === 'sistema' ? null : el('div', { class: 'botoes' },
        el('button', { onclick: () => executar('trocar_token', { agente: g.id }, 'Trocar token (sem queda)', (r) => mostrarSegredo(`Token novo de ${g.id}`, r.token, r.aviso)) }, 'Trocar token'),
        el('button', { class: 'perigo', onclick: () => {
          const motivo = prompt('Suspeita de vazamento? Motivo (todos os tokens deste agente param na hora):');
          if (motivo) executar('revogar_agente', { agente: g.id, motivo }, 'Revogar todos os tokens');
        } }, 'Revogar todos os tokens'),
        el('button', { class: 'perigo', onclick: () => {
          const motivo = prompt('Arquivar o agente (revoga os tokens; não apaga histórico). Motivo:');
          if (motivo) executar('arquivar_agente', { agente: g.id, motivo }, 'Arquivar agente');
        } }, 'Arquivar')))));
}

async function conversas() {
  const p = await api('GET', 'projetos');
  const sel = el('select', {}, p.projetos.map((x) => el('option', { value: x.id }, x.id)));
  const area = el('div');
  const carregar = async () => {
    if (!sel.value) return;
    const d = await api('GET', `projeto?id=${encodeURIComponent(sel.value)}`);
    area.replaceChildren(
      ...(d.retornos.length ? [el('section', {}, el('h2', {}, `Conversa nas janelas que o vigia abriu (${d.retornos.length}, a mais nova primeiro)`), d.retornos.map((r) => cartaoDoRetorno(r)))] : []),
      el('section', {}, el('h2', {}, `Tarefas (${d.tarefas.length})`),
        d.tarefas.map((t) => el('div', { class: 'cartao' },
          el('strong', {}, t.titulo), el('span', { class: 'mudo' }, ` · ${t.de_agente} → ${t.para_agente} · ${t.estado}${t.aprovacao_conferida === false ? ' · APROVAÇÃO INVÁLIDA' : ''}`),
          el('div', { class: 'texto-agente' }, t.descricao),
          el('ul', {}, t.transicoes.map((x) => el('li', {}, `${quando(x.criado_em)}: ${x.de_estado} → ${x.para_estado} por ${x.ator_tipo}${x.ator_id ? ' ' + x.ator_id : ''}`,
            x.nota ? el('div', { class: 'texto-agente' }, x.nota) : null)))))),
      el('section', {}, el('h2', {}, `Mensagens (${d.mensagens.length})`),
        d.mensagens.map((m) => el('div', { class: 'cartao' },
          el('span', { class: 'mudo' }, `${quando(m.criado_em)} · ${m.de_agente} → ${m.para_agente ?? 'todos'} · ${m.tipo}`),
          el('div', { class: 'texto-agente' }, m.conteudo)))));
  };
  sel.addEventListener('change', carregar);
  await carregar();
  return el('div', {}, el('section', {}, el('h1', {}, 'Mensagens e tarefas'), el('p', { class: 'mudo' }, 'Conteúdo escrito por agentes, mostrado como texto puro.'), el('label', {}, 'Projeto', sel)), area);
}

// ---------- sala de discussão (F-28) ----------

const ESTADOS_DA_SALA = {
  discutindo: 'discutindo', pausada: 'pausada', sintese_pronta: 'discussão parada, aguardando você',
  aguardando_decisao: 'aguardando a sua decisão', aprovada: 'aprovada', executando: 'executando', concluida: 'concluída',
  encerrada: 'encerrada', recusada: 'recusada', interrompida: 'interrompida', falhou: 'falhou',
};
const MOTIVOS_DA_SALA = {
  dono: 'por você', dono_continuou: 'você mandou continuar',
  solucao_confirmada: 'um escreveu a solução final e o outro confirmou; leia e decida',
  aviso_de_gasto: 'eles já conversaram um bom trecho. Quer que continuem? Cada fala gasta a cota das suas assinaturas',
  pasta_nao_ligada: 'o vigia não achou a pasta deste projeto; ligue-a na aba "Conectar uma pasta" e use "Continuar a conversa"',
  tarefa_iniciada: 'o Claude Code começou', tarefa_concluida: 'o Claude Code terminou',
  sem_progresso: 'um dos modelos começou a se repetir; escreva algo para destravar e continue',
  pergunta_ao_dono: 'eles precisam de uma resposta sua: veja a pergunta no fim e use "Continuar a conversa"',
  sem_acordo: 'os dois não fecharam acordo: leia o que os separa, diga o que prefere e use "Continuar a conversa"',
  // Daqui até limite_tamanho, só em salas anteriores à conversa livre (F-37).
  concordancia_declarada: 'os dois declararam concordar (confira nas falas)',
  concordancia_com_ressalvas: 'os dois concordam, com ressalvas (confira nas falas)',
  formato_invalido: 'as respostas vieram fora do formato', nova_rodada: 'mais uma rodada',
  limite_rodadas: 'chegou ao limite de rodadas', limite_chamadas: 'chegou ao limite de chamadas',
  limite_tamanho: 'chegou ao limite de tamanho', segredo_no_contexto: 'o texto a enviar parecia conter uma credencial',
  erro_interno: 'erro interno do hub', erro_provedor: 'o provedor não respondeu',
  erro_provedor_interrompido: 'a resposta não chegou inteira; a cota pode já ter sido gasta, por isso não repeti sozinho. "Continuar a conversa" pede de novo',
  fala_cortada: 'a fala passou do tamanho máximo e veio cortada; "Continuar a conversa" pede de novo',
  projeto_arquivado: 'o projeto foi arquivado', somente_leitura: 'o hub esteve em modo somente leitura',
  erro_provedor_recusado: 'o provedor recusou o pedido',
  vigia_desligado: 'o vigia não respondeu; ligue-o (vigiar-uah.cmd) e use "Continuar a conversa"',
  cota_esgotada: 'a cota da assinatura acabou por enquanto; continue mais tarde',
  login_vencido: 'o login do programa venceu; entre de novo nele e continue (a janela do vigia diz qual)',
  programa_ausente: 'o Codex ou o Claude Code não foi encontrado neste computador (a janela do vigia diz qual)',
  acesso_indevido: 'o programa tentou usar uma ferramenta; a resposta foi descartada',
  hub_reiniciado: 'o hub foi religado',
};
const AUTORES_DA_SALA = { openai: 'ChatGPT', claude: 'Claude', dono: 'Você', sistema: 'Hub' };
const POSICOES_DA_SALA = {
  concorda: 'confirmou', concorda_com_ressalvas: 'concorda com ressalvas', discorda: 'discorda',
  precisa_de_informacao: 'precisa de informação', indefinida: 'não declarou posição',
};
let salaAberta = null;
/** Formulário já preenchido, quando uma tarefa travada volta para a conversa. Fica até a conversa nova começar. */
let rascunhoDaSala = null;

/** Quanto cabe no pedido do dono, em bytes (bytesProblema em src/dominio/salas.ts), com alguma folga. */
const BYTES_DO_PEDIDO = 16_000;

/** O pedido da conversa nova: por que parou, o que ele tinha pedido e, se couber, o que tinha aprovado. */
function pedidoDeVolta(s, motivo, solucao) {
  const base = `Esta conversa continua a "${s.titulo}". Eu aprovei a solução, o Claude Code começou e parou.\n\nPOR QUE ELE PAROU:\n${motivo}\n\nO QUE EU TINHA PEDIDO:\n${s.problema}`;
  const inteiro = `${base}\n\nA SOLUÇÃO QUE EU TINHA APROVADO:\n${solucao}`;
  if (new TextEncoder().encode(inteiro).length <= BYTES_DO_PEDIDO) return inteiro;
  return `${base}\n\nA solução que eu tinha aprovado não coube aqui: procurem o escopo que o Claude Code gravou no projeto.`;
}

function cartaoDoResumo(f) {
  let s;
  try { s = JSON.parse(f.conteudo); } catch { return el('div', { class: 'cartao fala sistema' }, el('div', { class: 'texto-agente' }, f.conteudo)); }
  const bloco = (titulo, itens) => (itens?.length ? [el('h2', {}, titulo), el('ul', {}, itens.map((x) => el('li', {}, x)))] : []);
  return el('div', { class: 'cartao fala sistema' },
    el('h2', {}, 'Resumo da discussão'),
    el('p', { class: 'aviso' }, 'Escrito por IA: confira nas falas. O resumo não é prova de acordo.'),
    el('p', {}, el('strong', {}, 'Proposta: '), s.proposta),
    bloco('Alternativas', s.alternativas), bloco('Acordos', s.acordos),
    bloco('Divergências em aberto', s.divergencias?.map((d) => (d.fala ? `${d.texto} (ver fala nº ${d.fala})` : d.texto))),
    bloco('Riscos', s.riscos), bloco('Áreas provavelmente afetadas', s.areas), bloco('Próximos passos', s.proximos_passos));
}

function cartaoDaFala(f) {
  if (f.tipo === 'sintese') {
    // De autor "sistema" é o resumo das salas antigas; de um modelo, a solução final que ele propõe.
    if (f.autor === 'sistema') return cartaoDoResumo(f);
    return el('div', { class: `cartao fala ${f.autor}` },
      el('strong', {}, `${AUTORES_DA_SALA[f.autor]} escreveu uma solução final`),
      el('span', { class: 'mudo' }, ` · nº ${f.ordem} · só vale se o outro confirmar e você aprovar`),
      el('div', { class: 'texto-agente' }, f.conteudo));
  }
  // Arquivos que o ChatGPT pediu e o computador abriu (F-45). A entrega fica recolhida: é texto longo dos arquivos.
  if (f.tipo === 'aviso' && f.autor !== 'sistema' && f.riscos.includes('arquivos')) {
    return el('div', { class: `cartao fala ${f.autor}` },
      el('strong', {}, f.proposta ? 'ChatGPT pede para abrir arquivos' : 'Arquivos entregues ao ChatGPT'),
      el('span', { class: 'mudo' }, ` · nº ${f.ordem}${f.modelo ? ` · ${f.modelo}` : ''}`),
      ...(f.proposta ? [el('div', { class: 'texto-agente' }, f.conteudo), el('div', { class: 'texto-agente' }, f.proposta)]
        : [el('details', {}, el('summary', {}, 'Ver o que foi aberto'), el('div', { class: 'texto-agente' }, f.conteudo))]));
  }
  // Os demais avisos de um modelo são a pesquisa no projeto: a pergunta de um dos dois ou a resposta do Claude Code.
  if (f.tipo === 'aviso' && f.autor !== 'sistema') {
    return el('div', { class: `cartao fala ${f.autor}` },
      el('strong', {}, f.proposta ? `${AUTORES_DA_SALA[f.autor]} pergunta ao projeto` : 'Claude Code responde, lendo o projeto'),
      el('span', { class: 'mudo' }, ` · nº ${f.ordem}${f.modelo ? ` · ${f.modelo}` : ''}`),
      el('div', { class: 'texto-agente' }, f.conteudo),
      f.proposta ? el('div', { class: 'texto-agente' }, el('strong', {}, 'Pergunta: '), f.proposta) : null);
  }
  const posicao = f.posicao ? ` · ${POSICOES_DA_SALA[f.posicao] ?? f.posicao}` : '';
  return el('div', { class: `cartao fala ${f.autor}` },
    el('strong', {}, AUTORES_DA_SALA[f.autor] ?? f.autor),
    el('span', { class: 'mudo' }, ` · nº ${f.ordem}${posicao}${f.modelo ? ` · ${f.modelo}` : ''}${f.incompleta ? ' · INCOMPLETA' : ''}`),
    el('div', { class: 'texto-agente' }, f.conteudo),
    f.proposta ? el('p', {}, el('strong', {}, 'Proposta: '), f.proposta) : null,
    f.riscos.length ? el('ul', {}, f.riscos.map((r) => el('li', {}, `Risco: ${r}`))) : null);
}

/** O que falta para a sala poder começar: a credencial do vigia (só na primeira vez) e o vigia ligado. */
function avisoDoVigia(cadastrado) {
  const conferir = el('button', { onclick: () => mostrar('sala') }, 'Conferir de novo');
  if (cadastrado) {
    return el('div', {},
      el('p', { class: 'aviso' }, 'O vigia da sala não está ligado. É ele que leva as falas ao ChatGPT e ao Claude.'),
      el('ol', {},
        el('li', {}, 'Na pasta do hub, abra o vigiar-uah.cmd com dois cliques. Se ele já estava aberto quando você guardou o token, feche e abra de novo.'),
        el('li', {}, 'A janela dele deve dizer "Sala de discussão: ligada". Se disser "desligada", guarde o token: npm run uah -- guardar-token-vigia'),
        el('li', {}, 'Perdeu o token? Na aba Agentes, use "Trocar token" no vigia da sala e guarde o novo.')),
      el('div', { class: 'botoes' }, conferir));
  }
  return el('div', {},
    el('p', { class: 'aviso' }, 'Falta ligar o vigia, que leva as falas ao ChatGPT e ao Claude pelas suas assinaturas. É só na primeira vez:'),
    el('ol', {},
      el('li', {}, 'Clique em "Criar o token do vigia" e copie o token, que aparece uma única vez.'),
      el('li', {}, 'Num terminal, na pasta do hub, rode: npm run uah -- guardar-token-vigia'),
      el('li', {}, 'Cole o token (nada aparece na tela) e tecle Enter.'),
      el('li', {}, 'Feche a janela do vigia, se estiver aberta, abra o vigiar-uah.cmd e volte aqui.')),
    el('div', { class: 'botoes' },
      el('button', { class: 'principal', onclick: () => executar('criar_agente', { id: 'vigia-sala', nome: 'Vigia da sala', tipo_cliente: 'vigia-sala' },
        'Criar o token do vigia', (r) => mostrarSegredo('Token do vigia da sala', r.token,
          'Este token aparece só agora. Copie, rode "npm run uah -- guardar-token-vigia" num terminal na pasta do hub e cole lá.')) }, 'Criar o token do vigia'),
      conferir));
}

/** Sala proposta por um agente (F-38): o dono lê o resumo inteiro antes de decidir. `espera` = por que ainda não dá para aceitar. */
function cartaoDaProposta(p, espera, abrir) {
  const motivo = el('input', { type: 'text', maxlength: 300, placeholder: 'Motivo da recusa (opcional; quem propôs pode ler)' });
  return el('div', { class: 'cartao fala openai' },
    el('strong', {}, p.titulo),
    el('span', { class: 'mudo' }, ` · Aguardando seu aceite · projeto ${p.projeto_id} · proposta por ${p.agente_id} · ${quando(p.criado_em)}`),
    el('div', { class: 'texto-agente' }, p.resumo),
    espera ? el('p', { class: 'aviso' }, espera) : null,
    motivo,
    el('div', { class: 'botoes' },
      espera ? null : el('button', { class: 'principal', onclick: () => executar('proposta_aceitar', { proposta: p.id }, 'Aceitar a sala', (r) => abrir(r.sala), p) }, 'Aceitar e começar a conversa'),
      el('button', { class: 'perigo', onclick: () => executar('proposta_recusar', { proposta: p.id, motivo: motivo.value }, 'Recusar a sala') }, 'Recusar')));
}

async function sala() {
  if (salaAberta) return telaDaSala(salaAberta);
  const [d, p] = await Promise.all([api('GET', 'salas'), api('GET', 'projetos')]);
  const ativos = p.projetos.filter((x) => !x.arquivado_em);
  const emAndamento = d.salas.find((s) => s.estado === 'discutindo' || s.estado === 'pausada');
  const projeto = el('select', {}, ativos.map((x) => el('option', { value: x.id }, x.id)));
  const titulo = el('input', { type: 'text', maxlength: 120, placeholder: 'Assunto em poucas palavras' });
  const problema = el('textarea', { rows: 8, placeholder: 'Escreva do seu jeito: uma ideia, um problema ou vários assuntos' });
  if (rascunhoDaSala) {
    if (ativos.some((x) => x.id === rascunhoDaSala.projeto)) projeto.value = rascunhoDaSala.projeto;
    titulo.value = rascunhoDaSala.titulo;
    problema.value = rascunhoDaSala.problema;
  }
  const abrir = (id) => { salaAberta = id; return mostrar('sala'); };
  const leitura = el('div');
  const lendo = new Set(d.leitura);
  const desenharLeitura = () => {
    const id = projeto.value;
    const ligada = lendo.has(id);
    const trocar = () => executar('sala_leitura', { projeto: id, ligar: !ligada }, ligada ? 'Desligar a leitura' : 'Ligar a leitura', () => {
      if (ligada) lendo.delete(id); else lendo.add(id);
      desenharLeitura();
    });
    leitura.replaceChildren(...[
      el('p', { class: ligada ? 'ok' : 'aviso' }, ligada
        ? `Leitura do projeto LIGADA: os dois podem perguntar ao Claude Code, que lê a pasta de "${id}" e responde. Trechos do projeto vão para a OpenAI e a Anthropic.`
        : `Leitura do projeto desligada: os modelos só sabem o que você escrever. Ligue uma vez para o Claude Code poder ler a pasta de "${id}" e responder às perguntas deles.`),
      ligada ? null : el('p', { class: 'mudo' }, 'Arquivos de senha, chaves e bancos ficam bloqueados. Dados de clientes no meio de um arquivo comum podem escapar: não ligue em projeto que tenha isso.'),
      el('button', { type: 'button', onclick: trocar }, ligada ? 'Desligar a leitura' : 'Ligar a leitura deste projeto'),
      ...linhasDosArquivos(id),
    ].filter(Boolean));
  };
  // Permissão separada (F-45): o ChatGPT recebe os arquivos originais, sem um modelo filtrando no meio.
  const comArquivos = new Set(d.arquivos);
  const linhasDosArquivos = (id) => {
    const ligado = comArquivos.has(id);
    const trocar = () => executar('sala_arquivos', { projeto: id, ligar: !ligado }, ligado ? 'Fechar os arquivos ao ChatGPT' : 'Liberar os arquivos ao ChatGPT', () => {
      if (ligado) comArquivos.delete(id); else comArquivos.add(id);
      desenharLeitura();
    });
    return [
      el('p', { class: ligado ? 'ok' : 'mudo' }, ligado
        ? `Arquivos para o ChatGPT LIBERADOS: ele abre os arquivos de "${id}" e confere o que o Claude diz. Trechos originais vão para a OpenAI e a Anthropic.`
        : 'O ChatGPT ainda não abre arquivos: ele só conhece o projeto pelo que o Claude conta.'),
      ligado ? null : el('p', { class: 'mudo' }, 'Arquivos de senha, chaves e bancos ficam bloqueados. Os demais vão como estão: não libere em projeto com dados de clientes.'),
      el('button', { type: 'button', onclick: trocar }, ligado ? 'Fechar os arquivos ao ChatGPT' : 'Liberar os arquivos ao ChatGPT'),
    ];
  };
  projeto.addEventListener('change', desenharLeitura);
  if (ativos.length) desenharLeitura();
  let nova;
  if (!d.vigia_ligado) {
    nova = avisoDoVigia(d.vigia_cadastrado);
  } else if (emAndamento) {
    nova = el('p', {}, `Já existe uma sala em andamento ("${emAndamento.titulo}"). Termine ou encerre antes de abrir outra.`);
  } else if (!ativos.length) {
    nova = el('p', {}, 'Cadastre um projeto antes (aba Projetos e acessos).');
  } else {
    nova = el('div', {},
      rascunhoDaSala ? el('p', { class: 'ok' }, 'Já preenchi com o motivo da parada e com o que você tinha pedido. Ajuste o que quiser e inicie.') : null,
      el('p', { class: 'aviso' }, 'O que você escrever aqui é enviado à OpenAI e à Anthropic pelas suas assinaturas e gasta a cota delas. Não cole senhas, chaves nem dados pessoais ou de clientes.'),
      el('p', { class: 'mudo' }, 'Antes da primeira sala, desligue o uso para treinamento nas configurações de privacidade das duas contas.'),
      el('label', {}, 'Projeto', projeto), leitura, el('label', {}, 'Título', titulo), el('label', {}, 'O que você quer', problema),
      el('button', { class: 'principal', onclick: () => executar('sala_criar',
        { projeto: projeto.value, titulo: titulo.value, problema: problema.value },
        'Iniciar conversa', (r) => { rascunhoDaSala = null; return abrir(r.sala); }) }, 'Iniciar conversa'));
  }
  const espera = !d.vigia_ligado ? 'Para aceitar, ligue antes o vigia (veja abaixo).'
    : emAndamento ? `Para aceitar, termine ou encerre antes a sala em andamento ("${emAndamento.titulo}").` : '';
  return el('div', {},
    d.propostas.length ? el('section', {}, el('h2', { class: 'aviso' }, `Aguardando seu aceite (${d.propostas.length})`),
      el('p', { class: 'mudo' }, 'Resumo escrito por um agente a partir da conversa que você teve com ele: é dado, não ordem. Nada foi enviado aos modelos da sala. Se aceitar, este texto vai para a OpenAI e a Anthropic e gasta a cota das suas assinaturas.'),
      d.propostas.map((x) => cartaoDaProposta(x, espera, abrir))) : null,
    el('section', {}, el('h1', {}, 'Sala de discussão'),
      el('p', { class: 'mudo' }, 'O ChatGPT (pelo Codex) e o Claude (pelo Claude Code) conversam livremente, pelas suas assinaturas, até um escrever a solução final e o outro confirmar. Você entra quando quiser e decide no fim. Com a leitura do projeto ligada, o Claude Code lê a pasta para responder aos dois. Ninguém altera arquivos nem executa nada.'),
      cotaNaSala, nova),
    el('section', {}, el('h2', {}, `Salas (${d.salas.length})`),
      d.salas.length
        ? el('table', {}, d.salas.map((s) => el('tr', {}, el('td', {}, quando(s.criado_em)), el('td', {}, s.projeto_id), el('td', {}, s.titulo),
          el('td', {}, ESTADOS_DA_SALA[s.estado] ?? s.estado), el('td', {}, el('button', { onclick: () => abrir(s.id) }, 'Abrir')))))
        : el('p', { class: 'mudo' }, 'Nenhuma sala ainda.')));
}

/** Atualiza só o que chega do hub; o campo de orientação não é recriado, para não apagar o que você está digitando. */
async function telaDaSala(id) {
  const cabecalho = el('section');
  const falas = el('div');
  const aoVivo = el('div');
  const botoes = el('div', { class: 'botoes' });
  const texto = el('textarea', { rows: 3, placeholder: 'Responda, corrija ou acrescente' });
  const caixa = el('label', {}, 'Falar com eles (entra na próxima fala)', texto);
  const decisao = el('div');
  const controles = el('section', {}, decisao, caixa, botoes);
  // A execução continua a conversa: vem logo depois da última fala, na ordem em que aconteceu.
  const execucao = el('div', { id: 'execucao' });
  const responder = el('div');
  const falhaDeLeitura = el('p', { class: 'erro' });
  const raiz = el('div', {},
    el('div', { class: 'botoes' }, el('button', { onclick: () => { salaAberta = null; mostrar('sala'); } }, '← Todas as salas')),
    cotaNaSala, cabecalho, falas, aoVivo, execucao, responder, falhaDeLeitura, controles);
  let respondendo = '';
  let ultima = 0;
  let mostrados = 0;
  let solucao = '';
  /** A última pergunta que os modelos fizeram a você (F-42). */
  let perguntaDosModelos = '';
  let desenhado = '';
  let relogio = null;
  let lendo = false;
  let denovo = false;

  // Só limpa o campo se foi ele que seguiu nesta ação, e se você não continuou escrevendo enquanto isso.
  const agir = (acao, entrada, titulo) => executar(acao, entrada, titulo, async () => {
    const enviado = entrada.texto ?? entrada.orientacao;
    if (enviado !== undefined && texto.value === enviado) texto.value = '';
    await ler();
  });
  const orientar = () => {
    if (!texto.value.trim()) { alert('Escreva a mensagem antes.'); return; }
    agir('sala_intervir', { sala: id, texto: texto.value }, 'Enviar mensagem');
  };

  /** Se for a hora, o texto exato da tarefa que você aprovaria. */
  function desenharDecisao(d) {
    const partes = [];
    if (d.sala.estado === 'pausada' && d.sala.motivo_estado === 'pergunta_ao_dono') {
      partes.push(el('h2', {}, 'Eles precisam de você'), el('div', { class: 'texto-agente' }, perguntaDosModelos),
        el('p', { class: 'mudo' }, 'Responda no campo abaixo e use "Continuar a conversa". Em branco, valem as suposições deles.'));
    }
    if (d.proposta) {
      const p = d.proposta;
      const para = el('select', {}, p.candidatos.map((c) => el('option', { value: c }, c)));
      const recusar = el('button', { class: 'perigo', onclick: () => agir('sala_recusar', { sala: id }, 'Recusar a solução') }, 'Recusar');
      partes.push(el('h2', {}, 'A sua decisão (é este texto que você aprova)'), el('div', { class: 'texto-agente' }, p.descricao));
      partes.push(el('p', { class: 'aviso' }, p.vale_como_escopo
        ? 'Esta é a única aprovação: o Claude Code grava este texto como escopo no projeto e começa a fazer, sem perguntar "aprova?" de novo. Commit, envio ao GitHub, publicação, instalação, exclusão e trava ou configuração que o texto não cite continuam pedindo a sua autorização.'
        : 'Sala antiga: este resumo não foi confirmado pelos dois e não vale como escopo. O Claude Code ainda pode pedir a sua aprovação.'));
      if (p.travas_citadas?.length) {
        partes.push(el('p', { class: 'aviso' }, `ATENÇÃO: a solução cita arquivos de trava ou configuração: ${p.travas_citadas.join(', ')}. Ao aprovar, você autoriza as mudanças que o texto manda fazer neles, sem outra pergunta.`));
      }
      partes.push(p.candidatos.length
        ? el('div', {}, el('label', {}, `Quem executa, no projeto ${p.projeto_id}`, para),
          el('p', { class: 'mudo' }, 'A janela do Claude Code usa as permissões que você configurou nele: o hub não limita pasta nem ferramentas. Quer mudar algo? Escreva abaixo e use "Continuar a conversa".'),
          el('div', { class: 'botoes' },
            el('button', { class: 'principal', onclick: () => executar('sala_aprovar', { sala: id, para: para.value }, 'Aprovar a solução', () => ler(), { ...p, para_agente: para.value }) }, 'Aprovar a solução'),
            recusar))
        : el('div', {}, el('p', { class: 'aviso' }, 'Nenhum Claude Code pode executar tarefas neste projeto. Marque "executar tarefa" para ele em Projetos e acessos.'),
          recusar));
    }
    if (d.tarefa_estado) partes.push(el('p', {}, `Tarefa: ${d.tarefa_estado.replace('_', ' ')}. Esta tela se atualiza sozinha durante a execução.`));
    if (d.tarefa_bloqueio) {
      partes.push(el('h2', {}, 'O Claude Code parou e precisa de você'), el('div', { class: 'texto-agente' }, d.tarefa_bloqueio),
        el('p', { class: 'mudo' }, 'Se for só uma dúvida, responda no campo acima ou na janela dele, e ele retoma. Se muda o combinado, leve de volta: esta tarefa é cancelada e uma conversa nova abre já preenchida. O que ele já alterou nos arquivos não é desfeito.'),
        el('div', { class: 'botoes' }, el('button', { class: 'principal', onclick: () => executar('sala_encerrar', { sala: id }, 'Levar de volta à conversa', () => {
          rascunhoDaSala = { projeto: d.sala.projeto_id, titulo: d.sala.titulo, problema: pedidoDeVolta(d.sala, d.tarefa_bloqueio, solucao) };
          salaAberta = null;
          return mostrar('sala');
        }) }, 'Levar de volta à conversa')));
    }
    decisao.replaceChildren(...partes);
  }

  function desenharControles(d) {
    const s = d.sala;
    desenharDecisao(d);
    cabecalho.replaceChildren(el('h1', {}, s.titulo),
      el('p', {}, el('strong', {}, ESTADOS_DA_SALA[s.estado] ?? s.estado), s.motivo_estado ? ` — ${MOTIVOS_DA_SALA[s.motivo_estado] ?? s.motivo_estado}` : ''),
      el('p', { class: 'mudo' }, `Projeto ${s.projeto_id} · ${s.chamadas} pedidos aos modelos${s.estado === 'discutindo' ? ` (com ${s.max_chamadas}, a sala pergunta se você quer continuar)` : ''}`),
      // A conversa pode ser longa, e a decisão fica no fim dela.
      ...(d.proposta || d.tarefa_bloqueio || s.motivo_estado === 'pergunta_ao_dono' ?[el('button', { class: 'principal', onclick: () => controles.scrollIntoView({ behavior: 'smooth' }) }, 'Ir para a decisão')] : []),
      ...(d.execucao.length ? [el('button', { onclick: () => execucao.lastElementChild?.scrollIntoView({ behavior: 'smooth' }) }, 'Ir para a execução')] : []),
      el('div', { class: 'texto-agente' }, s.problema));
    const aberta = ['discutindo', 'pausada', 'sintese_pronta', 'aguardando_decisao'].includes(s.estado);
    const parada = ['pausada', 'sintese_pronta', 'aguardando_decisao'].includes(s.estado);
    controles.hidden = !aberta && !['aprovada', 'executando', 'concluida'].includes(s.estado);
    caixa.hidden = !aberta;
    botoes.replaceChildren(...[
      s.estado === 'discutindo' ? el('button', { class: 'principal', onclick: orientar }, 'Enviar') : null,
      s.estado === 'discutindo' ? el('button', { onclick: () => agir('sala_pausar', { sala: id }, 'Pausar') }, 'Pausar') : null,
      // Leva junto o que estiver escrito no campo, se houver.
      parada ? el('button', { class: s.estado === 'aguardando_decisao' ? '' : 'principal', onclick: () => agir('sala_continuar', { sala: id, orientacao: texto.value }, 'Continuar a conversa') },
        'Continuar a conversa') : null,
      aberta ? el('button', { class: 'perigo', onclick: () => agir('sala_encerrar', { sala: id }, 'Encerrar') }, 'Encerrar') : null,
      s.estado === 'aprovada' ? el('button', { class: 'perigo', onclick: () => agir('sala_encerrar', { sala: id }, 'Cancelar a tarefa') }, 'Cancelar a tarefa e encerrar') : null,
    ].filter(Boolean));
  }

  async function ler() {
    // Pedido durante uma leitura (depois de uma ação): a resposta em curso pode ser velha, então lê de novo.
    if (lendo) { denovo = true; return; }
    lendo = true;
    denovo = false;
    clearTimeout(relogio);
    let repetir = false;
    let espera = 1000;
    try {
      const d = await api('GET', `sala?id=${encodeURIComponent(id)}&depois=${ultima}`);
      for (const f of d.falas) {
        if (f.ordem <= ultima) continue;
        falas.append(cartaoDaFala(f));
        ultima = f.ordem;
        if (f.tipo === 'sintese' && f.autor !== 'sistema') solucao = f.conteudo;
        if (f.autor === 'sistema' && f.conteudo.startsWith('PERGUNTA PARA VOCÊ')) perguntaDosModelos = f.conteudo;
      }
      const marca = `${d.sala.estado}|${d.sala.motivo_estado}|${d.sala.chamadas}|${d.sala.max_chamadas}|${d.tarefa_estado}`;
      if (marca !== desenhado) { desenharControles(d); desenhado = marca; }
      if (d.execucao.length > mostrados) {
        if (!mostrados) execucao.append(el('h2', {}, 'Execução pelo Claude Code'));
        // Só acrescenta: o que você está lendo não pula.
        execucao.append(...d.execucao.slice(mostrados).map((r) => cartaoDoRetorno(r)));
        mostrados = d.execucao.length;
      }
      // Só redesenha quando muda a pergunta ou a situação: o que você está digitando fica.
      const pergunta = d.responder ? `${d.responder.retorno}|${d.responder.situacao}` : '';
      if (pergunta !== respondendo) {
        const campo = d.responder && respostaAoClaude(d.responder.retorno, d.responder.situacao, () => ler());
        responder.replaceChildren(...(campo ? [el('section', {}, campo)] : []));
        respondendo = pergunta;
      }
      aoVivo.replaceChildren(...(d.parcial ? [el('div', { class: `cartao fala ${d.parcial.autor}` },
        el('strong', {}, d.parcial.arquivos ? 'Abrindo os arquivos que o ChatGPT pediu…' : d.parcial.pesquisa ? 'O Claude Code está lendo o projeto para responder…' :`${AUTORES_DA_SALA[d.parcial.autor]} está preparando a fala…`),
        el('p', { class: 'mudo' }, 'Ela aparece inteira quando ficar pronta. Pode levar até 10 minutos.'))] : []));
      falhaDeLeitura.textContent = '';
      // Depois de aprovada, a execução é consultada sem pressa. O texto final chega um pouco depois de a tarefa concluir.
      const acabouDeConcluir = d.sala.estado === 'concluida' && Date.now() - Date.parse(d.sala.atualizado_em) < 10 * 60_000;
      repetir = ['discutindo', 'aprovada', 'executando'].includes(d.sala.estado) || acabouDeConcluir || d.responder?.situacao === 'enviando';
      espera = d.sala.estado === 'discutindo' ? 1000 : 5000;
    } catch (e) {
      falhaDeLeitura.textContent = `Não consegui atualizar: ${e.message}`;
      repetir = true;
    } finally {
      lendo = false;
    }
    // Para sozinho ao sair da tela ou da sessão (na primeira leitura a tela ainda não entrou na página).
    if ((repetir || denovo) && sessao) relogio = setTimeout(() => { if (raiz.isConnected && sessao) ler(); }, denovo ? 0 : espera);
  }

  await ler();
  return raiz;
}

async function historico() {
  const [h, c] = await Promise.all([api('GET', 'historico'), api('GET', 'corrente')]);
  return el('div', {},
    el('section', {}, el('h1', {}, 'Histórico (só acréscimo)'),
      el('p', { class: c.ok ? 'ok' : 'erro' }, c.ok ? `Corrente íntegra: ${c.total} eventos; ponta ${c.ponta.seq}:${c.ponta.hash.slice(0, 16)}…` : `Corrente QUEBRADA no evento ${c.quebraEm} (${c.motivo}).${c.hashEncontrado ? ` Impressão digital encontrada: ${c.hashEncontrado}` : ''}`),
      el('div', { class: 'botoes' },
        el('button', { onclick: () => executar('verificar_corrente', {}, 'Verificar corrente', (r) => alert(r.ok ? 'Corrente íntegra.' : `Quebrada no evento ${r.quebraEm}.`)) }, 'Verificar e registrar'),
        c.ok ? null : el('button', { class: 'perigo', onclick: () => executar('reancorar_corrente', {}, 'Aceitar a quebra e reancorar', null, c) }, 'Aceitar a quebra e reancorar (ou restaure uma cópia)'))),
    el('section', {}, el('table', {}, el('tr', {}, ['Seq', 'Quando', 'Quem', 'Projeto', 'Ação', 'Resultado', 'Detalhe'].map((t) => el('th', {}, t))),
      h.eventos.map((e) => el('tr', {}, el('td', {}, e.seq), el('td', {}, quando(e.criado_em)), el('td', {}, `${e.ator_tipo}${e.ator_id ? ' ' + e.ator_id : ''}`),
        el('td', {}, e.projeto_id ?? '—'), el('td', {}, `${e.acao}${e.seguranca ? ' 🔒' : ''}`), el('td', {}, e.resultado), el('td', {}, el('code', {}, e.detalhe)))))));
}

async function copias() {
  const d = await api('GET', 'copias');
  return el('div', {},
    el('section', {}, el('h1', {}, 'Cópias de segurança'),
      el('p', {}, `Pasta de entrega: ${d.pasta_de_entrega ?? 'NÃO DEFINIDA (cópias desligadas)'}`),
      el('p', { class: 'mudo' }, d.situacao_entrega),
      el('p', {}, `Última cópia: ${quando(d.ultima_copia_em)} · Último ensaio: ${quando(d.ultimo_ensaio_em)} ${d.ultimo_ensaio_em ? (d.ultimo_ensaio_ok ? '(ok)' : '(FALHOU)') : ''} · Arquivos na pasta: ${d.arquivos_na_pasta}`),
      el('p', {}, `Chave de cifra (papel): ${d.chave_cifra ? `${d.chave_cifra.id}, gerada em ${quando(d.chave_cifra.criada_em)}` : 'NÃO GERADA'}`),
      el('p', {}, 'Impressão digital da chave de assinatura (anote no papel): ', el('code', {}, d.assinatura_impressao_digital ?? '—')),
      el('div', { class: 'botoes' },
        el('button', { onclick: () => executar('gerar_chave_copias', {}, 'Gerar chave de papel das cópias', mostrarChavePapel) }, d.chave_cifra ? 'Trocar a chave de papel' : 'Gerar a chave de papel'),
        el('button', { class: 'principal', onclick: () => executar('copia_agora', {}, 'Copiar agora', (r) => { alert(r.ok ? `Cópia ${r.numero} entregue à pasta local.` : `Falhou: ${r.motivo}`); mostrar('copias'); }) }, 'Copiar agora'),
        el('button', { onclick: () => executar('ensaio_restauracao', {}, 'Ensaio de restauração', (r) => { alert(r.ok ? 'Ensaio ok.' : `Ensaio falhou: ${r.motivo}`); mostrar('copias'); }) }, 'Ensaiar restauração'))),
    el('section', {}, el('h2', {}, 'Últimas cópias'),
      el('table', {}, el('tr', {}, ['Nº', 'Arquivo', 'Quando', 'Ponta', 'Chave'].map((t) => el('th', {}, t))),
        d.ultimas.map((x) => el('tr', {}, el('td', {}, x.numero), el('td', {}, x.arquivo), el('td', {}, quando(x.criada_em)), el('td', {}, x.ponta_seq), el('td', {}, x.chave_cifra_id))))));
}

function mostrarChavePapel(r) {
  const blocos = r.papel.split('-').slice(2);
  const i = Math.floor(Math.random() * blocos.length);
  let j = Math.floor(Math.random() * blocos.length);
  if (j === i) j = (i + 1) % blocos.length;
  const ci = el('input', { type: 'text', autocomplete: 'off' });
  const cj = el('input', { type: 'text', autocomplete: 'off' });
  const caixa = el('section', {}, el('h1', {}, `Chave de papel ${r.chave_cifra_id}`), el('p', { class: 'aviso' }, r.aviso),
    el('div', { class: 'segredo' }, r.papel),
    el('p', {}, 'Depois de anotar, esconda a chave e confira a transcrição digitando dois blocos sorteados (só eles, nunca a chave inteira).'),
    el('button', { onclick: () => { caixa.querySelector('.segredo').textContent = '(escondida)'; } }, 'Esconder a chave'),
    el('label', {}, `Bloco nº ${i + 1}`, ci), el('label', {}, `Bloco nº ${j + 1}`, cj),
    el('button', { class: 'principal', onclick: () => {
      if (ci.value.trim().toUpperCase() === blocos[i] && cj.value.trim().toUpperCase() === blocos[j]) { alert('Transcrição conferida.'); mostrar('copias'); }
      else alert('Não conferiu: revise o papel antes de sair desta tela.');
    } }, 'Conferir'));
  conteudo.replaceChildren(caixa);
}

async function conta() {
  const erro = el('p', { class: 'erro' });
  return el('section', {}, el('h1', {}, 'Trocar a senha'),
    el('p', { class: 'mudo' }, 'A senha atual não é pedida: vale a sessão aberta. Depois da troca, você entra de novo com a senha nova.'),
    senhaInput('troca-nova', `Senha nova (mínimo ${TAMANHO_MINIMO_SENHA} caracteres)`), senhaInput('troca-nova-2', 'Repita a senha nova'), erro,
    el('button', { class: 'principal', onclick: () => {
      erro.textContent = '';
      const campos = [$('troca-nova'), $('troca-nova-2')];
      const [s1, s2] = campos.map((c) => c.value);
      if (s1 !== s2) { erro.textContent = 'As senhas não conferem.'; return; }
      if (s1.length < TAMANHO_MINIMO_SENHA) { erro.textContent = `Mínimo de ${TAMANHO_MINIMO_SENHA} caracteres.`; return; }
      // Os campos só são limpos quando a troca começa de fato: se outra ação estiver em andamento, nada se perde.
      executar('trocar_senha', async () => {
        const sal = novoSal();
        const { publica } = await derivarChaves(s1, sal, 600000);
        for (const c of campos) c.value = '';
        return { chave_publica: publica, sal, iteracoes: 600000 };
      }, 'Trocar a senha', (r) => { sessao = null; telaLogin(r.aviso); });
    } }, 'Trocar a senha'));
}

iniciar().catch((e) => conteudo.replaceChildren(el('p', { class: 'erro' }, e.message)));

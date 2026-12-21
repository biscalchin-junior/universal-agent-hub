// Painel do dono. Todo conteúdo vindo do hub entra como TEXTO (textContent), nunca como HTML (DS3 regra 6; P-9).
// A senha é digitada só ao entrar. Ela autoriza uma chave temporária, que assina o texto exato de cada ação (P-6 revista).
import { derivarChaves, criarChaveDaSessao, ehDesafioDeLogin, assinar, assinarAcao, novoSal, TAMANHO_MINIMO_SENHA } from '/painel/senha-que-assina.js';
import { criarUmaPorVez } from '/painel/uma-por-vez.js';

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
  mostrar('inicio');
}

function telaConfigurar(recuperar = false) {
  $('navegacao').hidden = true;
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
  ['inicio', 'Início'], ['aprovacoes', 'Aprovações'], ['projetos', 'Projetos e acessos'], ['agentes', 'Agentes'],
  ['conversas', 'Mensagens e tarefas'], ['historico', 'Histórico'], ['copias', 'Cópias'], ['conta', 'Conta'],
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
    const telas = { inicio, aprovacoes, projetos, agentes, conversas, historico, copias, conta };
    const tela = await telas[aba]();
    if (sessao) conteudo.replaceChildren(tela);
  } catch (e) {
    if (sessao) conteudo.replaceChildren(el('p', { class: 'erro' }, e.message));
  }
}

// ---------- telas ----------

async function inicio() {
  const d = await api('GET', 'inicio');
  const caixa = el('div');
  if (d.restauracao_pendente) {
    const r = d.restauracao_pendente;
    caixa.append(el('section', {}, el('h2', { class: 'erro' }, 'Restauração aguardando a sua confirmação'),
      el('pre', {}, JSON.stringify(r, null, 2)),
      el('button', { class: 'principal', onclick: () => executar('confirmar_restauracao', {}, 'Confirmar restauração', null, r) }, 'Confirmar restauração')));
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
  const agentesAtivos = a.agentes.filter((x) => !x.arquivado_em);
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
      g.arquivado_em ? null : el('div', { class: 'botoes' },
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

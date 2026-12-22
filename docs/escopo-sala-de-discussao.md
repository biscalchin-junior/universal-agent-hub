# Escopo: sala de discussão no painel (ChatGPT e Claude conversando)

> **Substituído em parte em 22/12/2026** por `docs/escopo-sala-assinaturas.md`: sem API paga, pelas assinaturas do dono. Onde
> os dois divergirem (provedores, chaves, custo, limites, itens fora de escopo), vale o novo.

**Status: aprovado** pelo usuário em 21/12/2026 ("aprovo, fura a fila e segue com a etapa 1", escrito no chat depois do
resumo). Item **F-28** da fila, furou a fila por decisão expressa. O "aprovo" vale para o documento inteiro, **inclusive
as recomendações das 12 decisões da seção 11**, que passam a ser as decisões tomadas. Só a Etapa 1 foi autorizada para
implementar agora; cada etapa seguinte é uma sessão própria.

**Ajustes de implementação decididos na Etapa 1** (mesmas garantias, menos peças):
- As falas ficam numa **tabela própria** (`sala_falas`, imutável), e não na tabela `mensagens`: assim não aparecem na
  caixa dos agentes e não fazem o vigia abrir janela. O autor é um valor fixo (`openai`, `claude`, `dono`, `sistema`),
  sem cadastrar agentes de voz.
- O **resumo consolidado é calculado** pelo hub a cada chamada (rodadas antigas comprimidas, as duas últimas por
  inteiro), e não guardado.
- O consenso só vale **a partir da 2ª rodada**: modelos tendem a concordar de cara, e isso não é discussão.
- Erro que dá para repetir (limite de taxa, rede, servidor) esgota 2 repetições e **pausa** a sala; chave recusada
  leva a `falhou`, que é final. Hub reiniciado põe a sala em `pausada`.
- Resposta de modelo sem o bloco final correto fica como posição `indefinida` (nunca "concorda"); duas seguidas
  pausam a sala.

**Etapa 1 feita em 22/12/2026** (domínio, banco e coordenador com provedor falso; 20 testes novos, suíte em 97).
**Etapa 2 feita em 22/12/2026** (adaptadores, chaves e ligação no hub; 20 testes novos, suíte em 117). Ajustes de
implementação, conferidos na documentação oficial dos dois provedores em 21–22/12/2026:
- Adaptadores por `fetch` nativo (sem dependência nova, R09), hosts fixos no código (`api.openai.com`,
  `api.anthropic.com`); só os testes podem apontar para `127.0.0.1`. OpenAI: Responses API, `store:false`,
  `reasoning.effort:"low"`, teto de saída acrescido de folga (o teto inclui o raciocínio). Anthropic: Messages API,
  versão `2026-10-21`, **sem** `temperature`, `top_p` e `top_k` (dão erro 400 nessa versão).
- Erro classificado só por status e por um código curto que passa numa lista de caracteres seguros; o texto da
  mensagem do provedor nunca é guardado nem repassado. Novos tipos: `sem_saldo` (crédito acabou ou limite de gasto
  atingido: não repete, sala vira `falhou`) e `interrompido` (a conexão caiu depois de o provedor começar a
  responder: **não repete sozinho**, porque o pedido pode já ter sido cobrado; guarda o texto parcial e pausa).
- Chaves: variáveis `UAH_OPENAI_API_KEY` e `UAH_ANTHROPIC_API_KEY`, lidas uma vez ao ligar e apagadas do ambiente do
  processo; ficam só dentro de um objeto que não se imprime. O comando `guardar-chave` as pede escondidas e as grava
  na variável do usuário do Windows (nunca passam pelo chat). Sem as duas, a sala não inicia e o hub diz quais faltam.
- **Respostas às perguntas abertas:** o limite de gasto da Anthropic é por **organização e workspace**, não por chave
  (recomendado: workspace só do UAH com limite); o da OpenAI vale por organização, projeto e chave. Modelos padrão:
  `gpt-6.2-sol` e `claude-sonnet-5-5` (trocáveis em `modelosSala`). Opus 5.6 é modelo "Covered" (retenção de 30
  dias); Sonnet 5.5 não. A varredura de segredos do repositório passou a reconhecer chaves `sk-...`.
**Etapa 3 feita em 22/12/2026** (aba "Sala" no painel, ações assinadas `sala_*`; suíte em 122).
**Etapa 4 feita em 22/12/2026** (resumo por `claude-haiku-5-5`, decisão assinada, tarefa congelada; suíte em 126).
Ajuste: o autor da tarefa é o agente interno `sala-uah`, sem token nem acesso. O teste real foi feito
pelas assinaturas, não por API paga: ver `docs/escopo-sala-assinaturas.md`, Etapa 5.

Data: 21/12/2026 · Risco: R3 (mexe em aprovação humana, segredos, auditoria e isolamento) · Modelo recomendado para
implementar: mais capaz.

> **Legenda dos códigos**
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): `core/CLASSIFICACAO-DE-RISCO.md` do framework de
>   agentes (não está neste repositório).
> - `DS1` isolamento do hub em relação aos processos locais, `DS3` aprovação só humana, `DS5` proteção das
>   credenciais, `DS6` auditoria resistente a adulteração: `docs/seguranca-v1.md`.
> - `P-6` assinatura em toda ação que altera o estado: `docs/seguranca-v1.md`.
> - `F-21` aceite automático de tarefas, `F-23` pastas e vigia, `F-25` vigia também para mensagens, `F-26` modo
>   escriba: `docs/fila.md`.
> - `R09` dependência nova com justificativa: regras do framework, resumidas em `AGENTS.md`.

## 1. Objetivo e fluxo do usuário

O usuário abre uma **sala** no painel, descreve uma ideia ou problema e **assiste** a um modelo da OpenAI e a um modelo
da Claude discutindo em rodadas. Pode intervir, pedir mais uma rodada, pausar ou encerrar. No fim, o hub mostra uma
síntese (proposta, acordos, divergências, riscos, plano). O usuário aprova, pede ajustes ou recusa. Só depois da
aprovação o Claude Code pode implementar, no projeto escolhido.

```text
Descrever  →  Discutindo (rodadas visíveis)  →  Síntese  →  Decisão do dono  →  Execução (Claude Code)
              ↑ intervir / pausar / encerrar      ↑ pedir ajustes volta à discussão
```

Separação que não se mistura: **discutir** (só texto, sem acesso a arquivos), **propor** (síntese congelada),
**aprovar** (ato do dono, assinado) e **executar** (Claude Code, na pasta escolhida).

## 2. O que existe hoje (conferido no código, não só na documentação)

| Peça | Onde | Situação |
|---|---|---|
| Mensagens imutáveis, com autor, destinatário, tipo e `resposta_a` | `src/db/schema.ts`, `src/dominio/mensagens.ts` | Funciona, testado |
| Tarefas e **aprovação assinada**: texto congelado por impressão digital; mudar o texto derruba a aprovação | `src/dominio/tarefas.ts` (`conferirAprovacao`, `hashDaTarefa`) | Funciona, testado |
| Estados de tarefa: `proposta`, `aprovada`, `recusada`, `aceita`, `em_andamento`, `concluida`, `bloqueada`, `cancelada` | `src/dominio/tarefas.ts` | Funciona |
| Painel com login por senha, chave de sessão que assina cada ação, "uma ação por vez", segurança de borda (CSP com `connect-src 'self'`) | `src/http/painel.ts`, `src/painel/*`, `src/http/borda.ts` | Funciona; conferido pelo usuário no navegador |
| Aba "Mensagens e tarefas": lista **plana** por projeto, sem rodadas, sem atualização sozinha | `src/painel/app.js` (`conversas`) | Funciona, mas é só leitura |
| Histórico só-acréscimo com corrente de impressões digitais | `src/dominio/auditoria.ts` | Funciona, testado |
| Limites por agente (chamadas por minuto, tarefas por hora, tamanho de mensagem) | `src/config.ts`, `src/dominio/limites.ts` | Funciona |
| Isolamento entre projetos e capacidades por agente | `src/dominio/projetos.ts` | Funciona, testado |
| **Vigia**: programa à parte, na conta do usuário, que abre o Claude Code na pasta quando há tarefa aprovada ou mensagem | `src/vigia.ts` | Tarefa: conferido de ponta a ponta. Mensagem e modo escriba: teste automatizado, **teste real do usuário ainda falta** |
| Nenhuma chamada a provedor de IA (OpenAI, Anthropic) | `src` inteiro | **Não existe.** Só há uma citação num filtro de segredos |

**Não existe hoje:** entidade "discussão", rodadas, coordenador, chamada a modelo por API, tela ao vivo, síntese,
pausa e encerramento. Nada disso deve ser tratado como pronto.

**Permissões reais do Claude Code hoje:** a janela de tarefa aprovada abre o `claude` comum, com **as permissões da
configuração do próprio usuário** no Claude Code. O hub e o vigia **não limitam** pasta nem ferramentas nessa janela.
Só a janela de mensagem (modo escriba) tem limites fixos, impostos pelo Claude Code.

## 3. Decisões antigas: manter, rever ou substituir

O usuário pediu para tratar as decisões antigas como histórico, não como obrigação. Esta é a recomendação para cada
uma. **A escolha é do usuário** (seção 11).

| Decisão antiga | Recomendação | Motivo |
|---|---|---|
| `DS3`: só o dono aprova, com assinatura sobre o conteúdo; agente nunca aprova | **Manter** | É exatamente o requisito "só depois da minha aprovação". Reaproveita 90% do que existe |
| `DS6`: histórico só-acréscimo e resistente a adulteração | **Manter** | Pedido expresso: registrar tudo sem enfraquecer |
| Isolamento entre projetos e capacidades por agente | **Manter** | Pedido expresso |
| `P-6`: toda ação que altera estado é assinada com a chave da sessão | **Manter** | Pausar, encerrar, intervir e decidir passam a ser ações assinadas, sem pedir a senha de novo |
| `DS1`: o hub roda numa conta Windows separada, e a janela do Claude Code é aberta por programa na conta do usuário | **Manter para a execução; rever para a discussão** | A execução continua com o vigia. A discussão só manda texto a provedores, sem abrir janela |
| v1 "sem internet": o hub só fala em `127.0.0.1` e não faz chamada de saída | **Rever** | Chamar OpenAI e Anthropic exige saída de rede. Isso passa a ser uma exceção explícita, só para os dois provedores |
| v1 "o hub não executa nada" | **Manter** | A discussão não executa nada; a execução é do vigia, como hoje |
| v1 "comunicação por caixa de entrada, sem tempo real" | **Substituir só para a sala** | A sala precisa de falas que aparecem conforme chegam. A caixa de entrada continua para agentes externos |
| `DS5`: segredos protegidos pela conta do serviço, nunca em texto puro no banco | **Manter, com limite honesto** | Ver seção 7 |

## 4. Como ligar o painel aos modelos: alternativas

> **Fatos de provedor:** lidos nas páginas oficiais em 21/12/2026 (leitura delegada a um subagente; trechos e URLs
> abaixo). Preços e nomes de modelo mudam: **conferir de novo na hora de implementar**. Nenhuma chave foi criada ou
> configurada.

**A. OpenAI por API (Responses API).**
- Pacote oficial `openai` (npm). Autenticação por chave (`OPENAI_API_KEY`). Streaming com `stream: true` e eventos
  como `response.output_text.delta` e `response.completed`.
- A API é **cobrada à parte da assinatura do ChatGPT** ("billed ... separately from ChatGPT").
- Modelos de texto atuais na página de modelos: `gpt-6.3-astra` (principal, US$ 8 entrada / US$ 40 saída por milhão de
  tokens), `gpt-6.2-sol` (equilíbrio, US$ 2 / US$ 10), `gpt-6-luna` (barato, US$ 0,10 / US$ 0,50).
- Dados: não são usados para treino por padrão; monitoramento de abuso guarda até 30 dias; o estado da Responses API
  fica 30 dias por padrão, salvo `store: false`. Retenção zero exige aprovação prévia da OpenAI.
- Limite de gasto: existe, por organização, projeto e chave (alerta ou **limite duro**, com erro 429 ao atingir). A
  aplicação não é instantânea, então pode passar um pouco do valor.

**B. Claude (Anthropic): duas formas diferentes.**
- **B1. Messages API, só texto (recomendada para a discussão).** Entra texto, sai texto, sem acesso a arquivos nem a
  terminal. Streaming por `client.messages.stream`. Modelos: Opus 5.5 e 5.6 (US$ 4 / US$ 20), Sonnet 5.5 e 5.6 (US$ 2 /
  US$ 10), Haiku 5.5 (US$ 0,10 / US$ 0,50 até 100 mil tokens de entrada). Autenticação por chave de API.
- **B2. Claude Agent SDK ou `claude -p`, com as ferramentas do Claude Code.** Roda "o mesmo Claude Code". Serve para
  **executar**, não para discutir. Pontos da documentação: `allowedTools` **não é limite** (só aprova); `dontAsk`
  converte pedido de permissão em negação; restrição de pasta por regra vale **só para as ferramentas de arquivo**, e
  um comando de terminal pode escrever fora dela; bloqueio real exige o isolamento (sandbox) do terminal. `--bare` e
  scripts exigem chave de API. A Anthropic **não permite** oferecer login da assinatura (claude.ai) em produto de
  terceiros, salvo aprovação. **Se a assinatura pessoal pode alimentar um script próprio: não confirmei, não assumir.**
- Retenção e treino de dados da API da Anthropic: **não encontrei** nas páginas lidas. Pendente.

**C. ChatGPT aplicativo (sem API).**
- O aplicativo só age quando o usuário fala com ele; o hub não consegue iniciar uma rodada nele. Dá para a rodada do
  ChatGPT ser "cutucada" pelo usuário ("veja a discussão") ou por um agendamento do próprio aplicativo (que já gerou um
  agendamento por conta própria, gasta cota e é frágil). Não serve para "o hub alterna as rodadas sozinho".
- O aplicativo parece ter modos Work e Codex com acesso a pastas locais (fontes de terceiros; não confirmado em
  documento oficial). Isso é uma alternativa **fora do UAH**, não uma peça dele.

**D. Controlar as janelas dos aplicativos** (simular cliques e digitação). **Descartado.** Frágil (muda a cada
atualização), depende da tela ligada e em foco, não dá limite de custo nem de tamanho, e uma instrução maliciosa numa
fala poderia dirigir o teclado do usuário. Só reabrir se A e B ficarem inviáveis.

### Recomendação

**A + B1 para a discussão** (dois provedores por API, texto puro, com limites) e **o vigia atual para a execução**
(janela do Claude Code, depois da aprovação). B2 fica como fase futura da execução, com escopo próprio. Motivos: a
discussão não precisa de acesso a arquivos (menor risco e menor custo); a execução continua separada e com aprovação
humana; e cada peça reaproveita o que já existe.

### Ordem de grandeza de custo (estimativa minha, não medida)

Uma discussão de 4 rodadas (8 falas), com cerca de 6 mil tokens de entrada e 1 mil de saída por fala: **centavos de
dólar** com `gpt-6.2-sol` + Sonnet, e **em torno de meio dólar** com `gpt-6.3-astra` + Opus. O número real depende do
tamanho das falas e do contexto. Quem protege o bolso é o **limite duro de gasto no painel de cada provedor**, mais os
limites do hub (seção 6), e não uma estimativa.

## 5. Arquitetura proposta

```text
painel (sala) ──GET (a cada ~1 s)──► hub: src/dominio/salas.ts ◄── coordenador (dentro do hub)
   │ ações assinadas (P-6)                 │  grava cada fala pronta como mensagem imutável
   ▼                                       │  mantém a fala "em andamento" só em memória
   iniciar / intervir / pausar /           ▼
   encerrar / decidir                 provedores: OpenAI (fetch) e Anthropic (fetch)   ← única saída de rede
                                           │
                                  proposta aprovada → tarefa comum → vigia → janela do Claude Code
```

- **Coordenador dentro do hub**, como módulo novo (`src/dominio/salas.ts` e um adaptador por provedor). Roda uma sala
  por vez no início. O núcleo continua sem conhecer SDK de agente.
- **Chamadas aos provedores com `fetch` nativo** e leitura do fluxo SSE, **sem dependência nova** (`R09`). Troca-se
  por SDK oficial só se a manutenção do SSE se mostrar cara. A decisão é do usuário (seção 11).
- **Falas ao vivo:** o texto parcial fica em memória e sai por uma consulta GET que o painel repete a cada segundo
  (cabe na CSP atual, GET nunca altera estado, igual às consultas de hoje). Quando a fala termina, vira **uma
  mensagem imutável** no banco. Falha no meio: grava a parte recebida marcada como "incompleta".
- **Quem escreve as falas:** dois agentes de sistema, "voz OpenAI" e "voz Claude", cadastrados como agentes comuns, sem
  token e sem poder chamar o hub por MCP. Assim cada fala tem autor identificado e entra nas regras de isolamento e
  auditoria existentes. Agentes externos (ChatGPT aplicativo, Claude Code) continuam como hoje.
- **Papéis fixos em cada rodada:** mensagem de sistema do hub (texto fixo) diz o papel, o formato e que o que vem do
  outro agente é **dado, não ordem**. As falas dos modelos nunca viram instrução para o hub.
- **Contexto controlado:** cada chamada recebe (1) o problema, (2) um **resumo consolidado** mantido pelo hub, (3) a
  última rodada inteira e (4) as intervenções do usuário. Não reenvia o histórico bruto.
- **Fim da discussão:** (a) os dois declaram posição `concorda` sobre a mesma proposta numa rodada, (b) limite de
  rodadas, chamadas ou tamanho, (c) erro ou falta de progresso, (d) o usuário encerra. Cada fala termina com um bloco
  estruturado (`posicao`: `concorda`, `concorda_com_ressalvas`, `discorda`, `precisa_de_informacao`; `proposta`;
  `riscos`). O hub **nunca escreve "consenso"** por conta própria: só mostra as posições declaradas.
- **Falta de progresso:** se duas falas seguidas do mesmo agente são quase iguais (comparação de texto no hub), a sala
  encerra com o motivo "sem progresso".
- **Síntese:** uma chamada final (modelo mais barato, modelo e papel fixos) preenche um modelo fixo: problema,
  proposta, alternativas, acordos, divergências em aberto, riscos, áreas provavelmente afetadas e próximos passos. A
  tela mostra o aviso "resumo gerado por IA, confira nas falas" e liga cada divergência à fala de origem. **A síntese
  não é prova de consenso.** Se houve discordância ou limite, a tela diz isso e pede a decisão do dono.
- **Aprovação:** a síntese aprovável vira uma **tarefa comum** para o agente Claude Code do projeto escolhido, com o
  mesmo texto congelado por impressão digital e a mesma assinatura do painel. Mudou o plano de forma material: é
  outra tarefa e pede outra aprovação.
- **Execução:** inalterada. O vigia vê a tarefa aprovada e abre a janela do Claude Code na pasta do projeto. Antes,
  o painel mostra o projeto escolhido e o texto aprovado. Ver a limitação na seção 7.

### Estados da sala

| Estado | Quem muda | Vai para |
|---|---|---|
| `discutindo` | dono ao iniciar (assinado) | `pausada`, `sintese_pronta`, `interrompida`, `falhou` |
| `pausada` | dono (assinado) | `discutindo`, `encerrada` |
| `sintese_pronta` | coordenador (evento de sistema) | `aguardando_decisao` |
| `aguardando_decisao` | coordenador | `aprovada` (dono), `ajustes` (dono; volta a `discutindo` com nova orientação), `recusada` (dono) |
| `aprovada` | dono (assinado; cria a tarefa) | `executando` (quando a tarefa passa a `em_andamento`), `falhou` |
| `executando` | espelha a tarefa | `concluida`, `falhou`, `interrompida` |
| `encerrada`, `recusada`, `concluida`, `interrompida`, `falhou` | final | (retomar de `interrompida` ou `falhou` cria **nova** tentativa, sem repetir a execução já feita) |

O estado da execução **vem da tarefa existente** (`em_andamento`, `concluida`, `bloqueada`, `cancelada`), não de um
segundo controle paralelo. Isso evita execução duplicada: a mesma tarefa aprovada abre uma só janela (regra do vigia).

## 6. Limites e regras

- **Rodadas:** padrão 4, teto rígido 8 (uma rodada = uma fala de cada agente).
- **Por fala:** máximo de tokens de saída fixo no pedido ao provedor; tamanho de mensagem já limitado em 64 KB.
- **Por sala:** máximo de chamadas e de caracteres de contexto; uma sala ativa por vez; máximo de salas por dia.
- **Custo:** o hub **não mede dinheiro** (as páginas dizem que o custo local é estimativa). O freio de verdade é o
  limite duro de gasto configurado **à mão** no painel de cada provedor (OpenAI por chave ou projeto; Anthropic:
  **conferir no console; não confirmei nas páginas lidas**). O hub conta chamadas e tokens devolvidos e mostra uma
  estimativa marcada como estimativa.
- **Erro do provedor** (429, rede, 5xx, chave inválida): a sala vai a `falhou` ou `pausada` com o motivo na tela. Nenhuma
  tentativa automática infinita: no máximo 2 repetições por fala.
- **Cancelamento:** pausar e encerrar interrompem a chamada em andamento (cancelam a requisição) e gravam a fala
  parcial como incompleta.
- **Retomada:** sala `pausada` continua de onde parou. Sala `interrompida` pelo desligamento do hub volta como
  `pausada`, nunca como `discutindo`.

## 7. Dados enviados, segredos e limitações honestas

**O que cada provedor recebe (v1):**

| Provedor | Recebe |
|---|---|
| OpenAI | A descrição do problema, as falas dos dois lados, o resumo consolidado, as intervenções do usuário e os papéis fixos |
| Anthropic | O mesmo conteúdo |
| Nenhum dos dois | Arquivos do projeto, caminhos de pastas, tokens do hub, senha do painel (o filtro de segredos barra o que parecer credencial antes de enviar) |

O usuário **escreve** o que entra. Se colar código ou dado pessoal na descrição, isso vai aos dois provedores. A tela
da sala mostra essa frase antes de iniciar. Anexar arquivos do projeto à discussão fica **fora da v1**.

**Segredos (as duas chaves):**
- Ficam em **variáveis de ambiente do processo do hub**, lidas uma vez ao ligar. Nunca em código, banco, log, mensagem
  ou documento. Nunca devolvidas por rota alguma.
- Em produção, o hub roda na conta do serviço (`DS1`), cuja configuração a conta do usuário não abre.
- Em desenvolvimento (hub na conta do usuário), **qualquer programa dessa conta, inclusive um agente, consegue ler
  variáveis de ambiente**. Esse risco já foi aceito para os tokens (`DS5`) e vale aqui, com o agravante de que **a chave
  de API gasta dinheiro**. Mitigação: chave nova, **só para o UAH**, com limite duro de gasto baixo.
- A varredura de segredos (`scripts/buscar-segredos.ts`) precisa reconhecer o formato das duas chaves. A conferir se já
  reconhece.

**Limitações que a interface precisa dizer:**
- A síntese e o "acordo" são texto de modelos, não verdade verificada.
- O hub **não prova** que o Claude Code ficou preso à pasta: a janela de execução usa as permissões configuradas pelo
  usuário no Claude Code. Para limitar de verdade (pasta, ferramentas, terminal), seria preciso a fase futura com B2 e
  isolamento do terminal, com escopo próprio.
- Texto escrito por uma IA **nunca** conta como autorização do dono (continua valendo `DS3`).
- Sem a chave de um provedor, a sala não inicia: a tela diz qual falta, sem mostrar valor.

## 8. Execução automática (modo opcional): fora da v1, não aprovado

Não assumir aprovação. Se um dia entrar, seria um escopo próprio, ligado à `F-21`, com estas condições mínimas:
desligado por padrão; ligado só pelo dono, por projeto, com ação assinada; limite de ferramentas, de pasta e de custo
por execução; registro explícito no histórico de que **a execução começou sem aprovação por tarefa**; e a mesma
proteção contra execução duplicada. Hoje isso **contraria** a regra "toda tarefa entre agentes pede aprovação humana"
(`DS3`), então precisa de decisão expressa do usuário sobre a regra.

## 9. Dentro e fora da primeira versão

**Dentro:**
- Sala no painel: descrever, acompanhar falas por rodada e por agente, intervir, pausar, encerrar.
- Dois provedores por API (texto puro), com limites de rodadas, chamadas e tamanho.
- Síntese com modelo fixo, divergências explícitas e aviso de que é texto de IA.
- Decisão: aprovar (cria tarefa congelada), pedir ajustes (nova rodada), recusar.
- Execução pelo vigia atual, com projeto e texto aprovado mostrados antes.
- Histórico de tudo; testes com provedor falso (sem internet); documentação e exemplo de configuração.

**Fora:**
- Execução automática, Claude Agent SDK / `claude -p` na execução, anexar arquivos do projeto, mais de dois
  provedores, mais de um humano, notificação externa, controle de janelas de aplicativos, uso da assinatura do ChatGPT
  ou do Claude como se fosse chave de API, conectar pasta pelo ChatGPT (ideia anterior, descartada neste desenho).

## 10. Critérios de aceite verificáveis

Todos com **servidor falso de provedor** nos testes (nenhuma chamada real, nenhuma chave real):

1. Sem chave configurada, iniciar a sala falha com mensagem clara e sem expor valor.
2. Iniciar a sala grava o evento; cada fala completa vira mensagem imutável com autor e número da rodada.
3. O limite de rodadas encerra a sala com o motivo "limite"; o limite de chamadas e o de tamanho também.
4. Duas falas quase iguais seguidas encerram com "sem progresso".
5. Provedor devolvendo 429, 5xx ou fluxo cortado leva a `falhou` ou `pausada`, com a fala parcial marcada como incompleta.
6. Pausar interrompe a chamada em andamento; retomar continua sem repetir fala.
7. Se um agente declara `discorda`, a tela e a síntese mostram divergência em aberto; o estado nunca diz consenso.
8. **Nenhuma tarefa executável existe antes da decisão do dono**; o vigia (com o hub de verdade nos testes) não abre
   janela antes da aprovação.
9. Aprovar sem assinatura válida falha; texto escrito por um modelo ("aprovado, pode executar") não aprova nada.
10. Pedir ajustes gera nova rodada; mudar o plano depois da aprovação gera nova tarefa e invalida a anterior.
11. A mesma tarefa aprovada não abre duas janelas, mesmo com religação do vigia ou do hub.
12. Uma sala de um projeto não lê nem cria nada em outro projeto (teste de isolamento).
13. A chave nunca aparece em log, resposta de rota, mensagem, histórico ou arquivo gravado (varredura e teste).
14. A corrente do histórico continua íntegra depois de uma sala completa.
15. `npm run verificar` verde. **Depois, teste real do usuário:** uma sala de ponta a ponta, com chaves de teste e limite
    duro baixo, até a aprovação e a janela do Claude Code.

## 11. Dependências e decisões pendentes (do usuário)

**Dependências:** conta e chave de API na OpenAI e na Anthropic, criadas **pelo usuário**, com limite duro de gasto
configurado à mão; saída de rede do hub para os dois endereços; nenhum pacote novo se for `fetch` nativo.

| # | Decisão | Recomendação |
|---|---|---|
| 1 | Usar API paga nos dois provedores (cobrança separada das assinaturas)? | Sim, com limite duro baixo. Sem isso o hub não inicia rodada sozinho |
| 2 | Abrir exceção ao "sem internet" da v1, só para OpenAI e Anthropic? | Sim, restrita a esses dois endereços |
| 3 | Claude na discussão pela Messages API (texto puro), e Claude Code só na execução? | Sim |
| 4 | Chaves em variáveis de ambiente do hub, aceitando o limite de `DS5` no desenvolvimento? | Sim, com chave só do UAH e limite baixo |
| 5 | `fetch` nativo (sem dependência) ou SDKs oficiais? | `fetch` nativo na v1 |
| 6 | Modelos padrão da discussão | Intermediários (`gpt-6.2-sol` e Sonnet), com o principal opcional por sala |
| 7 | Limites padrão: 4 rodadas, teto 8; uma sala por vez | Sim |
| 8 | Falas ao vivo por consulta a cada segundo (em vez de fluxo contínuo)? | Sim, é mais simples e cabe na segurança atual |
| 9 | Manter `DS3`, `DS6` e o isolamento; rever só "sem internet" e "sem tempo real" na sala? | Sim |
| 10 | Execução automática: fora da v1 e só com escopo próprio ligado à `F-21`? | Sim |
| 11 | Contar com o aplicativo do ChatGPT como alternativa sem API? | Só como plano B manual, não como parte da v1 |
| 12 | Este item fura a fila e ganha ID? | A decisão é sua. Sem decisão, vai para o fim |

## 12. Etapas sugeridas (nenhuma iniciada)

| Etapa | O quê | Modelo recomendado |
|---|---|---|
| 1 | Tabelas novas (sala, rodadas), estados, regras e eventos; testes com provedor falso | mais capaz (R3: banco, auditoria, isolamento) |
| 2 | Adaptadores OpenAI e Anthropic (`fetch` + SSE), leitura das chaves, limites, cancelamento | mais capaz (segredos e rede) |
| 3 | Aba "Sala" no painel: descrever, acompanhar, intervir, pausar, encerrar | intermediário |
| 4 | Síntese, decisão, criação da tarefa congelada e ligação com o vigia | mais capaz (aprovação humana) |
| 5 | Documentação, exemplo de configuração, passo a passo manual para criar as chaves e os limites | leve |

Uma etapa por sessão, um commit por etapa, aprovação do escopo antes da etapa 1.

## 13. Perguntas ainda abertas

- Retenção e treino de dados da API da Anthropic (não confirmado).
- Se o console da Anthropic oferece limite duro de gasto por chave (não confirmado).
- Se a assinatura pessoal do Claude pode alimentar um programa próprio (não confirmado; o plano não depende disso).
- Se a varredura de segredos já reconhece o formato das chaves das duas empresas.
- Os modelos e preços citados na seção 4 precisam ser conferidos de novo no dia da implementação.

## Fontes consultadas (21/12/2026)

- OpenAI: preços, modelos, streaming, dados e limites de gasto, em `developers.openai.com/api/docs/`.
- Anthropic: Agent SDK (visão geral e permissões), modo `claude -p`, preços e streaming, em
  `code.claude.com/docs/en/` e `platform.claude.com/docs/en/`.
- Código do repositório lido nesta etapa: `src/db/schema.ts`, `src/dominio/tarefas.ts`, `src/painel/app.js`,
  `src/http/borda.ts`, `src/vigia.ts`, `src/config.ts`, `src/dominio/acoes.ts`, mais o mapa do código.

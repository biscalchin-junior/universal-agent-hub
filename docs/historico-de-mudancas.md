# Histórico de mudanças: Universal Agent Hub (UAH)

Cada alteração pedida, **antes → depois**. Entrada nova vai **no topo**, nunca no fim.

> **Legenda dos códigos**
> - `F-01` a `F-22`: itens de `docs/fila.md` (título na coluna "Item" de lá).
> - `D1` a `D6`: decisões da arquitetura (F-03), `docs/arquitetura-v1.md` 9.1; `D5` é o login do dono no painel.
> - `DS1` a `DS7`: decisões de segurança (F-04), `docs/seguranca-v1.md` (DS1 isolamento dos processos locais, DS3
>   aprovação só humana, DS5 proteção das credenciais, DS6 auditoria resistente a adulteração, DS7 recuperação e
>   continuidade).
> - `I-n`, `L-n`, `P-n`: inconsistência, lacuna e ponto para aprovação da seção "Consolidação da F-04" de
>   `docs/seguranca-v1.md`.

Modelo:

```markdown
## AAAA-MM-DD: título curto
- **Pedido:** o que o usuário pediu, com as palavras dele.
- **Antes:** como era.
- **Depois:** como ficou.
- **Onde:** arquivos, rotas e telas.
- **Atenção:** o que pode surpreender quem mexer depois.
```

---

## 2026-12-21: atalho iniciar-uah.cmd (F-22)
- **Pedido:** "preciso de um executável" e, depois, "sim, cria o atalho iniciar-uah.cmd".
- **Antes:** o hub só ligava pelo terminal, com `npm start`.
- **Depois:** dois cliques em `iniciar-uah.cmd` ligam o hub numa janela própria e abrem o painel no navegador uns 3
  segundos depois. Se faltar o Node ou a pasta `node_modules`, o atalho diz o que fazer e espera uma tecla.
- **Onde:** `iniciar-uah.cmd`, `README.md` (seções 4 e 13), `docs/operacao.md` (seção 3).
- **Atenção:** o navegador abre sempre na porta 3070; com outra porta na configuração, use o endereço que a janela
  mostra. Fechar a janela no X desliga sem a cópia final (o hub só trata Ctrl+C). Um `.exe` com o Node embutido
  não foi feito: pediria escopo próprio.

## 2026-12-21: seção "O que vem por aí" no README
- **Pedido:** "adiciona a seção no readme e sobe", para quem baixa o projeto saber o que vem pela frente.
- **Antes:** a lista de próximos trabalhos só existia em `docs/fila.md`, que o `README.md` não citava.
- **Depois:** o `README.md` tem a seção "O que vem por aí", com os itens abertos da fila em linguagem simples e o link
  para a fila; o `AGENTS.md` manda manter essa seção junto com a fila.
- **Onde:** `README.md`, `AGENTS.md`.
- **Atenção:** a ordem da seção acompanha a da fila; mudou a fila, mude a seção no mesmo commit.

## 2026-12-21: passo a passo para atualizar (F-16)
- **Pedido:** "adiciona essas orientações no readme e no manual" (as instruções de atualização mandadas ao colega).
- **Antes:** o `README.md` dizia numa frase só como atualizar; `docs/operacao.md` não falava de atualização.
- **Depois:** `README.md` seção 13 com seis passos e o sinal de sucesso de cada um; `docs/operacao.md` com a seção
  "9. Atualizar para uma versão nova", que diz também o que a atualização ainda não faz sozinha (F-20).
- **Onde:** `README.md`, `docs/operacao.md`.
- **Atenção:** só documentação; a versão continua 0.2.0.

## 2026-12-21: versão no painel e Novidades no README (F-16)
- **Pedido:** "aplique a 3" (mostrar a versão do hub no painel); escopo aprovado com "1 aceito aprovo" a "5 aceito
  aprovo" e "agora faça preciso disso agora mesmo e publicar no final".
- **Antes:** o número `0.1.0` estava escrito no `package.json` e em `src/copias/copias.ts`, sem aparecer para ninguém;
  o `README.md` não dizia o que mudou entre versões.
- **Depois:** versão **0.2.0**, num lugar só (`src/versao.ts`), no topo do painel (inclusive na tela de entrar), na
  primeira linha do terminal e na rota `estado`; seção "Novidades" no `README.md`, com o que cada atualização pede.
  A atualização automática do banco saiu deste item e virou a F-20.
- **Onde:** `src/versao.ts`, `src/http/painel.ts`, `src/painel/app.js`, `src/painel/estilo.css`, `src/cli.ts`,
  `src/hub.ts`, `src/http/mcp.ts`, `src/copias/copias.ts`, `package.json`, `package-lock.json`, `README.md`, `AGENTS.md`;
  teste em `test/operacao.test.ts`.
- **Atenção:** subiu a versão? Escreva a entrada nas Novidades, senão o teste falha.

## 2026-12-21: quatro correções da revisão da F-17
- **Pedido:** "aprovo", para conferir e corrigir os quatro pontos da revisão do código, sem commit.
- **Antes:** (1) a aba assinava o texto que o hub devolvesse, sem comparar com a tela; (2) um clique durante outra ação
  era descartado sem aviso; (3) um arquivo só com `sessaoMaximaMin` entre 15 e 29 deixou de ligar o hub, porque o padrão
  de sessão parada subiu para 30 (o mesmo com `bytesCorpo` entre 32 KB e 64 KB); (4) limite escrito como texto
  (`"30 minutos"`) era aceito e ficava desligado.
- **Depois:** (1) a aba só assina se a ação, a sessão e os dados forem os da tela, e calcula ela mesma a impressão digital
  da tarefa; (2) aparece o aviso "NÃO foi executada" (o clique duplo no mesmo botão continua ignorado), e a senha nova
  digitada não se perde; (3) o limite que não foi escrito se ajusta ao teto escrito; (4) só vale número inteiro, e nome
  de limite desconhecido é recusado.
- **Onde:** `src/painel/senha-que-assina.js` (`assinarAcao`), `src/painel/uma-por-vez.js` (novo), `src/painel/app.js`,
  `src/config.ts`, `src/dominio/auditoria.ts` (`hashEncontrado`), `src/http/painel.ts`; testes em `test/painel.test.ts` e
  `test/operacao.test.ts`.
- **Atenção:** mudou os dados de uma ação em `dadosDaAcao` (hub)? Mude também `dadosEsperados` (navegador), senão a aba se
  recusa a assinar; os testes acusam. Arquivo de configuração com limite inválido agora impede o hub de ligar.

## 2026-12-21: mapa do código conferido por teste
- **Pedido:** "ligue o teste do mapa", para o mapa não envelhecer sem ninguém notar.
- **Antes:** não havia mapa do código do hub; nada avisaria se um mapa ficasse desatualizado.
- **Depois:** o mapa existe e `npm run verificar` falha quando ele cita arquivo ou nome que sumiu, ou quando há arquivo
  em `src/`, `test/` ou `scripts/` fora dele.
- **Onde:** `.claude/skills/mapa-do-codigo/SKILL.md`, `test/mapa.test.ts`.
- **Atenção:** criou, renomeou ou apagou arquivo ou função citada? O teste falha até o mapa ser corrigido.

## 2026-12-21: senha só no login e limites novos (F-17)
- **Pedido:** "quero por a senha uma vez só para logar e não mais" e "aprovo 30 minutos parada, 8 horas máximo, cotas
  maiores"; escopo aprovado com "aprovo o escopo da F-17 e aprovo a F-04".
- **Antes:** toda ação do painel abria uma janela pedindo a senha; sessão de 15 minutos parada e 2 horas no máximo;
  60 chamadas por minuto, 10 tarefas por hora, mensagem de 32 KB, corpo do pedido de 64 KB.
- **Depois:** a senha é pedida só ao entrar. Ela autoriza uma chave temporária, que fica na memória da aba e assina cada
  ação; o clique vale na hora, sem janela de confirmação. Uma aba por vez; recarregar a página pede a senha. Sessão de
  30 minutos parada e 8 horas no máximo; 120 chamadas por minuto, 30 tarefas por hora, mensagem de 64 KB, corpo de
  128 KB. O hub grava no histórico, ao ligar, os limites que mudaram no arquivo de configuração.
- **Onde:** `src/dominio/dono.ts`, `src/dominio/acoes.ts`, `src/dominio/tarefas.ts`, `src/http/painel.ts`,
  `src/painel/`, `src/db/schema.ts` (tabela `chaves_sessao`), `src/config.ts`, `src/hub.ts`; testes em `test/`.
- **Atenção:** o banco atual abre sem migração e as aprovações antigas continuam valendo. **Voltar para uma versão
  anterior do hub deixa as aprovações novas sem validade.** Chamada ao painel sem o cabeçalho `X-UAH-Sessao` é
  recusada, mesmo com o cookie certo.

## 2026-12-21: modelo de segurança aprovado (F-04)
- **Pedido:** "aprovo o escopo da F-17 e aprovo a F-04".
- **Antes:** decisões DS1 a DS7 aprovadas uma a uma, mas a F-04 como um todo aguardava aprovação formal.
- **Depois:** F-04 `feito`, com P-1 a P-15 decididos. Entram na fila F-10 (destino das cópias, bloqueia dados reais),
  F-18 (banco antigo só para leitura depois da restauração) e F-19 (conferir a lista de testes de segurança).
- **Onde:** `docs/seguranca-v1.md` (última seção), `docs/fila.md`, `docs/PENDENCIAS.md`, `docs/escopo-v1.md`,
  `docs/arquitetura-v1.md`, `AGENTS.md`.
- **Atenção:** a aprovação não libera dados reais: os bloqueios continuam em `docs/PENDENCIAS.md`.

## 2026-12-20: fila arrumada para a aprovação da F-04
- **Pedido:** "arruma a fila e começa a aprovação da F-04".
- **Antes:** três itens `andando` ao mesmo tempo (F-04, F-11, F-15); F-07 `aberto` apesar de resolvido na F-11;
  F-05 e F-06 sem registro do que a v1 já usa.
- **Depois:** F-04 é o único `andando`; F-07 e F-15 `feito`; F-11 `pausado` nos bloqueios para dados reais;
  F-05 e F-06 continuam `aberto`, com a situação provisória anotada; F-09 e F-10 reservados para quando a F-04
  for aprovada.
- **Onde:** `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** nenhuma regra do hub mudou; só a fila. No mesmo dia entrou no fim da fila a F-16 (atualização
  previsível para quem testa), a pedido do usuário.

## 2026-12-20: manual de uso e repositório público no GitHub (F-15)

- **Pedido:** "Comitar e subir tudo para um github compartilhado a ser criado por vc mesmo na minha conta" e "criar
  um manual de uso pois um colega já quer testar e usar".
- **Antes:** repositório só local, sem manual para quem não participou do projeto; dois caminhos de pasta e um
  exemplo do painel tinham o nome do usuário.
- **Depois:** `README.md` vira o manual passo a passo (instalar, ligar, senha, projetos, agentes, tokens, acessos,
  Claude Code por repositório, ChatGPT no modo Work, uso diário, problemas comuns, limites). Repositório público
  `biscalchin-junior/universal-agent-hub`. Caminhos pessoais trocados por `<usuário>` em `docs/plano-s1.md` e
  exemplo do painel genérico. `AGENTS.md` registra o remoto e as regras de repositório público; `CLAUDE.md` ganhou
  o comando e a URL locais.
- **Onde:** `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/operacao.md`, `docs/plano-s1.md`, `src/painel/app.js`,
  `docs/fila.md`, `docs/ja-implementado.md`, `docs/PENDENCIAS.md`.
- **Atenção:** a pedido do usuário, nenhum arquivo publicado leva o nome dele, nem no histórico de commits (reescrito
  antes do primeiro envio). `.agents/hooks.json` vai com o exemplo `C:\Users\nome-seu-usuario-do-pc\...`: cada
  máquina ajusta o caminho real e marca `git update-index --skip-worktree .agents/hooks.json` (feito na máquina do
  dono). Os commits passaram a usar o e-mail privado do GitHub.

---

## 2026-12-20: ajustes simples achados na conferência (F-12, F-13, F-14)

- **Pedido:** "ajusta as pendencias simples".
- **Antes:** no painel, trocar o agente ou o projeto descartava sem aviso as caixinhas marcadas (F-12); concluir uma
  tarefa sem "iniciar" só dizia "Não é possível..." (F-13); tarefa concluída saía com `aprovacao.conferida: false`,
  que parecia aprovação inválida (F-14).
- **Depois:** o painel avisa em amarelo quando descarta marcações não salvas; a recusa de mudança de estado lista as
  ações possíveis do papel de quem chamou, e a descrição de `uah_atualizar_tarefa` diz a ordem aceitar → iniciar →
  concluir; `conferida` só aparece nos estados executáveis. Regras de acesso, de estados e de reconferência não mudaram.
- **Onde:** `src/painel/app.js`, `src/dominio/tarefas.ts`, `src/http/mcp.ts`, `test/tarefas.test.ts` (teste novo),
  `docs/operacao.md`.
- **Atenção:** agentes que liam `conferida: false` em tarefa concluída agora não recebem o campo (ele some, não vira
  `true`). `executavel` continua sendo o único sinal para trabalhar numa tarefa.

---

## 2026-12-20: ChatGPT Desktop e ciclo de tarefa conferidos no hub da v1

- **Pedido:** "vamos conferir o ChatGPT no hub novo" e depois "bora continuar os testes".
- **Antes:** o ChatGPT Desktop só tinha sido provado no servidor de teste S1, e o ciclo de tarefa com aprovação só
  nos testes automáticos. As instruções não diziam o caminho do cadastro nem o modo da conversa.
- **Depois:** conferido com dados de teste: 11 ferramentas, identidade, projeto permitido, mensagem vista no painel;
  tarefa pedida pelo ChatGPT, aprovada no navegador, executada pelo Claude Code e lida pelo ChatGPT; tarefa recusada
  com motivo visto pelo ChatGPT; corrente íntegra. As instruções passam a dizer o caminho do cadastro, como sair de
  verdade do aplicativo, que é preciso usar o modo **Work**, a ordem certa no formulário de acesso e os detalhes do
  Claude Code (terminal novo, perguntas da primeira vez, aceitar → iniciar → concluir). O código não mudou. Três
  achados foram para a fila (F-12 a F-14).
- **Onde:** `docs/operacao.md` seções 5 e 6, `docs/ja-implementado.md`, `docs/PENDENCIAS.md`,
  `docs/licoes-aprendidas.md`, `docs/fila.md`.
- **Atenção:** no modo Chat, tudo parece conectado (configurações e log do hub), mas a conversa não vê as ferramentas.

---

## 2026-12-18: v1 do hub implementada

- **Pedido:** "MISSÃO: ENTREGAR O UNIVERSAL AGENT HUB FUNCIONAL", com "Não enfraqueça as decisões de segurança para
  acelerar a entrega" e "Não faça commit ou push".
- **Antes:** só documentação, sem código.
- **Depois:** o hub roda em `127.0.0.1:3070`. Tem servidor MCP com 11 ferramentas para agentes; cadastro e token
  por agente; isolamento entre projetos; mensagens e tarefas; aprovação humana assinada no painel; histórico com
  corrente de hashes; cópias cifradas com chave de papel; e restauração com quarentena. São 51 testes com dados
  fictícios, e o Claude Code real foi validado.
- **Onde:** `package.json`, `tsconfig.json`, `src/`, `test/`, `scripts/buscar-segredos.ts`, `docs/operacao.md`,
  `.gitignore` (`node_modules/`, `*.db`, `*.uahbk`).
- **Atenção:** dependências novas (R09): o SDK do MCP linha 2 (`@modelcontextprotocol/server` e `/node`), o `zod`
  (exigido pelo SDK) e, só para desenvolvimento, `typescript` e `@types/node`. A instalação foi feita com
  `--ignore-scripts`, com as versões exatas travadas no `package-lock.json`. A consolidação da F-04 continua
  aguardando aprovação formal. P-8 e P-11 entram como padrões provisórios. Uma restauração move as cópias
  posteriores à restaurada para uma subpasta `quarentena-<data>` da pasta de entrega, e nada é apagado.

---

## 2026-12-17: DS7 aprovada (destino pendente) e consolidação da F-04

- **Pedido:** registrar as decisões da DS7 ("deixando explicitamente pendente apenas a escolha do destino"), revisar a
  consistência entre DS1 a DS7, D5, F-03, F-07, arquitetura e `AGENTS.md`, e apresentar tudo num relatório único para
  aprovação formal.
- **Antes:** DS7 como proposta; `docs/seguranca-v1.md` como rascunho; F-04 `aberto` na fila; `docs/PENDENCIAS.md`
  desatualizado (F-04 não iniciada, commit da F-03 "aguardando").
- **Depois:** DS7 aprovada com cifra nativa, frequência, retenção 48/30/12, verificações e as seis condições do
  usuário; destino pendente. Seção "Consolidação" com resumo, inconsistências I-1 a I-5, lacunas L-1 a L-9, riscos
  que permanecem, pontos P-1 a P-15 e a lista de testes obrigatórios. F-04 `andando`; pendências atualizadas. Ainda
  sem código.
- **Onde:** `docs/seguranca-v1.md` (DS7 e Consolidação); `docs/fila.md` (F-04); `docs/PENDENCIAS.md`.
- **Atenção:** I-1 (grave): a condição 2 da DS7 (chave fora do notebook) contradiz a proposta original (chave na
  conta do serviço); as regras 3, 6 e 8 da DS7 ficam condicionadas ao P-1.

## 2026-12-17: Login e aprovação do dono por senha que assina (D5 e DS3 revistas, F-04)

- **Pedido:** "Substituir o Windows Hello (passkey) pela alternativa A: senha exclusiva do painel do UAH"; decisão
  do usuário: "Aprovo substituir o Windows Hello pela senha exclusiva do painel", "Escolho a alternativa A2 — senha
  que assina", mesma senha no login e nas aprovações, ferramenta de redefinição com a janela de permissão do Windows,
  e aceite expresso do risco de captura da senha na digitação.
- **Antes:** D5 (F-03) e DS3 (F-04): passkey com Windows Hello no login e em cada aprovação ou recusa; biblioteca de
  WebAuthn prevista na F-07.
- **Depois:** senha exclusiva de no mínimo 14 caracteres, digitada a cada decisão, que o navegador transforma num par
  de chaves e usa para assinar o desafio (conteúdo da tarefa + ponta da corrente da DS6); o hub guarda só a chave
  pública e o sal; a senha nunca vai ao hub. DS3 com 12 regras e testes revistos; DS1, DS5, DS6 e a proposta da DS7
  ajustadas; F-07 passa a confirmar a viabilidade no navegador, sem WebAuthn. Ainda sem código.
- **Onde:** `docs/seguranca-v1.md` (DS1 complemento 4, DS3, DS5 inventário, DS6, DS7); `docs/arquitetura-v1.md`
  (seção 0 e D5 em 9.1); `AGENTS.md` (identidade e stack); `docs/fila.md` (F-07).
- **Atenção:** risco aceito por escrito: um agente na mesma conta Windows pode capturar a senha e aprovar depois. A
  condição 2 da aprovação da F-03 continua como objetivo, com esse limite registrado. O texto original do Windows
  Hello foi mantido como registro nos dois documentos.

## 2026-12-17: Arquitetura da v1 aprovada (F-03 feita)

- **Pedido:** apresentar D1 a D6 uma por vez e, depois, a arquitetura consolidada para aprovação formal; aprovação
  do usuário: "Aprovo formalmente a arquitetura consolidada [...] incluindo as seis decisões D1 a D6 e o ajuste da
  seção 10" e "F-03: APROVADA."
- **Antes:** `docs/arquitetura-v1.md` como proposta, com D1 a D6 em aberto; `AGENTS.md` com stack e "onde roda" a
  definir; F-03 `andando`.
- **Depois:** D1 ChatGPT Desktop (Go) por MCP direto · D2 contingência A3 com gatilho de 7 dias · D3 hub local só em
  `127.0.0.1` (decisão 1 da F-02 revista expressamente) · D4 SQLite WAL · D5 passkey com Windows Hello · D6 núcleo
  próprio sobre o SDK do MCP linha 2. Seção 0 (resumo aprovado) e 9.1 (cada decisão com motivo e condições);
  seção 10 ajustada (S2–S4 viram testes das primeiras etapas da construção). `docs/escopo-v1.md` com notas da D1, D2
  e D3. `AGENTS.md` com arquitetura aprovada, stack e onde roda. Fila: F-03 `feito`; F-04 e F-07 com as obrigações
  recebidas.
- **Onde:** `docs/arquitetura-v1.md`, `docs/escopo-v1.md`, `AGENTS.md`, `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** **nenhuma implementação autorizada.** A F-04 precisa resolver os riscos de processos locais e de
  acesso direto ao banco antes de qualquer código; nenhum agente aprova tarefa, nem indiretamente.

## 2026-12-17: Servidor descartável S1 encerrado (F-03)

- **Pedido:** "e se já sabemos que funciona pra que seguir com mais itens?" e depois "bora encerre o s1".
- **Antes:** S1 com E5, E6 completo, E7 e E9 pendentes; pasta temporária com servidor, SDK e logs; porta 3070
  temporária em `~/.claude/portas.md`.
- **Depois:** E5, E6 completo, E7 e E9 registrados como não executados, com motivo (`docs/plano-s1.md` 12.9); OAuth
  passa para a F-04. Pastas temporárias `s1` e `s1-sdk` apagadas pelo caminho exato; porta 3070 marcada liberada;
  status atualizados em `docs/plano-s1.md`, `docs/arquitetura-v1.md`, `docs/PENDENCIAS.md` e `docs/fila.md`.
- **Onde:** documentos do projeto e `~/.claude/portas.md` (fora do repositório).
- **Atenção:** o cadastro `uah-s1-teste` no ChatGPT Desktop é apagado pelo usuário. Não existe hub "de produção"
  ainda: o cadastro definitivo (nome sugerido `uah`) só depois de D1 a D6, F-04 e implementação. Sem commit.

## 2026-12-17: Teste E10 do S1 (F-03): ChatGPT ↔ Claude Code trocam mensagens pelo servidor

- **Pedido:** "Quero priorizar agora a ideia de comunicação direta entre ChatGPT e Claude Code pelo servidor S1";
  autorização escrita com tema fictício, disparo manual da vez do Claude, revisão de cada resposta, até 4 ciclos.
- **Antes:** ideia guardada em `docs/PENDENCIAS.md`; S1 sem caixa de mensagens.
- **Depois:** `docs/plano-s1.md` 12.8 com preparação, tabela das 9 mensagens (selos, entrega, autenticação) e achados;
  `docs/arquitetura-v1.md` 1.4.5 com a linha "Troca entre agentes" e os achados 9 a 11; ideia marcada como feita em
  `docs/PENDENCIAS.md`; observação da F-03 em `docs/fila.md`. A mensagem m-009 (pedido para ler o repositório) ficou
  retida e o usuário mandou encerrar sem atendê-la.
- **Onde:** só documentos. O modo `e10` do servidor existe só na pasta temporária, fora do repositório.
- **Atenção:** nenhuma decisão D1 a D6 foi tomada. Sem commit.

## 2026-12-17: Servidor descartável S1 (F-03): E1 a E4 e E8 executados e consolidados

- **Pedido:** execução autorizada por escrito, teste a teste (etapas 1 a 4 e E8; E1; E2 e E3; E4 com revogação como
  evidência parcial do E6), e depois "consolide".
- **Antes:** `docs/arquitetura-v1.md` 1.4.4 listava autenticação, gravação, origem da conexão e alcance como não
  provados; `docs/plano-s1.md` só com o plano.
- **Depois:** `docs/plano-s1.md` seção 12 com o registro de cada teste (log sem credenciais, versões, achados).
  `docs/arquitetura-v1.md` ganha a 1.4.5 (resultado consolidado por ponto, achados para F-04/F-06, insumo para D3) e
  status/legenda atualizados; tabela da seção 8 cita o E4. Provado: token por agente no ChatGPT Desktop e no Claude
  Code, gravação sem pedido de confirmação, conexão saindo do notebook pelo `codex` embutido. Pendentes: E5 (OAuth,
  depende de HTTPS), E6 completo, E7, E9. `docs/PENDENCIAS.md`: nota "Em andamento" refeita, bloqueio 1 resolvido,
  bloqueio 2 (HTTPS para o E5) e ideia guardada da conversa ChatGPT ↔ Claude Code. `docs/fila.md`: observação da F-03.
- **Onde:** só documentos. O código do S1 fica fora do repositório (pasta temporária) e será apagado na limpeza final.
- **Atenção:** nenhuma decisão D1 a D6 foi tomada; a 1.4.5 é insumo. Sem commit.

## 2026-12-16: Proposta de arquitetura da v1 (F-03, em andamento) e descrição do projeto atualizada

- **Pedido:** "Execute a F-03 — Arquitetura e escolha de tecnologia", começando pela validação real do ChatGPT Go,
  com alternativas, pesquisa de soluções MCP existentes e "Corrija a informação desatualizada em
  `AGENTS.md:26`". Sem código, instalação, mudança de infraestrutura nem publicação.
- **Antes:** F-03 `aberto`; `AGENTS.md` dizia que os requisitos estavam "ainda sem escopo aprovado".
- **Depois:** `docs/arquitetura-v1.md` com a validação documental do Go (nenhuma fonte oficial confirma; a lista
  oficial cita Business e Enterprise/Edu), roteiro do teste real T1 a T5, alternativas A1 a A5, comparação de
  quatro projetos MCP existentes, arquitetura, tecnologia, hospedagem, custos, riscos e decisões D1 a D6 para o
  usuário. `AGENTS.md` passa a dizer que o escopo da v1 está aprovado (F-02) e que a arquitetura está só proposta.
  F-03 `andando`. Nenhum código criado.
- **Onde:** `docs/arquitetura-v1.md`, `AGENTS.md`, `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** nada da proposta está decidido. O teste real depende da conta ChatGPT Go do usuário. A faixa de
  portas 3070–3079 é só sugestão: não foi registrada em `~/.claude/portas.md`.

## 2026-12-16: Escopo da primeira versão aprovado (F-02) e perfil Completo adotado (F-01)

- **Pedido:** "A triagem F-01 foi aceita. Minha decisão final é adotar o perfil COMPLETO." e, depois de dois
  ajustes no rascunho, "Aprovo a versão final do escopo da F-02, conforme apresentada."
- **Antes:** F-01 e F-02 `aberto`; nenhum escopo gravado.
- **Depois:** `docs/escopo-v1.md` com `Status: aprovado`: hub MCP com ChatGPT e Claude Code na v1, projetos
  isolados, mensagens e tarefas por caixa de entrada (sem tempo real), toda tarefa entre agentes com aprovação
  humana num painel web com login só do dono, hub acessível pela internet só por HTTPS e com autenticação.
  F-01 e F-02 `feito`. Nenhum código criado.
- **Onde:** `docs/escopo-v1.md`, `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** a compatibilidade do ChatGPT Go com servidor MCP personalizado **não está confirmada** (a
  documentação consultada pelo usuário lista só Business e Enterprise/Edu). A F-03 começa obrigatoriamente por
  essa validação e, se falhar, avalia alternativas; nenhuma implementação está autorizada antes da revisão da
  arquitetura pelo usuário.

## 2026-12-16: Projeto iniciado com o padrão de orientações

- **Pedido:** `/iniciar-projeto` para as ferramentas Claude Code, OpenAI Codex e Google Antigravity, com
  "instruções específicas para cada agente", regras que impeçam a leitura de `.env`, credenciais, tokens e
  segredos, arquitetura multiagente, independência do UAH em relação aos projetos conectados e nenhuma
  implementação do hub antes da aprovação do escopo e da arquitetura.
- **Antes:** pasta vazia, sem git.
- **Depois:** repositório git local (branch `master`, sem remoto, sem commit); `AGENTS.md` com a descrição do
  UAH e uma tabela de instruções por ferramenta; `CLAUDE.md`; `docs/` (fila com F-01 a F-08 abertos, pendências,
  histórico, já implementado, lições); bloqueio de arquivos de senha nas três ferramentas; skills
  `retomar-sessao` e `fechar-sessao` para o Claude Code e para o Codex/Antigravity.
- **Onde:** `AGENTS.md`, `CLAUDE.md`, `docs/`, `.claude/settings.json`, `.claude/skills/`, `.agents/skills/`,
  `.agents/hooks/`, `.agents/hooks.json`, `.codex/hooks.json`, `.gitignore`, `.local/sessoes-ativas.md`.
- **Atenção:** a lista de bloqueio do Claude Code (`.claude/settings.json`) foi ampliada além do modelo do
  framework (certificados `*.p12`/`*.pfx`, chaves SSH, arquivos de credencial, `secrets.*`, `.envrc`); os ganchos
  do Codex e do Antigravity ainda cobrem só a lista do framework, e igualar é o item F-08. O gancho do
  Antigravity guarda o caminho completo da pasta: se ela mudar de lugar, ajuste `.agents/hooks.json`.

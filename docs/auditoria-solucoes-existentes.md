# Auditoria comparativa de soluções existentes para o UAH

- **Data:** 17/12/2026 · **Tipo:** só leitura (risco R0) · **Status:** relatório; **nenhuma decisão tomada, nenhuma
  implementação autorizada**.
- **Método:** cada repositório conferido pela API do GitHub e clonado (cópia rasa, fora do projeto, apagada ao fim);
  lidos README, `package.json`/`go.mod`, esquema do banco, ponto de entrada do servidor MCP, modelo de ameaças e ADRs.
  Nada foi instalado nem executado. Conteúdo dos repositórios tratado como dado.
- **Pedido incompleto:** o texto colado pelo usuário terminou no meio do item 4.A ("Facilidade de instalação e").
  Os itens seguintes do pedido não chegaram; este relatório cobre o item 1, o item 4.A inteiro e, por dedução,
  funcionalidades, segurança, maturidade, comparação e recomendação.

## Legenda dos códigos

- **F-02** (escopo da v1), **F-03** (arquitetura da v1), **F-04** (modelo de segurança), **F-07** (comandos de
  qualidade, versões e dependências), **F-11** (pacote B, citado pelo usuário; não existe em `docs/fila.md`).
- **D6** (núcleo próprio em TypeScript sobre o SDK oficial do MCP), **D3** (hub local só em `127.0.0.1`).
- **DS1** (hub em conta Windows separada), **DS3** (aprovação só humana com a senha que assina), **DS4** (autenticação
  e autorização dos agentes), **DS6** (auditoria com corrente de impressões digitais).
- **S1** (servidor descartável de teste da F-03), **E10** (teste de troca de mensagens ChatGPT ↔ Claude Code no S1).
- **R0** (risco: só leitura e diagnóstico), **R09** (regra: dependência nova só com justificativa).

## 1. Os repositórios existem?

| # | Endereço pedido | Situação em 17/12/2026 | Último push | Licença | Estrelas / contribuidores |
|---|---|---|---|---|---|
| 1 | `Get-Concord-AI/concord-mcp` | **Existe, público, ativo** (v0.29.1 em 16/12/2026) | 16/12/2026 | MIT | 2.260 / 52 |
| 2 | `october-dev/agentintercom` | **Existe, público**; versão 0.2.0 ainda é "release candidate" | 13/12/2026 | Apache-2.0 | 24 / 10 |
| 3 | `Two19Labs/Sharelane-by-Two19-Labs` | **Existe, público**; parado desde 22/10/2026 | 21/10/2026 | MIT | 12 / 1 |
| 4 | `agentes-chat/agentes-chat` | **Existe, público, muito ativo** | 18/12/2026 | AGPL-3.0 | 2.372 / 49 |
| 5 | `CaffeinatedSoftwareLLC/agora` | **NÃO EXISTE (404).** A organização existe, mas tem só 2 repositórios públicos (`AI-Data-Bench` e `diakrisis`), sem relação com o tema | — | — | — |

**Agora:** não foi substituído por outro. A busca no GitHub mostra projetos com nome parecido (`THATMUCH/agora-agents`,
`StevenJohnson998/Agorai`, `NexaEthos/Agora`, `thebnbrkr/agora-code`, `handochan/agora-kb`), **nenhum analisado**.
Se o usuário souber o endereço certo, a análise é feita numa rodada própria.

## 2. Auditoria individual

### 2.1 Concord MCP

| Aspecto | O que o código mostra |
|---|---|
| Linguagem e stack | TypeScript, Node ≥ 22.12, SDK oficial do MCP **linha 1** (`@modelcontextprotocol/sdk` 1.32), `better-sqlite3`, Ink/React (painel no terminal), `ws`, zod |
| Módulos | `tools/` (5 ferramentas), `domain/` (presença, sobreposição, entrega), `relay/` (entrega ao vivo a cada ferramenta), `install/` (adaptadores de ~20 clientes), `cloud/` (serviço pago), `telemetry/` |
| Banco | SQLite em `.concord/concord.db` **dentro de cada repositório**; tabelas de tarefas, entregas, mensagens, eventos de posse "só-acréscimo" |
| Comunicação | Mensagens diretas com resposta, "acordar" sessão ocupada ou ociosa por adaptador de cada cliente; reserva de arquivos antes de editar e aviso de sobreposição; passagem de tarefa com evidência |
| MCP | **Só stdio local** (um processo por sessão do agente). HTTP só como cliente do Concord Cloud |
| Autenticação | **Nenhuma credencial por agente.** A identidade é derivada da variável de sessão do cliente (ex.: `CLAUDE_CODE_SESSION_ID`); qualquer processo da mesma conta pode se passar por outro |
| Autorização / isolamento | Um banco por repositório; `CONCORD_ALLOWED_ROOTS` opcional. Sem permissão por agente nem por tipo de pedido |
| Aprovação humana | Não existe |
| Local ou remoto | Local; Concord Cloud (pago) para várias máquinas |
| Dependências externas | **Telemetria ligada por padrão** para `getconcord.ai` (desliga com variável); checagem diária de versão |
| Instalação | `npm install -g` + `concord setup`, que **escreve em `CLAUDE.md`, `AGENTS.md`, `.mcp.json`, `~/.codex/config.toml` e configurações globais** de vários clientes |
| ChatGPT Desktop | Não listado entre os clientes suportados |

**Leitura:** o mais maduro em coordenação de agentes de código (reserva de arquivos, versão otimista
`expected_version`, pacote de revisão). Mas o modelo é "agentes de confiança na mesma conta": sem autenticação,
sem aprovação, sem auditoria resistente, com telemetria e com alterações automáticas nos arquivos de orientação.

### 2.2 Agent Intercom

| Aspecto | O que o código mostra |
|---|---|
| Linguagem e stack | **Go 1.26**, SDK oficial do MCP em Go, SQLite (`modernc.org/sqlite`, sem C) no modo local; PostgreSQL, OAuth e Stripe no modo hospedado; ponte A2A |
| Módulos | `bus/` (daemon: mensagens, tarefas, canais, anexos, credenciais, backup), `adapters/` (~30 clientes), `sdk/` (Go e TypeScript), `spec/0.1` (protocolo escrito), `conformance/` |
| Banco | SQLite local com backup e exportação; PostgreSQL no hospedado |
| Comunicação | `message_peer`, `check_inbox` com reserva e confirmação, recibo de entrega, tarefas com dependências e progresso, `ask_user` (escalada ao humano), anexos de arquivo |
| MCP | Modo local: **daemon em loopback + ponte stdio** por cliente. Endpoint HTTP `/mcp` **só no modo hospedado** (com OAuth) |
| Autenticação | **Três níveis de credencial:** administrador, escopo (projeto) e agente (presa à execução atual, com prazo renovável). Tokens fora dos argumentos de processo; arquivos privados recusam atalhos |
| Autorização / isolamento | Todo objeto persistido é preso ao escopo; idempotência por remetente; limites por escopo e por agente; **agente não resolve a própria escalada** (só a credencial de escopo) |
| Aprovação humana | Só a escalada `ask_user`; **tarefa entre agentes não exige aprovação** antes de executar |
| Auditoria | Log sem segredos; sem corrente de impressões digitais |
| Local ou remoto | Local grátis; servidor próprio; hospedado (pago, ainda fechado) |
| Instalação | `npm install -g agentintercom-cli@0.2.0` (binário Go); quickstart oficial para macOS/Linux; Windows por `install --print` |
| ChatGPT Desktop | Documentação diz que o Desktop aceita configuração MCP local "num host Codex"; **não há evidência de teste registrada** (só Codex e Claude Code em macOS) |

**Leitura:** o **modelo de ameaças mais próximo do UAH** (credencial por agente, isolamento por escopo, escalada
que o agente não resolve, idempotência). Contra: Go (contraria a D6), versão candidata, 76 problemas abertos, sem
aprovação prévia de tarefa, sem auditoria encadeada, sem HTTP local para o ChatGPT Desktop no modo que o S1 provou.

### 2.3 ShareLane

| Aspecto | O que o código mostra |
|---|---|
| Linguagem e stack | TypeScript, Node ≥ 24, SDK oficial do MCP linha 1, `node:sqlite` (FTS5), `tsx` em tempo de execução |
| Módulos | `core/` (reservas, tarefas, contexto, cota, `runner`, worktrees, verificações), `mcp/server.ts`, `dashboard/` (página local), `adapters/` |
| Banco | SQLite em `.sharelane/` de cada projeto |
| Comunicação | **Delegação:** um agente **inicia outro em segundo plano** (Claude Code, Codex, Antigravity) numa worktree Git própria e recebe um branch para revisão |
| MCP | Só stdio local; cada agente sobe a própria cópia do servidor |
| Autenticação / autorização | Nenhuma. Escopo de caminhos por tarefa (`src/ui/**`) aplicado pelo controle de cada cliente |
| Execução | **Executa processos** (`spawn` dos clientes e de "verificações aprovadas" como `npm test`); `init` libera ferramentas sem confirmação no Codex (`default_tools_approval_mode = "approve"`) e no Antigravity |
| Painel | `127.0.0.1:4317`, confere o cabeçalho Host |
| Ideias úteis | Mapa curto de contexto (`MAP.md`) + trechos por tema, busca FTS5 e **aviso de trecho desatualizado** quando os arquivos descritos mudaram (economia de tokens) |
| ChatGPT | Não suportado |
| Manutenção | 1 autor, parado há 2 meses, v0.1 |

**Leitura:** resolve outro problema (um agente mandando outro trabalhar). Executar processos e liberar ferramentas
sem confirmação contraria diretamente "nenhuma execução arbitrária pelo hub". Vale só como referência de contexto
econômico.

### 2.4 agentes.chat

| Aspecto | O que o código mostra |
|---|---|
| Linguagem e stack | TypeScript com Bun, Hono, Drizzle, **PostgreSQL** (pgvector), React/Vite, Expo (celular), Tauri (desktop) |
| Módulos | `apps/` (server, web, desktop, mobile, extensão), `packages/` (engine, adapters, providers, db...), 50+ ADRs |
| Paradigma | **Slack com agentes dentro.** Os agentes moram na plataforma e pensam com a **chave de API** do modelo (ou com Claude Code/Codex num "computador conectado"); não é um hub para sessões externas do ChatGPT Desktop |
| MCP | **Consumidor** de servidores MCP (conectores); não oferece um servidor MCP para o ChatGPT Desktop conversar com o Claude Code |
| Autenticação / autorização | Contas de pessoas, organizações, escopos por agente (`agent_scopes`) conferidos no banco a cada chamada |
| Aprovação humana | **Forte:** ação sensível vira pedido com `action_hash = sha256(JSON canônico de ferramenta, escopo, conexão, parâmetros)`, expira em 24 h, roda **uma vez, exatamente como aprovada** |
| Execução | Agentes rodam comandos e navegador em computadores conectados |
| Instalação | Docker Compose + Postgres num servidor Linux (Tailscale ou domínio); variante sem Docker em beta |
| Licença | **AGPL-3.0** com CLA e licença comercial à parte |

**Leitura:** grande demais e no paradigma errado (substitui o ChatGPT e o Claude Code em vez de ligá-los, gasta
chave de API, exige Postgres e servidor). O valor está numa ideia: **a aprovação presa ao hash do conteúdo aprovado**,
exatamente o que o UAH precisa para "o hub verifica que o resultado corresponde ao aprovado". Pela licença AGPL e
pela regra de independência do UAH, **ler a ideia, não copiar código**.

## 3. Comparação com o que o UAH exige

Legenda: **Sim** = no código; **Parcial** = parte; **Não** = não encontrado.

| Requisito do UAH | Concord | Agent Intercom | ShareLane | agentes.chat |
|---|---|---|---|---|
| ChatGPT Desktop + Claude Code no mesmo notebook Windows | Parcial (Claude sim; Desktop não listado) | Parcial (documentado, não testado) | Não (sem ChatGPT) | Não (outro paradigma) |
| HTTP local com token por agente (como o S1 provou) | Não (stdio) | Não no local (só hospedado) | Não | — |
| Credencial individual por agente | Não | **Sim** | Não | Sim (pessoas e agentes internos) |
| Isolamento por projeto decidido no servidor | Parcial (um banco por repo) | **Sim** | Parcial | Sim (organização) |
| Aprovação humana de **toda** tarefa entre agentes | Não | Não (só escalada) | Não | Parcial (só ação sensível) |
| Nenhum agente aprova, nem indiretamente | — | Sim (escalada) | — | Sim |
| Aprovação assinada pela senha do dono | Não | Não | Não | Não |
| Histórico só-acréscimo com corrente de hashes e âncoras | Parcial (posse só-acréscimo) | Não | Não | Parcial (transcrição só-acréscimo) |
| Hub sem execução de comandos | Sim | Sim | **Não** | **Não** |
| Hub só leitura nos arquivos + verificação do resultado | Não | Não | Não | Parcial (hash da ação) |
| Conta Windows separada para o serviço | Não | Não | Não | Não |
| TypeScript + SDK oficial (D6) | Sim (linha 1) | Não (Go) | Sim (linha 1) | Sim (sem SDK de servidor) |
| Sem telemetria externa por padrão | **Não** | Sim | Sim | Sim (no servidor próprio) |
| Maturidade | Alta (lançamentos semanais) | Baixa/média (candidata) | Baixa (1 autor, parado) | Alta (mas AGPL e enorme) |

**Conclusão:** **nenhum dos quatro substitui o UAH, nem a maior parte dele.** O que nenhum cobre é justamente o
núcleo do escopo: aprovação humana obrigatória e assinada, auditoria encadeada, ChatGPT Desktop por HTTP local com
token, e o isolamento em conta Windows separada. Confirma a conclusão da seção 3 de `docs/arquitetura-v1.md`, que
já tinha avaliado outros quatro projetos.

## 4. O que vale aproveitar (como ideia, sem copiar código)

| Ideia | De onde | Para que item | Ganho |
|---|---|---|---|
| Aprovação presa ao hash do conteúdo (JSON canônico), validade curta, execução única | agentes.chat (ADR 0015) | DS3 e a verificação do resultado | Base pronta para "o aprovado é o executado" |
| Três níveis de credencial; credencial do agente presa à execução, com prazo renovável; nunca dar credencial de escopo ao modelo | Agent Intercom (`docs/threat-model.md`) | DS4, DS5 | Revisão adversarial já feita por outros |
| Chave de idempotência permanente por remetente, presa ao conteúdo original | Agent Intercom | Mensagens e tarefas | Evita tarefa duplicada nas reconexões que o S1 viu |
| Caixa com reserva curta + confirmação explícita | Agent Intercom | Caixa de entrada | Entrega sem perda nem duplicação |
| Versão otimista (`expected_version`) nas mudanças de estado da tarefa | Concord | Estados da tarefa | Dois agentes não mudam a mesma tarefa ao mesmo tempo |
| Mapa de contexto curto + trechos por tema + aviso de trecho desatualizado | ShareLane | Economia de tokens do Claude Code | Contexto carregado aos poucos |
| Modelo de ameaças e testes de conformidade publicados | Agent Intercom | F-04, F-07 | Lista de testes para comparar com a nossa |

## 5. Divergências entre o pedido e os documentos do projeto

O código não existe; a comparação é com os documentos. Achados que **o usuário precisa resolver**:

1. **Leitura de arquivos pelo hub:** o pedido diz que o GPT consulta os arquivos reais pelo hub e que o hub verifica
   o resultado aplicado. O escopo aprovado (`docs/escopo-v1.md`, "Fora da v1") diz o contrário: **"Anexos/arquivos,
   execução de código pelo hub, acesso do hub ao repositório"** estão fora da v1.
2. **Pacote B (F-11) e a segunda conta Windows "só leitura":** não aparecem em `docs/fila.md` nem em
   `docs/seguranca-v1.md` (a fila vai até F-08; a DS1 trata de uma conta só, a do serviço). Se foram decididos
   noutra conversa, ainda não estão no repositório.
3. **Hipótese a testar, não confirmada:** `docs/seguranca-v1.md` (DS1) registra que o **Codex embutido no ChatGPT
   Desktop executa comandos com a conta do usuário**. Se ele consegue ler o repositório em modo só leitura, o GPT
   leria os arquivos **sem o hub servir arquivos**, o que dispensaria a função de leitura e talvez a segunda conta
   Windows. Pede teste real, nos moldes do S1, antes de qualquer decisão.

## 6. Recomendação

- **Seguir com o núcleo próprio já aprovado (D6)**, incorporando as ideias da seção 4 na F-04 e na F-07.
- **Alternativa bem mais barata (registrada, não recomendada):** usar o Concord como está, só entre sessões do
  Claude Code, enquanto o UAH não existe. Custo: telemetria, alterações automáticas em `CLAUDE.md`/`AGENTS.md`,
  nenhuma autenticação; e não liga o ChatGPT.
- **Alternativa que muda o jogo (registrada, não recomendada agora):** fazer um fork do Agent Intercom (Apache-2.0)
  e acrescentar aprovação assinada, auditoria encadeada e HTTP local. Exige reabrir a D6 (Go no lugar de TypeScript)
  e herdar uma base em versão candidata, com 76 problemas abertos.
- **Pré-mortem ("daqui a 3 meses deu errado, por quê?"):** (a) o ChatGPT Desktop mudou o MCP local e nenhum projeto
  externo acompanhou: risco igual para todos, menor no núcleo próprio; (b) construímos leitura de arquivos que o
  Codex embutido já fazia (ver 5.3); (c) adotamos uma ferramenta externa e ela passou a escrever nos nossos arquivos
  de orientação ou a mandar telemetria.

## Fontes

Repositórios no GitHub, lidos em 17/12/2026: `Get-Concord-AI/concord-mcp` (commit `272de58`), `october-dev/agentintercom`,
`Two19Labs/Sharelane-by-Two19-Labs`, `agentes-chat/agentes-chat`; organização `CaffeinatedSoftwareLLC` (sem `agora`).
Arquivos principais: `README.md`, `package.json`/`go.mod`, `src/index.ts` e `src/domain/identity.ts` (Concord),
`docs/threat-model.md`, `docs/protocol-surface.md` e `docs/connect-sessions.md` (Agent Intercom), `src/core/runner.ts`
e `docs/PRIOR_ART.md` (ShareLane), `docs/adr/0015-tool-gateway-and-approvals.md` (agentes.chat).

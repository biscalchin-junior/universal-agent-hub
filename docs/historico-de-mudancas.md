# Histórico de mudanças: Universal Agent Hub (UAH)

Cada alteração pedida, **antes → depois**. Entrada nova vai **no topo**, nunca no fim.

> **Legenda dos códigos**
> - `F-01` a `F-08`: itens de `docs/fila.md` (título na coluna "Item" de lá).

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

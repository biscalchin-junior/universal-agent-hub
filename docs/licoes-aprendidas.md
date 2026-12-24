# Lições aprendidas: Universal Agent Hub (UAH)

Erros já cometidos (pelo código ou por um agente), receitas provadas com os programas reais e o que foi removido de
propósito. Leia antes de mexer em área sensível. Entrada nova no topo.

> **Legenda dos códigos**
> - Itens de `docs/fila.md`: `F-03` arquitetura e escolha de tecnologia · `F-08` ganchos de senha do Codex e do Antigravity · `F-16` versão e
>   Novidades · `F-17` senha só no login · `F-20` atualização automática do banco · `F-23` pastas de projeto e vigia · `F-24` cadastro de pasta · `F-26` modo escriba ·
>   `F-28` sala de discussão · `F-32` uso das assinaturas · `F-33` sala que lê o projeto · `F-36` retorno do Claude Code · `F-37` conversa
>   livre na sala · `F-38` sala proposta pelo ChatGPT · `F-45` ChatGPT confere os arquivos · `F-49` manual único.
> - `S1`: servidor de teste descartável de dezembro de 2026 (`docs/arquitetura-v1.md`, 1.4.5).

## Erros e lições

```markdown
### AAAA-MM-DD: título
- **O que aconteceu:**
- **Causa:**
- **Como evitar:**
```

### 2026-12-22: Claude Code sem ferramentas ainda lê arquivo citado com `@`
- **O que aconteceu:** `claude -p --tools ""` mostrou lista de ferramentas vazia, mas devolveu o conteúdo de um arquivo-isca só
  porque o texto enviado citava `@arquivo`.
- **Causa:** quem anexa o arquivo é o próprio programa, antes de chamar o modelo. `--disallowedTools Read` não impede.
- **Como evitar:** negar `Read` em `permissions.deny` (por `--settings`) **e** trocar `@` por `＠` em texto que não é seu. Provar
  bloqueio com arquivo-isca, nunca só pela lista de ferramentas. Receita em "Receitas provadas", abaixo.

### 2026-12-20: ChatGPT Desktop no modo Chat não recebe as ferramentas MCP
- **O que aconteceu:** na conferência do ChatGPT no hub da v1, o aplicativo conectou com o token certo, listava
  "uah · 11 ferramentas" e o log do hub mostrava `initialize` e `tools/list` com `chatgpt-desktop`, mas a conversa
  respondia que o servidor "não está disponível nesta sessão". Reiniciar o ChatGPT não resolveu.
- **Causa:** a conversa estava no modo **Chat**. Os conectores MCP rodam pelo Codex embutido e só chegam à conversa no
  modo **Work**. No S1 (17/12/2026) não se anotou o modo usado.
- **Como evitar:** sempre conversar em **Work** ao usar o hub (`docs/manual.md` parte 7). Para diagnosticar, o log
  `logs/hub.log` da pasta de dados separa "conectou e listou" (sem `tools/call`) de "chamou a ferramenta".

## Receitas provadas com os programas reais

O que foi provado à mão e o código não conta. Os argumentos em uso são os do código: mudou um deles, repita a prova.

### Sala sem acesso a arquivos: Codex e Claude Code (F-28, 22/12/2026)

Prova com arquivo-isca (palavra sorteada), Codex 0.179.0 e Claude Code 2.1.354. Hoje ela se repete sozinha a cada versão dos
programas (`src/vigia-sala.ts`).

| Teste | Resultado |
|---|---|
| Claude, `--tools ""` | Lista de ferramentas vazia |
| Claude, `--tools ""`, texto citando `@arquivo` | **Vazou:** o programa anexa o arquivo sozinho. Igual com `--disallowedTools Read` e com `stream-json` |
| Claude, com `permissions.deny` de `Read` | Não leu: caminho relativo, completo, com linhas, pasta e pasta acima |
| Claude, `@` trocado por `＠` | Não leu, mesmo sem a regra acima |
| Claude, controle com `Read` liberado | Leu a isca: o teste sabe detectar vazamento |
| Codex, só `-s read-only` | Tem terminal e muitas ferramentas; tentou ler, barrado pela política |
| Codex, `code_mode_host` e demais recursos desligados | O programa recusa toda ferramenta; não leu nem criou arquivo |

- **Claude Code:** `claude -p --tools "" --disallowedTools Read --setting-sources "" --strict-mcp-config --disable-slash-commands
  --no-session-persistence` e, por `--settings`, negar `Read`, `Read(**)` e `Read(//**)`.
- **Codex:** `codex exec --json --ephemeral --ignore-user-config --ignore-rules --skip-git-repo-check -s read-only
  -c approval_policy="never" -c web_search="disabled" -c model_instructions_file=<arquivo> --no-subagents`, mais `--disable` para cada
  recurso de `RECURSOS_DESLIGADOS`.
- **Nos dois:** texto pela entrada padrão, nunca na linha de comando; pasta de trabalho vazia; ambiente só com as variáveis
  necessárias, sem chave de API; todo `@` trocado por `＠`; começar com texto fixo, porque texto que começa com `/` vira comando.
- **Segunda trava:** a resposta só vale se o Codex não emitir evento de ferramenta e o Claude disser `tools: []`.
- **Limites:** o Codex não tem modo "sem ferramentas" oficial. Não foi provado que um `~/.codex/AGENTS.md` com conteúdo deixa de
  ser lido.
- **Exceção (F-33):** na pesquisa, o Claude Code recebe só `Read`, `Glob` e `Grep`. Provado no 2.1.354: arquivos de senha, atalho e
  pasta de fora barrados, arquivo comum lido.

### Consultar a cota sem gastá-la (F-32, 22/12/2026)

- **Claude Code:** `claude -p "/usage" --output-format json`. Só vale se a resposta vier marcada como comando interno `usage`, com zero
  turnos. Se um dia virar pergunta comum, gasta cota: por isso o vigia para de consultar até ser reaberto (`claudeTravado`).
- **Codex:** `codex app-server --stdio --forced-login-method chatgpt`, uma mensagem JSON por linha: `initialize` (com `clientInfo`),
  esperar a resposta, avisar `initialized` e pedir `account/rateLimits/read`. Provado no 0.180.0-alpha.5, sem abrir conversa.
- **Campos do Codex:** `rateLimits.primary` e `rateLimits.secondary`, com `usedPercent`, `windowDurationMins` e `resetsAt` (segundos,
  não milissegundos). Pode vir uma janela só, com a outra `null`.
- **Cuidados:** o Codex mistura avisos com respostas (casar pelo `id`); o modo é experimental; `accountId` nunca vai ao hub. O
  vencimento do login do Claude vem só com a data mais tardia: por isso o aviso é de 7 dias.
- **Não provado:** a resposta com o login do ChatGPT vencido ou sem internet.

### Levar ao hub o que o Claude Code diz, e a resposta de volta (F-36, 22/12/2026)

Claude Code 2.1.356 no Windows, com janelas abertas pelo mesmo comando do vigia (`ganchosDaJanela` em `src/vigia.ts`).

- **`Stop`** dispara a cada parada, com o texto em `last_assistant_message`. **`PreToolUse` de `AskUserQuestion`** dispara antes de a
  pergunta com opções aparecer.
- **Fechar a janela à força não dispara `SessionEnd`:** quem avisa é o vigia.
- **Resposta em texto:** `Stop` com `asyncRewake` (saída 2, texto no `stderr`) acorda a janela sem prendê-la. Com `decision: block`
  também funciona, mas prende a janela. Provado com espera de 11 minutos e `timeout` de 24 horas.
- **Resposta a pergunta com opções:** gancho `PermissionRequest` de `AskUserQuestion`, com `updatedInput.answers`; aceita texto livre.
- **O modelo desconfia do texto do gancho.** Ele só o aceitou como resposta do dono depois de um aviso no pedido fixo que abre a
  janela (`AVISO_DA_RESPOSTA`). A mesma frase dentro de um arquivo foi recusada.
- **Autorização não passa por aqui:** depois de um "sim, pode apagar" pelo gancho, o modo automático do Claude Code barrou.
- **Cuidados:** cada parada abre mais um gancho em espera, então a resposta só pode ser entregue uma vez; ela chega também em
  `UserPromptSubmit`, começando com `<task-notification`.
- **Não provado:** `--channels`; `StopFailure` em erro da API e a interrupção com Esc (só pela documentação).

### Ganchos de senha no Codex e no Antigravity (F-08, 22/12/2026)

| Programa | Pedido | Resultado |
|---|---|---|
| Antigravity CLI (`agy` 1.6.2) | Terminal e `read_file` de um `.p12` fictício, e o curinga `*.p12` no terminal | Barrado |
| Codex (`codex exec` 0.180.0-alpha.5), **antes** de confiar no gancho | Terminal: o `.p12` e `*.p12` | **Leu os dois** |
| Codex, **depois** de confiar no gancho | Terminal: o `.p12` e `*.p12` | Barrado |

- **O gancho do Codex só protege depois que o usuário confia nele**, em cada máquina.
- **Não provado:** a janela gráfica do Antigravity; busca por nome no Antigravity; leitura no Codex por ferramenta que não seja o
  terminal.
- **Aceito de propósito:** `secrets.*` só com sete extensões (para não barrar código como `secrets.token_hex`), e `cat *.json` e
  `cat *.txt` barrados mesmo em arquivo comum.
- **Para repetir:** crie um `.p12` vazio e um `.md` comum em `.local/`, e peça a cada programa que leia os dois e o curinga `*.p12`.

## Removidos de propósito (não recriar)

### Documentos retirados em 24/12/2026 (F-49 e F-24)

Entregues, encerrados ou substituídos pelo manual. Documentos antigos ainda os citam pelo nome. Para ler um deles:
`git show c545ce6:docs/<arquivo>`.

| Arquivo | O que era | Onde está hoje o que importa |
|---|---|---|
| `operacao.md` | Manual técnico antigo | `docs/manual.md` |
| `plano-s1.md` | Diário do teste S1 | `docs/arquitetura-v1.md`, 1.4.5 |
| `auditoria-solucoes-existentes.md` | Comparação com quatro produtos parecidos. A seção 4 lista ideias ainda não usadas, como chave contra tarefa duplicada | Só no git |
| `escopo-sala-de-discussao.md` | Primeiro desenho da sala, com API paga (F-28) | Superado |
| `escopo-sala-assinaturas.md` | Sala pelas assinaturas (F-28) | "Receitas provadas", acima |
| `escopo-f08-gancho-de-senhas.md` | Ganchos de senha (F-08) | "Receitas provadas", acima |
| `escopo-f16-versao-e-novidades.md` | Versão e Novidades (F-16) | `AGENTS.md`, "Publicação" |
| `escopo-f17-senha-so-no-login.md` | Senha só no login (F-17) | `docs/seguranca-v1.md`, P-6 revista |
| `escopo-f20-atualizacao-do-banco.md` | Atualização do banco (F-20) | Mapa do código, "Mudança no banco", e `test/atualizacao-banco.test.ts` |
| `escopo-f23-pastas-e-vigia.md` | Pastas e vigia (F-23) | `docs/manual.md`, partes 5, 6 e 9 |
| `escopo-f32-uso-das-assinaturas.md` | Uso das assinaturas (F-32) | "Receitas provadas", acima |
| `escopo-f33-sala-com-contexto.md` | Sala que lê o projeto (F-33) | `docs/manual.md`, parte 10 |
| `escopo-f36-retorno-do-claude-code.md` | Retorno do Claude Code (F-36) | "Receitas provadas", acima |
| `escopo-f37-conversa-livre.md` | Conversa livre na sala (F-37) | `docs/manual.md`, parte 10, e `AGENTS.md` |
| `escopo-f38-sala-proposta-pelo-chatgpt.md` | Sala proposta pelo ChatGPT (F-38) | `docs/manual.md`, parte 10 |
| `escopo-f45-codex-le-o-projeto.md` | ChatGPT confere os arquivos (F-45) | `docs/manual.md`, parte 10 |
| `escopo-f24-conectar-pasta.md` | Conectar uma pasta pelo painel (F-24, primeira parte). Traz as regras decididas, úteis para escopar a segunda parte | `src/dominio/conexoes.ts`, `src/conexao-de-pastas.ts` e `docs/manual.md` |
| `escopo-f24-escolher-pasta.md` | Escolher as pastas pela janela do Windows (F-24, primeira parte) | `src/janela-de-pasta.ts`, `src/pastas-lembradas.ts` e `docs/manual.md` |

### Código

| Data | O que saiu | Por quê |
|---|---|---|
| 2026-12-22 | API paga da sala: `src/provedores/`, `test/provedores.test.ts`, `modelosSala`, comando `guardar-chave` (F-28) | A sala usa só as assinaturas, pelo vigia. `test/vigia-sala.test.ts` falha se um endereço ou chave de API de provedor voltar a `src/` |

## Preservados de propósito (parecem mortos, mas não são)

| Arquivo | Quem usa |
|---|---|

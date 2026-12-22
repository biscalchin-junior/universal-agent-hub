# Escopo: retorno do Claude Code ao hub

Data: 22/12/2026 · **Status: aprovado** pelo usuário em 22/12/2026 ("aprovo a frase e a F-36", escrito no chat depois do
resumo) · Item **F-36** da fila · risco **R3**

> **Legenda dos códigos**
> - `F-36`: este item; `F-08` (Ampliar o gancho de senhas), `F-26` (Modo escriba), `F-28` (Sala de discussão no painel):
>   itens de `docs/fila.md`.
> - `R3`: risco de login, dado sensível, dinheiro ou regra crítica (`AGENTS.md`, "Regras do framework e risco").

- **Problema:** o que o Claude Code pergunta ou responde na janela aberta pelo vigia fica só nela. Pedido do usuário: "o hub
  precisa ter o retorno do que a sessão do claude respondeu como pergunta e ou como texto de saida final ou seja toda a
  interação precisa ser respondida ao hub.... e não ficar só na sessão".
- **Decisão:**
  1. **Envio automático:** cada vez que o Claude Code para, um gancho dele manda o texto ao hub, sem depender de ele lembrar.
  2. **Na sala e no Início:** aparece se ele perguntou ou terminou, com o texto inteiro, e um aviso no Início do painel.
  3. **Proteção:** texto com cara de senha é barrado; nada disso vai ao ChatGPT.
- **Etapas:** 1. ver no hub as perguntas e os textos finais; 2. responder pelo painel, com o texto chegando à janela (a parte
  mais incerta).
- **Fora de escopo:** enviar o retorno a outro agente; janelas do Claude Code que o vigia não abriu; o texto que ele escreve no
  meio do trabalho, sem parar.
- **Dados/privacidade:** o texto vai só da janela para o hub, em `127.0.0.1`, e fica no banco local (e nas cópias cifradas).
- **Riscos e plano B:** o hub desligado na hora (o gancho tenta de novo por alguns segundos e avisa na janela, que continua com o
  texto); o Claude Code mudar o formato do gancho (o aviso para de chegar, e a janela segue funcionando).
- **Critério de pronto da Etapa 1:** numa janela aberta pelo vigia, a pergunta e o texto final aparecem no painel; `npm run
  verificar` verde.
- **Modelo de IA recomendado:** mais capaz, nas duas etapas.

## Prova com o programa real (22/12/2026, Claude Code 2.1.356, Windows)

Janelas abertas com o mesmo comando do vigia, mais `--settings` com o caminho de um arquivo de ganchos:

- **`Stop`** disparou a cada parada, com o texto em `last_assistant_message`.
- **`PreToolUse` de `AskUserQuestion`** (pergunta com opções) disparou antes de a pergunta aparecer, com o texto e as opções.
- Fechar a janela à força **não** disparou `SessionEnd`: quem avisa que ela fechou é o vigia.
- **`Notification` de permissão** chegou com "Claude needs your permission", e também segundos depois da pergunta com opções: o hub
  junta os dois num aviso só, e o gancho escreve o texto em português.
- **Janela de mensagem (F-26):** com os ganchos ligados, a gravação de um arquivo de código continuou recusada, e o texto chegou ao
  hub. A prova foi feita com um hub de teste e o mesmo código do vigia (`abridorDoClaudeCode`).
- Pela documentação, interrupção com Esc não dispara `Stop`, e erro da API dispara `StopFailure` no lugar dele. Não provado.

## Andamento

- **Etapa 1 (22/12/2026): feita** (versão 0.8.0), com testes automáticos e a prova acima. **Teste real do usuário no mesmo dia, e
  funcionou:** numa tarefa pedida pelo ChatGPT, a pergunta e o texto final apareceram no Início, e "Marcar como visto" tirou os
  dois. A exibição dentro da sala ainda não foi vista com tarefa real. Além do combinado, o painel avisa quando ele espera uma permissão, para por erro ou tem a janela fechada com
  a tarefa pela metade.
- **Complemento da Etapa 1 (22/12/2026): feito** (versão 0.9.0). O usuário explicou a ideia: "toda interação dessa sessão volta
  para a janela da sala a qual aquele pedido pertence". A execução passou a continuar a conversa da sala, com os passos e as
  respostas do dono. Provado com o Claude Code real num hub de teste: pergunta, resposta escolhida (`PostToolUse`) e texto final
  chegaram em ordem, e `UserPromptSubmit` traz o que é digitado. O usuário viu numa sala real no mesmo dia, do pedido ao texto final.
- **Próxima, Etapa 2:** responder pelo painel, com o texto chegando à janela. Caminhos vistos na documentação, nenhum provado: o
  gancho `Stop` espera a resposta e devolve `decision: block` com o texto; `asyncRewake`; `--channels` (em teste pela Anthropic).
  Antes de codar, provar com o programa real e decidir como a janela distingue o dono de outro agente.


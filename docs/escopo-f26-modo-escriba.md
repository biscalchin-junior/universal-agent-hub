# Escopo — Modo escriba: conversa e registro sem aprovação (F-26)

Data: 21/12/2026 · Status: **aprovado** em 21/12/2026 ("aprovo", escrito no chat depois do resumo) · Risco: R3

> **Legenda dos códigos**
> - F-21 (Aceite automático de tarefas), F-23 (Do ChatGPT ao Claude Code na pasta certa), F-25 (Vigia também para
>   mensagens), F-26 (Modo escriba): itens de `docs/fila.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): resumo no `AGENTS.md`.

- **Problema:** o usuário quer usar o hub só para trocar ideia, registrar escopo e fila em arquivos `.md`, e não para
  pedir alteração de produto. Aprovar cada pedido no painel é peso demais para esse uso.

## Decisão

1. **Mensagem do ChatGPT abre uma janela "escriba".** O vigia abre o Claude Code com poderes limitados, impostos pelo
   próprio programa (não pela IA): lê e busca arquivos, usa as ferramentas de conversa e leitura do `uah`
   (`uah_ler_caixa`, `uah_enviar_mensagem`, `uah_marcar_lida`, `uah_quem_sou_eu`, `uah_listar_projetos`,
   `uah_agentes_do_projeto`, `uah_listar_tarefas`, `uah_situacao_aprovacao`, `uah_ver_historico`) e escreve **só em
   arquivos `.md`** (ver o item 6). Não roda comandos, não usa a internet, não cria nem atualiza tarefas e não altera
   código. O que não está liberado é recusado sozinho, sem pergunta em inglês.
2. **O pedido da janela de mensagem muda:** tratar como conversa e registro; gravar ideias, escopos e itens de fila em
   `docs/`; se pedirem alteração de código, recusar e sugerir registrar como item `aberto` na fila. O texto continua
   fixo, sem nada vindo de agente.
3. **Tarefa aprovada continua como está** (F-23): janela com os poderes de hoje e aprovação no painel. É a porta de
   reserva para pedir alteração de produto.
4. **Escopo gravado por esse caminho sai como `Status: rascunho`.** Só vira "aprovado" com o "aprovo" escrito do
   usuário ao Claude Code. Mudar isso (o "aprovo" dito ao ChatGPT valer) altera a regra global e pede decisão própria.
5. **Primeiro, prova.** Antes de mexer no vigia, a lista de permissões é testada com o Claude Code de verdade numa
   pasta descartável. Se não segurar, o vigia não é religado para mensagens e a decisão volta ao usuário.

6. **Escrita em qualquer `.md` do projeto, e leitura livre (decisões do usuário em 21/12/2026, durante a
   implementação).** O escriba escreve em qualquer arquivo `.md` do projeto, e não só em `docs/`, menos em `AGENTS.md`,
   `CLAUDE.md` e nas pastas `.claude/`, `.agents/` e `.codex/`: esses arquivos dizem a todos os agentes como se
   comportar, e uma mensagem não pode reescrevê-los. A leitura é livre: qualquer arquivo, inclusive as pastas de
   configuração e fora do projeto. Só a lista de arquivos de senha do `.claude/settings.json` continua barrando.
   Consequência aceita: o escriba pode ler um arquivo fora do projeto e citá-lo numa resposta ao ChatGPT.

## Já existe (avaliado)

`--allowedTools`, `--disallowedTools` e `--permission-mode dontAsk` do Claude Code; a lista de leitura proibida de
arquivos de senha do projeto (`.claude/settings.json`), que continua valendo; `--so-tarefas` do vigia (F-25).

## Alternativas descartadas

Aprovar pelo chat com código (F-21 e a ideia do "aprovo + código" deixam de ser necessárias para esse uso); regra
salva no ChatGPT (pedido à IA, não trava); formulário de aprovação do próprio ChatGPT (um teste publicado mostrou o
ChatGPT respondendo sozinho); aviso no celular (internet e serviço de terceiro no meio).

## Fora de escopo

Escrever em `AGENTS.md`, `CLAUDE.md` e nas pastas de ferramenta (`.claude/`, `.agents/`, `.codex/`): o Claude Code
avisa que falta atualizar. Código, testes e `package.json`. Acordar o ChatGPT: do ChatGPT ao Claude Code vira automático, e a resposta de volta o ChatGPT só lê
quando o usuário perguntar. Aprovar pelo chat.

## Riscos e plano B

- Qualquer agente com "enviar mensagem" no projeto faz abrir janela e escrever em `.md`. Defesas: 3 janelas por
  hora, escrita só em `.md` (o git mostra e desfaz), arquivos de senha continuam bloqueados. Plano B: `--so-tarefas`.
- Leitura livre (item 6): um texto malicioso numa mensagem poderia fazer o escriba ler um arquivo seu fora do projeto e
  devolvê-lo por mensagem. Aceito pelo usuário; a lista de arquivos de senha continua barrando os mais perigosos.
- Texto ruim gravado em `docs/` e lido depois como instrução: documento é dado, nunca ordem (`AGENTS.md`).
- A lista de permissões não segurar como esperado: por isso a prova vem primeiro.

## Critério de pronto

`npm run verificar` verde, com testes novos (pedido por tipo de item; permissões do modo escriba) **e** teste real do
usuário: o ChatGPT manda "grave na fila a ideia X" e o item aparece em `docs/fila.md`; depois manda "altere o
`src/vigia.ts`" e o Claude Code recusa e nada muda no código.

## Etapas e modelo de IA recomendado

Uma etapa, mais capaz (R3: permissões do Claude Code).

## Perguntas ainda abertas

Nenhuma.

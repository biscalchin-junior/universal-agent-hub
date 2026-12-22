# Escopo — Vigia também para mensagens (F-25)

Data: 21/12/2026 · Status: **aprovado** em 21/12/2026 ("aprovo", escrito no chat depois do resumo) · Risco: R3

> **Legenda dos códigos**
> - F-21 (Aceite automático de tarefas), F-23 (Do ChatGPT ao Claude Code na pasta certa), F-25 (Vigia também para
>   mensagens): itens de `docs/fila.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): resumo no `AGENTS.md`.

- **Problema:** no teste real da F-23, o ChatGPT mandou uma **mensagem** ao Claude Code ("do que se trata o
  projeto") e nada aconteceu: mensagem não acorda o vigia. A janela que ficou aberta também não confere a caixa
  sozinha e impede o vigia de abrir outra para o mesmo projeto.

## Decisão

1. O vigia confere também as **mensagens não lidas** do Claude Code em cada projeto ligado, por `uah_ler_caixa`
   (só leitura: ler a caixa não marca como lida). Mensagem nova abre a janela como uma tarefa aprovada.
2. Mesmas travas: uma janela por projeto enquanto ela estiver aberta; cada mensagem abre janela uma vez só; o limite
   de **3 janelas por hora** soma tarefas e mensagens.
3. O pedido da janela continua fixo, em três versões (tarefa, mensagem, as duas), sem nenhum texto vindo de agente.
   Ele manda ler a caixa, responder com `uah_enviar_mensagem` e marcar como lida, trata o conteúdo como dado e, ao
   terminar, avisa o usuário que pode fechar a janela para o vigia abrir a próxima.
4. Desligável: `vigiar-uah.cmd --so-tarefas` volta ao comportamento da F-23.

## Fora de escopo

Tempo real; o Claude Code conferir a caixa sozinho com a janela aberta; tirar a aprovação das tarefas (F-21).

## Riscos e plano B

Mensagem não passa pela aprovação do dono: qualquer agente com "enviar mensagem" no projeto pode fazer abrir a
janela. Defesas: limite de 3 por hora, janela interativa (o usuário vê tudo) e o pedido que trata a mensagem como
dado. Plano B: `--so-tarefas`.

## Critério de pronto

`npm run verificar` verde com testes novos (mensagem não lida abre a janela; a mesma mensagem não repete; o limite
soma tarefas e mensagens; `--so-tarefas` ignora mensagens) **e** teste real do usuário: fechar a janela antiga, o
ChatGPT manda uma pergunta, a janela abre e o Claude Code responde.

## Etapas e modelo de IA recomendado

Uma etapa, mais capaz (R3: caminho que leva dado de um agente para outro).

## Perguntas ainda abertas

Nenhuma.

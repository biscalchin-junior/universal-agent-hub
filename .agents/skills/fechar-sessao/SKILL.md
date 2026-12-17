---
name: fechar-sessao
description: Encerrar uma sessão de trabalho deixando tudo pronto para outra sessão ou agente continuar. Valida, atualiza documentos e pendências, escreve a nota de andamento, apaga a reserva e dá o relatório final. Usar ao terminar um bloco, antes de /clear, ou quando o usuário disser que vai parar ou trocar de ferramenta.
---

# Fechar sessão

## Passos

1. **Valide e relate o resultado de cada verificação** (comandos em `AGENTS.md`, "Qualidade e testes"). O que
   não pôde rodar, diga e explique.
2. **Documentos afetados:** mudou regra, tela, rota, variável de ambiente ou processo? Atualize o documento
   correspondente e também o `AGENTS.md`/skill se for convenção (sempre pela ferramenta de edição do agente,
   nunca por script no terminal). **Mudou comportamento?** Atualize a linha em
   `docs/ja-implementado.md` (situação ✅ / 🟡 / 🔌 / ⛔) e acrescente a entrada no topo de
   `docs/historico-de-mudancas.md` (pedido, antes, depois, onde, atenção). Sem isso, a sessão **não** está fechada.
3. **Fila e pendências:**
   - Item concluído: `feito` em `docs/fila.md` (data na Observação) e uma linha em "Feitas recentemente" de
     `docs/PENDENCIAS.md`. **Feche em todos os lugares onde ele aparece.**
   - Trabalho novo decidido: fim de `docs/fila.md`, como `aberto`. Ideia ainda vaga: "Ideias guardadas" de
     `docs/PENDENCIAS.md`, com data e a frase do usuário. Nada ali é implantado sem ele pedir.
4. **Nota de andamento** (sempre), formato fixo. Item concluído: no corpo da mensagem do commit, com "nada neste
   item" e o próximo da fila em "O que falta". Bloco **não** terminado: também no topo de `docs/PENDENCIAS.md`.
   - **Onde parou:** último estado verificado (commit, tela, teste).
   - **O que falta:** passos concretos, na ordem.
   - **Não mexer:** o que está frágil, reservado ou aguardando decisão do usuário.
   - **Como verificar:** comando ou tela que prova que está pronto.
   - **Modelo recomendado:** faixa sugerida para a próxima tarefa (`leve` / `intermediário` / `mais capaz`) e motivo curto.
5. **Lições:** descobriu um erro (seu ou do código) que vale não repetir? Registre uma entrada em
   `docs/licoes-aprendidas.md` (o que aconteceu, causa, como evitar).
   **Memória do agente** (se a ferramenta tiver): não grave nota de trabalho já encerrado nem repita o que já está
   nas regras ou nos documentos; o que ainda valer vai para os documentos do projeto. Não apague nota por causa
   desta regra.
6. **Apague a sua linha** de `.local/sessoes-ativas.md`. Deixou algo reservado de propósito? Diga ao usuário.
7. **Estado do git:** rode `git status --short` e diga o que ficou sem commit e de quem é. Apresente a mensagem
   pronta (**um item por commit**, ID da fila no título, os 5 campos da nota no corpo) e peça o commit. **Não
   commite nem dê push** sem o usuário pedir.
8. **Relatório final** no formato do usuário (ATIVIDADE / STATUS / ARQUIVOS ALTERADOS / TESTES / PRÓXIMO PASSO),
   dizendo o que continua quebrado, com **até 3 evoluções** (o quê, por quê, custo; ordenadas por valor/esforço).
   Feche **sempre** com a linha: `Próxima tarefa: <descrição curta> — Modelo recomendado: <leve | intermediário | mais capaz> (<motivo curto>)`.
9. Lembre o usuário: **`/clear`** (ou conversa nova, conforme a ferramenta) se o bloco fechou, ou `/compact` se for uma pausa no meio da mesma tarefa.

## Se precisar parar no meio, sem tempo para tudo

Mínimo obrigatório: nota de andamento + apagar/atualizar a reserva + dizer ao usuário o que ficou sem commit.

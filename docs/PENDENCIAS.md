# Pendências: Universal Agent Hub (UAH)

Nota de pausa, bloqueios, ideias ainda vagas e o que foi feito recentemente. **O que será feito, e em que ordem,
fica em `docs/fila.md`**, nunca aqui. Item fechado ganha uma linha em "Feitas recentemente" e é fechado em
**todos** os lugares onde aparecia. Datas: a mais próxima de hoje primeiro.

## Em andamento / próximo passo

_(Nota de andamento do último bloco que não terminou; item concluído leva a nota no commit. Formato fixo:)_

- **Onde parou (22/12/2026):** versão 0.3.0 enviada ao GitHub, com F-23 (pastas e vigia), F-25 (vigia para mensagens),
  F-26 (modo escriba), F-27 (vigia liga com o hub) e F-28 (sala de discussão, pelas assinaturas). A F-28 foi concluída
  depois, com a sala real feita pelo usuário (Etapa 5 de `docs/escopo-sala-assinaturas.md`).
  Também já estão no GitHub a versão 0.4.0, com F-31 (sala sem limite por dia) e F-33 (sala com contexto do projeto,
  conferida pelo usuário no painel), e a 0.5.0, com F-20 (atualização automática do banco). As versões
  0.6.0 a 0.7.1 (F-37), a 0.8.0 e a 0.9.0 (F-36, Etapa 1), a 0.10.0 (F-38) e a F-08 foram enviadas em 22/12/2026, a pedido do usuário. A 0.11.0 (F-32) e a 0.12.0 (F-36, Etapa 2) estão só no computador, **ainda não enviadas**.
  **23/12/2026:** F-24 (Cadastro de pasta pedido pelo agente), primeira parte: tela, atalho do vigia, manual e versão
  0.13.0 escritos, em commit local e **não enviados**. `npm run verificar` verde (209 testes).
- **O que falta:**
  - F-45 (ChatGPT confere os arquivos na sala): feito, versão 0.15.0, em commit local e não enviado. Ao abrir a próxima sala,
    conferir que a mesma pesquisa não é pedida duas vezes.
  - F-24, escolher pastas pela janela do Windows (0.16.0, sem commit): o usuário conferiu em 23/12/2026 "Conectar uma pasta
    específica", sem `pastaProjetos` na configuração. Falta conferir "Escolher a pasta dos meus projetos", "Localizar" e o cancelar.
  - F-09 (porta do hub): aviso e ensaio da porta feitos; falta o procedimento contra cópia da memória, só documentado depois
    de validado no Windows.
  - F-42 (como a sala para e conclui), versão 0.14.0, em commit local: o usuário religar o hub e ver numa sala real a
    pausa por pergunta e a pausa por falta de acordo.
  - Teste instável visto em 23/12/2026: "dois processos ao mesmo tempo: só um atualiza" (`test/atualizacao-banco.test.ts`)
    falhou uma vez na verificação completa e passou nas duas seguintes. Investigar se voltar.
  - F-24: o usuário instalar o atalho (`npm run uah -- atalho-vigia`) e testar com a pasta `Financeiro`,
    com o vigia desligado e com uma pasta que já tenha outra conexão. Escopo em `docs/escopo-f24-conectar-pasta.md`.
  - F-36: o usuário ver, numa sala real, o campo "Responder ao Claude Code" dentro da sala (no Início ele já conferiu).
  - F-37: o usuário ver, numa sala real, o aviso de trava ou configuração citada (0.7.1).
  - F-25 e F-26: teste real do usuário. O ChatGPT manda "grave na fila a ideia X" (deve aparecer em `docs/fila.md`) e
    depois "altere o `src/vigia.ts`" (deve ser recusado); provar também que o escriba não cria nem atualiza tarefa.
  - F-12: usuário confere o aviso amarelo (trocar o agente não apaga as caixinhas sem aviso).
  - Convidar o colega no GitHub quando o usuário souber o login dele (F-15).
  - Resolver os "Bloqueios para dados reais" abaixo.
- **Não mexer:** argumentos e trava contra gasto (`claudeTravado`) de `src/uso-assinaturas.ts`, argumentos de `src/vigia-sala.ts` e `ARGUMENTOS_ESCRIBA`, `ganchosDaJanela` e `AVISO_DA_RESPOSTA` em `src/vigia.ts` sem repetir a prova com os
  programas reais. Não escolher o destino da cópia por conta própria; não criar a conta `uah-servico` nem serviço do
  Windows sem autorização específica; não registrar a porta em `~/.claude/portas.md` sem o usuário autorizar.
- **Como verificar:** `npm run verificar`; depois `npm start` e `http://127.0.0.1:3070/painel/` (aba Sala).
- **Modelo recomendado:** intermediário (testes reais guiados).

## Bloqueios para dados reais (classe 2: não impedem o uso com dados de teste)

| # | O que falta | Decisão/origem | Quem |
|---|---|---|---|
| 1 | Criar a conta `uah-servico`, a pasta de dados protegida e o início automático (Agendador de Tarefas), deixar o UAC em "Sempre notificar" e fazer o teste manual de "acesso negado" da conta pessoal | DS1, DS2 | Usuário (exige autorização específica) |
| 2 | Escolher o destino das cópias fora do notebook e apontar `pastaEntregaCopias` para ele | DS7, F-10 (destino das cópias, na fila) | Usuário |
| 3 | Gerar a chave de papel no painel, guardar as duas vias e fazer um ensaio de restauração com ela | P-1, P-2 | Usuário |
| 4 | Usar um perfil do navegador só para o painel, sem extensões | DS3 (risco aceito) | Usuário |

## Bloqueios e dúvidas

Respostas que faltam do usuário (propostas em `docs/escopo-f09-f10-f18-f21.md`):

- **F-10 (Destino das cópias):** qual serviço de nuvem e qual pasta; e se aceita que o hub não perceba quando a
  sincronização para, com conferência periódica feita por ele.
- **F-21 (Aceite automático de tarefas):** se manter a aprovação humana em toda tarefa atende ao pedido, ou se o problema
  era outro.

## Ideias guardadas

Ideia ainda vaga, sem decisão de fazer. Nada aqui é implantado sem o usuário pedir; quando ele decidir, vira
linha no fim de `docs/fila.md`. Anote a data e a frase dele.

_(Nenhuma no momento.)_

## Feitas recentemente

| Data | Item | Commit |
|---|---|---|
| 2026-12-23 | F-18 (banco antigo só para leitura) e F-46 (vigia tenta de novo), versão 0.16.0, ensaio no Windows com dados fictícios | ainda sem commit |
| 2026-12-22 | F-36 (resposta do Claude Code no hub), duas etapas, versões 0.8.0, 0.9.0 e 0.12.0, conferida pelo usuário com tarefa real | `git log --grep "F-36"` |
| 2026-12-22 | F-32 (uso das assinaturas no canto do painel), três etapas, versão 0.11.0, com os números conferidos pelo usuário | `git log --grep "F-32"` |
| 2026-12-22 | F-38 (sala proposta pelo ChatGPT, com aceite do dono), versão 0.10.0, conferida com o ChatGPT real | `git log --grep "F-38"` |
| 2026-12-22 | F-37 (conversa livre na sala, com uma aprovação no fim), três etapas, versões 0.6.0 a 0.7.1 | `git log --grep "F-37"` |
| 2026-12-22 | F-08 (ganchos de senha do Codex e do Antigravity ampliados), provada com os dois programas reais | `git log --grep "F-08"` |
| 2026-12-22 | F-20 (atualização automática do banco), versão 0.5.0 | `git log --grep "F-20"` |
| 2026-12-22 | F-33 (sala com contexto do projeto) e F-31 (sala sem limite de salas por dia), versão 0.4.0; F-33 conferida pelo usuário no painel | `git log --grep "F-33"` |
| 2026-12-22 | F-28 (sala de discussão no painel, pelas assinaturas), com sala real feita pelo usuário | `git log --grep "F-28"` |
| 2026-12-21 | F-27 (vigia liga junto com o hub) | `git log --grep "F-27"` |
| 2026-12-21 | F-23 (do ChatGPT ao Claude Code na pasta certa: lista de pastas, `ligar-pasta` e vigia; versão 0.3.0), conferida de ponta a ponta pelo usuário | `git log --grep "F-23"` |
| 2026-12-21 | F-16 (versão 0.2.0 no painel e Novidades no `README.md`); a atualização do banco virou a F-20 | `git log --grep "F-16"` |
| 2026-12-21 | F-17 (senha só no login e limites novos), com as quatro correções da revisão | `git log --grep "F-17"` |
| 2026-12-21 | F-04 (modelo de segurança do hub): aprovada pelo usuário, em `docs/seguranca-v1.md` | `git log --grep "F-04"` |
| 2026-12-20 | F-15 (manual de uso no `README.md` e repositório público no GitHub) | `bfff3b6` |
| 2026-12-20 | F-07 (comandos de qualidade e testes): resolvido dentro da F-11 (`npm run verificar`) | `329b3bc` |
| 2026-12-20 | F-12, F-13, F-14 (aviso no painel, dica de próxima ação, "conferida" só onde vale) | `7ddc2b9` |
| 2026-12-17 | F-03 (Arquitetura e escolha de tecnologia): arquitetura da v1 aprovada (D1 a D6), em `docs/arquitetura-v1.md`; testes do S1 em `docs/plano-s1.md` | `bc22fae` (`git log --grep "F-03"`) |
| 2026-12-16 | F-02 (Escopo da primeira versão do UAH): escopo aprovado por escrito, em `docs/escopo-v1.md` | `git log --grep "F-02"` |
| 2026-12-16 | F-01 (Triagem do perfil do framework): perfil Completo adotado | `git log --grep "F-01"` |

# Escopo: botão "Conectar uma pasta"

Data: 23/12/2026 · **Status: aprovado** pelo usuário por escrito no chat ("aprovo prossiga") · Item **F-24** da fila, primeira
parte · risco **R3**

> **Legenda dos códigos**
> - `F-05` (Manifesto do projeto), `F-23` (Do ChatGPT ao Claude Code na pasta certa), `F-24` (Cadastro de pasta pedido pelo
>   agente): itens de `docs/fila.md`.
> - `DS1` (isolamento dos processos locais): decisão de segurança, `docs/seguranca-v1.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): resumo no `AGENTS.md`.

- **Problema:** conectar uma pasta exige painel, terminal e nomes digitados sem erro.
- **Decisão:** no painel, o dono escolhe a pasta, confere o nome e as permissões e clica em "Conectar". O vigia cria os
  arquivos; só depois o hub cria o projeto e libera os acessos.
- **Já existe (avaliado):** o comando `ligar-pasta` (F-23), o cadastro de projetos e o vigia. Falta juntar tudo numa tela.
- **Alternativas descartadas:** atalho que só cria os arquivos (resolve metade); conexão única para todas as pastas (daria o
  hub a pastas que o dono não escolheu); vários projetos por pasta ou várias pastas por projeto.
- **Fora de escopo:** botão de desconectar, pedido de conexão pelo ChatGPT (segunda parte da F-24), várias pastas no mesmo
  projeto e conexão de outras IAs.

## Regras e bordas decididas

1. Um projeto por pasta, com o ramo do git visível na lista. Pastas de trabalho diferentes do mesmo repositório viram
   projetos diferentes.
2. Permissão total para o ChatGPT e o Claude Code, já marcada e ajustável antes de confirmar. A aprovação de cada tarefa
   continua valendo.
3. `.mcp.json` que já existe: se tem o mesmo `uah`, nada muda; se tem outras conexões, guarda uma cópia e acrescenta só o
   `uah`; se tem um `uah` diferente ou defeito, não mexe e avisa.
4. Os arquivos de ligação ficam fora do git por regra local (`.git/info/exclude`). Se já estiverem no git, a tela avisa.
5. Falha no meio não libera acesso nenhum, e repetir é seguro.
6. Vigia desligado: a tela mostra "Ligar o vigia". Quem abre o programa é o Windows, por um atalho próprio (endereço
   registrado para o usuário), que só liga o vigia, sem aceitar outro comando. O hub continua sem executar nada (DS1).
   Instalar esse atalho pede autorização à parte.

- **Dados e privacidade:** o dono vê só nomes de pastas e ramos. A leitura do projeto pela sala continua desligada.
- **Riscos e plano B:** pasta errada (a confirmação mostra pasta, ramo e projeto); estragar outra conexão (cópia antes e teste
  automático); site que tenta usar o atalho (ele só abre o vigia, e nunca dois). Plano B: o comando `ligar-pasta` continua.
- **Critério de pronto:** testes passando e o usuário conectar a `Financeiro` pelo painel, sem terminal, com o Claude Code
  reconhecendo o projeto. Conferir também com o vigia desligado e com uma pasta que já tenha outra conexão.
- **Perguntas ainda abertas:** nenhuma.

## Etapas

| Etapa | O quê | Modelo |
|---|---|---|
| 1 | Hub e vigia: lista de pastas, ação assinada, criação dos arquivos, acessos só no fim, testes | mais capaz |
| 2 | Tela no painel, atalho do Windows para ligar o vigia, manual e versão nova | intermediário |

## Andamento

- **23/12/2026: Etapa 1 feita**, com testes em pastas fictícias; nada foi ligado de verdade por aqui. Para a Etapa 2:
  - consulta `GET /painel/api/pastas` (não renova a sessão): `vigia_ligado`, `pastas` (nome, ramo, projeto e situação `livre`,
    `conectada`, `incompleta`, `repetida` ou `projeto_arquivado`) e `conexao` (`andando`, `conectada` ou `falhou`, com motivo e
    avisos). Os motivos e avisos a traduzir estão em `FALHAS_DA_CONEXAO` e `AVISOS_DA_CONEXAO`;
  - ação assinada `conectar_pasta`: `{ pasta, projeto, nome, acessos: [{ agente, ler, enviar_mensagem, pedir_tarefa,
    executar_tarefa }] }`. Os acessos já marcados são a regra 2;
  - o hub e o vigia precisam ser religados para a novidade valer.
- **23/12/2026: Etapa 2 escrita** (aba "Conectar uma pasta", `npm run uah -- atalho-vigia`, manual e versão 0.13.0). Falta o teste
  real do usuário. O atalho não foi instalado.

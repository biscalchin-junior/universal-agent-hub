# Fila de trabalho — Universal Agent Hub (UAH)

> **Legenda dos códigos**
> - `F-01` a `F-08`: itens desta fila (título na coluna "Item" da tabela abaixo).
> - risco R0 (Leitura e Diagnóstico) · risco R1 (Visual ou Documental Simples) · risco R2 (Funcionalidades e
>   Integrações Comuns) · risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas) · risco R4 (Produção,
>   Exclusão, Migração Destrutiva e Credenciais).
>
> Fonte dos riscos: `core/CLASSIFICACAO-DE-RISCO.md` do FRAMEWORK-AGENTES-IA (versão 2.0.0-alpha.3), que **não
> está neste projeto**; o resumo de cada nível está no `AGENTS.md`, seção "Regras do framework e risco".

> Esta é **a fila** do projeto: a ordem do que será feito. Todo trabalho decidido mora aqui (inclusive escolher a
> tecnologia ou escopar a primeira versão); `docs/PENDENCIAS.md` guarda só a nota de pausa, bloqueios, ideias ainda
> vagas e o que foi feito recentemente. Para retomar numa sessão nova:
> *"Continue o docs/fila.md: faça o item F-xx (do que se trata, em poucas palavras)."*

## Regras da fila (valem para o usuário e para o agente)

1. **Um item `andando` por vez.** Antes de pegar outro, o atual vira `feito` ou `pausado` (com uma linha de onde parou).
2. **Coisa nova vai para o FIM da fila.** Ideia, bug ou "e se a gente…" que aparecer no meio de um item entra como
   linha nova no final da tabela, com a data de hoje e situação `aberto`, e a sessão volta ao item atual. Sem exceção
   de "é rapidinho".
3. **Só fura a fila** (entra no lugar do `andando`) se for: (a) perda ou corrupção de dinheiro ou dado; (b) vazamento
   de dado entre pessoas; (c) produção fora do ar; (d) prazo de terceiro que não espera. Anote em "Furos de fila"
   com o motivo. Em dúvida o agente pergunta "fura a fila ou vai para o fim?" (padrão: fim).
4. **Escopo antes de codar.** Situações, nesta ordem: `aberto` (sem escopo) → `escopado` (escopo aprovado e gravado,
   pronto para implementar) → `andando` → `pausado` → `feito`. A sessão que pega um item `aberto` começa por
   `/escopo`. **Só se implementa item `escopado`.** Bug óbvio, ajuste de texto e de estilo dispensam o escopo: marque
   `escopado` e escreva "dispensa" na Observação.
5. **Uma sessão por item.** Terminou, `/clear` (ou conversa nova, conforme a ferramenta). Ao abrir, ler só o item e o doc dele.
6. **Fechou um item:** situação `feito`, data na Observação, e **um commit só dele**, com o ID no título (`F-04`) e
   a nota de andamento no corpo.
7. **Ideia vaga** (sem dono nem prazo) não entra na fila: fica em `docs/PENDENCIAS.md`. Vira linha aqui quando o
   usuário decidir fazer.
8. **Risco:** todo item traz a classificação de risco R0 a R4 (ver `AGENTS.md`, "Regras do framework e risco").
   Na dúvida, o agente propõe e o usuário confirma no `/escopo`.

## A fila

| ID | Item | Detalhe (escopo/tema) | Risco | Modelo | Situação | Criado | Observação |
|---|---|---|---|---|---|---|---|
| F-01 | Triagem do perfil do framework | Rodar `/triagem` para escolher Enxuto, Padrão ou Completo. | R0 | leve | feito | 2026-12-16 | Em 2026-12-16 o usuário escreveu "Nível do projeto: intermediário"; confirmar na triagem se isso equivale ao perfil Padrão. **Feito em 2026-12-16:** triagem aceita pelo usuário, que adotou o perfil **Completo**. |
| F-02 | Escopo da primeira versão do UAH | `/escopo` da v1: problema, o que entra (proposta inicial: ChatGPT ↔ Claude Code num projeto), o que fica de fora, riscos, critério de pronto. Gravar em `docs/escopo-v1.md`. | R3 | mais capaz | feito | 2026-12-16 | Sem este item aprovado por escrito, nada do hub é implementado. **Feito em 2026-12-16:** escopo aprovado por escrito pelo usuário e gravado em `docs/escopo-v1.md`. |
| F-03 | Arquitetura e escolha de tecnologia | **Começar pela validação real** de que o ChatGPT Go aceita servidor MCP personalizado (teste de verdade, não só documentação). Se não houver suporte, avaliar alternativas antes de definir a arquitetura. Pesquisar soluções MCP já existentes para comunicação entre agentes antes de propor desenvolvimento próprio. Depois: decidir linguagem, SDK do MCP, transporte (HTTP com streaming), banco (SQLite × PostgreSQL), onde roda, porta local. Gravar decisão com alternativas e motivo. | R3 | mais capaz | feito | 2026-12-16 | **Feito em 2026-12-17: arquitetura APROVADA** pelo usuário ("F-03: APROVADA."; `docs/arquitetura-v1.md` seções 0 e 9.1, D1 a D6). Condições: F-04 resolve processos locais e acesso direto ao banco antes de implementar; nenhum agente aprova, nem indiretamente; S2–S4 executados e documentados nas primeiras etapas da construção; versões e dependências na F-07; nenhuma implementação autorizada. Histórico do item: Preferência do usuário: TypeScript, Node.js, SDK oficial do MCP. Registrar a porta em `~/.claude/portas.md` (só `127.0.0.1`). Dependência F-02 cumprida em 2026-12-16. **2026-12-16:** proposta em `docs/arquitetura-v1.md` (pesquisa feita; o usuário deu o roteiro da F-03 por escrito, no lugar do `/escopo`). Aguarda o teste real do ChatGPT Go (T1 a T5, feito pelo usuário) e a aprovação escrita das decisões D1 a D6. **2026-12-17:** teste real feito (1.4); servidor descartável S1 com E1 a E4 e E8 feitos e consolidados em `docs/arquitetura-v1.md` 1.4.5 (token por agente, gravação e origem local provados); faltam E5 (OAuth), E6 completo, E7, E9, a limpeza do S1 e a aprovação escrita de D1 a D6. **2026-12-17 (depois):** E10, troca de mensagens ChatGPT ↔ Claude Code pelo S1, feito a pedido do usuário (4 ciclos, nos dois sentidos; `docs/plano-s1.md` 12.8). **S1 encerrado em 2026-12-17** por decisão do usuário (E5, E6 completo, E7, E9 não executados; OAuth vai para a F-04; limpeza feita). Falta: decisões D1 a D6 e aprovação escrita da arquitetura. |
| F-04 | Modelo de segurança do hub | Autenticação individual de cada agente, permissões, isolamento entre projetos, auditoria, aprovação humana para operação sensível, mensagem de agente tratada como dado (injeção de instrução). | R3 | mais capaz | andando | 2026-12-16 | **2026-12-17:** em andamento em `docs/seguranca-v1.md`: DS1 a DS7 aprovadas uma a uma (DS3 e D5 revistas para a senha que assina; destino da cópia da DS7 pendente); consolidação com os pontos P-1 a P-15 aguardando aprovação formal do usuário. Nenhuma implementação autorizada. Depende de F-02 e F-03 (ambas cumpridas em 2026-12-17). **Começa só quando o usuário pedir.** Recebe as obrigações da seção 0 de `docs/arquitetura-v1.md` (processos locais, acesso direto ao banco, nenhuma aprovação por agente, credencial do ChatGPT em variável, permissão por tipo de pedido, etc.) e as ressalvas da D3 e da D5. |
| F-05 | Manifesto do projeto | Formato do arquivo que identifica o projeto pela pasta de trabalho; como o ChatGPT escolhe o projeto que acompanha. | R3 | mais capaz | aberto | 2026-12-16 | Toca o isolamento entre projetos, por isso R3. Depende de F-03. |
| F-06 | Instruções e acesso de cada agente conectado | Para ChatGPT, Claude Code, Codex e Antigravity: como cada um se conecta ao hub, suas instruções, credencial e permissões próprias; caminho para acrescentar agente novo sem mexer no núcleo. | R3 | mais capaz | aberto | 2026-12-16 | Depende de F-04. |
| F-07 | Comandos de qualidade e testes | Definir typecheck, testes, lint e build reais e preencher "Qualidade e testes" no `AGENTS.md`. | R1 | intermediário | aberto | 2026-12-16 | Depende de F-03 (cumprida em 2026-12-17). Também decide, com justificativa (regra R09): versão exata do SDK do MCP linha 2, `node:sqlite` × `better-sqlite3`, biblioteca de testes (`docs/arquitetura-v1.md` 9.1, D4 a D6) e **viabilidade da "senha que assina"** com recursos criptográficos nativos do navegador: função de derivação, tipo de chave e parâmetros (D5 revista e DS3 de `docs/seguranca-v1.md`, 17/12/2026; a biblioteca de WebAuthn deixou de ser necessária). |
| F-08 | Ampliar o gancho de senhas do Codex e do Antigravity | Igualar `.agents/hooks/bloquear-segredos.ps1` e `.sh` à lista ampliada do `.claude/settings.json` (`*.p12`, `*.pfx`, chaves SSH, `*credentials*.json`, `service-account*.json`, `secrets.*`, `.envrc`), com teste de cada padrão. | R3 | mais capaz | aberto | 2026-12-16 | Hoje os ganchos cobrem só a lista do framework (`.env*`, `*.pem`, `*.key`, `*.dump`, `*.sqlite`). Se der certo, propor ao framework. |
| F-11 | Implementação da v1 do hub | Hub local, servidor MCP, agentes com token próprio, projetos isolados, mensagens e tarefas, aprovação humana no painel, histórico e auditoria, SQLite, cópias e restauração (`docs/operacao.md`). | R3 | mais capaz | andando | 2026-12-18 | Pedido expresso do usuário em 2026-12-18 ("Missão: entregar o Universal Agent Hub funcional"), sobre F-02, F-03, DS1 a DS7, P-1, P-6 e P-9. **2026-12-18:** implementada e testada com dados fictícios (51 testes; Claude Code real validado). Não está pronta para dados reais: ver "Bloqueios para dados reais" em `docs/PENDENCIAS.md`. ID F-11 porque F-09 e F-10 estão propostos na consolidação da F-04 (`docs/seguranca-v1.md`). |
| F-12 | Painel: trocar o agente não deve apagar as caixinhas sem aviso | Em "Projetos e acessos", trocar o agente ou o projeto recarrega as capacidades e descarta o que foi marcado. Avisar ou só recarregar antes de qualquer marcação. | R3 | intermediário | feito | 2026-12-20 | Achado na conferência de 20/12/2026: duas capacidades se perderam assim (`docs/operacao.md` seção 5). Toca permissões, por isso R3 (a regra de acesso no servidor não muda). Escopo: dispensa (defeito óbvio de tela, pedido do usuário "ajusta as pendências simples"). **Feito em 2026-12-20:** a tela continua recarregando o acesso do par escolhido (evita salvar marcações de outro agente), mas avisa em amarelo quando descarta marcações não salvas (`src/painel/app.js`). Sem teste automatizado de tela; conferência visual do usuário. |
| F-13 | Mensagem de erro ao concluir tarefa sem "iniciar" | "Não é possível concluir uma tarefa no estado aceita" não diz que falta "iniciar". Dizer o próximo passo, ou decidir se "concluir" pode sair direto de "aceita". | R3 | intermediário | feito | 2026-12-20 | Sugestão do Claude Code na conferência de 20/12/2026. Mudar a regra de estados exige `/escopo`; só melhorar a mensagem é ajuste de texto. Escopo: dispensa (só texto; a regra de estados não mudou). **Feito em 2026-12-20:** a recusa lista as ações possíveis do papel de quem chamou (`src/dominio/tarefas.ts`) e a descrição de `uah_atualizar_tarefa` diz a ordem. Teste em `test/tarefas.test.ts`. |
| F-14 | "conferida": false em tarefa concluída | Em `uah_listar_tarefas`, tarefa fora dos estados executáveis sai com `aprovacao.conferida: false` porque não é reconferida (`src/dominio/tarefas.ts`, função `resumo`). Um agente pode ler como "aprovação inválida". Omitir ou usar `null` nesses estados. | R3 | intermediário | feito | 2026-12-20 | Achado na conferência de 20/12/2026. Exige teste em `test/tarefas.test.ts` (domínio crítico). Escopo: dispensa (defeito óbvio de rótulo; `executavel` e a reconferência não mudaram). **Feito em 2026-12-20:** `conferida` só sai nos estados executáveis (aprovada, aceita, em andamento, bloqueada). Teste em `test/tarefas.test.ts`. |

## Furos de fila

(nenhum até agora)

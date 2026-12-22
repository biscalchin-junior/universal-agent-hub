# Escopo: sala proposta pelo ChatGPT, com aceite do dono (F-38)

Data: 22/12/2026 · Status: aprovado (usuário escreveu "aprovo" no chat, depois do resumo de uma página) · Risco: R3

> **Legenda dos códigos**
> - `F-21` (Aceite automático de tarefas), `F-36` (Resposta do Claude Code quando termina a tarefa), `F-37` (Conversa livre
>   na sala, com uma aprovação no fim), `F-38` (Sala proposta pelo ChatGPT, com aceite do dono): itens de `docs/fila.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): resumo no `AGENTS.md`.

- **Problema:** uma discussão só começa se o dono abrir o painel e escrever tudo de novo, mesmo já tendo conversado sobre o
  assunto no ChatGPT.
- **Decisão:** ferramenta MCP nova para propor uma sala, com projeto, título e resumo (problema, o que já foi decidido e
  dúvidas). A proposta aparece na lista de salas como "Aguardando seu aceite", com aviso no Início. Aceita, vira uma sala
  comum, com o resumo como problema; recusada, fica encerrada, com motivo opcional.
- **Já existe (avaliado):** a sala criada pelo dono (`criarSala` em `src/dominio/salas.ts`) e a tarefa proposta por agente
  (`uah_criar_tarefa`), que não discute nada antes. Falta a ligação entre a conversa do ChatGPT e a sala.
- **Alternativas descartadas:**
  - criar uma sala a cada chamada do hub: qualquer consulta encheria a lista, e o hub não distingue uma conversa da outra;
  - um estado novo em `salas`: exigiria recriar a tabela e as travas dela. Uma tabela só de propostas não toca nas salas.
- **Fora de escopo:** aceite automático; editar o resumo antes de aceitar; levar a conversa inteira do ChatGPT; trazer a
  conversa original para falar dentro da sala.
- **Regras e bordas decididas:**
  - Uma proposta por assunto novo que precise de discussão; consultas e recados continuam como hoje. É orientação na
    descrição da ferramenta, não garantia.
  - Nenhum modelo é chamado antes do aceite. Aceitar e recusar são atos do dono, assinados como as outras decisões.
  - Até 10 pendentes por projeto; proposta igual a outra pendente é recusada.
  - Com uma sala em andamento, a proposta continua pendente até o dono poder aceitá-la.
  - Só propõe o agente que já pode pedir tarefas no projeto (`pedir_tarefa`). Nada no núcleo supõe que seja o ChatGPT.
  - Depois do aceite, quem fala pelo ChatGPT é o Codex, como nas outras salas, partindo só do resumo.
  - O agente consulta a situação, a solução final e o motivo da recusa **só das propostas dele**; nunca aceita nem aprova.
- **Dados/privacidade:** nasce o resumo da conversa, gravado no hub e visto pelo dono; vai aos modelos só depois do aceite.
  Texto com cara de senha é recusado antes de gravar. O isolamento entre projetos vale como nas demais ferramentas.
- **Riscos e plano B:**
  1. O ChatGPT esquecer de propor ou propor demais: o usuário pede "abra uma sala no hub sobre isso"; o limite segura o excesso.
  2. Resumo incompleto: o dono lê antes, recusa, ou manda um recado na sala depois que ela começar.
  3. Banco: tabela nova por um passo novo de `MIGRACOES`, com a cópia automática antes da atualização.
- **Critério de pronto:** testes de permissão, isolamento, limite, repetição, aceite e recusa passando; e o usuário propor uma
  sala pelo ChatGPT, aceitar no painel, ver a conversa e ler o resultado de volta no ChatGPT.
- **Etapas e modelo de IA recomendado:** etapa única, mais capaz (permissões e banco). Só começa depois do teste da 0.9.0
  numa sala real.
- **Perguntas ainda abertas:** nenhuma.

## Andamento

- **22/12/2026: programada** (versão 0.10.0), depois do teste da 0.9.0 numa sala real. Ferramentas `uah_propor_sala` e
  `uah_ver_salas_propostas`; tabela `salas_propostas` (banco na versão 4). Detalhes que o escopo não citava: o mesmo teto por hora das
  tarefas, e arquivar o projeto recusa as pendentes.
- **22/12/2026: conferida pelo usuário com o ChatGPT real**, do resumo ao resultado lido de volta. O critério de pronto foi
  cumprido. Observado: o ChatGPT resumiu como "sugestão inicial" dele um aviso que o usuário tinha citado (sala aguardando
  decisão), e a sala o deixou de fora. É o risco 2 (resumo incompleto): leia o resumo antes de aceitar.

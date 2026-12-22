# Escopo: sala de discussão com contexto do projeto

Data: 22/12/2026 · **Status: aprovado** pelo usuário em 22/12/2026 ("f33 aprovo implemente agora rapidamente", escrito no
chat depois do resumo) · Item **F-33** da fila · risco **R3**

> **Legenda dos códigos**
> - `F-33`: este item; `F-28`: sala de discussão no painel (`docs/fila.md`).
> - `R3`: risco de login, dado sensível, dinheiro ou regra crítica (`AGENTS.md`, "Regras do framework e risco").
> - `DS1`: isolamento do hub em relação aos processos locais (`docs/seguranca-v1.md`).

**Troca parte de `docs/escopo-sala-assinaturas.md`:** a regra "acesso zero" deixa de valer para **uma** chamada, a pesquisa
do Claude Code num projeto com a leitura ligada. As falas da discussão, o resumo e o Codex continuam sem ferramenta nenhuma.

- **Problema:** os modelos recebiam só o texto digitado pelo dono. Numa sala real, "liste as pendências do projeto" gastou
  10 falas pedindo contexto.
- **Decisão:** o ChatGPT recebe o pedido, interpreta, e pergunta ao Claude Code o que quiser sobre o projeto. O Claude Code
  pesquisa na pasta (código, `.md`, configurações comuns) e responde direto, citando os arquivos. Com informação suficiente,
  os dois discutem e decidem.
- **Já existe (avaliado):** a sala, a fila de falas e o vigia (F-28); a lista de pastas do vigia (F-23); o filtro de
  credenciais do hub. Faltava a pesquisa.
- **Alternativas descartadas:** o dono colar ou anexar documentos (trabalho manual); o ChatGPT ler a pasta (mais exposição);
  um clique do dono a cada resposta (trava a conversa).
- **Fora de escopo:** alterar arquivos durante a discussão; o ChatGPT acessar a pasta.
- **Regras e bordas decididas:**
  - O texto original do dono vai junto para o Claude Code, sem alteração.
  - A interpretação aparece na tela e a sala não espera confirmação; o dono corrige em "Intervir".
  - Até 6 perguntas por sala, com teto próprio, separado das rodadas.
  - A leitura é ligada pelo dono **uma vez por projeto**, desligada por padrão.
  - A sala pausa e pergunta ao dono quando a resposta depender dele.
  - "Concorda com ressalvas" repetido não prolonga a conversa.
- **Dados/privacidade:** trechos do projeto passam a ir para a OpenAI e a Anthropic. Arquivos de senha, chave, credencial e
  banco ficam bloqueados; toda resposta passa pelo filtro de credenciais do hub, e a barrada é refeita sem o trecho; o Claude
  Code é instruído a não citar dado pessoal nem de cliente. **Limite conhecido:** dado pessoal no meio de um arquivo comum
  depende só dessa instrução. Projeto com dados reais de clientes: não ligar.
- **Riscos e plano B:** o bloqueio falhar (a prova com arquivos-isca se repete a cada versão do Claude Code; falhou, a leitura
  não acontece); instrução maliciosa dentro de um arquivo (só leitura, sem comando nem internet); gasto de cota (teto).
- **Critério de pronto:** "liste as pendências do projeto", sem mais nada, gera uma discussão sobre as pendências reais; um
  arquivo de senha de teste não vaza; `npm run verificar` verde.
- **Etapas e modelo de IA recomendado:** 1. provar o bloqueio (mais capaz); 2. perguntas, respostas e parada (mais capaz);
  3. tela e teste real do usuário (intermediário).
- **Perguntas ainda abertas:** nenhuma.

## Andamento

- **22/12/2026, Etapas 1 e 2 e a tela:** feitas. Prova do bloqueio com o Claude Code real (2.1.354): arquivos de senha, atalho
  e pasta de fora barrados, arquivo comum lido. Sala inteira com os dois programas reais e banco temporário, com o pedido
  "liste as pendencias do projeto": o ChatGPT perguntou, o Claude Code citou as pendências reais e a discussão de 1 rodada
  chegou ao resumo em 94 segundos (5 chamadas).
- **22/12/2026, Etapa 3:** feita. O usuário pediu pelo painel "liste as pendencias do projeto, discuta entre vcs [...]": uma
  pergunta do ChatGPT, resposta do Claude Code citando a fila e o código, acordo na rodada 3 de 8 e plano aprovado (9 de 34
  pedidos aos modelos). **Item concluído.** Defeito visto nessa sala: o bloco de posição do ChatGPT apareceu no texto de duas
  falas.

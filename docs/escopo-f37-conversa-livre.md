# Escopo: conversa livre na sala, com uma aprovação no fim

Data: 22/12/2026 · **Status: aprovado** pelo usuário em 22/12/2026 ("aprovo, pode implementar a etapa 1 estamos testando
preciso ver o potencial do sistema e para isso não tem problema gastar tokens", escrito no chat depois do resumo) · Item
**F-37** da fila · risco **R3**

> **Legenda dos códigos**
> - `F-37`: este item; `F-08` (Ampliar o gancho de senhas), `F-20` (Atualização automática do banco), `F-21` (Aceite
>   automático de tarefas), `F-28` (Sala de discussão no painel), `F-34` (Gemini na sala), `F-36` (Resposta do Claude Code
>   quando termina a tarefa): itens de `docs/fila.md`.
> - `R3`: risco de login, dado sensível, dinheiro ou regra crítica (`AGENTS.md`, "Regras do framework e risco").

**Troca parte de `docs/escopo-sala-assinaturas.md` e `docs/escopo-f33-sala-com-contexto.md`:** saem as rodadas, a posição
obrigatória em cada fala, o teto de 6 perguntas por sala, a pausa a cada pergunta ao dono e o resumo feito por fora.

- **Problema:** a sala termina em resumo. O escopo é escrito depois, só pelo Claude Code, e o dono aprova duas vezes. O
  usuário pediu "algo mais fluido, que as IAs fossem livres para pensar, processar, argumentar e trazer soluções".
- **Decisão:**
  1. o dono escreve o que quer, sobre um assunto ou vários;
  2. o ChatGPT e o Claude conversam livremente, e **os dois** podem consultar o projeto (o Claude Code lê os arquivos);
  3. o dono entra quando quiser; dúvida para ele não trava: os dois seguem com a melhor suposição, dizendo qual é;
  4. quando acharem que chegaram lá, um escreve a **solução final** e o outro confirma ou continua;
  5. o dono aprova ou continua a conversa. Aprovou, o Claude Code grava o texto como escopo e implementa, sem outro "aprovo".
- **O que não muda:** na conversa ninguém altera arquivo, e os de senha continuam bloqueados; nada é feito sem a aprovação
  assinada do dono; mudança importante depois da aprovação volta para a conversa.
- **Aviso de gasto:** depois de um bom trecho de conversa, a sala pausa e pergunta se o dono quer continuar.
- **Já existe (avaliado):** sala, leitura do projeto, assinatura no painel e tarefa com texto congelado.
- **Alternativas descartadas:** modo "Fechar escopo" com versões contadas, leituras obrigatórias e trava por dúvida (o
  usuário achou engessado); só trocar as instruções dos modelos (o segundo "aprovo" continuaria fora da sala).
- **Fora de escopo:** Gemini na sala (F-34), aceite automático (F-21), resultado da tarefa na sala (F-36).
- **Dados/privacidade:** nada novo sai do computador além do que a sala já envia à OpenAI e à Anthropic.
- **Riscos e plano B:** conversa longa e mais cota (aviso de gasto); fechar com suposição errada (a solução começa com "O que
  supusemos" e "O que não verificamos", e a decisão é do dono); o Claude Code gravar um texto diferente do aprovado (o hub não
  lê as pastas; o original assinado fica no painel).
- **Critério de pronto:** uma conversa real sobre a F-08 chega a uma solução dos dois, o dono aprova só uma vez no painel e o
  Claude Code começa sem pedir novo "aprovo"; `npm run verificar` verde.
- **Etapas e modelo de IA recomendado:** 1. conversa livre e solução final (mais capaz); 2. tela, aprovação que vale como
  escopo e entrega ao Claude Code (mais capaz); 3. manual, regras do projeto e conversa real (intermediário).
- **Perguntas ainda abertas:** nenhuma.

## Andamento

- **Etapa 1 (22/12/2026): feita** (versão 0.6.0), com testes só de modelos falsos; a tela da sala foi ajustada ao mínimo
  para funcionar. **Conversa real feita pelo usuário no mesmo dia, e funcionou:** 11 pedidos aos modelos, dois acordos e
  "Continuar a conversa" com recado testado.
- **Etapa 2 (22/12/2026): feita** (versão 0.7.0), só com testes automáticos. A tarefa da sala chega com `escopo_aprovado: true`
  e a orientação de gravar e implementar; tarefa parada mostra o motivo na sala e volta por uma conversa nova já preenchida
  (o banco prende cada sala à primeira tarefa). A regra do `AGENTS.md` e a regra 4 da fila foram adiantadas da Etapa 3, porque
  o teste depende delas. Teste real em 22/12/2026, com a F-08: funcionou, com uma parada para autorizar a troca da trava.
- **Etapa 3 (22/12/2026): feita** (versão 0.7.1). O teste real mostrou uma pergunta a mais, sobre trava que a solução já citava.
  Agora isso está autorizado pela aprovação, com aviso na tela (decisão aprovada pelo usuário no chat). Manual, `AGENTS.md` e
  `CLAUDE.md` do projeto ajustados; a regra pessoal do usuário também, com a aprovação dele. O aviso ainda não foi visto numa
  sala real.

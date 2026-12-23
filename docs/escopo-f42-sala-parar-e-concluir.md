# Escopo — F-42: como a sala para e conclui

> **Legenda dos códigos:** `F-24` cadastro de pasta pedido pelo agente · `F-42` como a sala para e conclui ·
> risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas).

Data: 23/12/2026 · Status: aprovado (o usuário escreveu "aprovo e pode commitat" depois do resumo) · Risco R3

- **Problema:** a sala não espera o dono quando só ele pode responder e reescreve a solução final sem limite. Gasta
  cota e pode terminar num texto sem utilidade (sala real: resposta na fala 2, 31 falas, 8 soluções finais).
- **Decisão:**
  1. **Pergunta ao dono pausa a sala.** Só quando a resposta muda a proposta e só ele pode dar. As perguntas vêm
     juntas, cada uma com a suposição. Continuar sem escrever nada faz valer as suposições.
  2. **Freio da reescrita.** Há a primeira solução e **uma** versão nova. Sem acordo, a sala pausa e mostra o que
     separa os dois. A resposta do dono libera mais uma versão.
  3. **Resumo de até 5 linhas** no topo da solução final.
- **Alternativas descartadas:** mudar só as instruções aos modelos (depende de eles obedecerem).
- **Fora de escopo:** escolher o tipo de resultado (responder, planejar ou executar), limitar o tamanho da solução,
  mudar quem aprova ou o que é aprovado.
- **Regras e bordas:** só se aprova solução confirmada pelo outro. Sem mudança no banco de dados.
- **Riscos e plano B:** a sala parar demais (regra estreita da pergunta); os modelos ignorarem a instrução (o freio
  é contado pelo hub; a pergunta e o resumo dependem deles).
- **Critério de pronto:** testes com modelo falso mostrando as duas pausas, e o dono vendo as duas numa sala real.
- **Etapas e modelo:** uma etapa, mais capaz.
- **Perguntas ainda abertas:** nenhuma.

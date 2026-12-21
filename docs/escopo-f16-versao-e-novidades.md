# Escopo — Versão no painel e Novidades (F-16)

Data: 21/12/2026 · Status: **aprovado** em 21/12/2026 ("1 aceito aprovo" a "5 aceito aprovo" e "agora faça preciso
disso agora mesmo e publicar no final") · Risco: R1 (visual e documental simples)

> **Legenda dos códigos**
> - F-16 (Atualização previsível para quem testa), F-17 (Senha só no login e limites novos), F-20 (Atualização
>   automática do banco): itens de `docs/fila.md`.
> - risco R1 (visual ou documental simples), risco R3 (login, dado sensível, dinheiro ou regra crítica): resumo no
>   `AGENTS.md`, seção "Regras do framework e risco".

- **Problema:** quem baixou o hub do GitHub não tem como saber qual versão está rodando nem o que mudou. O número
  `0.1.0` existe, mas em dois lugares que podem divergir (`package.json` e `src/copias/copias.ts`) e não aparece para
  ninguém.
- **Decisão:**
  1. Agora, só a versão no painel e as "Novidades" no `README.md`. A atualização automática do banco sai deste item e
     vira a F-20, no fim da fila (risco R3: mexe no banco que guarda a auditoria).
  2. A versão aparece no topo do painel, ao lado do selo do modo, em todas as telas, inclusive a de entrar, e numa linha
     no terminal quando o hub liga.
  3. Um arquivo só guarda o número (`src/versao.ts`), usado pelo painel, pelas cópias, pelo servidor MCP e pelo
     histórico. Um teste falha se ele for diferente do `package.json`.
  4. Regra: todo envio ao GitHub que mude algo que quem testa vê sobe o número e ganha uma linha nas "Novidades", no
     mesmo commit. Correção sobe o último dígito; funcionalidade nova, o do meio. Esta entrega é a **0.2.0** (a F-17
     mudou o login). Cada entrada diz se a atualização pede algo a mais.
  5. Fora deste escopo: o hub avisar sozinho que saiu versão nova (precisaria de internet, e o hub não usa).
- **Já existe (avaliado):** `VERSAO_HUB` em `src/copias/copias.ts`, gravado nas cópias, no evento `hub_iniciado` e
  enviado aos agentes pelo MCP. O `README.md` seção 13 já explica como atualizar.
- **Alternativas descartadas:** ler o `package.json` ao ligar (acesso a arquivo sem necessidade; o teste já garante
  que os dois batem); consultar o GitHub (internet).
- **Fora de escopo:** migração do banco (F-20); aviso automático de versão nova; publicar "releases" no GitHub.
- **Regras e bordas:** a rota `estado` do painel já é aberta sem sessão e passa a informar a versão (os agentes já a
  recebem pelo MCP, então nada novo fica exposto).
- **Dados/privacidade:** nenhum dado novo.
- **Riscos e plano B:** (1) esquecer de subir o número: a regra fica no `AGENTS.md` e na skill de fechar sessão;
  (2) número diferente entre arquivos: o teste acusa; (3) o colega não olhar as Novidades: o número no topo do painel
  permite comparar com o GitHub.
- **Critério de pronto:** `npm run verificar` verde; o painel mostra "v0.2.0" na tela de entrar e depois de entrar; o
  terminal mostra a versão ao ligar; `README.md` com a seção "Novidades".
- **Etapas e modelo de IA recomendado:** uma sessão, um commit; intermediário.
- **Perguntas ainda abertas:** nenhuma.

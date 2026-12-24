# Escopo: o ChatGPT (Codex) também confere os arquivos do projeto na sala

Data: 23/12/2026 · **Status: aprovado** pelo usuário ("sem limites de pesquisa por agora [...] aceito todo o resto manda ver
aprovo", escrito no chat depois das quatro perguntas com recomendação) · Item **F-45** da fila · risco **R3**

> **Legenda dos códigos**
> - `F-45`: este item; `F-28`: sala de discussão no painel; `F-33`: sala com contexto do projeto; `F-39`: opinião
>   independente na abertura da sala (`docs/fila.md`).
> - `R3`: risco de login, dado sensível, dinheiro ou regra crítica (`AGENTS.md`, "Regras do framework e risco").

- **Problema:** só o Claude Code lia o projeto. O ChatGPT dependia do que ele contava e não tinha como contestar com prova.
- **Decisão:** o ChatGPT escreve pedidos (listar, procurar, ler) e o **vigia** abre os arquivos e devolve o trecho original.
  O Codex continua **sem ferramenta nenhuma**; não executa nem altera nada.
- **Alternativas descartadas:** o Codex ler sozinho (exige ligar a execução de comandos dele; bloqueio no Windows não
  provado); ferramenta própria ligada ao Codex (mais código).
- **Regras e bordas decididas:**
  - Permissão **separada** por projeto, ligada pelo dono no painel com ação assinada, **desligada por padrão**.
  - Com ela ligada, na primeira rodada cada um forma a própria posição **sem ver** o que o outro disse. Isso cobre, nas
    salas com essa permissão, o que a F-39 propõe. O que já foi **lido** no projeto fica visível para os dois (ajuste de
    23/12/2026, depois da sala de teste: esconder fazia a mesma pesquisa ser paga duas vezes).
  - Discordância cita arquivo e trecho.
  - **Sem limite de consultas por sala**, por decisão do usuário, enquanto testa. Continua valendo a pausa de gasto a cada
    24 pedidos aos modelos; abrir arquivo não conta como pedido.
  - Cada resposta tem tamanho máximo (o ChatGPT pede o resto em seguida).
- **Dados/privacidade:** trechos **originais** dos arquivos vão para a OpenAI e a Anthropic. A lista de arquivos proibidos é a
  mesma da pesquisa do Claude Code, e linha que pareça credencial é retirada. **Limite:** dado pessoal dentro de um arquivo
  comum vai como está; aqui não há modelo filtrando. Projeto com dados reais de clientes: não ligar.
- **Riscos e plano B:** o bloqueio falhar (testes com arquivos-isca, atalho para fora e nomes disfarçados); instrução
  maliciosa em arquivo (o Codex não tem ferramenta); gasto de cota (pausa de gasto).
- **Critério de pronto:** numa sala real com a permissão ligada, o ChatGPT abre um arquivo e cita o trecho; arquivo de senha
  de teste não vaza; `npm run verificar` verde.
- **Perguntas ainda abertas:** nenhuma.

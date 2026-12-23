# Escopo: uso das assinaturas no canto do painel (F-32)

Data: 22/12/2026 · Status: aprovado (usuário escreveu "aprovo e faça a Etapa 1" no chat, depois do resumo de uma página) · Risco: R3

> **Legenda dos códigos**
> - `F-32` (Uso das assinaturas no canto do painel): item de `docs/fila.md`.
> - `DS1`: decisão de `docs/seguranca-v1.md` que separa a conta do hub da conta do usuário; aqui, o hub não executa programa.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): resumo no `AGENTS.md`.

- **Problema:** o dono só descobre que a cota do Claude ou do ChatGPT acabou quando a sala pausa. Ele quer ver no painel quanto
  já gastou e quando renova, como no `/usage`.
- **Decisão:**
  - No topo do painel, à direita, em todas as abas e só depois do login: Claude e ChatGPT, com a porcentagem usada de cada
    janela de cota que o programa informar, quando renova, a hora da leitura e um botão "Atualizar".
  - Quem consulta é o vigia (conta do usuário). O hub só guarda na memória o último resultado e mostra.
  - Consulta só com o painel aberto e logado, a cada 5 minutos ou pelo botão (no mínimo 30 segundos entre consultas).
  - Amarelo a partir de 80%, vermelho a partir de 95%, com aviso na aba Sala. Não bloqueia nada.
  - Aviso quando faltarem 7 dias ou menos para vencer o login do Claude Code, com o comando `claude auth login` (eram 3; mudado
    pelo dono em 22/12/2026, ver "Andamento").
- **Já existe (avaliado):** os dois programas informam o uso sem gastar cota: `claude -p "/usage" --output-format json` e
  `codex app-server`, método `account/rateLimits/read`. Falta juntar os dois na tela do dono.
- **Alternativas descartadas:**
  - só o Claude, ou só um aviso perto do fim: mais baratas, mas não mostram o que o dono pediu;
  - não construir: continua exigindo abrir os dois programas;
  - usar só o aviso de cota que vem junto das falas da sala: só atualiza quando há sala.
- **Fora de escopo:** histórico ou gráfico de consumo, gasto por projeto, bloqueio de sala, Gemini, vencimento do login do
  ChatGPT e compra de cota extra.
- **Regras e bordas decididas:**
  - **Trava contra gasto:** argumentos fixos, sem terminal no meio e sem ferramentas. Se a resposta do Claude não vier marcada
    como comando interno `usage`, com zero turnos, o vigia descarta e não consulta mais o Claude até ser reaberto.
  - Programa ausente, sem login ou com resposta desconhecida mostra "não disponível" só nele; o outro continua.
  - Vigia desligado: "ligue o vigia". Leitura com mais de 15 minutos aparece como antiga; janela já renovada não mostra a
    porcentagem velha.
  - A consulta corre separada das falas da sala: não atrasa a fala nem espera por ela.
  - A atualização automática **não renova** o prazo de 30 minutos da sessão parada (como a rota `sala` já faz).
  - O hub valida tudo o que chega: programas conhecidos, porcentagem de 0 a 100, datas válidas, tamanho máximo.
- **Dados/privacidade:** só saem do vigia o nome da janela, a porcentagem, a renovação e o vencimento do login do Claude. O
  `/usage` também lista habilidades, conexões e subagentes, e o Codex devolve o identificador da conta: nada disso vai ao hub.
  Nada vai para o banco, o histórico, os agentes nem os modelos.
- **Riscos e plano B:**
  1. Um programa atualiza e muda a resposta: aparece "não disponível", nunca um número inventado.
  2. O comando deixa de existir e vira pergunta que gasta cota: a trava acima limita a uma ocorrência por abertura do vigia.
  3. O dono confia num número velho: a hora da leitura está sempre visível.
- **Arquivos previstos:** `src/uso-assinaturas.ts` (novo: consulta e leitura das respostas, reaproveitando `acharPrograma`,
  `ambienteLimpo`, `rodar` e `chamarHub` de `src/vigia-sala.ts`); `src/dominio/uso.ts` (novo: último resultado, na memória);
  `src/http/vigia.ts` (rotas `uso-buscar` e `uso-entregar`, com a credencial do vigia que já existe); `src/http/painel.ts` (rota
  `uso`); `src/http/servidor.ts`, `src/hub.ts` e `src/vigia.ts` (ligação); `src/painel/` (tela).
- **Critério de pronto:** `npm run verificar` verde, com testes de: leitura das duas respostas; resposta desconhecida; trava
  contra gasto; nomes de habilidades, conexões e conta não chegam ao hub; credencial de agente comum recusada; rota sem login
  recusada; sessão parada vence mesmo com a atualização automática; falha de um não derruba o outro. E o dono confere que os
  números do painel batem com os do Claude Code e do ChatGPT.
- **Etapas e modelo de IA recomendado:**
  1. Provar o `codex app-server` real com o ambiente limpo do vigia e registrar o formato; se falhar, parar e avisar (mais capaz).
  2. Vigia, hub e testes (mais capaz: rota nova e credencial).
  3. Tela, manual e versão 0.11.0 (intermediário).
- **Perguntas ainda abertas:** nenhuma.

## Andamento

- **22/12/2026: concluída.** O dono conferiu no painel que os números batem com os dos dois programas (critério de pronto cumprido).
- **22/12/2026: Etapa 3 feita** (tela, manual e versão 0.11.0). A tela pede a leitura a cada 30 segundos (3 enquanto há uma a caminho); o vigia continua consultando a cada 5 minutos.

- **22/12/2026: Etapa 2 feita** (vigia, hub e testes), com a consulta nova provada uma vez com os dois programas reais (1,4 segundo;
  o Claude respondeu como comando interno, com zero turnos). Nada muda na tela ainda.
  - **Para a Etapa 3:** `GET /painel/api/uso` devolve `vigia_ligado`, `lido_em`, `antiga`, `consultando` e, em `claude` e `codex`,
    `situacao` (`ok`, `indisponivel` com `motivo`, ou `sem_leitura`), `janelas` (`nome`, `usado`, `renova_em`, `renovada`, `nivel`) e
    `login_vencendo`. Chamar essa rota é o que diz ao hub que o painel está aberto: repetir a cada 30 a 60 segundos (depois de 2
    minutos e meio sem chamada, o hub considera o painel fechado). Botão: `POST /painel/api/uso/atualizar`; o vigia atende em até
    cerca de 5 segundos, mais a consulta.
  - **Detalhes que o escopo não citava:** demora na resposta do Claude também aciona a trava; o botão conta como uso e renova a
    sessão, a atualização automática não; ao sair do painel, a consulta para na hora.
  - **Vencimento do login:** o Claude Code avisou que o login acaba "entre 25 e 28/12", mas a consulta só traz a data mais tardia (28).
    Com 3 dias, o aviso poderia aparecer em cima da hora. **Decisão do dono em 22/12/2026:** avisar com 7 dias ("sim, muda para 7
    dias").

- **22/12/2026: Etapa 1 feita, a consulta funciona.** Provada duas vezes com o Codex real (`codex-cli 0.180.0-alpha.5`, o da
  extensão do VS Code), numa pasta vazia e com `ambienteLimpo`. Nenhum código do projeto mudou.
  - **Como:** `codex app-server --stdio --forced-login-method chatgpt`, uma mensagem JSON por linha: `initialize` (com
    `clientInfo`), esperar a resposta, avisar `initialized` e pedir `account/rateLimits/read`. Cada consulta levou menos de 1
    segundo. Ao fechar a entrada, o programa saiu sozinho, com código 0.
  - **Sem gasto aparente:** nenhuma conversa foi aberta, e a porcentagem foi a mesma nas duas consultas.
  - **Janelas:** nesta conta há **uma só**, de 30 dias (`primary`, `windowDurationMins: 43200`); `secondary` veio `null`. Não há
    janela de 5 horas nem semanal. A tela deve montar o nome pela duração e aceitar uma ou duas janelas.
  - **Campos úteis:** `rateLimits.primary` e `rateLimits.secondary`, cada um com `usedPercent`, `windowDurationMins` e `resetsAt`
    (segundos desde 1970, não milissegundos). `rateLimitsByLimitId` repetiu os mesmos valores, na chave `codex`.
  - **Não levar ao hub:** `accountId` e os demais campos.
  - **Cuidados para a Etapa 2:** o programa mistura avisos com as respostas (`remoteControl/status/changed`, `skills/changed`,
    `account/updated`): casar pelo `id` e ignorar o resto. O modo é marcado como experimental pelo próprio Codex, o que
    reforça o risco 1. Não provado: a resposta com o login vencido ou sem internet.

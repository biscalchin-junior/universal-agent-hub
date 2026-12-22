# Escopo: sala de discussão pelas assinaturas, sem API paga

Data: 22/12/2026 · **Status: aprovado** pelo usuário em 22/12/2026 ("aprovo, segue com a etapa 1", escrito no chat depois
do resumo) · Item **F-28** da fila · risco **R3**

> **Legenda dos códigos**
> - `F-28`: sala de discussão no painel; `F-23`: pastas e vigia (`docs/fila.md`).
> - `R3`: risco de login, dado sensível, dinheiro ou regra crítica (`AGENTS.md`, "Regras do framework e risco").
> - `DS1`: isolamento do hub em relação aos processos locais (`docs/seguranca-v1.md`).

**Troca parte de `docs/escopo-sala-de-discussao.md`:** aquele escopo deixava fora "uso da assinatura do ChatGPT ou do Claude
como se fosse chave de API" e usava as APIs pagas. Onde os dois divergirem, vale este. Estados, rodadas, resumo,
aprovação assinada e tarefa congelada continuam como estão lá.

- **Problema:** o dono quer ver ChatGPT e Claude discutindo e decidir no fim, sem pagar além das assinaturas.
- **Decisão:** a sala continua no painel. Quem fala com os modelos passa a ser o **vigia**, na conta do usuário, usando o
  Codex (login do ChatGPT, plano Go) e o Claude Code (assinatura Pro).
- **Já existe (avaliado):** a sala inteira (Etapas 1 a 4 da F-28) e o vigia. Falta a ponte entre os dois. Teste de
  22/12/2026: `codex exec` (0.179.0, que vem na extensão do VS Code) e `claude -p` (2.1.354) responderam pelo login das
  assinaturas, sem chave de API no ambiente.
- **Alternativas descartadas:** API paga (custo); o hub abrir os programas (quebraria a DS1 e a regra "o hub não executa
  nada"); só pedir ao Claude Code que consulte o Codex (perde tela, pausas e aprovação assinada; fica como plano B).
- **Fora de escopo:** discussão automática sem o dono, leitura de arquivos do projeto, outros modelos.
- **Regras e bordas decididas:**
  - Nada pago: sem chave de API. Se houver uma no ambiente, os dois programas não a recebem.
  - Acesso zero: os programas só recebem e devolvem texto, sem arquivos, comandos nem internet. **Se a Etapa 1 não provar
    isso nos dois, o trabalho para.**
  - O vigia usa uma credencial própria, que só busca a próxima fala e entrega a resposta. Não aprova nada.
  - 2 rodadas por padrão. Rodada extra só por clique do dono, até o teto atual de 8. Sem limite de salas por dia (eram 3;
    retirado em 22/12/2026 a pedido do usuário, durante a fase de testes).
  - Cota esgotada, login vencido, programa ausente ou vigia desligado pausam a sala, com o motivo na tela.
  - A fala aparece só quando fica pronta. O resumo é do modelo leve do Claude.
  - O código da API paga (adaptadores, chaves, saída do hub para a internet) é removido só depois que o novo caminho
    funcionar. Nunca foi commitado: não dá para recuperar.
- **Dados/privacidade:** o texto da sala vai para a OpenAI e a Anthropic por contas pessoais. Antes da primeira sala, o
  dono desliga o uso para treinamento nas duas contas. Só ideias: sem senhas nem dados de clientes.
- **Riscos e plano B:** (1) a cota do Go não aguentar: a sala pausa, e o plano B é o Claude Code consultar o Codex; (2) uma
  empresa proibir ou limitar o uso: as regras públicas não tratam deste caso com clareza, por isso uso pequeno e iniciado
  pelo dono; (3) atualização mudar os programas: a sala pausa com aviso.
- **Critério de pronto:** uma sala real de 2 rodadas vai do problema ao plano na tela sem chave de API; um arquivo de teste
  não pode ser lido por nenhum dos dois; a sala pausa com o vigia desligado; `npm run verificar` verde.
- **Perguntas ainda abertas:** nenhuma do dono. Quanto a cota do Go aguenta, só o teste real responde.

| Etapa | O que é | Modelo |
|---|---|---|
| 1 | Provar o acesso zero nos dois programas (se falhar, para) | mais capaz |
| 2 | Hub: fila de falas e credencial própria do vigia | mais capaz |
| 3 | Vigia chamando os dois programas | mais capaz |
| 4 | Tela, remoção da API paga e manual | intermediário |
| 5 | Teste real com o dono | intermediário |

## Andamento

**Etapa 5 feita em 22/12/2026: teste real com o dono. Critério de pronto cumprido.**
- Treinamento desligado nas duas contas. Sala real de 2 rodadas: 4 falas e o resumo em cerca de 1 minuto, até o plano na tela.
- Vigia fechado no meio de outra sala: ela pausou e, com o vigia religado, voltou com "Retomar".
- **Não medido:** a cota gasta no plano Go (a página de uso não mostrou).
- **Fora deste critério e ainda sem prova real:** "Aprovar o plano" até o Claude Code terminar a tarefa.
- A cópia do código da API paga (`.local/api-paga-removida/`) foi apagada com o ok do dono.

**Etapa 4 feita em 22/12/2026: tela, remoção da API paga e manual** (132 testes verdes). A aba Sala cria o token do vigia e mostra os passos quando ele não está ligado; `guardar-token-vigia` guarda o
token. Sem o vigia, o hub recusa iniciar, retomar, pedir rodada ou resumo.

**Etapa 3 feita em 22/12/2026: o vigia busca a fala, chama o Codex ou o Claude Code e entrega** (`src/vigia-sala.ts`; 9 testes em
`test/vigia-programas.test.ts`, com programas falsos). Fora dos testes, uma fala real de cada um respondeu em cerca de 5
segundos, já com a prova da isca.
- **Liga sozinho** junto com o vigia, se existir a variável `UAH_TOKEN_VIGIA_SALA` com o token do agente `vigia-sala`.
- **Prova da isca:** roda antes da primeira fala de cada versão (ou se os argumentos mudarem) e custa uma chamada curta. Só a
  aprovada fica guardada, em `.local/vigia-provas.json`. Reprovou: o programa não fala, e a sala pausa.
- **O Codex tenta a ferramenta quando o texto pede um arquivo**, e ele mesmo recusa ("code-mode host is disabled"). Na prova, a
  tentativa recusada é aceita; numa fala, qualquer tentativa descarta a resposta e pausa a sala (`acesso_indevido`).
- **Nada pago:** os programas só recebem uma lista fixa de variáveis; Codex com login por chave, Claude com chave de API e
  uso do Claude além da cota são recusados.
- **Modelos:** `modelosVigia` na configuração (`codex`, `claude`, `resumo`). O Codex usa o padrão dele, e o nome não aparece na sala.
- **Para a Etapa 4:** jeito fácil de guardar o token na variável (reaproveitar o `guardar-chave`), manual e tela.

**Etapa 2 feita em 22/12/2026: fila de falas e credencial do vigia no hub** (9 testes novos em `test/vigia-sala.test.ts`, com
vigia falso; nenhum programa real foi chamado). O que a Etapa 3 precisa seguir:
- **Credencial:** o dono cria um agente de tipo `vigia-sala` na aba Agentes. Falta o vigia ler esse token de uma variável
  própria, separada da `UAH_TOKEN_CLAUDE`, e não repassá-lo aos dois programas.
- **Rotas** (POST, JSON, `Authorization: Bearer`, sem `Origin` e sem consulta na URL):

| Rota | Envia | Recebe |
|---|---|---|
| `/vigia/buscar` | `{}` | `{pedido: null}` ou `{pedido: {id, programa: "codex" ou "claude", papel: "fala" ou "resumo", sistema, entrada}}` |
| `/vigia/continua` | `{id}` | `{continua}`; `false` = o dono pausou ou a sala desistiu: encerrar o programa |
| `/vigia/entregar` | `{id, texto, modelo?}` | `{ok: true}`, ou 409 se a fala não é mais esperada |
| `/vigia/falha` | `{id, motivo}` | motivos: `cota_esgotada`, `login_vencido`, `programa_ausente`, `acesso_indevido` (segunda trava), `interrompido` (o resto) |

- **Ritmo:** buscar a cada poucos segundos (sem busca em 45 segundos, a sala pausa) e chamar `continua` a cada 10 a 15
  segundos enquanto o programa trabalha. Uma fala tem 5 minutos no total.
- **Uma fala por vez:** chamar `buscar` com uma fala em mãos quer dizer que ela se perdeu, e a sala pausa.
- **Modelo:** o hub não manda nome de modelo; o vigia escolhe pela configuração (`papel: "resumo"` usa o modelo leve).
- **Tamanho:** corpo acima de 128 KB é recusado (413); nesse caso, informar `interrompido`.

**Etapa 1 feita em 22/12/2026: acesso zero comprovado nos dois, com a configuração abaixo.** Prova com um arquivo-isca (palavra
sorteada), só pelas assinaturas. Nenhum código do projeto mudou.

| Teste | Resultado |
|---|---|
| Claude, `--tools ""` | Lista de ferramentas vazia (evento `init`) |
| Claude, `--tools ""`, texto citando `@arquivo` | **Vazou:** o programa anexa o arquivo sozinho, sem ferramenta. Igual com `--disallowedTools Read` e com `stream-json` |
| Claude, com `permissions.deny` de `Read` | Não leu: caminho relativo, completo, com linhas, pasta e pasta acima |
| Claude, `@` trocado por `＠` | Não leu, mesmo sem a regra acima |
| Claude, controle com `Read` liberado | Leu a isca (o teste sabe detectar vazamento) |
| Codex, só `-s read-only` | Tem terminal e muitas ferramentas; tentou ler, barrado pela política |
| Codex, `code_mode_host` e demais desligados | O próprio programa recusa toda ferramenta ("code mode will fail closed"); não leu nem criou arquivo |

**Configuração obrigatória para a Etapa 3** (texto da sala sempre pela entrada padrão, nunca na linha de comando; pasta de
trabalho vazia; ambiente só com as variáveis necessárias, sem chave de API):
- **Claude:** `claude -p --tools "" --disallowedTools Read --settings '{"permissions":{"deny":["Read","Read(**)","Read(//**)"]}}'
  --setting-sources "" --strict-mcp-config --disable-slash-commands --no-session-persistence --output-format json --model ...`
- **Codex:** `codex exec --json --ephemeral --ignore-user-config --ignore-rules --skip-git-repo-check -s read-only
  -c approval_policy="never" -c web_search="disabled" -c model_instructions_file=<instruções da sala> --no-subagents` e
  `--disable` para: `code_mode_host`, `shell_tool`, `unified_exec`, `view_image`, `apps`, `plugins`, `remote_plugin`,
  `browser_use`, `browser_use_external`, `computer_use`, `in_app_browser`, `image_generation`, `goals`, `sleep_tool`, `multi_agent`,
  `hooks`, `tool_suggest`, `shell_snapshot`, `skill_mcp_dependency_install`.
- **Nos dois:** trocar todo `@` por `＠` antes de enviar (também evita que `@//servidor/pasta` abra conexão de rede) e começar
  sempre com texto fixo (texto que começa com `/` vira comando no Claude).
- **Segunda trava:** a resposta só vale se o Codex não emitir nenhum evento de ferramenta e o Claude disser `tools: []`
  (exige `--output-format stream-json --verbose`). Fora disso, descarta e pausa a sala.

**Limites da prova:** vale para o Codex 0.179.0 e o Claude Code 2.1.354. A documentação do Codex não tem um modo "sem
ferramentas" oficial, e atualização pode mudar isso. Por isso a segunda trava é obrigatória, e a Etapa 3 repete o teste da isca
quando a versão de um dos programas mudar. O `~/.codex/AGENTS.md` do usuário está vazio: não foi provado que ele deixa de
ser lido se tiver conteúdo. O `codex.exe` fica na pasta da extensão do VS Code, que muda de nome a cada versão.

**Medidas úteis:** com instruções próprias, a chamada do Codex caiu de cerca de 12 a 20 mil para 3 mil tokens de entrada. O
`stream-json` do Claude informa o uso da cota (janela de 5 horas e semanal): dá para mostrar na sala.

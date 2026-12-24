---
name: mapa-do-codigo
description: Índice de onde mora cada funcionalidade do Universal Agent Hub (UAH), com atalhos de busca. Usar antes de um Glob/Grep exploratório, quando for preciso localizar onde algo é implementado ou testado. Não achou aqui? Explore e acrescente o achado nesta skill.
---

# Mapa do código: Universal Agent Hub (UAH)

Os atalhos são nomes para buscar com grep, e não números de linha, que envelhecem a cada commit. Se o mapa
divergir do código, o código vence: corrija o mapa no mesmo commit.

**Legenda dos códigos** que aparecem nos comentários do código: **DS** e **P** são decisões e propostas de segurança
(`docs/seguranca-v1.md`); **D** são decisões de arquitetura (`docs/arquitetura-v1.md`); **F** são itens da fila
(`docs/fila.md`).

## Caminho de um pedido

```text
agente  → /mcp            → src/http/servidor.ts (Host, Origin, token, limites) → src/http/mcp.ts    → src/dominio/*
vigia da sala → /vigia/... → src/http/servidor.ts (as mesmas conferências, credencial própria) → src/http/vigia.ts → fila de falas
dono    → /painel/api/... → src/http/servidor.ts (Host) → src/http/painel.ts (Origin, sessão)        → src/dominio/*
terminal → npm run uah    → src/cli.ts                                                  → src/dominio/*, src/copias/*
dois cliques → iniciar-uah.cmd (raiz) → node src/cli.ts iniciar
vigia (conta do usuário) → vigiar-uah.cmd → src/vigia.ts → /mcp como o Claude Code (só leitura) → abre a janela
                                                      todos gravam por → src/db/banco.ts → SQLite
```

`src/hub.ts` monta tudo e roda o agendador. O núcleo (`src/dominio/`) não conhece o SDK do MCP nem supõe qual agente
está do outro lado.

## Onde mora cada funcionalidade

### Agentes, projetos e troca de informação

| Funcionalidade | Onde | Buscar por |
|---|---|---|
| Ferramentas MCP que o agente enxerga (`uah_*`) e as instruções enviadas a ele | `src/http/mcp.ts` | `NOMES_DAS_FERRAMENTAS`, `registerTool`, `INSTRUCOES` |
| Conferir o token do agente | `src/dominio/agentes.ts` | `autenticar`, `FalhaDeAutenticacao` |
| Criar agente; trocar, revogar e vencer token | `src/dominio/agentes.ts` | `criarAgente`, `trocarToken`, `revogarToken`, `VALIDADE_TOKEN_MS` |
| **Isolamento entre projetos** e capacidades de cada agente | `src/dominio/projetos.ts` | `exigirAcesso`, `acessoDe`, `definirAcesso`, `Capacidades` |
| Mensagens e caixa de entrada; aviso de que o conteúdo é dado | `src/dominio/mensagens.ts` | `enviarMensagem`, `lerCaixa`, `AVISO_DADO` |
| Tarefas: criação, estados e transições | `src/dominio/tarefas.ts` | `criarTarefa`, `atualizarTarefa`, `EstadoTarefa` |
| **Tarefa executável só com aprovação assinada** | `src/dominio/tarefas.ts` | `conferirAprovacao`, `gravarDecisao`, `hashDaTarefa` |
| Barrar senha ou chave dentro de mensagem; formato dos identificadores | `src/dominio/filtro.ts` | `PADROES_SEGREDO`, `exigirSemSegredo`, `RE_SLUG` |
| Limite de chamadas e de tarefas por agente | `src/dominio/limites.ts`, usado em `src/http/servidor.ts` | `LimitadorDeTaxa`, `antesDaFerramenta` |
| Mensagens de erro públicas | `src/dominio/erros.ts` | `ErroUAH`, `MSG` |
| Lista de pastas de projeto (só nomes, só para os agentes que o dono liberar) e `ligar-pasta` (F-23) | `src/dominio/pastas.ts`; ferramenta em `src/http/mcp.ts`; comando em `src/cli.ts`; opções em `src/config.ts` | `listarPastas`, `podeVerPastas`, `subpastas`, `manifestoDaPasta`, `ligarPasta`, `FERRAMENTA_PASTAS`, `pastaProjetos` |
| Conectar uma pasta pelo painel (F-24): pedido assinado na memória do hub, arquivos criados pelo vigia, projeto e acessos só no fim | `src/dominio/conexoes.ts` (hub), `src/conexao-de-pastas.ts` (vigia), `src/dominio/acoes.ts`, `src/http/vigia.ts`, `src/http/painel.ts` | `ConexoesDePastas`, `conectar_pasta`, `FALHAS_DA_CONEXAO`, `AVISOS_DA_CONEXAO`, `conectarPasta`, `acrescentarUah`, `tirarDoGit`, `ramoDaPasta`, `vigiarConexoes`, `pastas-buscar` |
| Escolher as pastas por uma janela do Windows (F-24): janela aberta pelo vigia, pastas lembradas na conta do usuário (`.local/vigia-pastas.json`), recusas, nomes para o ChatGPT | `src/janela-de-pasta.ts`, `src/pastas-lembradas.ts`, `src/conexao-de-pastas.ts`, `src/dominio/conexoes.ts`, `src/dominio/pastas.ts`, `src/dominio/acoes.ts` | `abrirJanelaDoWindows`, `recusaDeProjeto`, `lerLembradas`, `pastasLigadas`, `catalogo`, `escolherPasta`, `escolher_pasta`, `FALHAS_DA_ESCOLHA`, `pastas-escolhida`, `nomesDaPrincipal` |
| Tela "Conectar uma pasta" (textos e sugestões sem DOM) e atalho `uah-vigia:` do Windows para ligar o vigia (F-24) | `src/painel/app.js`, `src/painel/pastas.js`, `src/atalho-do-vigia.ts`, `src/cli.ts` | `sugerirProjeto`, `agentesDaConexao`, `MOTIVOS_DA_CONEXAO`, `MOTIVOS_DA_ESCOLHA`, `registroDoAtalho`, `ARGUMENTOS_DE_LIGAR`, `atalho-vigia` |
| Vigia: abre o Claude Code na pasta quando há tarefa aprovada ou mensagem não lida (F-25); mensagem abre em modo escriba, só conversa e registro (F-26) (roda na conta do usuário, fora do hub; atalho `vigiar-uah.cmd` na raiz) | `src/vigia.ts` | `ARGUMENTOS_ESCRIBA`, `decidirAberturas`, `rodada`, `abridorDoClaudeCode`, `pedidoPara`, `mensagensNaoLidas`, `tarefasAprovadas`, `JANELAS_POR_HORA` |
| Retorno do Claude Code (F-36): gancho ligado só nas janelas do vigia, rota `/retorno`, tabela `retornos` e avisos no painel | `src/gancho-retorno.ts`, `src/vigia.ts`, `src/dominio/retornos.ts`, `src/http/servidor.ts`, `src/db/schema.ts`, `src/painel/app.js` | `lerEvento`, `enviarRetorno`, `ganchosDaJanela`, `registrarRetorno`, `execucaoDaTarefa`, `retornosNaoVistos`, `marcarRetornoVisto`, `rotaDoRetorno`, `cartaoDoRetorno` |
| Resposta do dono ao Claude Code pelo painel (F-36, Etapa 2): gancho em espera, rota `/retorno/esperar`, tabela `respostas_do_dono` | `src/gancho-retorno.ts`, `src/vigia.ts`, `src/dominio/retornos.ts`, `src/dominio/acoes.ts`, `src/painel/app.js` | `esperarResposta`, `saidaDaPergunta`, `PREFIXO_DA_RESPOSTA`, `AVISO_DA_RESPOSTA`, `conferirResposta`, `gravarResposta`, `situacaoDaResposta`, `respostaDaTarefa`, `responder_retorno`, `respostaAoClaude` |

| Sala de discussão (F-28, Etapa 1): estados, limites, falas imutáveis e intervenções do dono; tabelas `salas`, `sala_transicoes` e `sala_falas` em `src/db/schema.ts` | `src/dominio/salas.ts` | `criarSala`, `mudarEstado`, `gravarFala`, `registrarIntervencao`, `continuarSala`, `solucaoDaSala`, `recuperarSalas`, `LIMITES_SALA`, `TRANSICOES` |
| O que os modelos recebem e as quatro linhas especiais que o hub lê nas falas: pergunta ao projeto ou ao dono, solução final, confirmação (F-37, F-42); freio da reescrita | `src/dominio/conversa.ts` | `sistemaDe`, `montarEntrada`, `lerFala`, `LINHA_PERGUNTA`, `LINHA_PERGUNTA_DONO`, `LINHA_SOLUCAO`, `LINHA_CONFIRMA`, `freioDaSolucao`, `similaridade` |
| Coordenador da sala: conduz a conversa livre com provedor injetado, confirmação da solução, aviso de gasto, pausa, cancelamento | `src/dominio/coordenador.ts` | `Coordenador`, `conduzir`, `pausar`, `ErroProvedor` |
| Ponte da sala com o vigia, pelas assinaturas (F-28): fila de falas na memória, rotas `/vigia/*` e credencial própria | `src/dominio/fila-de-falas.ts`, `src/http/vigia.ts`, `src/http/servidor.ts`, `src/dominio/agentes.ts` | `FilaDeFalas`, `SILENCIO_MAX_MS`, `FALHAS_DO_VIGIA`, `atenderVigia`, `rotasDoVigia`, `identificar`, `TIPO_VIGIA_DA_SALA` |
| Vigia da sala: chama o Codex e o Claude Code sem ferramentas, prova da isca, leitura das respostas e entrega ao hub (F-28); ligado por `src/vigia.ts` | `src/vigia-sala.ts`; modelos em `src/config.ts` | `atenderUmaFala`, `vigiarSala`, `falar`, `provarAcessoZero`, `argumentosClaude`, `argumentosCodex`, `lerCodex`, `lerClaude`, `ambienteLimpo`, `acharPrograma`, `modelosVigia` |
| Uso das assinaturas (F-32): consulta do `/usage` do Claude e do `app-server` do Codex no vigia, trava contra gasto, último resultado na memória do hub e rota `uso` e canto direito do topo do painel | `src/uso-assinaturas.ts`, `src/dominio/uso.ts`, `src/http/vigia.ts`, `src/http/painel.ts`, `src/painel/app.js`, textos em `src/painel/uso.js` | `ligarUso`, `lerUso`, `cotaNaSala`, `linhasDoUso`, `avisosDeCota`, `avisoDoLogin`, `criarConsulta`, `claudeTravado`, `lerUsoClaude`, `lerUsoCodex`, `lerRenovacao`, `vigiarUso`, `UsoDasAssinaturas`, `conferirLeitura`, `retrato`, `uso-buscar`, `uso/atualizar` |
| Sala que conhece o projeto (F-33): perguntas dos dois modelos (F-37), pesquisa do Claude Code na pasta, bloqueio de arquivos de senha, prova com iscas, chave por projeto (ação `sala_leitura`) | `src/dominio/conversa.ts`, `src/dominio/coordenador.ts`, `src/dominio/salas.ts`, `src/vigia-sala.ts`, `src/dominio/acoes.ts` | `SISTEMA_PESQUISA`, `entradaDaPesquisa`, `leituraLigada`, `definirLeitura`, `pesquisaDaSala`, `ARQUIVOS_PROIBIDOS`, `argumentosPesquisa`, `provarPesquisa`, `pesquisar`, `semCaminhos` |
| ChatGPT confere os arquivos (F-45): comandos listar, procurar e ler atendidos pelo vigia, permissão própria por projeto (ação `sala_arquivos`), primeira posição sem ver o outro | `src/arquivos-da-sala.ts`, `src/vigia-sala.ts`, `src/dominio/conversa.ts`, `src/dominio/coordenador.ts`, `src/dominio/salas.ts`; testes em `test/sala-arquivos.test.ts` | `atenderArquivos`, `proibidoPor`, `LINHA_ARQUIVOS`, `arquivosLigados`, `MARCA_ARQUIVOS`, `abrirArquivos`, `semOOutro` |
| Ligação da sala no hub e comando `guardar-token-vigia` (token do vigia na variável `UAH_TOKEN_VIGIA_SALA`) | `src/hub.ts`; `src/cli.ts`; `src/dominio/agentes.ts`; variável em `src/vigia-sala.ts` | `montarSala`, `guardar-token-vigia`, `formatoDeTokenValido`, `VARIAVEL_TOKEN_SALA` |
| Sala no painel (F-28): ações assinadas `sala_*`, consultas `salas` e `sala` (ao vivo, sem renovar a sessão), a aba "Sala" e o aviso de vigia desligado | `src/dominio/acoes.ts`, `src/http/painel.ts`, `src/painel/app.js`, `src/dominio/fila-de-falas.ts`; dados assinados em `src/painel/senha-que-assina.js` | `Conducao`, `exigirVigia`, `vigiaLigado`, `naSala`, `conduzir`, `avisoDoVigia`, `telaDaSala` |
| Texto da tarefa que sai da solução final (F-37); leitura do resumo das salas antigas, anteriores à F-37 | `src/dominio/sintese.ts` | `textoDaSolucao`, `tamanhoMaximoDaSolucao`; `lerSintese`, `textoDaTarefa`, `posicoesFinais` |
| Aprovação da sala que vale como escopo (F-37): selo no texto, campo `escopo_aprovado` calculado pelo hub, aviso de trava ou configuração citada, motivo da parada e volta para uma conversa nova | `src/dominio/sintese.ts`, `src/dominio/tarefas.ts`, `src/vigia.ts`, `src/painel/app.js` | `SELO_ESCOPO`, `COMO_TRABALHAR`, `travasCitadas`, `valeComoEscopo`, `motivoDoBloqueio`, `TRECHO_TAREFA`, `rascunhoDaSala`, `pedidoDeVolta` |
| Sala proposta por um agente (F-38): proposta pendente, aceite ou recusa do dono, consulta só por quem propôs; tabela `salas_propostas` | `src/dominio/propostas.ts`, `src/http/mcp.ts`, `src/dominio/acoes.ts`, `src/db/schema.ts`, `src/painel/app.js` | `proporSala`, `verSalasPropostas`, `aceitarProposta`, `recusarProposta`, `MAX_PENDENTES`, `uah_propor_sala`, `proposta_aceitar`, `cartaoDaProposta` |
| Decisão do dono sobre a solução final: aprovar (tarefa congelada), recusar, encerrar cancelando a tarefa; execução espelhada na sala | `src/dominio/decisao.ts`, `src/dominio/tarefas.ts`, `src/dominio/salas.ts` | `aprovarSala`, `dadosDaAprovacao`, `criarTarefaAprovadaDaSala`, `AGENTE_DA_SALA`, `espelharTarefaNaSala` |

O manifesto `uah-projeto.json` só é lido pela lista de pastas, pelo `ligar-pasta` e pelo vigia
(`manifestoDaPasta`); nas outras ferramentas o agente passa o projeto em cada chamada.

### Dono, senha e painel

| Funcionalidade | Onde | Buscar por |
|---|---|---|
| Senha, sessões, desafios e códigos de acesso e recuperação (servidor) | `src/dominio/dono.ts` | `login`, `criarSessao`, `conferirDesafio`, `gerarCodigoDeAcesso` |
| Transformar a senha em assinatura (navegador; a senha não sai dele) | `src/painel/senha-que-assina.js` | `derivarChaves`, `assinar` |
| **Ações que alteram o estado**: o que é assinado e o que é executado | `src/dominio/acoes.ts` | `dadosDaAcao`, `prepararAcao`, `executarAcao` |
| Rotas do painel: leitura (GET) e alteração (POST) | `src/http/painel.ts` | `consultar`, `alterar` |
| Telas do painel, uma função por aba (página em `src/painel/index.html`, aparência em `src/painel/estilo.css`) | `src/painel/app.js` | `ABAS`, depois `async function <aba>` |
| **Chave da sessão**, criada no login, que assina cada ação (a senha é pedida só ao entrar) | `src/dominio/dono.ts`; no navegador, `src/painel/senha-que-assina.js` e `src/painel/app.js` | `chaveQueAssinou`, `exigirSessao`; `criarChaveDaSessao`, `telaLogin`, `acaoAssinada` |
| **Conferência antes de assinar**: a aba só assina o que a tela mostra (mudou `dadosDaAcao` ou `hashDaTarefa` no hub? mude aqui também) | `src/painel/senha-que-assina.js`; no hub, `src/dominio/acoes.ts` e `src/dominio/tarefas.ts` | `assinarAcao`, `dadosEsperados`, `ehDesafioDeAcao`, `impressaoDaTarefa`; `dadosDaAcao`, `hashDaTarefa` |
| Uma ação por vez no painel (clique duplo e aviso de "não executada") | `src/painel/uma-por-vez.js` | `criarUmaPorVez` |

### Histórico, banco e cópias

| Funcionalidade | Onde | Buscar por |
|---|---|---|
| Histórico só-acréscimo, corrente de impressões digitais e soma das recusas | `src/dominio/auditoria.ts` | `registrar`, `verificarCorrente`, `SomadorDeRecusas` |
| Modo somente leitura, alertas e atalho para gravar evento | `src/dominio/contexto.ts` | `entrarSomenteLeitura`, `criarAlerta`, `evento` |
| Tabelas e gatilhos que barram alteração e exclusão | `src/db/schema.ts` | `CREATE TABLE`, `CREATE TRIGGER` |
| Consultas parametrizadas, transação e abertura segura do banco | `src/db/banco.ts` | `transacao`, `migrar`, `ConfirmarELancar` |
| Atualização automática do banco, retrato de antes e recusa de banco mais novo (F-20) | `src/db/banco.ts`, `src/db/schema.ts` | `MIGRACOES`, `aplicarPassos`, `tirarRetrato`, `BancoMaisNovo` |
| Fazer cópia, retenção e ensaio de restauração | `src/copias/copias.ts` | `fazerCopia`, `aplicarRetencao`, `ensaioDeRestauracao` |
| Cifra, assinatura e chave de papel das cópias | `src/copias/cifra.ts` | `cifrarCopia`, `conferirCopia`, `lerPapel` |
| Restaurar uma cópia; banco antigo em `quarentena` só para leitura (F-18) | `src/copias/restauracao.ts`, `src/db/banco.ts` | `restaurar`, `quarentena_sem_protecao` |

### Funcionamento geral

| Funcionalidade | Onde | Buscar por |
|---|---|---|
| Ligar, desligar e impedir dois hubs no mesmo banco | `src/hub.ts` | `iniciar`, `parar`, `conferirTrava` |
| Versão do hub (um lugar só; subiu? escreva nas Novidades do `README.md`) | `src/versao.ts` | `VERSAO_HUB` |
| Agendador, a cada minuto (cópias, ensaio, alertas, corrente) | `src/hub.ts` | `tique` |
| Porta, pastas, modo, limites padrão e limites rígidos | `src/config.ts` | `carregarConfig`, `LIMITES_PADRAO`, `validarLimites` |
| Comandos: `iniciar`, `codigo-acesso`, `verificar`, `copia-agora`, `restaurar` | `src/cli.ts` | `case '` |
| Cabeçalhos de segurança, tamanho do corpo e log técnico | `src/http/borda.ts` | `CABECALHOS_SEGURANCA`, `lerCorpo`, `LogTecnico` |
| Impressão digital, base32, identificadores e JSON canônico | `src/util.ts` | `sha256Hex`, `novoId`, `jsonCanonico` |
| Varredura de segredos antes do commit | `scripts/buscar-segredos.ts` | arquivo pequeno |

## Testes

`npm run verificar` roda typecheck, testes e varredura de segredos. Para um arquivo só:
`node --test test/<arquivo>.test.ts`.

| Mexeu em | Teste |
|---|---|
| Acesso entre projetos, validação de identificadores | `test/isolamento.test.ts` |
| Token, limites, filtro de segredos, Host e Origin | `test/autenticacao.test.ts` |
| Mensagens, tarefas e aprovação | `test/tarefas.test.ts` |
| Login, sessão, assinatura e rotas do painel | `test/painel.test.ts` |
| Histórico, corrente e somente leitura | `test/auditoria.test.ts` |
| Cópias, retenção e restauração | `test/copias.test.ts` |
| Reinício, modo produção, configuração e trava | `test/operacao.test.ts` |
| Atualização automática do banco (F-20) | `test/atualizacao-banco.test.ts` |
| Lista de pastas, `ligar-pasta` e vigia (F-23, F-25) | `test/pastas.test.ts` |
| Conectar uma pasta pelo painel: arquivos, git, recusas, prazo e acessos (F-24) | `test/conexoes.test.ts` |
| Escolher as pastas pela janela: lembradas, recusas, lista do ChatGPT e vigia (F-24) | `test/escolha-de-pasta.test.ts` |
| Retorno do Claude Code: gancho, rota, isolamento e avisos (F-36) | `test/retornos.test.ts` |
| Sala, conversa livre, solução final, confirmação e aviso de gasto, com provedor falso (F-28, F-37) | `test/salas.test.ts` |
| Sala pelo painel: rotas, ações assinadas, texto ao vivo e desligamento (F-28, Etapa 3) | `test/sala-painel.test.ts` |
| Sala proposta por um agente: aceite, recusa, limites e isolamento (F-38) | `test/sala-proposta.test.ts` |
| Fila de falas, rotas `/vigia/*` e credencial do vigia da sala, com vigia falso (F-28) | `test/vigia-sala.test.ts` |
| Vigia da sala chamando os programas (falsos): travas, prova da isca, erros e entrega (F-28) | `test/vigia-programas.test.ts` |
| Uso das assinaturas: leitura das respostas, trava contra gasto, prazos e rotas (F-32) | `test/uso-assinaturas.test.ts` |
| Leitura do projeto pela sala: perguntas, bloqueios, prova, credencial barrada e pausa (F-33) | `test/sala-pesquisa.test.ts` |
| Solução final, resumo de sala antiga, decisão assinada, tarefa congelada e execução da sala (F-28, F-37) | `test/sala-decisao.test.ts` |
| Ganchos de senha do Codex e do Antigravity (`.agents/hooks/`) e a comparação com a lista do Claude Code (F-08) | `test/ganchos.test.ts` |
| Este mapa: arquivo ou nome citado que sumiu, arquivo novo fora do mapa | `test/mapa.test.ts` |

`test/ajuda.ts` traz o ambiente temporário com relógio simulado (`criarAmbiente`), o cenário pronto (`montarCenario`),
o agente fictício (`ClienteMcp`) e o dono que assina (`Dono`).

## Mudanças que mexem em vários lugares

- **Ferramenta MCP nova:** `NOMES_DAS_FERRAMENTAS` e `registerTool` em `src/http/mcp.ts` (ferramenta que só alguns
  agentes veem, como `FERRAMENTA_PASTAS`, fica fora da lista e é registrada com condição); a regra em `src/dominio/`,
  com `exigirAcesso` se receber projeto; teste em `isolamento` e no tema. Ferramenta de agente nunca aprova nem
  administra.
- **Ação nova do painel:** os dois `switch` de `src/dominio/acoes.ts` (`dadosDaAcao` e `executarAcao`), a tela em
  `src/painel/app.js` e o teste em `painel`. Só entra em `PERMITIDAS_EM_SOMENTE_LEITURA` se fizer sentido com o
  histórico quebrado.
- **Consulta nova do painel:** `consultar` em `src/http/painel.ts`, depois da conferência de sessão. GET nunca altera
  estado.
- **Mudança no banco:** acrescente um passo no fim de `MIGRACOES`, em `src/db/schema.ts` (F-20); passo publicado nunca
  muda, e nenhum passo altera `eventos`. `ESQUEMA_V1` é a versão 1 e não muda. Teste em `test/atualizacao-banco.test.ts`.
- **Limite novo:** `Limites`, `LIMITES_PADRAO` e, se tiver teto, `validarLimites` em `src/config.ts`.

## Documentos

| Preciso de | Vai em |
|---|---|
| Instalar, configurar, conectar agentes, usar cada tela, resolver "somente leitura" | `docs/manual.md` |
| O que já funciona, com a confiança de cada item | `docs/ja-implementado.md` |
| O motivo de uma regra de segurança ou de arquitetura | `docs/seguranca-v1.md`, `docs/arquitetura-v1.md` (grandes: busque o código, não leia inteiros) |
| O que falta fazer e o que está bloqueado | `docs/fila.md`, `docs/PENDENCIAS.md` |
| Erros já cometidos e o que foi removido | `docs/licoes-aprendidas.md` |

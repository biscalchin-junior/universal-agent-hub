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
dono    → /painel/api/... → src/http/servidor.ts (Host) → src/http/painel.ts (Origin, sessão)        → src/dominio/*
terminal → npm run uah    → src/cli.ts                                                  → src/dominio/*, src/copias/*
dois cliques → iniciar-uah.cmd (raiz) → node src/cli.ts iniciar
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

O manifesto `uah-projeto.json` só é citado na descrição das ferramentas: o hub não lê esse arquivo.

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
| Fazer cópia, retenção e ensaio de restauração | `src/copias/copias.ts` | `fazerCopia`, `aplicarRetencao`, `ensaioDeRestauracao` |
| Cifra, assinatura e chave de papel das cópias | `src/copias/cifra.ts` | `cifrarCopia`, `conferirCopia`, `lerPapel` |
| Restaurar uma cópia | `src/copias/restauracao.ts` | `restaurar` |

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
| Este mapa: arquivo ou nome citado que sumiu, arquivo novo fora do mapa | `test/mapa.test.ts` |

`test/ajuda.ts` traz o ambiente temporário com relógio simulado (`criarAmbiente`), o cenário pronto (`montarCenario`),
o agente fictício (`ClienteMcp`) e o dono que assina (`Dono`).

## Mudanças que mexem em vários lugares

- **Ferramenta MCP nova:** `NOMES_DAS_FERRAMENTAS` e `registerTool` em `src/http/mcp.ts`; a regra em `src/dominio/`,
  com `exigirAcesso` se receber projeto; teste em `isolamento` e no tema. Ferramenta de agente nunca aprova nem
  administra.
- **Ação nova do painel:** os dois `switch` de `src/dominio/acoes.ts` (`dadosDaAcao` e `executarAcao`), a tela em
  `src/painel/app.js` e o teste em `painel`. Só entra em `PERMITIDAS_EM_SOMENTE_LEITURA` se fizer sentido com o
  histórico quebrado.
- **Consulta nova do painel:** `consultar` em `src/http/painel.ts`, depois da conferência de sessão. GET nunca altera
  estado.
- **Mudança no banco:** `src/db/schema.ts` só acrescenta. Hoje `migrar` aplica apenas `ESQUEMA_V1` com
  `IF NOT EXISTS`: coluna nova em tabela existente exige criar o passo de migração.
- **Limite novo:** `Limites`, `LIMITES_PADRAO` e, se tiver teto, `validarLimites` em `src/config.ts`.

## Documentos

| Preciso de | Vai em |
|---|---|
| Instalar, configurar, conectar agentes, resolver "somente leitura" | `docs/operacao.md` |
| O que já funciona, com a confiança de cada item | `docs/ja-implementado.md` |
| O motivo de uma regra de segurança ou de arquitetura | `docs/seguranca-v1.md`, `docs/arquitetura-v1.md` (grandes: busque o código, não leia inteiros) |
| O que falta fazer e o que está bloqueado | `docs/fila.md`, `docs/PENDENCIAS.md` |
| Erros já cometidos e o que foi removido | `docs/licoes-aprendidas.md` |

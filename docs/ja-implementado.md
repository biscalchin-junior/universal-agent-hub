# Já implementado: Universal Agent Hub (UAH)

O que **já existe e funciona hoje**, por área. Leia a seção do assunto antes de começar e atualize a linha no
fim de toda sessão que mude comportamento.

**Situação:** ✅ testado · 🟡 funciona, sem teste automatizado · 🔌 nunca validado com o serviço real · ⛔ esqueleto/incompleto

## Hub MCP

v1 implementada em 18/12/2026 (como usar: `docs/operacao.md`). Testes: `npm run verificar` (69 testes, só com
dados fictícios). **Ainda não pronta para dados reais:** ver `docs/PENDENCIAS.md`.

| Funcionalidade | Situação | Onde (arquivo/rota/tela) | Observação |
|---|---|---|---|
| Servidor MCP em `127.0.0.1` (HTTP com streaming, sem sessão), com 11 ferramentas | ✅ | `src/http/servidor.ts`, `src/http/mcp.ts`, rota `/mcp` | Funciona nas duas eras do protocolo: a legada (a do ChatGPT) e a 2026-07-28 (a do Claude Code). Host exato; Origin, token na URL e lote grande são recusados |
| Autenticação individual por token (90 dias, troca sem queda, revogação com motivo) | ✅ | `src/dominio/agentes.ts` | Só o hash é guardado. Testes: `test/autenticacao.test.ts` |
| Isolamento entre projetos e capacidades por agente | ✅ | `src/dominio/projetos.ts` | Mesma resposta para "não existe" e "sem acesso". Testes: `test/isolamento.test.ts` |
| Mensagens por caixa de entrada (envelope de dado, lida/não lida, resposta) | ✅ | `src/dominio/mensagens.ts` | Filtro de vazamento de credenciais; tamanho máximo de 64 KB |
| Limites de uso no arquivo de configuração, com a mudança gravada no histórico ao ligar | ✅ | `src/config.ts`, `src/hub.ts` (`registrarLimites`) | Valores em `docs/operacao.md` seção 2. Não mudam pelo painel. Só aceita número inteiro e nome conhecido. Testes: `test/operacao.test.ts` |
| Tarefas com aprovação humana assinada e texto congelado | ✅ | `src/dominio/tarefas.ts`, painel → Aprovações | A assinatura é reconferida a cada entrega. Testes: `test/tarefas.test.ts`. Ciclo real conferido em 20/12/2026 (dados de teste): ChatGPT Desktop pediu, o dono aprovou no navegador, Claude Code aceitou, iniciou e concluiu, e o ChatGPT leu o resultado; numa tarefa recusada, o ChatGPT viu o motivo e `executavel: false` |
| Painel do dono (senha só no login, chave temporária que assina cada ação, uma aba por vez) | ✅ API / 🟡 navegador | `src/http/painel.ts`, `src/painel/`, `http://127.0.0.1:3070/painel/` | A API foi testada (`test/painel.test.ts`). A aba só assina o texto que corresponde ao que a tela mostra, e um clique durante outra ação avisa que não foi executado (testado no Node e conferido pelo dono no navegador em 21/12/2026, inclusive a troca de senha). **Senha só no login (F-17), conferida pelo dono no navegador em 21/12/2026:** entrar uma vez, criar projeto e aprovar tarefa sem senha, F5 pede a senha, segunda aba encerra a primeira. Na versão anterior, no navegador real (20/12/2026, dados de teste), conferido à mão: definição da senha, códigos de recuperação, login, ações assinadas (criar projeto, cadastrar agente, definir acesso), aprovar e recusar tarefa, Histórico com corrente íntegra. Cópias e restauração ainda não foram usadas no navegador |
| Histórico só-acréscimo com corrente de hashes, somente leitura e reancoragem | ✅ | `src/dominio/auditoria.ts`, painel → Histórico | Testes: `test/auditoria.test.ts` |
| Cópias cifradas e assinadas, retenção, ensaio, restauração com quarentena | ✅ | `src/copias/`, `npm run uah -- restaurar` | Testes: `test/copias.test.ts`. O destino fora do notebook continua pendente (F-10, na fila) |
| Versão do hub no painel (inclusive na tela de entrar) e no terminal, com "Novidades" no `README.md` (F-16) | ✅ | `src/versao.ts`, rota `estado`, topo do painel | Testes: `test/operacao.test.ts` (número igual ao `package.json` e com entrada nas Novidades). Conferida pelo dono no navegador em 21/12/2026 |
| Atalho de dois cliques para ligar o hub e abrir o painel (F-22) | ✅ / 🟡 navegador | `iniciar-uah.cmd` (raiz) | Roda o mesmo `node src/cli.ts iniciar` e repassa argumentos. Conferido o aviso de Node ausente; o clique duplo de ponta a ponta é conferência do usuário |
| Reinício sem perda, trava, modo produção só na conta `uah-servico` | ✅ | `src/hub.ts`, `src/config.ts`, `src/db/banco.ts` | Testes: `test/operacao.test.ts`, inclusive com o processo derrubado à força |
| Claude Code real conectado | ✅ | `.mcp.json` com `${UAH_TOKEN_CLAUDE}` | Validado em 18/12/2026 com um hub fictício: leu a caixa, respondeu e foi recusado no outro projeto. Em 20/12/2026, pela pasta `.local/teste-claude` (agente `claude-code`), executou uma tarefa aprovada de ponta a ponta |
| ChatGPT Desktop real conectado | ✅ | "Conectar a um MCP personalizado", modo **Work** | Conferido em 20/12/2026 no hub da v1 (dados de teste): token próprio pela variável `UAH_TOKEN_CHATGPT`, as 11 ferramentas visíveis, `uah_quem_sou_eu` → `chatgpt-desktop`, só o projeto permitido e mensagem gravada (vista no painel). **Só funciona no modo Work**; no Chat, as ferramentas não chegam à conversa (`docs/operacao.md` seção 6). Troca com o Claude Code provada no S1 em 17/12/2026 (`docs/plano-s1.md` 12.8) |

## Orientações e proteção do repositório

| Funcionalidade | Situação | Onde (arquivo/rota/tela) | Observação |
|---|---|---|---|
| Licença do código | ✅ | `LICENSE`, `README.md` | Apache License 2.0; permite uso, modificação e distribuição sob suas condições, incluindo avisos e cópia da licença |
| Manual de uso para quem baixa do GitHub | 🟡 | `README.md` | Escrito em 20/12/2026 a partir do que foi conferido no mesmo dia; ainda não seguido por outra pessoa do zero |
| Mapa do código, conferido por teste | ✅ | `.claude/skills/mapa-do-codigo/SKILL.md` | O teste acusa arquivo ou nome citado que sumiu e arquivo novo fora do mapa. Teste: `test/mapa.test.ts` |
| Bloqueio de leitura de arquivos de senha no Claude Code | 🟡 | `.claude/settings.json` | Vale na hora; não testado nesta pasta. |
| Bloqueio de arquivos de senha no Codex | 🔌 | `.codex/hooks.json`, `.agents/hooks/bloquear-segredos.*` | Só vale depois que o usuário confia no gancho no Codex. |
| Bloqueio de arquivos de senha no Antigravity | 🔌 | `.agents/hooks.json`, `.agents/hooks/bloquear-segredos.ps1` | Usa o caminho completo da pasta; conferir uma vez pedindo para mostrar o `.env`. |

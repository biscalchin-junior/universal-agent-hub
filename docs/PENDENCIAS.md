# Pendências: Universal Agent Hub (UAH)

Nota de pausa, bloqueios, ideias ainda vagas e o que foi feito recentemente. **O que será feito, e em que ordem,
fica em `docs/fila.md`**, nunca aqui. Item fechado ganha uma linha em "Feitas recentemente" e é fechado em
**todos** os lugares onde aparecia. Datas: a mais próxima de hoje primeiro.

## Em andamento / próximo passo

_(Nota de andamento do último bloco que não terminou; item concluído leva a nota no commit. Formato fixo:)_

- **Onde parou (21/12/2026):** **F-04 (modelo de segurança do hub) aprovada** e **F-17 (senha só no login e limites
  novos) implementada**; `npm run verificar` verde. A F-17 foi conferida pelo usuário no navegador real.
  Depois disso, a revisão do código (`/code-review`) achou quatro pontos, corrigidos no mesmo dia e com testes
  (`docs/historico-de-mudancas.md`), e conferidos pelo usuário no navegador (inclusive a troca de senha). **F-17 feita.**
  No mesmo dia, **F-16 feita** (versão 0.2.0 no painel, Novidades e passo a passo de atualização no `README.md`).
  F-04, F-16 e F-17 commitadas e enviadas ao GitHub (último commit da F-16: `33d8111`). Próximo da fila: F-21 (aceite automático de tarefas, furou a
  fila por decisão do usuário), depois F-10.
- **Antes (18/12/2026):** v1 do hub implementada a pedido expresso do usuário ("Missão: entregar o Universal Agent Hub
  funcional"): `src/`, `test/`, `scripts/`, `docs/operacao.md`. Claude Code real validado contra um hub fictício.
- **Atualização (20/12/2026):** ChatGPT Desktop conferido no hub da v1 (11 ferramentas, mensagem gravada e vista
  no painel; **só no modo Work**). Ciclo real de tarefa conferido: ChatGPT pediu, o dono aprovou no navegador, Claude
  Code (pasta `.local/teste-claude`) executou e o ChatGPT leu o resultado; a recusa com motivo também. Histórico com
  corrente íntegra. Base de teste em `.local/dados-dev` (projeto `teste-chatgpt`, agentes `chatgpt-desktop` e
  `claude-code`; tokens nas variáveis `UAH_TOKEN_CHATGPT` e `UAH_TOKEN_CLAUDE`). Os três achados (F-12 a F-14)
  foram corrigidos no mesmo dia (commit `7ddc2b9`). O cadastro `uah-s1-teste` foi apagado do ChatGPT Desktop pelo usuário.
- **Fila arrumada (20/12/2026):** F-07 e F-15 feitos; F-11 pausado (para a F-04 andar). Aprovação formal da F-04
  retomada ponto a ponto a pedido do usuário; decisões gravadas em `docs/seguranca-v1.md`.
- **O que falta:** (1) `/escopo` da F-21 (aceite automático de tarefas), que furou a fila por decisão do usuário;
  depois, `/escopo` da F-10 (destino das cópias), decisão do usuário; (2) usuário confere o aviso
  amarelo da F-12 (trocar o agente não apaga as caixinhas sem aviso); (3) convidar o colega no GitHub quando o usuário
  souber o login dele (F-15, manual e repositório); (4) resolver os "Bloqueios para dados reais" abaixo.
- **Não mexer:** não escolher o destino da cópia por conta própria; não criar a conta `uah-servico` nem serviço
  do Windows sem autorização específica; não registrar a porta em `~/.claude/portas.md` sem o usuário autorizar
  (fica fora do repositório).
- **Como verificar:** `npm run verificar`; depois `npm start` e `http://127.0.0.1:3070/painel/`.
- **Modelo recomendado:** mais capaz para a instalação em produção (DS1, R3/R4); intermediário para ajustes de tela.

## Bloqueios para dados reais (classe 2: não impedem o uso com dados de teste)

| # | O que falta | Decisão/origem | Quem |
|---|---|---|---|
| 1 | Criar a conta `uah-servico`, a pasta de dados protegida e o início automático (Agendador de Tarefas), deixar o UAC em "Sempre notificar" e fazer o teste manual de "acesso negado" da conta pessoal | DS1, DS2 | Usuário (exige autorização específica) |
| 2 | Escolher o destino das cópias fora do notebook e apontar `pastaEntregaCopias` para ele | DS7, F-10 (destino das cópias, na fila) | Usuário |
| 3 | Gerar a chave de papel no painel, guardar as duas vias e fazer um ensaio de restauração com ela | P-1, P-2 | Usuário |
| 4 | Conferir no navegador real do painel a "senha que assina" (Ed25519 no WebCrypto). Os testes provam isso no Node, não no navegador. **Feito em 20/12/2026 para o uso diário:** senha, login, ações assinadas (criar projeto, cadastrar agente, definir acesso), aprovar e recusar tarefa funcionaram no navegador. Ainda não usados lá: chave de papel e restauração (ver item 3). **Refeito com a F-17 em 21/12/2026:** login, criar projeto, aprovar e recusar tarefa com a chave da sessão, e troca de senha | T4, DS3 | Usuário |
| 5 | Usar um perfil do navegador só para o painel, sem extensões | DS3 (risco aceito) | Usuário |
| 6 | ~~Conferir o ChatGPT Desktop no hub da v1~~ **Feito em 20/12/2026:** 11 ferramentas visíveis, `chatgpt-desktop` reconhecido, mensagem gravada e vista no painel; só funciona no modo Work (`docs/operacao.md` seção 6). Texto original: Conferir o ChatGPT Desktop no hub da v1: ver as 11 ferramentas e mandar uma mensagem (cerca de 5 minutos). A conexão, o token próprio, a gravação e a troca de mensagens com o Claude Code **já foram provados em 17/12/2026** no servidor de teste S1 (E4 e E10: 8 mensagens nos dois sentidos; `docs/arquitetura-v1.md` 1.4.5 e `docs/plano-s1.md` 12.8). Falta só conferir as ferramentas novas da v1, porque o S1 era outro servidor | D1 | Usuário |

## Bloqueios e dúvidas

| # | O que trava | Item da fila | Quem destrava | Origem (data) |
|---|---|---|---|---|
| 2 | ~~E5 (OAuth no S1): exige HTTPS, e HTTPS local exige certificado no Windows~~ **Resolvido em 17/12/2026:** E5 não executado; o OAuth vira decisão da F-04 (`docs/plano-s1.md` 12.9) | F-03 / F-04 | Usuário | 2026-12-17 |
| 1 | ~~Teste real do ChatGPT Go com servidor MCP personalizado (T1 a T5)~~ **Resolvido em 16/12/2026** (`docs/arquitetura-v1.md` 1.4) | F-03 | Usuário | 2026-12-16 |

## Ideias guardadas

Ideia ainda vaga, sem decisão de fazer. Nada aqui é implantado sem o usuário pedir; quando ele decidir, vira
linha no fim de `docs/fila.md`. Anote a data e a frase dele.

- ~~**2026-12-17: conversa de teste ChatGPT ↔ Claude Code pelo S1 (possível E10).**~~ **Decidida e feita em
  17/12/2026** como E10 do S1 ("Quero priorizar agora a ideia de comunicação direta entre ChatGPT e Claude Code"):
  ver `docs/plano-s1.md` 12.8. Texto original: Frase do usuário: "podemos colocar
  vc para conversar com o chatgpt deste projeto [...] dai vcs trocam ideias" e "de testes". Ideia: cada lado grava e
  lê recados no S1 com o próprio token, como prova prática da troca entre agentes antes do hub. Fora do E4; exige
  escopo e autorização próprios, com limites contra recado com cara de ordem (mensagem de agente é dado, nunca
  instrução).

## Feitas recentemente

| Data | Item | Commit |
|---|---|---|
| 2026-12-21 | F-16 (versão 0.2.0 no painel e Novidades no `README.md`); a atualização do banco virou a F-20 | `git log --grep "F-16"` |
| 2026-12-21 | F-17 (senha só no login e limites novos), com as quatro correções da revisão | `git log --grep "F-17"` |
| 2026-12-21 | F-04 (modelo de segurança do hub): aprovada pelo usuário, em `docs/seguranca-v1.md` | `git log --grep "F-04"` |
| 2026-12-20 | F-15 (manual de uso no `README.md` e repositório público no GitHub) | `bfff3b6` |
| 2026-12-20 | F-07 (comandos de qualidade e testes): resolvido dentro da F-11 (`npm run verificar`) | `329b3bc` |
| 2026-12-20 | F-12, F-13, F-14 (aviso no painel, dica de próxima ação, "conferida" só onde vale) | `7ddc2b9` |
| 2026-12-17 | F-03 (Arquitetura e escolha de tecnologia): arquitetura da v1 aprovada (D1 a D6), em `docs/arquitetura-v1.md`; testes do S1 em `docs/plano-s1.md` | `bc22fae` (`git log --grep "F-03"`) |
| 2026-12-16 | F-02 (Escopo da primeira versão do UAH): escopo aprovado por escrito, em `docs/escopo-v1.md` | `git log --grep "F-02"` |
| 2026-12-16 | F-01 (Triagem do perfil do framework): perfil Completo adotado | `git log --grep "F-01"` |

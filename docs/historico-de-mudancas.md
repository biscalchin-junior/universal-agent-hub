# Histórico de mudanças: Universal Agent Hub (UAH)

Cada alteração pedida, **antes → depois**. Entrada nova vai **no topo**, nunca no fim.

> **Legenda dos códigos**
> - `F-01` a `F-50`: itens de `docs/fila.md` (título na coluna "Item" de lá).
> - `D1` a `D6`: decisões da arquitetura (F-03), `docs/arquitetura-v1.md` 9.1; `D5` é o login do dono no painel.
> - `DS1` a `DS7`: decisões de segurança (F-04), `docs/seguranca-v1.md` (DS1 isolamento dos processos locais, DS3
>   aprovação só humana, DS5 proteção das credenciais, DS6 auditoria resistente a adulteração, DS7 recuperação e
>   continuidade).
> - `I-n`, `L-n`, `P-n`: inconsistência, lacuna e ponto para aprovação da seção "Consolidação da F-04" de
>   `docs/seguranca-v1.md`.

> Entradas antigas citam documentos que saíram de `docs/` em 24/12/2026. A lista e como recuperá-los estão em
> `docs/licoes-aprendidas.md`, "Documentos retirados".

Modelo:

```markdown
## AAAA-MM-DD: título curto
- **Pedido:** o que o usuário pediu, com as palavras dele.
- **Antes:** como era.
- **Depois:** como ficou.
- **Onde:** arquivos, rotas e telas.
- **Atenção:** o que pode surpreender quem mexer depois.
```

---

## 24/12/2026: documentação enxuta e avisos que não insistem (F-49, Etapa 3, e F-50), versão 0.16.1

- **Pedido:** "aceito tudo resolve ai agora manda ver", sobre os itens de `docs/divergencias.md` (relatório apagado depois, a
  pedido do usuário, sem ter ido para o git).
- **Antes:** 16 documentos entregues ou superados repetiam o manual; vários textos citavam o que já tinha mudado; os lembretes de
  cópia desligada e de token vencendo voltavam cerca de um minuto depois de "Marcar como visto".
- **Depois:** os 16 saíram, e o que só existia neles está em `docs/licoes-aprendidas.md`. Os textos desatualizados foram corrigidos.
  Os lembretes voltam só 24 horas depois; alerta de falha continua voltando a cada ocorrência.
- **Segurança:** redefinir a senha sem a permissão do Windows virou o bloqueio para dados reais nº 5; o vigia usar o token do
  Claude Code virou exceção escrita; a cópia cifrada antes de cada versão entrou na F-10 (Destino das cópias).
- **Onde:** `src/dominio/contexto.ts`, `src/painel/app.js`, `test/copias.test.ts`, `docs/`, `AGENTS.md`, `README.md`; faixa de portas
  3070 a 3079 registrada em `~/.claude/portas.md` (fora do projeto).

## 23/12/2026: manual único (F-49, Etapas 1 e 2)

- **Pedido:** enxugar `docs/`, comparar a documentação com o código e escrever um manual da instalação ao uso de tudo.
- **Antes:** o uso estava dividido entre o `README.md` e `docs/operacao.md`, que se repetiam e tinham trechos desatualizados.
- **Depois:** `docs/manual.md` é o único manual. O `README.md` ficou com a apresentação, os primeiros passos, as Novidades e o que
  vem por aí. `docs/divergencias.md` lista o que não bate com o código e o que apagar. **Nada foi apagado ainda.**
- **Onde:** `docs/manual.md`, `docs/divergencias.md`, `README.md`, `AGENTS.md`, mapa do código; textos de `iniciar-uah.cmd`,
  `vigiar-uah.cmd` e `src/db/banco.ts` que citavam seções do `README.md`.

## 23/12/2026: aviso "fora da pasta dos projetos" sem pasta escolhida

- **Pedido:** entender e corrigir a situação "conectada · fora da pasta dos projetos".
- **Antes:** sem a pasta dos projetos escolhida, toda pasta da lista aparecia como "fora da pasta dos projetos".
- **Depois:** o trecho só aparece quando há uma pasta dos projetos definida.
- **Onde:** `src/painel/app.js`.

## 23/12/2026: pendências aprovadas e defeito (versão 0.16.0)

- **Pedido:** "termine tudo as pendências de uma vez" (feito só o que já tinha escopo aprovado ou era defeito claro).
- **F-24 (Cadastro de pasta), Etapa 2:** a tela ganhou "Escolher a pasta dos meus projetos", "Conectar uma pasta específica" e
  "Localizar", com os avisos. Antes, só o arquivo de configuração definia a pasta.
- **F-18 (banco antigo só para leitura):** antes, o banco na `quarentena` podia ser alterado; agora fica só para leitura, o hub
  não o abre para escrita e, se a marcação falhar, o painel avisa.
- **F-09 (porta do hub):** porta ocupada mostra aviso claro. Antes saía o erro técnico e o histórico registrava `hub_iniciado`
  de um início que não aconteceu (entradas antigas assim podem existir). Falta a parte da memória.
- **F-46 (janela que não abre):** antes o item ficava como visto; agora o vigia tenta de novo (limite de 3 por hora mantido).
- **Onde:** `src/painel/`, `src/copias/restauracao.ts`, `src/db/banco.ts`, `src/hub.ts`, `src/vigia.ts`.

## 2026-12-23: o ChatGPT também confere os arquivos na sala (F-45)
- **Pedido:** "o codex deveria poder ter acesso aos arquivos tbm para ele poder ler e conflitar as informações com claudecode".
- **Antes:** só o Claude Code lia o projeto; o ChatGPT dependia do que ele contava.
- **Depois:** com permissão própria por projeto, o ChatGPT pede para listar, procurar e ler, e o vigia devolve o trecho
  original. Na primeira rodada, cada um forma a posição sem ver a do outro. Sem limite de consultas, por decisão do usuário.
- **Onde:** `src/arquivos-da-sala.ts`, `src/dominio/` (sala), `src/vigia-sala.ts`, `src/hub.ts`, aba "Sala"; ação
  `sala_arquivos`; escopo em `docs/escopo-f45-codex-le-o-projeto.md`.
- **Atenção:** o conteúdo vai sem modelo filtrando dado pessoal. Vigia antigo recusa o pedido novo: religar.

## 2026-12-23: escolher as pastas por uma janela do Windows (F-24), Etapa 1, sem tela ainda
- **Pedido:** não precisar escrever o caminho das pastas num arquivo (`docs/escopo-f24-escolher-pasta.md`, aprovado).
- **Antes:** só o `pastaProjetos` do arquivo de configuração; sem ele o vigia nem ligava, e não dava para conectar pasta de fora.
- **Depois:** ação assinada `escolher_pasta` faz o vigia abrir a janela do Windows (pasta dos projetos, uma específica ou
  localizar a que mudou de lugar). O vigia lembra a escolhida e as conectadas; o hub só recebe nomes. O vigia liga sem
  configuração. A lista do ChatGPT vem do vigia; com ele desligado, vale o `pastaProjetos`, com aviso.
- **Onde:** `src/janela-de-pasta.ts`, `src/pastas-lembradas.ts`, `src/conexao-de-pastas.ts`, `src/dominio/conexoes.ts`,
  `src/dominio/pastas.ts`, `src/vigia.ts`, rota `/vigia/pastas-escolhida`, `iniciar-uah.cmd`.
- **Atenção:** os caminhos ficam em `.local/vigia-pastas.json`. Religar o hub e o vigia. Os botões são a Etapa 2.

## 2026-12-23: a sala para quando precisa do dono e não reescreve sem fim (F-42), versão 0.14.0
- **Pedido:** "está dando certo mas vamos ajustar mais", depois de uma sala com 31 falas.
- **Antes:** dúvida para o dono virava suposição no texto e a conversa seguia; quem discordava reescrevia a solução sem limite.
- **Depois:** linha `=== PERGUNTA AO DONO ===` pausa a sala (`pergunta_ao_dono`); uma versão nova da solução e, sem
  confirmação, pausa (`sem_acordo`); a solução começa com um "Resumo para decidir".
- **Onde:** `src/dominio/conversa.ts`, `coordenador.ts`, `salas.ts`, `src/painel/app.js`, `test/salas.test.ts`.
- **Atenção:** o freio é contado pelo hub; a pergunta e o resumo dependem de o modelo seguir a instrução. Sem mudança
  no banco.

## 2026-12-23: tela "Conectar uma pasta" e atalho do vigia (F-24, primeira parte, Etapa 2 de 2), versão 0.13.0
- **Pedido:** "faça a Etapa 2 (tela Conectar uma pasta e atalho para ligar o vigia)".
- **Antes:** o hub e o vigia sabiam conectar, mas não havia tela, e o vigia só era ligado por dois cliques.
- **Depois:** aba "Conectar uma pasta" no painel. Com o vigia desligado, o botão "Ligar o vigia" usa o endereço `uah-vigia:`,
  registrado na conta do usuário por `npm run uah -- atalho-vigia`.
- **Onde:** `src/painel/app.js` (`pastas`), `src/painel/pastas.js`, `src/atalho-do-vigia.ts`, `src/cli.ts`, `src/http/painel.ts`,
  `test/conexoes.test.ts`, `README.md`.
- **Atenção:** o atalho guarda o caminho do Node e da pasta do hub; se um deles mudar, instale de novo. O que chega no endereço
  é ignorado. Atalho não instalado e tela ainda não conferidos de verdade.

## 2026-12-23: conectar uma pasta pelo painel (F-24, primeira parte, Etapa 1 de 2), ainda sem tela
- **Pedido:** "preciso de uma maneira mais simples de fazer essa conexão"; depois do escopo, "aprovo prossiga".
- **Antes:** criar o projeto, dar os acessos no painel e rodar `ligar-pasta` no terminal.
- **Depois:** o hub e o vigia já sabem fazer tudo com uma ação assinada (`conectar_pasta`). O vigia manda nomes e ramos das
  pastas, cria os arquivos, guarda uma cópia do `.mcp.json` que já existia, acrescenta só o `uah` e tira os arquivos do git por
  regra local. O projeto e os acessos nascem só depois disso.
- **Onde:** `src/dominio/conexoes.ts`, `src/conexao-de-pastas.ts`, `src/dominio/acoes.ts`, `src/http/vigia.ts` (rotas
  `/vigia/pastas-*`), `src/http/painel.ts` (consulta `pastas`), `src/vigia.ts`, `test/conexoes.test.ts`.
- **Atenção:** pedido e lista ficam só na memória do hub, com prazo de 60 segundos. Se o hub cair no meio, a pasta aparece
  `incompleta`, sem acesso, e conectar de novo resolve. O vigia só atende isto com o token da sala (`UAH_TOKEN_VIGIA_SALA`).

## 2026-12-22: escopo de quatro pendências registrado (F-10, F-18, F-09 e F-21), só documentos
- **Pedido:** "liste as pendencias que faltam escopar", aprovado pelo dono no painel (tarefa `t_xX6qlMd4oRAq23x2`).
- **Antes:** as quatro estavam `aberto`, sem escopo.
- **Depois:** F-18 (banco antigo só para leitura) e F-09 (porta do hub e senha na memória) estão `escopado`. F-10 (destino das
  cópias) e F-21 (aceite automático) têm proposta escrita e continuam `aberto`, à espera de resposta do dono.
- **Onde:** `docs/escopo-f09-f10-f18-f21.md`, `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** a recomendação da F-10 e a da F-21 não são decisão do dono. Nenhum código mudou e nada foi ensaiado.

## 2026-12-22: responder ao Claude Code pelo painel (F-36, Etapa 2 de 2), versão 0.12.0
- **Pedido:** "faça a prova da Etapa 2 (responder ao Claude Code pela própria sala) e me mostre o resultado antes de programar";
  depois da prova, "aprovo".
- **Antes:** o painel mostrava a pergunta, e a resposta só podia ser dada na janela do Claude Code.
- **Depois:** campo "Responder ao Claude Code" no Início e na sala, enquanto a janela espera. A resposta é assinada como as outras
  ações, chega à janela já aberta e entra na conversa da sala como "Você respondeu pelo painel". Se não chegar, o painel diz.
- **Onde:** `esperar` em `src/gancho-retorno.ts`; `ganchosDaJanela` e `AVISO_DA_RESPOSTA` em `src/vigia.ts`; `esperarResposta`,
  `conferirResposta` e `situacaoDaResposta` em `src/dominio/retornos.ts`; rota `/retorno/esperar`; ação `responder_retorno`; tabela
  `respostas_do_dono` e coluna `janela` em `retornos` (banco na versão 5); `respostaAoClaude` em `src/painel/app.js`.
- **Atenção:** sem o aviso no pedido fixo, o Opus não aceita o texto como resposta do dono. Permissão de verdade não é dada pelo
  painel, de propósito. Com várias perguntas de uma vez, o mesmo texto vai em todas. A tabela `retornos` agora é referenciada por outra.

## 2026-12-22: uso das assinaturas no topo do painel (F-32, Etapa 3 de 3), versão 0.11.0
- **Pedido:** o mesmo da Etapa 2, abaixo.
- **Antes:** o vigia já sabia consultar a cota, mas nenhuma tela mostrava.
- **Depois:** no topo, à direita, em todas as abas e só depois do login: cota do Claude e do ChatGPT, renovação, hora da leitura e
  "Atualizar"; amarelo em 80% e vermelho em 95%, com aviso na aba Sala; aviso do login do Claude Code a 7 dias do vencimento.
- **Onde:** `src/painel/uso.js` (textos), `lerUso` e `ligarUso` em `src/painel/app.js`, `src/painel/index.html`, `src/painel/estilo.css`.
- **Atenção:** o menu do painel passou a ocupar uma linha própria, abaixo do título. Como a tela consulta sozinha, a sessão vencida
  leva à tela de entrar na hora, em qualquer aba, e não só no próximo clique: texto digitado e não enviado se perde ali.

## 2026-12-22: o vigia consulta o uso das assinaturas (F-32, Etapa 2 de 3), ainda sem tela
- **Pedido:** "adiciona comandos como /usage para serem buscados online e mostrados no canto da tela"; escopo em
  `docs/escopo-f32-uso-das-assinaturas.md`.
- **Antes:** o hub só sabia da cota quando ela acabava e a sala pausava.
- **Depois:** com o painel aberto e o dono logado, o vigia consulta o Claude Code e o Codex e entrega porcentagens e datas; o painel
  lê pela rota `uso`. Nenhuma tela chama essa rota ainda, então na prática nada é consultado até a Etapa 3.
- **Onde:** `src/uso-assinaturas.ts`, `src/dominio/uso.ts`, `src/http/vigia.ts`, `src/http/painel.ts`, `src/vigia.ts`.
- **Atenção:** a trava contra gasto fecha **antes** de chamar o Claude e só abre se a resposta provar que foi o comando interno, com
  zero turnos. "Rate limits" no erro do Codex é o nome da consulta, não cota esgotada.

## 2026-12-22: sala proposta pelo ChatGPT, com aceite do dono (F-38), versão 0.10.0
- **Pedido:** "todo início de conversa feito pelo chatgpt crie uma sessão na sala [...] fica aqui na lista das salas como pendente de
  aceite"; escopo em `docs/escopo-f38-sala-proposta-pelo-chatgpt.md`.
- **Antes:** só o dono criava sala, escrevendo tudo no painel.
- **Depois:** o agente propõe com título e resumo; a proposta espera no Início e na aba Sala; aceita, vira sala com esse texto;
  recusada, fica encerrada. Quem propôs lê a situação e a solução final.
- **Onde:** `src/dominio/propostas.ts`; ferramentas `uah_propor_sala` e `uah_ver_salas_propostas` em `src/http/mcp.ts`; ações
  `proposta_aceitar` e `proposta_recusar`; o banco passa à versão 4 (tabela `salas_propostas`).
- **Atenção:** o hub não vê a conversa do ChatGPT, então não há sala a cada conversa: depende de ele chamar a ferramenta. O texto do
  agente vira o "pedido do dono" da sala depois do aceite; por isso o aceite assina o resumo inteiro.

## 2026-12-22: a execução continua a conversa da sala (F-36, complemento da Etapa 1), versão 0.9.0
- **Pedido:** "toda interação dessa sessão volta para a janela da sala a qual aquele pedido pertence... essa foi a minha ideia".
- **Antes:** a sala mostrava os textos do Claude Code num bloco no topo, sem os passos nem o que o dono respondeu na janela, e parava
  de se atualizar quando a tarefa concluía, antes de chegar o texto final.
- **Depois:** abaixo da última fala, em ordem: aprovação, cada passo com a nota, perguntas, respostas do dono e texto final. O aviso do
  Início leva à sala e some quando o dono responde na janela.
- **Onde:** `execucaoDaTarefa` em `src/dominio/retornos.ts`, `lerEvento` em `src/gancho-retorno.ts` (ganchos `PostToolUse` de
  `AskUserQuestion` e `UserPromptSubmit`), `src/painel/app.js`; o banco passa à versão 3 (tipo "respondeu").
- **Atenção:** tudo que o dono digita nas janelas do vigia passa a ser gravado no hub. Tarefa pedida direto pelo ChatGPT não tem
  sala: aparece só no Início e em "Mensagens e tarefas".

## 2026-12-22: o que o Claude Code pergunta e responde chega ao painel (F-36, Etapa 1), versão 0.8.0
- **Pedido:** "o hub precisa ter o retorno do que a sessão do claude respondeu como pergunta e ou como texto de saida final [...] e
  não ficar só na sessão"; escopo em `docs/escopo-f36-retorno-do-claude-code.md`.
- **Antes:** a pergunta ou o texto final ficava só na janela aberta pelo vigia; o hub sabia só o estado da tarefa e a nota.
- **Depois:** um gancho, ligado só nessas janelas, manda ao hub cada pergunta, texto final, pedido de permissão e erro. O vigia avisa
  quando a janela fecha com a tarefa pela metade. O Início mostra o que não foi visto, a sala mostra o da tarefa dela (e se
  atualiza a cada 10 segundos durante a execução) e "Mensagens e tarefas" mostra os do projeto.
- **Onde:** `src/gancho-retorno.ts`, `src/dominio/retornos.ts`, rota `/retorno` em `src/http/servidor.ts`, `src/vigia.ts`,
  `src/painel/app.js`; tabela `retornos`, a primeira atualização de verdade do banco (F-20); `test/retornos.test.ts`.
- **Atenção:** o banco passa à versão 2, e o hub 0.7.1 ou anterior não o abre mais. "Perguntou" ou "parou" é um palpite pelo texto
  (tem "?" no fim?). Nenhuma ferramenta de agente devolve o retorno. Esc na janela não gera aviso, pela documentação.

## 2026-12-22: aprovar a solução autoriza também a trava que ela cita (F-37, Etapa 3), versão 0.7.1
- **Pedido:** "olha como a sessão está andando e me perguntando no fim aqui sem aplicar o que de fato foi definido !", no
  primeiro uso real (F-08); correção aprovada no chat.
- **Antes:** o texto fixo da tarefa mandava pedir autorização para configuração e travas mesmo quando a solução aprovada as citava.
- **Depois:** o que a solução manda alterar pelo nome já está autorizado. Commit, push, deploy, instalação, exclusão e trava ou
  configuração não citada continuam pedindo. A tela lista os arquivos desse tipo citados na solução, antes do botão.
- **Onde:** `COMO_TRABALHAR` e `travasCitadas` em `src/dominio/sintese.ts`, `src/dominio/decisao.ts`, `TRECHO_TAREFA` em
  `src/vigia.ts`, `src/painel/app.js`, `AGENTS.md`, `CLAUDE.md` e manual.
- **Atenção:** o aviso só reconhece nomes conhecidos, e aparece também quando o texto cita o arquivo para dizer "não mexer". Sala
  que esperava decisão muda de texto ao atualizar.

## 2026-12-22: ganchos de senha do Codex e do Antigravity ampliados (F-08)
- **Pedido:** "Quero resolver o item F-08 da fila"; escopo aprovado no painel (`docs/escopo-f08-gancho-de-senhas.md`).
- **Antes:** os ganchos deixavam passar `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`, `*credentials*.json`,
  `service-account*.json` e `secrets.*`, e não tinham teste.
- **Depois:** barram esses nomes, e os curingas que os acertam. Provado com um `.p12` fictício: o Antigravity CLI barrou; o
  Codex leu enquanto o gancho não estava confiado e barrou depois que o usuário confiou nele.
- **Onde:** `.agents/hooks/bloquear-segredos.sh` e `.ps1`; `test/ganchos.test.ts`.
- **Atenção:** `secrets.*` é parcial (só `.json`, `.yaml`, `.yml`, `.toml`, `.env`, `.ini` e `.txt`). `cat *.json` e `cat *.txt`
  agora são barrados mesmo sem segredo, por escolha. Regra nova no `.claude/settings.json` faz o teste falhar até ser coberta
  ou declarada nele.

## 2026-12-22: a aprovação na sala vale como escopo (F-37, Etapa 2), versão 0.7.0
- **Pedido:** Etapa 2 de `docs/escopo-f37-conversa-livre.md`; o usuário quer o aceite do escopo uma vez só, na sala.
- **Antes:** a tarefa aprovada dizia só que veio da sala, e o Claude Code podia escrever outro escopo e pedir outro "aprovo".
  Tarefa parada depois de iniciada deixava a sala presa em "executando", sem mostrar o motivo.
- **Depois:** o texto aprovado começa com `SELO_ESCOPO` e diz como trabalhar; o hub entrega `escopo_aprovado: true` e o pedido
  da janela do vigia explica o campo. A sala mostra por que a tarefa parou, e "Levar de volta à conversa" cancela a tarefa e
  preenche uma conversa nova. Regra nova no `AGENTS.md` e na regra 4 da fila.
- **Onde:** `src/dominio/sintese.ts`, `tarefas.ts`, `decisao.ts` e `salas.ts` na mesma pasta, `src/http/mcp.ts`,
  `src/http/painel.ts`, `src/vigia.ts` e `src/painel/app.js`; testes em `test/sala-decisao.test.ts` e `test/pastas.test.ts`.
- **Atenção:** a volta abre outra sala, e não a mesma: no banco, a sala fica ligada para sempre à primeira tarefa. O campo só
  vale para tarefa do agente interno `sala-uah` com a assinatura conferida; o selo sozinho não prova nada. A folga do texto fixo
  subiu de 1024 para 2560 bytes. Hub e vigia precisam ser reabertos juntos.

## 2026-12-22: conversa livre e solução final na sala (F-37, Etapa 1), versão 0.6.0
- **Pedido:** "eu queria algo mais fluido que as ias fossem livres para pensar processar argumentar e trazer soluções eu não
  quero engessar"; escopo aprovado em `docs/escopo-f37-conversa-livre.md`.
- **Antes:** rodadas contadas, posição obrigatória em cada fala, até 6 perguntas ao projeto (só o ChatGPT), pausa a cada
  dúvida para o dono e um resumo escrito por um modelo de fora.
- **Depois:** texto livre; os dois perguntam ao projeto; um escreve a solução final e o outro confirma, e esse texto é o que o
  dono aprova. A cada 24 pedidos aos modelos a sala pausa e pergunta se continua.
- **Onde:** `src/dominio/conversa.ts` (novo), `coordenador.ts`, `salas.ts`, `sintese.ts`, `decisao.ts` e `acoes.ts` na mesma
  pasta, `src/http/painel.ts`, `src/vigia-sala.ts` e `src/painel/`. Ações assinadas: `sala_continuar` no lugar de
  `sala_retomar`, `sala_nova_rodada` e `sala_resumir`.
- **Atenção:** o banco não mudou: `max_rodadas` e `max_caracteres` recebem um valor fixo e não valem mais nada. A solução
  final é gravada como fala do tipo `sintese` com o modelo como autor; com autor `sistema`, é resumo de sala antiga. A
  confirmação não vale se o dono escreveu enquanto ela era preparada. Hub e vigia precisam ser reabertos juntos.

## 2026-12-22: o hub atualiza o banco sozinho ao ligar (F-20), versão 0.5.0
- **Pedido:** plano da sala aprovado pelo dono no painel e "Aprovo" no escopo (`docs/escopo-f20-atualizacao-do-banco.md`).
- **Antes:** o hub só criava tabela que faltasse. Não mudava tabela existente e abria, sem avisar, banco de versão mais nova.
- **Depois:** banco antigo ganha um retrato e é atualizado numa transação só, com `esquema_migrado` no histórico. Falhou, tudo
  volta. Banco mais novo é recusado sem mudar os dados. A linha de comando não atualiza: pede para ligar o hub.
- **Onde:** `src/db/banco.ts`, `MIGRACOES` em `src/db/schema.ts`, `src/hub.ts` e `src/copias/restauracao.ts`; testes em
  `test/atualizacao-banco.test.ts`.
- **Atenção:** `MIGRACOES` está vazia: nenhuma tabela mudou ainda. Na restauração, o banco atual e a cópia agora são
  conferidos só em leitura, e a cópia é atualizada antes da troca. Banco atual de outro modo ou mais novo para a restauração,
  em vez de ir para a quarentena. A conferência de integridade roda duas vezes ao abrir um banco existente.

## 2026-12-22: o bloco de posição não aparece mais no texto das falas (F-35)
- **Pedido:** "conserta o defeito das falas", depois de uma sala em que `{"posicao":...}` apareceu em duas falas do ChatGPT.
- **Antes:** o hub só lia o bloco depois da linha `---UAH---`. Sem ela, a fala ficava "não declarou posição"; com o bloco
  repetido, a cópia sobrava no texto.
- **Depois:** o bloco também é lido sem a linha, quando está sozinho na última linha da fala, e a cópia repetida sai do texto.
- **Onde:** `blocoNoFim` e `separar` em `src/dominio/coordenador.ts`; teste em `test/salas.test.ts`.
- **Atenção:** havendo a linha, só vale o bloco depois dela, mesmo quebrado. Bloco citado no meio do texto não conta. As falas
  já gravadas não mudam.

## 2026-12-22: o participante se chama "ChatGPT" nas falas e no plano (F-29)
- **Pedido:** plano da sala de discussão aprovado pelo dono no painel, que incluía a F-29.
- **Antes:** o painel dizia "ChatGPT", mas o texto enviado aos modelos e o plano diziam "OpenAI", e as falas repetiam isso.
- **Depois:** "ChatGPT" em tudo o que os modelos leem e no plano.
- **Onde:** `src/dominio/coordenador.ts` (`sistemaDe`, `NOME_DO_AUTOR`) e `src/dominio/sintese.ts` (`NOMES`); testes em
  `test/salas.test.ts` e `test/sala-decisao.test.ts`.
- **Atenção:** o autor gravado no banco continua `openai`, e os avisos de privacidade continuam citando a OpenAI.

## 2026-12-22: a sala de discussão conhece o projeto (F-33), versão 0.4.0
- **Pedido:** "preciso que o chatgpt possa perguntar o que quiser para o claudecode e o claudecode possa responder para o
  chatgpt livremente (...) só deixar de fora o envio de dados sensiveis"; "o prompt que eu coloco no inicio tem de ser
  trabalhado interpretado pelo chatgpt e enviao ao claudecode inteligentemente".
- **Antes:** os modelos recebiam só o texto do problema. "Liste as pendências do projeto" gastou 10 falas pedindo contexto.
- **Depois:** com a leitura do projeto ligada pelo dono, o ChatGPT interpreta o pedido e faz até 6 perguntas por sala ao
  Claude Code, que lê a pasta e responde. As perguntas e respostas ficam na tela e entram no resumo. A sala pausa quando a
  resposta depende do dono e termina após duas rodadas seguidas só de concordância, com ou sem ressalvas.
- **Onde:** `src/dominio/coordenador.ts`, `salas.ts`, `fila-de-falas.ts`, `sintese.ts` e `acoes.ts` (ação `sala_leitura`);
  `src/vigia-sala.ts` (`pesquisar`); aba "Sala" do painel. Testes em `test/sala-pesquisa.test.ts`.
- **Atenção:** a pesquisa é a única chamada da sala com ferramentas (`Read`, `Glob`, `Grep`); só acontece depois de uma prova
  com arquivos-isca, repetida a cada versão do Claude Code. As perguntas e respostas são gravadas como falas do tipo `aviso`,
  com autor `openai` ou `claude`, porque o banco ainda não muda de formato (F-20). Dado pessoal no meio de um arquivo comum
  depende só da instrução dada ao modelo.

## 2026-12-22: sala de discussão sem limite de salas por dia (F-31)
- **Pedido:** "estamos em faze de testes deixa sem limites".
- **Antes:** no máximo 3 salas novas a cada 24 horas; a quarta era recusada com "Limite de uso atingido. Tente mais tarde."
- **Depois:** sem limite de salas por dia. Continua uma sala em andamento por vez, com o teto de 8 rodadas e os limites de
  chamadas e de tamanho de cada sala.
- **Onde:** `criarSala` e `LIMITES_SALA` em `src/dominio/salas.ts`; teste em `test/salas.test.ts`.
- **Atenção:** quem segura o gasto agora é a cota das assinaturas. Rever antes de usar com dados reais.

## 2026-12-22: sala pelas assinaturas, Etapa 5: teste real com o dono (F-28)
- **Pedido:** "segue com a etapa 5".
- **Antes:** a sala só tinha rodado inteira com programas falsos; a tela não tinha sido conferida no navegador.
- **Depois:** o usuário desligou o treinamento nas duas contas e fez duas salas reais. A primeira, de 2 rodadas, foi do
  problema ao plano em cerca de 1 minuto (4 falas e o resumo). Na segunda, o vigia foi fechado no meio: a sala pausou e
  voltou com "Retomar". A F-28 fica concluída.
- **Onde:** só documentos; nenhum código mudou. A cópia `.local/api-paga-removida/` foi apagada com o ok do usuário.
- **Atenção:** a cota gasta no plano Go não pôde ser medida (a página de uso não mostrou). Aprovar um plano até o Claude Code
  terminar a tarefa ainda não foi feito de verdade. O nome "OpenAI" nas falas e no plano virou a F-29.

## 2026-12-22: sala pelas assinaturas, Etapa 4: tela, fim da API paga e manual (F-28)
- **Pedido:** "segue com a etapa 4".
- **Antes:** o código ainda tinha os adaptadores da API paga (ligados só nos testes) e o comando `guardar-chave`; a tela
  deixava iniciar uma sala com o vigia desligado, que pausava em 45 segundos e gastava uma das 3 do dia.
- **Depois:** os adaptadores, as chaves, `modelosSala` e `guardar-chave` saíram. O comando `guardar-token-vigia` guarda o token
  do vigia, colado escondido. A aba Sala cria esse token, mostra os passos quando o vigia não está ligado e diz "preparando
  a fala" enquanto espera. Sem o vigia, o hub recusa iniciar, retomar, pedir rodada ou resumo. A tela diz "ChatGPT", não "OpenAI".
  O `vigiar-uah.cmd` com dois cliques passa a achar `UAH_CONFIG` ou `C:\uah\uah.json`, como o `iniciar-uah.cmd`.
- **Onde:** `src/provedores/` e `test/provedores.test.ts` (removidos), `src/hub.ts`, `src/config.ts`, `src/cli.ts`,
  `src/dominio/` (`acoes`, `agentes`, `coordenador`, `fila-de-falas`), `src/http/painel.ts`, `src/painel/app.js`, `README.md`,
  `docs/operacao.md` (6.1).
- **Atenção:** o código removido nunca foi commitado; a cópia que ficou fora do git foi apagada no fim da
  Etapa 5. `modelosSala` num arquivo de configuração antigo é ignorado.

## 2026-12-22: sala pelas assinaturas, Etapa 3: o vigia chama o Codex e o Claude Code (F-28)
- **Pedido:** "segue com a etapa 3".
- **Antes:** o hub deixava as falas na fila e ninguém buscava; toda sala pausava com "o vigia não respondeu".
- **Depois:** com a variável `UAH_TOKEN_VIGIA_SALA`, o vigia busca uma fala por vez, chama o programa certo sem ferramentas,
  numa pasta vazia e com o texto pela entrada padrão, e entrega. Antes da primeira fala de cada versão, prova com um
  arquivo-isca que o programa não lê arquivos. Resposta com sinal de ferramenta é descartada. O dono pausou: o programa é encerrado.
- **Onde:** `src/vigia-sala.ts` (novo), `src/vigia.ts`, `src/config.ts` (`modelosVigia`), `src/cli.ts`, `test/vigia-programas.test.ts`.
- **Atenção:** só aceita login das assinaturas; chave de API nos programas é recusada. Sem a variável, o vigia segue como antes.

## 2026-12-22: sala pelas assinaturas, Etapa 2: fila de falas e credencial do vigia (F-28)
- **Pedido:** "segue com a etapa 2" (`docs/escopo-sala-assinaturas.md`).
- **Antes:** o hub chamava a API paga da OpenAI e da Anthropic, e a sala só ligava com as duas chaves.
- **Depois:** o hub deixa cada fala numa fila na memória. O vigia busca, avisa que continua e entrega (ou informa a falha)
  em `/vigia/*`, com credencial própria criada na aba Agentes (tipo `vigia-sala`, uma ativa por vez). Ela não abre o `/mcp`,
  não recebe acesso a projeto e não aprova nada; token de agente também não abre o `/vigia`. Vigia calado por 45 segundos,
  cota esgotada, login vencido, programa ausente ou ferramenta indevida pausam a sala com o motivo na tela, sem repetir.
  Padrão de 2 rodadas (era 4) e 3 salas por dia (eram 10).
- **Onde:** `src/dominio/fila-de-falas.ts` e `src/http/vigia.ts` (novos), `src/dominio/` (`agentes`, `projetos`,
  `coordenador`, `salas`, `acoes`), `src/http/servidor.ts`, `src/hub.ts`, `src/cli.ts`, `src/painel/app.js`,
  `test/vigia-sala.test.ts`.
- **Atenção:** o vigia real ainda não busca falas: toda sala iniciada agora pausa com "o vigia não respondeu". A API paga
  continua no código até a Etapa 4, mas só os testes a ligam (`salaPelaApiPaga`): chave no ambiente não gera cobrança.

## 2026-12-22: sala de discussão: 16 correções da revisão antes do teste real (F-28)
- **Pedido:** "revisão do código da sala antes do teste real".
- **Antes:** cancelar o plano não cancelava a tarefa que o Claude Code tinha bloqueado; as falas do Claude podiam vir
  vazias ou cortadas; tempo esgotado, resposta vazia e erro no meio da fala repetiam um pedido talvez já cobrado; "mais
  uma rodada" liberava várias, ou nenhuma, e permitia duas salas ativas; o agente interno podia ganhar token.
- **Depois:** o cancelamento alcança a tarefa bloqueada; o Claude recebe folga de 4000 tokens e esforço baixo; nada que
  possa ter sido cobrado se repete sozinho; fala cortada pausa a sala; "mais uma rodada" é uma só, contada a partir do que
  já foi gasto; `sala-uah` e o tipo `sistema` são reservados; arquivar o projeto encerra as salas dele; sala parada pelo
  modo somente leitura volta pausada; resumo com credencial vira aviso; emoji cortado e U+2028 não impedem mais a
  assinatura; o campo de orientação só é limpo quando foi ele que seguiu.
- **Onde:** `src/dominio/` (`tarefas`, `agentes`, `projetos`, `salas`, `coordenador`, `sintese`, `acoes`),
  `src/provedores/`, `src/painel/`, `test/salas`, `sala-decisao` e `provedores`.
- **Atenção:** `max_rodadas` pode diminuir em "mais uma rodada" (sala de 6 que parou na 2ª passa a 3).

## 2026-12-22: sala de discussão, Etapa 4: resumo, decisão e tarefa (F-28)
- **Pedido:** "segue com a etapa 4".
- **Antes:** a discussão parava sem resumo e sem como virar trabalho.
- **Depois:** um modelo barato e fixo resume (`claude-haiku-5-5`); o dono aprova (nasce a tarefa já aprovada e
  assinada), pede ajustes, recusa ou encerra. A sala acompanha a tarefa (executando, concluída). Corrigido: "mais uma
  rodada" depois de uma concordância ou repetição parava na hora, sem nenhuma fala nova.
- **Onde:** `src/dominio/sintese.ts`, `decisao.ts` (novos), `tarefas.ts`, `salas.ts`, `coordenador.ts`, `acoes.ts`,
  `src/http/painel.ts`, `src/painel/`, `src/hub.ts`, `src/config.ts`, `test/sala-decisao.test.ts`.
- **Atenção:** há um agente interno `sala-uah` (criado na primeira aprovação, sem token e sem acesso) que assina como
  autor dessas tarefas. `conferirAprovacao` passou a aceitar a assinatura `sala_aprovar`, presa ao vínculo sala → tarefa.

## 2026-12-22: sala de discussão, Etapa 3: a aba "Sala" no painel (F-28)
- **Pedido:** "segue com a etapa 3".
- **Antes:** a sala existia só no código; ninguém conseguia usá-la.
- **Depois:** aba "Sala": iniciar, ver as falas se formando (consulta a cada segundo), intervir, pausar, retomar, pedir
  mais uma rodada e encerrar. Toda ação é assinada (`sala_*`). A consulta ao vivo não renova a sessão parada. Ao
  desligar, o hub espera as falas em andamento terminarem de gravar e não faz chamada nova (antes, ligado ao painel,
  o coordenador chamaria o provedor de novo e gravaria com o banco fechado).
- **Onde:** `src/dominio/acoes.ts`, `salas.ts`, `coordenador.ts`, `dono.ts`, `src/http/painel.ts`, `servidor.ts`,
  `src/hub.ts`, `src/painel/`, `test/sala-painel.test.ts`.
- **Atenção:** a sala ainda não gera síntese nem tarefa (Etapa 4). A API real continua sem teste.

## 2026-12-22: sala de discussão, Etapa 2: adaptadores, chaves e ligação no hub (F-28)
- **Pedido:** "segue com a etapa 2 resolva as pendencias" e "quero tudo mais automático possível".
- **Antes:** o coordenador só falava com provedor falso; o hub não lia chave nem chamava modelo de IA.
- **Depois:** adaptadores reais da OpenAI e do Claude (texto puro, por `fetch`, endereço fixo); `Hub.coordenador`
  existe quando as duas chaves estão no ambiente (senão `null` e `Hub.chavesFaltando` lista os nomes); comando
  `npm run uah -- guardar-chave --provedor openai|anthropic` (chave digitada escondida, gravada na variável do usuário
  do Windows); o `iniciar` avisa se a sala está ligada. Dois tipos de erro novos (`sem_saldo`, `interrompido`).
  Varredura de segredos reconhece chaves `sk-...`; modelos configuráveis em `modelosSala`.
- **Onde:** `src/provedores/` (`sse.ts`, `comum.ts`, `anthropic.ts`, `openai.ts`, `chaves.ts`), `src/dominio/coordenador.ts`,
  `src/hub.ts`, `src/config.ts`, `src/cli.ts`, `scripts/buscar-segredos.ts`, `test/provedores.test.ts` (20 testes).
- **Atenção:** nunca foi chamada a API real (só servidor falso local). Conexão cortada **não** é repetida sozinha.
  O `test/ajuda.ts` passa `env: {}` ao hub para o teste não depender das chaves da máquina.

## 2026-12-22: sala de discussão, Etapa 1: o domínio (F-28)
- **Pedido:** "quero ... acompanhe o ChatGPT e o Claude discutindo uma ideia ou problema" (escopo em
  `docs/escopo-sala-de-discussao.md`) e "aprovo, fura a fila e segue com a etapa 1".
- **Antes:** o hub não tinha discussão, rodada nem chamada a modelo de IA.
- **Depois (só o núcleo, sem rede e sem tela):**
  - Três tabelas novas: `salas`, `sala_transicoes` e `sala_falas`, com gatilhos como os das tarefas: estado só muda
    junto com a transição registrada, estados finais não voltam, falas e transições são imutáveis, contadores só
    sobem.
  - Regras em `src/dominio/salas.ts`: criar sala (uma ativa por vez, 10 por dia), intervenção do dono (até 20),
    pausar, retomar, encerrar, "mais uma rodada" (teto de 8), recuperação ao ligar o hub.
  - `src/dominio/coordenador.ts`: conduz as rodadas com provedor injetado. OpenAI fala primeiro, depois a Claude.
    Contexto montado pelo hub (rodadas antigas comprimidas), limite de rodadas, chamadas e texto, 2 repetições só
    para erro que vale repetir, cancelamento da chamada em andamento, fala parcial gravada como incompleta.
  - O hub **nunca escreve "consenso"**: só encerra por concordância declarada dos dois, a partir da 2ª rodada.
    Também encerra por limite, por "sem progresso" (falas quase iguais) e pausa por formato inválido repetido.
  - Texto que pareça credencial nunca é gravado (vira aviso, e o histórico registra sem o valor).
- **Onde:** `src/db/schema.ts`, `src/dominio/salas.ts`, `src/dominio/coordenador.ts`, `src/hub.ts`,
  `test/salas.test.ts` (20 testes novos; a suíte passou de 77 para 97).
- **Atenção:**
  - Nada disso está ligado a rota, painel ou ferramenta MCP: ninguém consegue usar a sala ainda (Etapas 2 a 4).
  - Ajustes decididos aqui e registrados no escopo: falas em tabela própria (não na caixa dos agentes, para o vigia
    não abrir janela), autor fixo em vez de agentes de voz, resumo calculado e não guardado, consenso só da 2ª
    rodada, erro repetível leva a `pausada` e chave recusada a `falhou`.
  - As tabelas novas nascem com `CREATE TABLE IF NOT EXISTS`: bancos antigos ganham as tabelas ao ligar o hub.

## 2026-12-21: vigia liga junto com o hub (F-27)
- **Pedido:** "eu que tenho que ficar ligando o vigia mesmo é ?" e "1 aplique isso agora mesmo melhore".
- **Antes:** o vigia só funcionava com uma janela aberta à mão (`vigiar-uah.cmd`).
- **Depois:** `iniciar-uah.cmd --config ...` abre também a janela "UAH - Vigia" (precisa de `UAH_TOKEN_CLAUDE`
  permanente; `UAH_SEM_VIGIA=1` desliga). O `vigiar-uah.cmd` ganhou uma trava de arquivo contra dois vigias.
- **Onde:** `iniciar-uah.cmd`, `vigiar-uah.cmd`, `README.md`, `docs/operacao.md`.
- **Correção no mesmo dia:** o duplo clique não passa `--config`, e a primeira versão pulava o vigia em silêncio (e o
  hub subia sem `pastaProjetos`). Agora, sem `--config`, usa `UAH_CONFIG` ou `C:\uah\uah.json`, e sempre diz por que
  o vigia não ligou.
- **Atenção:**
  - Testado só em partes, com cópias soltas: condições de ligar e trava com dois vigias, inclusive com janela filha
    viva. O duplo clique real fica para você conferir.
  - `find` e `tasklist` são chamados pelo caminho de `System32`: neste ambiente o `find` do Git vinha na frente.
  - Detectar o vigia pelo título da janela não serve (o `tasklist` mostra "N/A"): por isso a trava de arquivo.
  - Parar o hub não fecha a janela do vigia.

## 2026-12-21: modo escriba, janela só de conversa e registro (F-26)
- **Pedido:** "quero só poder trocar ideia registrar ideias e salvar no .md do projeto e é isso", depois "tudo que for
  .md o sistema deve poder ler", "quero as pastas de configuração tbm", "a leitura é livre" e "aprovo" (escopo em
  `docs/escopo-f26-modo-escriba.md`).
- **Antes:** mensagem e tarefa abriam a mesma janela do Claude Code, com os poderes normais (pedindo licença a cada
  passo).
- **Depois:**
  - Janela aberta por **mensagem** nasce em "modo escriba": o próprio Claude Code impõe os limites, por argumentos
    fixos. Lê qualquer arquivo; só escreve em `.md` (menos `AGENTS.md`, `CLAUDE.md`, `.claude/`, `.agents/`,
    `.codex/`); sem shell e sem internet; ferramentas `uah` liberadas, menos criar e atualizar tarefa; o que não está
    permitido é negado sem perguntar.
  - Janela de **tarefa aprovada** continua completa.
  - Tarefa e mensagem juntas: abre só a janela completa, com a tarefa; a mensagem espera uma janela escriba depois,
    para texto de agente nunca chegar a uma janela com poder de alterar código.
  - Escopo gravado pelo escriba sai como `Status: rascunho`.
- **Onde:** `src/vigia.ts` (`ARGUMENTOS_ESCRIBA`, `ModoJanela`, `decidirAberturas`, `abrirClaudeCode`, `rodada`),
  `test/pastas.test.ts`, `README.md`, `docs/operacao.md`.
- **Atenção:**
  - Provado com o Claude Code de verdade em pasta descartável (escreve `.md`, recusa `.txt`, `AGENTS.md` e
    `.claude/`). A parte MCP (criar tarefa barrada) ainda não foi provada de ponta a ponta.
  - O servidor precisa se chamar `uah` no `.mcp.json` (é o que `ligar-pasta` cria).
  - A leitura é livre de propósito: o escriba pode ler arquivo fora do projeto e citar numa resposta. Risco aceito
    pelo usuário e registrado no escopo.

## 2026-12-21: vigia também para mensagens (F-25)
- **Pedido:** depois de o ChatGPT mandar uma pergunta ao Claude Code e ninguém ler ("segui conversando e não deu
  certo"), "aceito a melhoria aplica agora mesmo" e "aprovo" (escopo em `docs/escopo-f25-vigia-mensagens.md`).
- **Antes:** o vigia só abria a janela com tarefa aprovada. Mensagem ficava na caixa até alguém abrir o Claude Code à
  mão.
- **Depois:**
  - O vigia também confere as mensagens não lidas (`uah_ler_caixa`, que não marca como lida) e abre a janela.
  - As travas são as mesmas: uma janela por projeto, cada item uma vez, 3 por hora somando tarefas e mensagens.
  - O pedido fixo diz o que chegou e pede ao Claude Code para avisar quando a janela puder ser fechada.
  - A opção `--so-tarefas` volta ao comportamento anterior.
- **Onde:** `src/vigia.ts` (`pedidoPara`, `mensagensNaoLidas`, `decidirAberturas`), `test/pastas.test.ts`,
  `README.md`, `docs/operacao.md`.
- **Atenção:**
  - Mensagem não passa pela aprovação do dono: qualquer agente com "enviar mensagem" pode fazer abrir a janela. O
    limite por hora segura isso.
  - A janela aberta não confere a caixa sozinha; enquanto ela estiver aberta, o vigia não abre outra no mesmo projeto.

## 2026-12-21: do ChatGPT ao Claude Code na pasta certa (F-23), versão 0.3.0
- **Pedido:** "ao chamar no chatgpt inicio perguntando me de a lista de projetos existentes... em seguida o mcp
  dispara janela preta com comando de iniciar o claudecode apontado para pasta escolhida", depois "registra a F-23 e
  passar na frente", "implemente o código" e "aprovo" (escopo em `docs/escopo-f23-pastas-e-vigia.md`).
- **Antes:** o ChatGPT só via os projetos cadastrados no painel, nunca as pastas. Ninguém abria o Claude Code para
  buscar uma tarefa aprovada. Ligar uma pasta ao hub exigia criar `.mcp.json` e `uah-projeto.json` à mão.
- **Depois:**
  - Ferramenta `uah_listar_pastas`, só para os agentes de `agentesQueVeemPastas`. Ela devolve só os nomes das
    subpastas de `pastaProjetos` e marca o projeto só quando o agente tem acesso a ele.
  - Comando `ligar-pasta`, que cria os dois arquivos sem sobrescrever.
  - Vigia (`vigiar-uah.cmd`, `npm run vigia`), na conta do usuário: abre o Claude Code na pasta quando há tarefa
    aprovada, com uma janela por projeto, sem repetir tarefa e no máximo 3 por hora.
  - Versão 0.3.0.
- **Onde:** `src/config.ts`, `src/dominio/pastas.ts`, `src/http/mcp.ts`, `src/http/servidor.ts` (recusa de pastas conta
  como evento de segurança), `src/cli.ts`, `src/vigia.ts`, `vigiar-uah.cmd`, `package.json`, `test/pastas.test.ts`.
- **Atenção:**
  - O hub continua sem executar nada: quem abre a janela é o vigia, outro programa.
  - A regra "acesso do hub ao repositório" da v1 ganhou uma exceção (só nomes de pastas; nota em `docs/escopo-v1.md`).
  - Cada conferência do vigia grava `tarefas_listadas` no Histórico: uma linha por projeto ligado por minuto.

## 2026-12-21: atalho iniciar-uah.cmd (F-22)
- **Pedido:** "preciso de um executável" e, depois, "sim, cria o atalho iniciar-uah.cmd".
- **Antes:** o hub só ligava pelo terminal, com `npm start`.
- **Depois:** dois cliques em `iniciar-uah.cmd` ligam o hub numa janela própria e abrem o painel no navegador uns 3
  segundos depois. Se faltar o Node ou a pasta `node_modules`, o atalho diz o que fazer e espera uma tecla.
- **Onde:** `iniciar-uah.cmd`, `README.md` (seções 4 e 13), `docs/operacao.md` (seção 3).
- **Atenção:** o navegador abre sempre na porta 3070; com outra porta na configuração, use o endereço que a janela
  mostra. Fechar a janela no X desliga sem a cópia final (o hub só trata Ctrl+C). Um `.exe` com o Node embutido
  não foi feito: pediria escopo próprio.

## 2026-12-21: seção "O que vem por aí" no README
- **Pedido:** "adiciona a seção no readme e sobe", para quem baixa o projeto saber o que vem pela frente.
- **Antes:** a lista de próximos trabalhos só existia em `docs/fila.md`, que o `README.md` não citava.
- **Depois:** o `README.md` tem a seção "O que vem por aí", com os itens abertos da fila em linguagem simples e o link
  para a fila; o `AGENTS.md` manda manter essa seção junto com a fila.
- **Onde:** `README.md`, `AGENTS.md`.
- **Atenção:** a ordem da seção acompanha a da fila; mudou a fila, mude a seção no mesmo commit.

## 2026-12-21: passo a passo para atualizar (F-16)
- **Pedido:** "adiciona essas orientações no readme e no manual" (as instruções de atualização mandadas ao colega).
- **Antes:** o `README.md` dizia numa frase só como atualizar; `docs/operacao.md` não falava de atualização.
- **Depois:** `README.md` seção 13 com seis passos e o sinal de sucesso de cada um; `docs/operacao.md` com a seção
  "9. Atualizar para uma versão nova", que diz também o que a atualização ainda não faz sozinha (F-20).
- **Onde:** `README.md`, `docs/operacao.md`.
- **Atenção:** só documentação; a versão continua 0.2.0.

## 2026-12-21: versão no painel e Novidades no README (F-16)
- **Pedido:** "aplique a 3" (mostrar a versão do hub no painel); escopo aprovado com "1 aceito aprovo" a "5 aceito
  aprovo" e "agora faça preciso disso agora mesmo e publicar no final".
- **Antes:** o número `0.1.0` estava escrito no `package.json` e em `src/copias/copias.ts`, sem aparecer para ninguém;
  o `README.md` não dizia o que mudou entre versões.
- **Depois:** versão **0.2.0**, num lugar só (`src/versao.ts`), no topo do painel (inclusive na tela de entrar), na
  primeira linha do terminal e na rota `estado`; seção "Novidades" no `README.md`, com o que cada atualização pede.
  A atualização automática do banco saiu deste item e virou a F-20.
- **Onde:** `src/versao.ts`, `src/http/painel.ts`, `src/painel/app.js`, `src/painel/estilo.css`, `src/cli.ts`,
  `src/hub.ts`, `src/http/mcp.ts`, `src/copias/copias.ts`, `package.json`, `package-lock.json`, `README.md`, `AGENTS.md`;
  teste em `test/operacao.test.ts`.
- **Atenção:** subiu a versão? Escreva a entrada nas Novidades, senão o teste falha.

## 2026-12-21: quatro correções da revisão da F-17
- **Pedido:** "aprovo", para conferir e corrigir os quatro pontos da revisão do código, sem commit.
- **Antes:** (1) a aba assinava o texto que o hub devolvesse, sem comparar com a tela; (2) um clique durante outra ação
  era descartado sem aviso; (3) um arquivo só com `sessaoMaximaMin` entre 15 e 29 deixou de ligar o hub, porque o padrão
  de sessão parada subiu para 30 (o mesmo com `bytesCorpo` entre 32 KB e 64 KB); (4) limite escrito como texto
  (`"30 minutos"`) era aceito e ficava desligado.
- **Depois:** (1) a aba só assina se a ação, a sessão e os dados forem os da tela, e calcula ela mesma a impressão digital
  da tarefa; (2) aparece o aviso "NÃO foi executada" (o clique duplo no mesmo botão continua ignorado), e a senha nova
  digitada não se perde; (3) o limite que não foi escrito se ajusta ao teto escrito; (4) só vale número inteiro, e nome
  de limite desconhecido é recusado.
- **Onde:** `src/painel/senha-que-assina.js` (`assinarAcao`), `src/painel/uma-por-vez.js` (novo), `src/painel/app.js`,
  `src/config.ts`, `src/dominio/auditoria.ts` (`hashEncontrado`), `src/http/painel.ts`; testes em `test/painel.test.ts` e
  `test/operacao.test.ts`.
- **Atenção:** mudou os dados de uma ação em `dadosDaAcao` (hub)? Mude também `dadosEsperados` (navegador), senão a aba se
  recusa a assinar; os testes acusam. Arquivo de configuração com limite inválido agora impede o hub de ligar.

## 2026-12-21: mapa do código conferido por teste
- **Pedido:** "ligue o teste do mapa", para o mapa não envelhecer sem ninguém notar.
- **Antes:** não havia mapa do código do hub; nada avisaria se um mapa ficasse desatualizado.
- **Depois:** o mapa existe e `npm run verificar` falha quando ele cita arquivo ou nome que sumiu, ou quando há arquivo
  em `src/`, `test/` ou `scripts/` fora dele.
- **Onde:** `.claude/skills/mapa-do-codigo/SKILL.md`, `test/mapa.test.ts`.
- **Atenção:** criou, renomeou ou apagou arquivo ou função citada? O teste falha até o mapa ser corrigido.

## 2026-12-21: senha só no login e limites novos (F-17)
- **Pedido:** "quero por a senha uma vez só para logar e não mais" e "aprovo 30 minutos parada, 8 horas máximo, cotas
  maiores"; escopo aprovado com "aprovo o escopo da F-17 e aprovo a F-04".
- **Antes:** toda ação do painel abria uma janela pedindo a senha; sessão de 15 minutos parada e 2 horas no máximo;
  60 chamadas por minuto, 10 tarefas por hora, mensagem de 32 KB, corpo do pedido de 64 KB.
- **Depois:** a senha é pedida só ao entrar. Ela autoriza uma chave temporária, que fica na memória da aba e assina cada
  ação; o clique vale na hora, sem janela de confirmação. Uma aba por vez; recarregar a página pede a senha. Sessão de
  30 minutos parada e 8 horas no máximo; 120 chamadas por minuto, 30 tarefas por hora, mensagem de 64 KB, corpo de
  128 KB. O hub grava no histórico, ao ligar, os limites que mudaram no arquivo de configuração.
- **Onde:** `src/dominio/dono.ts`, `src/dominio/acoes.ts`, `src/dominio/tarefas.ts`, `src/http/painel.ts`,
  `src/painel/`, `src/db/schema.ts` (tabela `chaves_sessao`), `src/config.ts`, `src/hub.ts`; testes em `test/`.
- **Atenção:** o banco atual abre sem migração e as aprovações antigas continuam valendo. **Voltar para uma versão
  anterior do hub deixa as aprovações novas sem validade.** Chamada ao painel sem o cabeçalho `X-UAH-Sessao` é
  recusada, mesmo com o cookie certo.

## 2026-12-21: modelo de segurança aprovado (F-04)
- **Pedido:** "aprovo o escopo da F-17 e aprovo a F-04".
- **Antes:** decisões DS1 a DS7 aprovadas uma a uma, mas a F-04 como um todo aguardava aprovação formal.
- **Depois:** F-04 `feito`, com P-1 a P-15 decididos. Entram na fila F-10 (destino das cópias, bloqueia dados reais),
  F-18 (banco antigo só para leitura depois da restauração) e F-19 (conferir a lista de testes de segurança).
- **Onde:** `docs/seguranca-v1.md` (última seção), `docs/fila.md`, `docs/PENDENCIAS.md`, `docs/escopo-v1.md`,
  `docs/arquitetura-v1.md`, `AGENTS.md`.
- **Atenção:** a aprovação não libera dados reais: os bloqueios continuam em `docs/PENDENCIAS.md`.

## 2026-12-20: fila arrumada para a aprovação da F-04
- **Pedido:** "arruma a fila e começa a aprovação da F-04".
- **Antes:** três itens `andando` ao mesmo tempo (F-04, F-11, F-15); F-07 `aberto` apesar de resolvido na F-11;
  F-05 e F-06 sem registro do que a v1 já usa.
- **Depois:** F-04 é o único `andando`; F-07 e F-15 `feito`; F-11 `pausado` nos bloqueios para dados reais;
  F-05 e F-06 continuam `aberto`, com a situação provisória anotada; F-09 e F-10 reservados para quando a F-04
  for aprovada.
- **Onde:** `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** nenhuma regra do hub mudou; só a fila. No mesmo dia entrou no fim da fila a F-16 (atualização
  previsível para quem testa), a pedido do usuário.

## 2026-12-20: manual de uso e repositório público no GitHub (F-15)

- **Pedido:** "Comitar e subir tudo para um github compartilhado a ser criado por vc mesmo na minha conta" e "criar
  um manual de uso pois um colega já quer testar e usar".
- **Antes:** repositório só local, sem manual para quem não participou do projeto; dois caminhos de pasta e um
  exemplo do painel tinham o nome do usuário.
- **Depois:** `README.md` vira o manual passo a passo (instalar, ligar, senha, projetos, agentes, tokens, acessos,
  Claude Code por repositório, ChatGPT no modo Work, uso diário, problemas comuns, limites). Repositório público
  `biscalchin-junior/universal-agent-hub`. Caminhos pessoais trocados por `<usuário>` em `docs/plano-s1.md` e
  exemplo do painel genérico. `AGENTS.md` registra o remoto e as regras de repositório público; `CLAUDE.md` ganhou
  o comando e a URL locais.
- **Onde:** `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/operacao.md`, `docs/plano-s1.md`, `src/painel/app.js`,
  `docs/fila.md`, `docs/ja-implementado.md`, `docs/PENDENCIAS.md`.
- **Atenção:** a pedido do usuário, nenhum arquivo publicado leva o nome dele, nem no histórico de commits (reescrito
  antes do primeiro envio). `.agents/hooks.json` vai com o exemplo `C:\Users\nome-seu-usuario-do-pc\...`: cada
  máquina ajusta o caminho real e marca `git update-index --skip-worktree .agents/hooks.json` (feito na máquina do
  dono). Os commits passaram a usar o e-mail privado do GitHub.

---

## 2026-12-20: ajustes simples achados na conferência (F-12, F-13, F-14)

- **Pedido:** "ajusta as pendencias simples".
- **Antes:** no painel, trocar o agente ou o projeto descartava sem aviso as caixinhas marcadas (F-12); concluir uma
  tarefa sem "iniciar" só dizia "Não é possível..." (F-13); tarefa concluída saía com `aprovacao.conferida: false`,
  que parecia aprovação inválida (F-14).
- **Depois:** o painel avisa em amarelo quando descarta marcações não salvas; a recusa de mudança de estado lista as
  ações possíveis do papel de quem chamou, e a descrição de `uah_atualizar_tarefa` diz a ordem aceitar → iniciar →
  concluir; `conferida` só aparece nos estados executáveis. Regras de acesso, de estados e de reconferência não mudaram.
- **Onde:** `src/painel/app.js`, `src/dominio/tarefas.ts`, `src/http/mcp.ts`, `test/tarefas.test.ts` (teste novo),
  `docs/operacao.md`.
- **Atenção:** agentes que liam `conferida: false` em tarefa concluída agora não recebem o campo (ele some, não vira
  `true`). `executavel` continua sendo o único sinal para trabalhar numa tarefa.

---

## 2026-12-20: ChatGPT Desktop e ciclo de tarefa conferidos no hub da v1

- **Pedido:** "vamos conferir o ChatGPT no hub novo" e depois "bora continuar os testes".
- **Antes:** o ChatGPT Desktop só tinha sido provado no servidor de teste S1, e o ciclo de tarefa com aprovação só
  nos testes automáticos. As instruções não diziam o caminho do cadastro nem o modo da conversa.
- **Depois:** conferido com dados de teste: 11 ferramentas, identidade, projeto permitido, mensagem vista no painel;
  tarefa pedida pelo ChatGPT, aprovada no navegador, executada pelo Claude Code e lida pelo ChatGPT; tarefa recusada
  com motivo visto pelo ChatGPT; corrente íntegra. As instruções passam a dizer o caminho do cadastro, como sair de
  verdade do aplicativo, que é preciso usar o modo **Work**, a ordem certa no formulário de acesso e os detalhes do
  Claude Code (terminal novo, perguntas da primeira vez, aceitar → iniciar → concluir). O código não mudou. Três
  achados foram para a fila (F-12 a F-14).
- **Onde:** `docs/operacao.md` seções 5 e 6, `docs/ja-implementado.md`, `docs/PENDENCIAS.md`,
  `docs/licoes-aprendidas.md`, `docs/fila.md`.
- **Atenção:** no modo Chat, tudo parece conectado (configurações e log do hub), mas a conversa não vê as ferramentas.

---

## 2026-12-18: v1 do hub implementada

- **Pedido:** "MISSÃO: ENTREGAR O UNIVERSAL AGENT HUB FUNCIONAL", com "Não enfraqueça as decisões de segurança para
  acelerar a entrega" e "Não faça commit ou push".
- **Antes:** só documentação, sem código.
- **Depois:** o hub roda em `127.0.0.1:3070`. Tem servidor MCP com 11 ferramentas para agentes; cadastro e token
  por agente; isolamento entre projetos; mensagens e tarefas; aprovação humana assinada no painel; histórico com
  corrente de hashes; cópias cifradas com chave de papel; e restauração com quarentena. São 51 testes com dados
  fictícios, e o Claude Code real foi validado.
- **Onde:** `package.json`, `tsconfig.json`, `src/`, `test/`, `scripts/buscar-segredos.ts`, `docs/operacao.md`,
  `.gitignore` (`node_modules/`, `*.db`, `*.uahbk`).
- **Atenção:** dependências novas (R09): o SDK do MCP linha 2 (`@modelcontextprotocol/server` e `/node`), o `zod`
  (exigido pelo SDK) e, só para desenvolvimento, `typescript` e `@types/node`. A instalação foi feita com
  `--ignore-scripts`, com as versões exatas travadas no `package-lock.json`. A consolidação da F-04 continua
  aguardando aprovação formal. P-8 e P-11 entram como padrões provisórios. Uma restauração move as cópias
  posteriores à restaurada para uma subpasta `quarentena-<data>` da pasta de entrega, e nada é apagado.

---

## 2026-12-17: DS7 aprovada (destino pendente) e consolidação da F-04

- **Pedido:** registrar as decisões da DS7 ("deixando explicitamente pendente apenas a escolha do destino"), revisar a
  consistência entre DS1 a DS7, D5, F-03, F-07, arquitetura e `AGENTS.md`, e apresentar tudo num relatório único para
  aprovação formal.
- **Antes:** DS7 como proposta; `docs/seguranca-v1.md` como rascunho; F-04 `aberto` na fila; `docs/PENDENCIAS.md`
  desatualizado (F-04 não iniciada, commit da F-03 "aguardando").
- **Depois:** DS7 aprovada com cifra nativa, frequência, retenção 48/30/12, verificações e as seis condições do
  usuário; destino pendente. Seção "Consolidação" com resumo, inconsistências I-1 a I-5, lacunas L-1 a L-9, riscos
  que permanecem, pontos P-1 a P-15 e a lista de testes obrigatórios. F-04 `andando`; pendências atualizadas. Ainda
  sem código.
- **Onde:** `docs/seguranca-v1.md` (DS7 e Consolidação); `docs/fila.md` (F-04); `docs/PENDENCIAS.md`.
- **Atenção:** I-1 (grave): a condição 2 da DS7 (chave fora do notebook) contradiz a proposta original (chave na
  conta do serviço); as regras 3, 6 e 8 da DS7 ficam condicionadas ao P-1.

## 2026-12-17: Login e aprovação do dono por senha que assina (D5 e DS3 revistas, F-04)

- **Pedido:** "Substituir o Windows Hello (passkey) pela alternativa A: senha exclusiva do painel do UAH"; decisão
  do usuário: "Aprovo substituir o Windows Hello pela senha exclusiva do painel", "Escolho a alternativa A2 — senha
  que assina", mesma senha no login e nas aprovações, ferramenta de redefinição com a janela de permissão do Windows,
  e aceite expresso do risco de captura da senha na digitação.
- **Antes:** D5 (F-03) e DS3 (F-04): passkey com Windows Hello no login e em cada aprovação ou recusa; biblioteca de
  WebAuthn prevista na F-07.
- **Depois:** senha exclusiva de no mínimo 14 caracteres, digitada a cada decisão, que o navegador transforma num par
  de chaves e usa para assinar o desafio (conteúdo da tarefa + ponta da corrente da DS6); o hub guarda só a chave
  pública e o sal; a senha nunca vai ao hub. DS3 com 12 regras e testes revistos; DS1, DS5, DS6 e a proposta da DS7
  ajustadas; F-07 passa a confirmar a viabilidade no navegador, sem WebAuthn. Ainda sem código.
- **Onde:** `docs/seguranca-v1.md` (DS1 complemento 4, DS3, DS5 inventário, DS6, DS7); `docs/arquitetura-v1.md`
  (seção 0 e D5 em 9.1); `AGENTS.md` (identidade e stack); `docs/fila.md` (F-07).
- **Atenção:** risco aceito por escrito: um agente na mesma conta Windows pode capturar a senha e aprovar depois. A
  condição 2 da aprovação da F-03 continua como objetivo, com esse limite registrado. O texto original do Windows
  Hello foi mantido como registro nos dois documentos.

## 2026-12-17: Arquitetura da v1 aprovada (F-03 feita)

- **Pedido:** apresentar D1 a D6 uma por vez e, depois, a arquitetura consolidada para aprovação formal; aprovação
  do usuário: "Aprovo formalmente a arquitetura consolidada [...] incluindo as seis decisões D1 a D6 e o ajuste da
  seção 10" e "F-03: APROVADA."
- **Antes:** `docs/arquitetura-v1.md` como proposta, com D1 a D6 em aberto; `AGENTS.md` com stack e "onde roda" a
  definir; F-03 `andando`.
- **Depois:** D1 ChatGPT Desktop (Go) por MCP direto · D2 contingência A3 com gatilho de 7 dias · D3 hub local só em
  `127.0.0.1` (decisão 1 da F-02 revista expressamente) · D4 SQLite WAL · D5 passkey com Windows Hello · D6 núcleo
  próprio sobre o SDK do MCP linha 2. Seção 0 (resumo aprovado) e 9.1 (cada decisão com motivo e condições);
  seção 10 ajustada (S2–S4 viram testes das primeiras etapas da construção). `docs/escopo-v1.md` com notas da D1, D2
  e D3. `AGENTS.md` com arquitetura aprovada, stack e onde roda. Fila: F-03 `feito`; F-04 e F-07 com as obrigações
  recebidas.
- **Onde:** `docs/arquitetura-v1.md`, `docs/escopo-v1.md`, `AGENTS.md`, `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** **nenhuma implementação autorizada.** A F-04 precisa resolver os riscos de processos locais e de
  acesso direto ao banco antes de qualquer código; nenhum agente aprova tarefa, nem indiretamente.

## 2026-12-17: Servidor descartável S1 encerrado (F-03)

- **Pedido:** "e se já sabemos que funciona pra que seguir com mais itens?" e depois "bora encerre o s1".
- **Antes:** S1 com E5, E6 completo, E7 e E9 pendentes; pasta temporária com servidor, SDK e logs; porta 3070
  temporária em `~/.claude/portas.md`.
- **Depois:** E5, E6 completo, E7 e E9 registrados como não executados, com motivo (`docs/plano-s1.md` 12.9); OAuth
  passa para a F-04. Pastas temporárias `s1` e `s1-sdk` apagadas pelo caminho exato; porta 3070 marcada liberada;
  status atualizados em `docs/plano-s1.md`, `docs/arquitetura-v1.md`, `docs/PENDENCIAS.md` e `docs/fila.md`.
- **Onde:** documentos do projeto e `~/.claude/portas.md` (fora do repositório).
- **Atenção:** o cadastro `uah-s1-teste` no ChatGPT Desktop é apagado pelo usuário. Não existe hub "de produção"
  ainda: o cadastro definitivo (nome sugerido `uah`) só depois de D1 a D6, F-04 e implementação. Sem commit.

## 2026-12-17: Teste E10 do S1 (F-03): ChatGPT ↔ Claude Code trocam mensagens pelo servidor

- **Pedido:** "Quero priorizar agora a ideia de comunicação direta entre ChatGPT e Claude Code pelo servidor S1";
  autorização escrita com tema fictício, disparo manual da vez do Claude, revisão de cada resposta, até 4 ciclos.
- **Antes:** ideia guardada em `docs/PENDENCIAS.md`; S1 sem caixa de mensagens.
- **Depois:** `docs/plano-s1.md` 12.8 com preparação, tabela das 9 mensagens (selos, entrega, autenticação) e achados;
  `docs/arquitetura-v1.md` 1.4.5 com a linha "Troca entre agentes" e os achados 9 a 11; ideia marcada como feita em
  `docs/PENDENCIAS.md`; observação da F-03 em `docs/fila.md`. A mensagem m-009 (pedido para ler o repositório) ficou
  retida e o usuário mandou encerrar sem atendê-la.
- **Onde:** só documentos. O modo `e10` do servidor existe só na pasta temporária, fora do repositório.
- **Atenção:** nenhuma decisão D1 a D6 foi tomada. Sem commit.

## 2026-12-17: Servidor descartável S1 (F-03): E1 a E4 e E8 executados e consolidados

- **Pedido:** execução autorizada por escrito, teste a teste (etapas 1 a 4 e E8; E1; E2 e E3; E4 com revogação como
  evidência parcial do E6), e depois "consolide".
- **Antes:** `docs/arquitetura-v1.md` 1.4.4 listava autenticação, gravação, origem da conexão e alcance como não
  provados; `docs/plano-s1.md` só com o plano.
- **Depois:** `docs/plano-s1.md` seção 12 com o registro de cada teste (log sem credenciais, versões, achados).
  `docs/arquitetura-v1.md` ganha a 1.4.5 (resultado consolidado por ponto, achados para F-04/F-06, insumo para D3) e
  status/legenda atualizados; tabela da seção 8 cita o E4. Provado: token por agente no ChatGPT Desktop e no Claude
  Code, gravação sem pedido de confirmação, conexão saindo do notebook pelo `codex` embutido. Pendentes: E5 (OAuth,
  depende de HTTPS), E6 completo, E7, E9. `docs/PENDENCIAS.md`: nota "Em andamento" refeita, bloqueio 1 resolvido,
  bloqueio 2 (HTTPS para o E5) e ideia guardada da conversa ChatGPT ↔ Claude Code. `docs/fila.md`: observação da F-03.
- **Onde:** só documentos. O código do S1 fica fora do repositório (pasta temporária) e será apagado na limpeza final.
- **Atenção:** nenhuma decisão D1 a D6 foi tomada; a 1.4.5 é insumo. Sem commit.

## 2026-12-16: Proposta de arquitetura da v1 (F-03, em andamento) e descrição do projeto atualizada

- **Pedido:** "Execute a F-03 — Arquitetura e escolha de tecnologia", começando pela validação real do ChatGPT Go,
  com alternativas, pesquisa de soluções MCP existentes e "Corrija a informação desatualizada em
  `AGENTS.md:26`". Sem código, instalação, mudança de infraestrutura nem publicação.
- **Antes:** F-03 `aberto`; `AGENTS.md` dizia que os requisitos estavam "ainda sem escopo aprovado".
- **Depois:** `docs/arquitetura-v1.md` com a validação documental do Go (nenhuma fonte oficial confirma; a lista
  oficial cita Business e Enterprise/Edu), roteiro do teste real T1 a T5, alternativas A1 a A5, comparação de
  quatro projetos MCP existentes, arquitetura, tecnologia, hospedagem, custos, riscos e decisões D1 a D6 para o
  usuário. `AGENTS.md` passa a dizer que o escopo da v1 está aprovado (F-02) e que a arquitetura está só proposta.
  F-03 `andando`. Nenhum código criado.
- **Onde:** `docs/arquitetura-v1.md`, `AGENTS.md`, `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** nada da proposta está decidido. O teste real depende da conta ChatGPT Go do usuário. A faixa de
  portas 3070–3079 é só sugestão: não foi registrada em `~/.claude/portas.md`.

## 2026-12-16: Escopo da primeira versão aprovado (F-02) e perfil Completo adotado (F-01)

- **Pedido:** "A triagem F-01 foi aceita. Minha decisão final é adotar o perfil COMPLETO." e, depois de dois
  ajustes no rascunho, "Aprovo a versão final do escopo da F-02, conforme apresentada."
- **Antes:** F-01 e F-02 `aberto`; nenhum escopo gravado.
- **Depois:** `docs/escopo-v1.md` com `Status: aprovado`: hub MCP com ChatGPT e Claude Code na v1, projetos
  isolados, mensagens e tarefas por caixa de entrada (sem tempo real), toda tarefa entre agentes com aprovação
  humana num painel web com login só do dono, hub acessível pela internet só por HTTPS e com autenticação.
  F-01 e F-02 `feito`. Nenhum código criado.
- **Onde:** `docs/escopo-v1.md`, `docs/fila.md`, `docs/PENDENCIAS.md`.
- **Atenção:** a compatibilidade do ChatGPT Go com servidor MCP personalizado **não está confirmada** (a
  documentação consultada pelo usuário lista só Business e Enterprise/Edu). A F-03 começa obrigatoriamente por
  essa validação e, se falhar, avalia alternativas; nenhuma implementação está autorizada antes da revisão da
  arquitetura pelo usuário.

## 2026-12-16: Projeto iniciado com o padrão de orientações

- **Pedido:** `/iniciar-projeto` para as ferramentas Claude Code, OpenAI Codex e Google Antigravity, com
  "instruções específicas para cada agente", regras que impeçam a leitura de `.env`, credenciais, tokens e
  segredos, arquitetura multiagente, independência do UAH em relação aos projetos conectados e nenhuma
  implementação do hub antes da aprovação do escopo e da arquitetura.
- **Antes:** pasta vazia, sem git.
- **Depois:** repositório git local (branch `master`, sem remoto, sem commit); `AGENTS.md` com a descrição do
  UAH e uma tabela de instruções por ferramenta; `CLAUDE.md`; `docs/` (fila com F-01 a F-08 abertos, pendências,
  histórico, já implementado, lições); bloqueio de arquivos de senha nas três ferramentas; skills
  `retomar-sessao` e `fechar-sessao` para o Claude Code e para o Codex/Antigravity.
- **Onde:** `AGENTS.md`, `CLAUDE.md`, `docs/`, `.claude/settings.json`, `.claude/skills/`, `.agents/skills/`,
  `.agents/hooks/`, `.agents/hooks.json`, `.codex/hooks.json`, `.gitignore`, `.local/sessoes-ativas.md`.
- **Atenção:** a lista de bloqueio do Claude Code (`.claude/settings.json`) foi ampliada além do modelo do
  framework (certificados `*.p12`/`*.pfx`, chaves SSH, arquivos de credencial, `secrets.*`, `.envrc`); os ganchos
  do Codex e do Antigravity ainda cobrem só a lista do framework, e igualar é o item F-08. O gancho do
  Antigravity guarda o caminho completo da pasta: se ela mudar de lugar, ajuste `.agents/hooks.json`.

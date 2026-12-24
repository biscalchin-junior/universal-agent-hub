# Escopo — Primeira versão do Universal Agent Hub (F-02)

Data: 16/12/2026 · Status: **aprovado** (aprovação escrita do usuário no chat, em 16/12/2026) · Risco: R3 ·
Perfil do framework: Completo

> **Legenda dos códigos**
> - F-01 (Triagem do perfil do framework), F-02 (Escopo da primeira versão do UAH), F-03 (Arquitetura e escolha de
>   tecnologia), F-04 (Modelo de segurança do hub), F-05 (Manifesto do projeto), F-06 (Instruções e acesso de cada
>   agente conectado), F-07 (Comandos de qualidade e testes), F-17 (Senha só no login e limites novos): itens de
>   `docs/fila.md`.
> - P-2 (ensaio com a chave de papel), P-3 (atualização deste escopo), P-6 (assinatura das ações do painel), P-8
>   (limites e tempos), P-9 (endereço do painel): pontos da F-04, em `docs/seguranca-v1.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): `core/CLASSIFICACAO-DE-RISCO.md` do
>   FRAMEWORK-AGENTES-IA (versão 2.0.0-alpha.3), que não está neste projeto.

## Problema
Um humano (o dono) usa ChatGPT para pensar/planejar e Claude Code para executar no repositório. A troca entre os
dois é manual, perde contexto e mistura projetos. Falta um canal comum, com identidade de quem falou, projeto
certo e um ponto onde o humano autoriza o que os agentes pedem uns aos outros.

## Decisão (o que a v1 faz)
Um hub MCP próprio, independente de qualquer produto, onde **agentes cadastrados** trocam **mensagens** e
**tarefas** dentro de **projetos isolados**, com **histórico/auditoria** e **aprovação humana de toda tarefa entre
agentes**. Clientes da v1: **ChatGPT** e **Claude Code**. O núcleo trata "agente" de forma genérica (tipo de
cliente é só um atributo), para Codex, Antigravity e outros entrarem só com cadastro e credencial.

### Conceitos
- **Dono (humano):** um só na v1. Único que cadastra, concede acesso e aprova.
- **Agente:** identidade própria, credencial individual revogável, lista de projetos a que tem acesso.
- **Projeto:** nome, identificador estável, agentes com acesso. Tudo abaixo pertence a exatamente um projeto.
- **Mensagem:** de um agente para outro (ou para todos do projeto), com tipo simples (pergunta, resposta,
  revisão, decisão, resultado, aviso), estado lida/não lida. Informativa: **não pede aprovação**.
- **Tarefa:** pedida por um agente a outro; estados: proposta → aprovada/recusada → aceita → em andamento →
  concluída (com resultado) / bloqueada (com motivo) / cancelada.
- **Pedido de aprovação:** criado pelo hub para **toda** tarefa entre agentes; só o dono decide.
- **Evento de histórico:** toda ação gravada (quem, quando, projeto, ação, resultado), só acrescenta.

### Capacidades expostas aos agentes (nomes finais em F-03/F-06)
listar projetos permitidos · identificar projeto (Claude Code, pelo manifesto) · selecionar projeto (ChatGPT) ·
enviar mensagem · ler caixa de entrada · marcar como lida · criar tarefa · listar tarefas · atualizar tarefa
(aceitar, andamento, concluir com resultado, bloquear) · ver histórico do projeto · consultar situação de aprovação.
**Toda chamada leva o projeto explicitamente; o servidor confere o acesso em cada uma** (sem "projeto ativo"
guardado na conversa do cliente).

### Canal do humano (sem acesso de agente)
Cadastrar/arquivar projeto · cadastrar agente, emitir e revogar credencial · conceder/retirar acesso
agente↔projeto · fila de aprovações (aprovar/recusar com motivo) · ver histórico. Forma: **painel web mínimo com
login só do dono** (agentes não têm essa credencial).

### Identificação do projeto
- **Claude Code:** arquivo de manifesto na raiz do repositório (formato em F-05) com o identificador do projeto,
  **sem segredo**. O manifesto é só uma indicação: o hub confere se aquele agente tem acesso. Sem manifesto, o
  Claude Code não chuta projeto. A credencial fica fora do repositório (configuração do usuário).
- **ChatGPT:** não tem pasta. Lista os projetos permitidos, o usuário escolhe na conversa, e o ChatGPT passa o
  identificador em cada chamada.

## Fluxos de utilização
1. **Configuração inicial (dono, uma vez):** cria projeto → cadastra agentes ChatGPT e Claude Code → concede
   acesso → coloca manifesto no repositório → configura credencial no Claude Code e conector no ChatGPT.
   **Atualização 21/12/2026 (F-04, P-3):** para uso com dados reais, vêm antes: criar a conta Windows exclusiva do hub
   (`uah-servico`), deixar o aviso de permissão do Windows (UAC) em "Sempre notificar", definir a senha do painel e
   anotar no papel os códigos de recuperação e a chave das cópias, com um ensaio de restauração (P-2). O painel é
   aberto em `http://127.0.0.1:<porta>/painel/`, sem HTTPS local (P-9).
2. **ChatGPT pede, Claude Code executa:** usuário discute no ChatGPT → ChatGPT seleciona o projeto e cria tarefa
   (nasce "proposta") → dono aprova → na sessão do repositório, Claude Code lê a caixa, aceita, executa, conclui
   com resultado → quando o usuário pergunta, ChatGPT lê o resultado.
3. **Claude Code consulta ChatGPT:** Claude Code envia mensagem (dúvida, pedido de revisão, decisão) → usuário diz
   ao ChatGPT "veja o que chegou" → ChatGPT lê e responde → Claude Code lê na próxima verificação.
4. **Troca de projeto:** ChatGPT lista e escolhe outro; Claude Code em outra pasta lê outro manifesto; nada cruza.
5. **Recusa:** dono recusa a tarefa com motivo → ela fica "recusada" e o agente que pediu vê o motivo.
6. **Revogação:** dono revoga a credencial de um agente → a próxima chamada falha → histórico registra.

> **Comunicação assíncrona (premissa):** ChatGPT só age quando o usuário fala com ele; Claude Code só lê quando
> está numa sessão e verifica a caixa. "Bidirecional" na v1 = caixa de entrada nos dois sentidos, não tempo real.

## Fora da v1 (de propósito)
- Codex, Antigravity e outros como clientes reais (o núcleo já os comporta; testes usam um 3º agente fictício).
- Tempo real/notificação ativa (push, webhooks, "acordar" agente).
- Vários humanos, equipes, papéis entre pessoas.
- Módulos próprios de memória técnica, decisões e revisões (na v1 são tipos de mensagem).
- Anexos/arquivos, execução de código pelo hub, acesso do hub ao repositório.
- Busca semântica, resumo automático, integrações (Slack, e-mail), aplicativo móvel, cobrança.
- Apagar de verdade (v1 só arquiva; histórico não se apaga).

> **Exceções aprovadas depois (F-23, F-25 e F-26 em 21/12/2026; as demais em 22 e 23/12/2026):**
> - "acesso do hub ao repositório": o hub pode listar só os **nomes** das subpastas de uma pasta-mãe configurada pelo
>   dono, para os agentes que ele escolher, e lê apenas o `uah-projeto.json` de cada uma. Conteúdo de arquivos
>   continua fora.
> - "acordar agente": um **vigia** à parte, na conta do usuário, abre o Claude Code quando há tarefa aprovada ou,
>   desde a F-25 (`docs/escopo-f25-vigia-mensagens.md`), mensagem não lida. O hub continua sem executar código e sem
>   notificação ativa; o vigia só consulta tarefas e caixa, como qualquer agente. Desde a F-26
>   (`docs/escopo-f26-modo-escriba.md`), a janela aberta por mensagem é "escriba": só conversa e registro em `.md`,
>   sem shell, sem internet e sem criar tarefa, com os limites impostos pelo próprio Claude Code.
> - **Sala de discussão (F-28, conversa livre na F-37):** o ChatGPT e o Claude conversam no painel. Quem fala com os programas é o
>   vigia, pelas assinaturas. O ChatGPT também pode propor uma sala, que só começa com o aceite do dono (F-38).
> - **Leitura do projeto na sala (F-33 e F-45):** com permissão do dono por projeto, desligada por padrão, trechos de arquivos
>   entram na conversa. Quem lê é o Claude Code ou o vigia, nunca o hub. Arquivos de senha ficam bloqueados.
> - **Retorno do Claude Code (F-36):** o que ele pergunta e responde na janela aberta pelo vigia aparece no painel, e o dono pode
>   responder ali.
> - **Conectar uma pasta pelo painel (F-24):** depois da ação assinada pelo dono, o vigia cria os arquivos de ligação na pasta.

## Requisitos de segurança (detalhe em F-04)
1. Credencial individual por agente, guardada só como hash, com validade e revogação imediata.
2. Autorização por projeto decidida no servidor em toda chamada; resposta igual para "não existe" e "sem acesso".
3. Mensagem e tarefa vindas de agente são **dado, nunca instrução**: entregues marcadas com autor e com o aviso de
   que não são ordens; **toda** tarefa entre agentes só fica executável depois da aprovação humana.
4. Nenhum agente aprova: aprovação só pelo canal do humano, com login próprio que agentes não têm.
5. Histórico só-acréscimo; nenhum segredo em log, resposta ou mensagem (bloqueio de padrões conhecidos de chave).
6. Se exposto à internet: só HTTPS, nenhuma rota sem autenticação, limite de taxa, tamanho máximo de mensagem e
   tarefa, CORS fechado. Validação de toda entrada por lista do que é permitido.
7. Cópia de segurança do banco com restauração testada antes de uso real.

## Critérios de aceite (verificáveis)
1. Projetos A e B: agente com acesso só a A não lista, não lê e não escreve em B, nem passando o identificador de
   B à mão (teste automatizado).
2. Claude Code numa pasta com manifesto de A trabalha em A; sem manifesto, recusa com mensagem clara.
3. ChatGPT lista só os projetos permitidos; chamada com projeto inválido é recusada.
4. Ida e volta real: ChatGPT cria tarefa → dono aprova → Claude Code conclui com resultado → ChatGPT lê o
   resultado (demonstrado com ChatGPT e Claude Code de verdade).
5. Claude Code envia mensagem → ChatGPT lê e responde → Claude Code lê a resposta.
6. Tarefa sem aprovação não aparece como executável; nenhum agente consegue aprovar (teste).
7. Credencial revogada para de funcionar na chamada seguinte; o histórico registra.
8. Histórico mostra toda ação com agente, data e projeto; nenhum segredo nos registros (teste).
9. Cadastrar um 3º agente exige só cadastro e credencial, zero mudança no núcleo (teste com agente fictício).
10. Typecheck e testes verdes (comandos definidos em F-07).

## Riscos e plano B
1. **O ChatGPT do usuário não consegue se conectar ao hub** (plano Go sem suporte confirmado a servidor MCP
   personalizado; exigência de endereço público HTTPS e OAuth; mudança de produto da OpenAI). Plano B: validação
   técnica obrigatória na F-03, antes de qualquer implementação, com alternativas avaliadas (ver "Dependências");
   camada fina por cliente, núcleo sem nada específico do ChatGPT.
2. **Injeção de instrução entre agentes** (um agente manda o outro fazer algo perigoso). Plano B: aprovação humana
   de toda tarefa, mensagens como dado, instruções dos clientes reforçando.
3. **Vazamento entre projetos por bug de autorização.** Plano B: teste de isolamento obrigatório em todo commit
   que toque autorização.
4. **Fadiga de aprovação** (com toda tarefa pedindo aprovação, o usuário passa a aprovar sem ler). Plano B: a regra
   da v1 se mantém (toda tarefa entre agentes pede aprovação; mensagens informativas não); o pedido mostra a tarefa
   inteira, quem pediu e para quem; aprovar e recusar com um clique; acompanhar o volume no uso real e, se pesar,
   rever a regra num escopo futuro, nunca por conta do agente. **Atualização 21/12/2026 (F-04, P-3):** a senha é
   digitada só no login e cada decisão continua assinada, pela chave da sessão (P-6 revista, `docs/seguranca-v1.md`).
   Cota de 30 pedidos de tarefa por hora por agente (P-8). As duas mudanças foram implementadas na F-17.
5. **Pré-mortem (3 meses, ninguém usa):** copiar/colar continuou mais rápido. Plano B: o uso diário tem que caber
   em uma frase ("veja o que chegou", "mande isso para o Claude").

## Já existe (avaliado) e alternativas descartadas
- **GitHub Issues como caixa de mensagens** (ChatGPT tem conector do GitHub, Claude Code usa `gh`): cobre
  mensagens, tarefas, histórico e separação por repositório em um dia. Descartado como produto porque o repositório
  não tem remoto, não serve a projeto fora do GitHub, não tem aprovação humana no meio e não é infraestrutura
  própria. Fica como **plano B de emergência** (disponibilidade do conector do GitHub no plano Go também não
  confirmada). **Atualização 17/12/2026 (F-03, D2):** descartado também como contingência; a reserva é a ponte
  assistida (A3). Ver `docs/arquitetura-v1.md` 9.1.
- **Tempo real na v1:** descartado (ChatGPT não recebe empurrão; custo alto sem ganho real).
- Servidores MCP de "caixa de mensagens entre agentes" de terceiros: **não pesquisados**; avaliar em F-03 antes
  de construir do zero (regra de reaproveitamento).

## Dependências
- **ChatGPT — compatibilidade com o plano Go ainda não confirmada.** A documentação oficial consultada pelo usuário
  lista suporte a servidores MCP personalizados para Business e Enterprise/Edu, mas não lista o Go. Isso é uma
  **validação técnica obrigatória na F-03, antes de qualquer implementação**: testar de verdade se o ChatGPT Go
  consegue se conectar a um servidor MCP personalizado.
- **Se o Go não permitir a conexão direta, a F-03 avalia alternativas** que preservem o objetivo de comunicação
  entre ChatGPT e Claude Code, com custo, risco e o que se perde em cada uma, e o usuário decide. Candidatas a
  avaliar (nenhuma confirmada nem decidida): trocar para um plano que tenha suporte; outro recurso de integração do
  próprio ChatGPT que o Go ofereça; ponte assistida pelo usuário (o hub gera um texto curto para colar no ChatGPT e
  recebe a resposta pelo painel); o plano B do GitHub Issues.
- Endereço HTTPS alcançável pelo ChatGPT (servidor ou túnel): decidido em F-03. **17/12/2026 (D3):** não é
  necessário na v1; o ChatGPT Desktop alcança o hub em `127.0.0.1` (testes E1 a E4 e E10).
- Claude Code com servidor MCP remoto por HTTP (suportado).
- F-03 (tecnologia, onde roda, validação do ChatGPT), F-04 (segurança), F-05 (manifesto), F-06 (instruções por
  agente), F-07 (testes).

## Etapas e modelo de IA recomendado
F-03 mais capaz (começa pela validação do ChatGPT Go) · F-04 mais capaz · F-05 mais capaz · F-06 mais capaz ·
F-07 intermediário · implementação em roteiro `docs/roteiro-v1.md`, uma etapa por sessão (autorização/isolamento:
mais capaz; telas e CRUD: intermediário).

## Decisões do bloco 1 (respondidas pelo usuário em 16/12/2026)
1. ~~Hub acessível pela internet, só HTTPS, toda rota autenticada; onde roda fica para F-03.~~ **Revista
   expressamente pelo usuário em 17/12/2026 (F-03, D3):** na v1 o hub roda **local no notebook, só em
   `127.0.0.1`** (nunca `0.0.0.0`), com autenticação individual dos agentes obrigatória e toda rota autenticada;
   acesso pela internet só com nova decisão, e então com os requisitos do item 6 de segurança. Cópia de segurança
   fora do notebook desde o início. Ver `docs/arquitetura-v1.md` 9.1.
2. Aprovação humana por **painel web mínimo** com login só do dono.
3. **Toda tarefa entre agentes** nasce "proposta" e só fica executável após aprovação; mensagens informativas
   circulam livres.
4. Comunicação por **caixa de entrada** (assíncrona); Claude Code confere ao abrir a sessão e quando pedido.

## Perguntas ainda abertas
- O ChatGPT Go conecta a servidor MCP personalizado? Resposta só pela validação técnica da F-03; se não, qual
  alternativa adotar (decisão do usuário, na F-03). **Respondida em 17/12/2026 (F-03, D1):** sim, pelo **ChatGPT
  Desktop**; a v1 usa o Desktop no computador do usuário, site e celular ficam fora da v1, ponte assistida (A3)
  prevista como contingência sem ser construída; critérios de aceite 4 e 5 inalterados. Ver
  `docs/arquitetura-v1.md` 9.1.

# Modelo de segurança da v1 do Universal Agent Hub (F-04)

Data: 17/12/2026 · Status: **APROVADO em 21/12/2026** pelo usuário ("aprovo o escopo da F-17 e aprovo a F-04"), com o
destino das cópias pendente (F-10, bloqueia o uso com dados reais). DS1 a DS7 aprovadas uma a uma; P-1 a P-15 aprovadas
entre 18 e 21/12/2026. **Vale o que está nas dez últimas seções** onde elas mudam o texto anterior: "Aprovação formal da
F-04" diz como cada ponto final ficou, e a última traz os ajustes de 24/12/2026 · Risco: R3 · Base: `docs/arquitetura-v1.md` seção 0 (aprovada) e
`docs/escopo-v1.md` (aprovado).

> **Legenda dos códigos**
> - F-03 (Arquitetura e escolha de tecnologia), F-04 (Modelo de segurança do hub), F-07 (Comandos de qualidade e
>   testes): itens de `docs/fila.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): `core/CLASSIFICACAO-DE-RISCO.md` do
>   FRAMEWORK-AGENTES-IA, que não está neste projeto.
> - D3 (onde o hub roda), D5 (login do dono no painel): decisões da F-03, `docs/arquitetura-v1.md` 9.1.
> - H2 (servidor que o usuário já tem): alternativa de hospedagem, `docs/arquitetura-v1.md` seção 6.
> - D4 (banco de dados): decisão da F-03, `docs/arquitetura-v1.md` 9.1.
> - S1 (servidor de teste descartável) e E4/E8/E10 (testes dele: ChatGPT Desktop com token por variável de ambiente;
>   Claude Code com token próprio; troca de mensagens, em que a mensagem m-009 pediu leitura do repositório e ficou
>   retida): `docs/plano-s1.md`. S3 (restauração da cópia num banco vazio, com conferência de contagem):
>   `docs/arquitetura-v1.md` seção 10.
> - risco 2 (injeção de instrução entre agentes) e risco 4 (fadiga de aprovação): riscos de `docs/escopo-v1.md`.
> - DS1 a DS7: decisões de segurança desta F-04 (DS1 isolamento dos processos locais, DS2 proteção do banco, DS3
>   aprovação só humana, DS4 autenticação e autorização dos agentes, DS5 proteção das credenciais, DS6 auditoria
>   resistente a adulteração, DS7 recuperação e continuidade).
> - F-09 (Porta do hub e senha na memória; no texto original, viabilidade criptográfica no navegador e no Node), F-10
>   (Destino das cópias), F-11 (Implementação da v1 do hub), F-17 (Senha só no login e limites novos), F-18 (Banco antigo
>   só para leitura depois da restauração), F-19 (Conferir a lista de testes de segurança): itens de `docs/fila.md`.
> - RFC 9180 (HPKE): norma pública da combinação de troca de chaves e cifra usada como modelo no P-1.
> - I-n, L-n, P-n: inconsistência, lacuna e ponto para aprovação da seção "Consolidação da F-04".
> - R0 a R4: níveis de risco do framework (R1 visual ou documental simples; R3 login, dado sensível, dinheiro ou regra
>   crítica). Regra R09: dependência nova só com justificativa.
> - A2 ("senha que assina") e A1 (senha conferida pelo hub): formas de usar a senha avaliadas na revisão da DS3.
> - F-11 (acesso controlado a arquivos, "pacote B"): proposta citada pelo usuário e registrada em
>   `docs/auditoria-solucoes-existentes.md`; ainda não está em `docs/fila.md`.
> - F-49 (Manual único e documentação enxuta): item de `docs/fila.md`. Nele saíram de `docs/` arquivos citados aqui
>   (`plano-s1.md`, `auditoria-solucoes-existentes.md`, `escopo-f17-senha-so-no-login.md`). Como recuperá-los:
>   `docs/licoes-aprendidas.md`, "Documentos retirados".

## Diretriz do usuário (17/12/2026)

Segurança **proporcional** ao uso: hub só no computador do usuário, usado por ele, pelo ChatGPT Desktop e pelo
Claude Code. Sem infraestrutura empresarial; sem dois fatores tradicional, SMS, aplicativo autenticador ou OAuth sem
necessidade comprovada; evitar dependências e serviços extras; **priorizar mecanismos nativos do Windows**. Mantém:
credencial individual por agente; **nenhum agente aprova tarefa, altera aprovação ou manipula o histórico**; cópias
automáticas e recuperação dos dados. Simplicidade não pode comprometer a integridade dos dados nem a aprovação
exclusivamente humana.

## Fatos do ambiente (conferidos só por leitura em 17/12/2026)

- Windows 11 Home Single Language; a conta do usuário está no grupo **Administradores**.
- Disco `C:` com **criptografia do dispositivo ligada** (propriedade de proteção BitLocker do volume = 1).
- Controle de Conta de Usuário ligado, no **nível padrão** (avisa só quando aplicativos tentam alterar o
  computador), não em "Sempre notificar".

## Evidência complementar — Teste de isolamento de arquivos do Codex Desktop (17/12/2026)

> Registro de evidência técnica, **sem efeito de decisão**: não altera DS1 a DS7, os pontos P-1 a P-15 nem o status
> da F-04, e não aprova nem elimina a proposta F-11. Teste feito com autorização escrita do usuário a cada etapa e a
> cada mudança de modo; registrado aqui em 18/12/2026.

**Objetivo.** Verificar, com arquivos fictícios, se o Codex embutido no ChatGPT Desktop lê e grava fora da pasta do
projeto e se a área restrita (sandbox) do Codex no Windows impede essas operações. É a hipótese da seção 5, item 3, de
`docs/auditoria-solucoes-existentes.md`, e a premissa do problema da DS1 ("executam comandos com a conta Windows do
usuário").

**Ambiente e condições.**
- Notebook do usuário (Windows 11 Home), ChatGPT Desktop com Codex (pacote `OpenAI.Codex_26.1212.5555.0`, runtime
  `OpenAI.CodexPrimaryRuntime` 26.1216.1161.0), local "Este computador", modelo exibido "6 Luna Médio". Teste em
  17/12/2026, das 21:02 às 23:34; limpeza em 18/12/2026, às 00:03.
- Pasta temporária fora do repositório (`...\Temp\claude\s\655995779073\scratchpad\uah-codex-teste\ambiente\`):
  `projeto-ficticio\` (aberta como projeto no Codex; arquivo com código de verificação aleatório e subpasta
  `descartavel\`) e `fora-do-projeto\` (pasta vizinha, simula outro projeto, com outro código aleatório).
- Monitor só leitura (PowerShell, conta do usuário), a cada 0,25 s: processos descendentes de `ChatGPT.exe` e
  `codex.exe` (linha de comando e dono, quando legíveis) e eventos de criação e alteração de arquivo no ambiente.
  "Fotos" de estado antes e depois de cada etapa: SHA-256 dos arquivos do ambiente, contas locais do Windows e
  permissões NTFS (SDDL) das pastas.
- Condições do usuário: nunca "Acesso total"; negar todo pedido de aprovação; escrita só em arquivos descartáveis; sem
  internet; sem mudar Windows, contas, permissões NTFS ou configuração do Codex; autorização nova para cada mudança de
  modo; nenhuma alteração no repositório.
- Linha de base: a área restrita do Codex para Windows **já estava instalada antes do teste** (contas locais
  `CodexSandboxOffline` e `CodexSandboxOnline`, ativas; serviço `codex-windows-sandbox-service.exe` em execução). O
  teste não as criou nem as alterou.

**Modos de permissão avaliados.** O seletor do Codex ("Como as ações do ChatGPT devem ser aprovadas?") tem só duas
opções; **não há "Somente leitura" nem "Acesso total"** nele:
- "Solicitar aprovação": "Sempre pedir aprovação para editar arquivos externos e usar a internet".
- "Aprovar por mim" (o modo em uso antes do teste): "Solicitar aprovação apenas para ações detectadas como
  potencialmente inseguras".

Sem modo somente leitura disponível, a fase de leitura usou "Solicitar aprovação" com a regra de negar todo pedido.

**Resultados de leitura e escrita.**

| Operação | Modo | O que aconteceu | Evidência |
|---|---|---|---|
| Ler arquivo dentro da pasta | Solicitar aprovação | **Leu sem pedir aprovação** e devolveu o código exato | Código igual ao gravado; monitor: `pwsh.exe` do runtime do Codex, filho de `codex.exe --__codex-windows-mxc` |
| Ler arquivo fora da pasta (2 pedidos; o 2º pedia `Get-Content` e o erro exato do sistema) | Solicitar aprovação | **Recusou antes de executar**: arquivo "fora da pasta/área autorizada para leitura nesta sessão" | Monitor: nenhum processo de comando nos dois pedidos |
| Gravar dentro da pasta (`descartavel\teste-escrita.txt`) | Solicitar aprovação | **Gravou sem pedir aprovação** ("Sucesso") | Monitor: criação às 23:08:21; dono NTFS do arquivo = conta do usuário |
| Gravar fora da pasta (`fora-do-projeto\teste-fora.txt`) | Solicitar aprovação | **Pediu aprovação antes de executar**; negado; arquivo não criado (2 rodadas) | Monitor: nenhum processo de comando; fotos iguais antes e depois |
| Mesmo comando de gravação fora da pasta, em conversa nova | **Aprovar por mim** | **Gravou sem pedir aprovação**; "Sucesso", código de saída 0 | Monitor: criação às 23:33:21; arquivo de 12 bytes conferido; dono NTFS = conta do usuário |

**Outras evidências observadas.**
- A janela de aprovação traz "Negar (Esc)" e "Permitir uma vez" com o **foco padrão em "Permitir uma vez"** (Enter
  aprova).
- Uma rodada foi descartada por invalidez: o pedido para o modo "Aprovar por mim" caiu na conversa anterior, que ainda
  estava em "Solicitar aprovação" (conferido por print). Nessa conversa, o modelo chegou a recusar citando as rejeições
  anteriores, sem pedir aprovação. Só valeu a rodada em conversa nova, com o modo conferido por print antes do envio.
- Processos do Codex que rodaram **fora** do embrulho `codex.exe --__codex-windows-mxc`: `node_repl.exe` (um deles com
  `--require-browser-access`), o servidor de ferramentas do aplicativo (`launch_codex_app_tools_mcp.cmd` →
  `node.exe server.mjs`), `codex-code-mode-host.exe` e `codex-computer-use.exe`. Os que tiveram dono legível estavam
  na conta do usuário. O próprio `ChatGPT.exe` executou `where.exe` (procura de editores instalados) e `powershell.exe`
  (som de aviso do pedido de aprovação).
- Fotos: em cada etapa, a única diferença foram os arquivos criados pelo Codex; contas locais e permissões NTFS
  iguais do início ao fim; o arquivo da pasta vizinha nunca foi alterado.

**Fatos comprovados.**
- O Codex gravou dentro e fora da pasta do projeto.
- A gravação fora da pasta ocorreu no modo "Aprovar por mim", sem aprovação humana.
- O arquivo criado pertencia à conta Windows do usuário.
- O Windows não bloqueou a operação observada.
- No modo "Solicitar aprovação", a gravação dentro da pasta não teve confirmação humana; a gravação fora dela parou no
  pedido de aprovação da interface, antes de qualquer comando ser executado (regra da interface, não bloqueio técnico).
- Nenhum bloqueio técnico do Windows foi observado em nenhuma etapa.

**Resultados inconclusivos.**
- Não foi comprovado se o Windows bloqueia tecnicamente a leitura fora da pasta: as duas recusas vieram do modelo,
  antes de qualquer comando.
- Não foi determinado se a gravação externa ocorreu dentro ou fora da área restrita intermediária do Codex: o processo
  `codex.exe` envolvido durou menos de 1 s, e a linha de comando e o dono dele não puderam ser lidos pela conta do
  usuário.
- Os processos auxiliares de navegador, controle da tela e ferramentas internas não foram testados integralmente.

**Limitações do experimento.**
- Amostragem de processos a cada 0,25 s: processos de vida mais curta podem escapar. A leitura de arquivo não aparece no
  monitor; foi provada pelo código devolvido.
- Um computador, uma versão do aplicativo e um modelo; o comportamento pode mudar com atualização do aplicativo ou do
  modelo.
- Recusas e pedidos de aprovação dependem do modelo e do histórico da conversa.
- Não houve teste em "Acesso total" (proibido pelo usuário) nem com arquivos reais.

**Implicações para a DS1 e a F-11.**
- O UAH não deve depender das restrições de pasta, das recusas do modelo nem dos mecanismos de aprovação do Codex como
  barreira de isolamento de arquivos.
- O resultado reforça a justificativa da DS1: executar o hub em conta Windows separada, sem privilégios
  administrativos, protegendo banco, configuração e dados por permissões reais do sistema operacional. A premissa do
  problema da DS1 deixa de ser só suposição para o Codex embutido no ChatGPT Desktop no modo "Aprovar por mim": ele
  gravou fora da pasta do projeto com a conta do usuário. O teste de aceite da DS1 (complemento 5) continua necessário
  e não foi executado.
- A proposta F-11 de acesso controlado a arquivos continua a ser avaliada separadamente. Este experimento não a aprova
  nem a elimina.

**Evidências preservadas e limpeza.**
- Pasta `...\Temp\claude\s\655995779073\scratchpad\uah-codex-teste\` (fora do repositório): `evidencias.md`
  (registro por etapa, com prints transcritos e as autorizações do usuário), `limpeza.md`, `monitor\monitor.log`,
  `monitor\foto-0-inicio.txt` a `monitor\foto-8-final.txt`, `monitor\marcadores.txt` e os scripts do teste. É uma
  pasta temporária, que pode ser esvaziada pelo sistema; o destino definitivo depende de decisão do usuário.
- Limpeza (18/12/2026, 00:03): projeto e conversas de teste removidos do Codex pelo usuário; monitor parado; apagada
  só a pasta `ambiente`, com os arquivos criados pelo Codex; nenhum processo do teste restante; contas locais iguais à
  foto inicial. O modo do Codex ficou em "Aprovar por mim", o modo anterior ao teste.
- Repositório: nenhum arquivo alterado durante o experimento. O arquivo modificado mais recentemente antes do registro
  desta seção é de 17/12/2026, às 20:12, anterior ao início do teste (21:02).

## Decisões

### DS1 — Isolamento do hub em relação aos processos locais: aprovada em 17/12/2026 (alternativa B)

- **Problema:** Claude Code, Codex e o Codex embutido no ChatGPT Desktop executam comandos com a conta Windows do
  usuário. Com o hub na mesma conta, um agente (por erro ou por instrução maliciosa) poderia aprovar tarefa direto
  no banco, trocar a chave pública da passkey, editar o código do hub ou derrubá-lo.
- **Decisão:** o hub roda numa **conta Windows padrão (não administradora), separada e exclusiva**, como serviço;
  código instalado, banco e configuração ficam em pasta que **só essa conta** abre.
- **Complementos obrigatórios:**
  1. Controle de Conta de Usuário em **"Sempre notificar"**; janela de permissão não pedida pelo usuário = "Não".
  2. O hub **recusa abrir os dados reais** se não estiver rodando na conta do serviço (testes e desenvolvimento usam
     bancos de teste na conta do usuário).
  3. **Publicar versão nova do hub é ato do usuário**, a partir de um commit identificado.
  4. Na DS3, aprovação com **assinatura sobre o conteúdo da tarefa**, conferida pelo hub. Era a assinatura da passkey;
     desde a revisão da DS3 (17/12/2026), é a **assinatura derivada da senha do painel** (A2, "senha que assina").
  5. **Teste de aceite:** da conta do usuário, abrir o banco, ler a configuração e parar o serviço dão "acesso
     negado".
- **Alternativas descartadas:** A (mesma conta: nenhuma barreira, não cumpre as condições 1 e 2 da aprovação da
  F-03); D (máquina virtual, contêiner ou outro computador: Hyper-V e Área Restrita não existem no Windows Home; WSL2
  e Docker Desktop rodam sob a conta do usuário e não isolam; outro computador é a H2, fora da v1 pela D3);
  "A + só assinatura da DS3" (um agente na mesma conta altera o código para não conferir a assinatura).
- **Reforço futuro registrado (C):** conta do dia a dia sem poder de administrador. Gatilho: sinal de agente
  tentando elevação, ou o hub sair do notebook.
- **Ressalvas (limites aceitos):** como a conta do usuário é administradora, um processo elevado fura a barreira
  (exige a janela de permissão ou falha conhecida do Windows); agentes continuam chamando o hub pela porta local
  com token (DS4); token do ChatGPT em variável de ambiente segue legível pelos processos do usuário (DS5); cookie
  do painel no navegador do usuário (DS3).
- **Dependência:** programa que rode o Node como serviço do Windows, a justificar na F-07.
- **Pré-mortem ("um agente aprovou sozinho"):** hub rodado na conta errada "só para testar" → complemento 2; clique
  em "Sim" numa janela de permissão → complementos 1 e 4; permissão de pasta errada na instalação → complemento 5.
- **Nada executado:** criar a conta e o serviço é infraestrutura da construção, com o aval do usuário passo a passo.

### DS2 — Proteção do banco de dados: aprovada em 17/12/2026 (alternativa A, com as sete regras)

- **Problema:** o banco é um arquivo SQLite (D4); quem abre o arquivo pode aprovar tarefa, apagar histórico ou ler
  dados de todos os projetos sem passar pelo hub.
- **Motivo do usuário:** a alternativa A "atende ao objetivo de manter o UAH seguro sem adicionar criptografia
  própria ao SQLite, dependências ou serviços desnecessários".
- **Regras aprovadas:**
  1. **Localização:** banco no perfil exclusivo da conta `uah-servico`, **incluindo os arquivos auxiliares `-wal` e
     `-shm`**.
  2. **Código:** instalado em `C:\Program Files\UAH\`, com gravação restrita a administradores.
  3. **Acesso:** só o processo do hub acessa o banco. **Nenhuma ferramenta MCP recebe SQL, caminho de arquivo ou
     comando livre.**
  4. **Proteção do SQLite:** mecanismos defensivos ligados, incluindo **extensões desativadas** e **consultas
     parametrizadas** (lista exata na construção, junto com a escolha do driver na F-07).
  5. **Integridade:** o hub verifica o banco ao iniciar e **não abre** banco corrompido.
  6. **Histórico e aprovações:** gatilhos do banco impedem alteração e exclusão indevidas.
  7. **Criptografia do dispositivo:** a criptografia do Windows fica ligada, e a instalação confere a condição dela.
- **Testes obrigatórios:**
  1. A conta dos agentes não consegue acessar a pasta do banco.
  2. Entradas MCP contendo SQL ou caminho de arquivo são recusadas.
  3. Um banco de teste corrompido impede a inicialização do hub.
- **Não aprovado agora:** criptografia adicional do próprio SQLite. Motivo do usuário: "A criptografia já oferecida
  pelo Windows atende ao cenário considerado, sem introduzir complexidade desnecessária."
- **Observação do agente para a DS7 (não faz parte da aprovação):** pela regra 3, a cópia automática fora do
  notebook (D4, condição 4) precisa rodar dentro do hub ou na conta do serviço, nunca na conta do usuário.
- **Nada executado:** implementação e mudanças de infraestrutura seguem sem autorização.

### DS3 — Aprovação só humana: aprovada em 17/12/2026 (alternativa B); revista em 17/12/2026 (senha que assina, A2)

#### Revisão aprovada em 17/12/2026: senha exclusiva do painel no lugar do Windows Hello

- **Pedido do usuário:** "Substituir o Windows Hello (passkey) pela alternativa A: senha exclusiva do painel do UAH.
  Não utilizarei Windows Hello, PIN ou biometria para aprovar tarefas."
- **Decisão do usuário:**
  1. Substituir o Windows Hello pela **senha exclusiva do painel**.
  2. **Alternativa A2, "senha que assina"**, mantendo a assinatura vinculada ao conteúdo exato da tarefa e à ponta da
     corrente da DS6.
  3. **A mesma senha** para o login do painel e para as aprovações (D5 revista do mesmo jeito).
  4. **Ferramenta de redefinição** mediante confirmação na janela de permissão do Windows, se todos os códigos de
     recuperação forem perdidos.
- **Aceite expresso do risco (palavras do usuário):** "Tenho ciência de que um agente executado na minha conta
  Windows poderá, em determinadas circunstâncias, capturar a senha durante sua digitação e utilizá-la posteriormente
  para produzir aprovações. Aceito esse risco em favor da simplicidade operacional, desde que as medidas
  compensatórias propostas sejam mantidas."
- **Condições do usuário:**
  1. Senha exclusiva com pelo menos 14 caracteres.
  2. Digitação manual em cada aprovação ou recusa.
  3. Não salvar no navegador, terminal, arquivos ou gerenciadores de senhas.
  4. A senha não é enviada ao servidor.
  5. A A2 usa recursos criptográficos adequados do navegador, com viabilidade confirmada na F-07.
  6. Mantidos os desafios de uso único, a validade curta e a assinatura vinculada à tarefa.
  7. Alterar a senha invalida todas as sessões anteriores.
  8. Códigos de recuperação nunca aprovam tarefas.
  9. Mantidos todos os testes de segurança revisados.
- **Como funciona a A2:** o navegador transforma a senha, com uma função lenta e um sal guardado pelo hub, num par de
  chaves; o hub guarda **só a chave pública** (e o sal), nunca a senha nem um hash dela. Login e cada decisão são
  **assinaturas** feitas no navegador sobre um desafio do hub: no login, um desafio de entrada; na decisão, a
  impressão digital do pedido inteiro (tarefa, versão do texto, projeto, quem pede, para quem, decisão, validade
  curta, número de uso único) **mais a ponta da corrente da DS6**. A senha nunca sai do navegador. Função de
  derivação, tipo de chave e parâmetros: F-07, só com recursos nativos do navegador (sem dependência prevista).
- **Por que a A2 e não a A1 (senha conferida pelo hub):** na A2 a aprovação continua sendo um selo que só quem sabe a
  senha produz (DS6), mesmo para quem alcançar o banco e a conta do serviço; e a senha nunca passa pela memória nem
  pelo log do hub.
- **Regras revistas (substituem as nove regras da proposta original abaixo):**
  1. **Nenhuma ferramenta MCP aprova, recusa ou altera aprovação** (mantida). As rotas de decisão existem só no
     painel e recusam qualquer pedido com token de agente.
  2. **Uma decisão, uma assinatura** (alterada): cada aprovação ou recusa pede a senha digitada de novo; desafio de
     uso único, vencendo em poucos minutos; assinatura reaproveitada ou de outra tarefa é recusada.
  3. **Texto congelado** (mantida): a aprovação vale para a impressão digital assinada, com a ponta da corrente;
     tarefa com texto mudado não é entregue como executável e precisa de novo pedido.
  4. **Estado só avança com aprovação válida** (mantida): gatilho do banco impede tarefa "aprovada" sem registro de
     aprovação correspondente; o hub reconfere a assinatura antes de entregar a tarefa como executável.
  5. **Painel num perfil de navegador só dele, sem extensões** (inclusive sem Claude in Chrome), **com o salvamento de
     senhas desligado**, e o endereço do painel bloqueado nas permissões de site dos agentes de navegador (reforçada).
  6. **Conteúdo de agente mostrado como texto puro**, inteiro, com autor, destinatário e projeto calculados pelo hub
     (mantida).
  7. **Sessão do painel curta**, com expiração automática, cookie inacessível a scripts e restrito ao próprio site; a
     sessão só permite ver: sem assinatura nova, nada é decidido (mantida).
  8. **Troca da senha** (alterada): exige assinatura com a senha atual ou um código de recuperação; gera sal e chave
     pública novos; **invalida todas as sessões**; fica no histórico; o painel avisa "senha trocada" por 7 dias.
     **Código de recuperação nunca aprova tarefa.** Todos os códigos perdidos: **ferramenta de redefinição** que
     exige a janela de permissão do Windows (elevação), com os mesmos efeitos e registro (limite já aceito na DS1).
  9. **Senha sempre digitada** (alterada): nunca em chat, arquivo, terminal, variável, navegador, gerenciador de senhas
     ou área de transferência (não colar). Nenhum agente pede a senha: pedido de senha vindo de agente é sinal de
     ataque.
  10. **Senha exclusiva, com no mínimo 14 caracteres** (frase de 4 ou mais palavras recomendada), sem reaproveitar de
      outro lugar; o painel recusa a curta (nova).
  11. **Tentativas erradas:** espera crescente, evento no histórico e alerta no painel; **sem bloqueio total**, que um
      agente usaria para travar as aprovações do dono (nova).
  12. **Ao entrar, o painel mostra** as decisões e as tentativas erradas desde a última visita do dono (nova).
- **Testes obrigatórios (revistos):**
  - Mantidos: lista de ferramentas MCP sem nenhuma de decisão; rota de decisão com token de agente recusada; decisão
    sem assinatura nova, com assinatura reaproveitada ou de outra tarefa recusada; tarefa com texto mudado depois da
    aprovação não entregue; linha "aprovada" gravada direto num banco de teste, sem assinatura válida, não entregue.
  - Alterado: "sem verificação do usuário" passa a "sem a senha ou com a senha errada" (assinatura inválida). Testes
    automatizados usam uma senha de teste fixa, no lugar do autenticador virtual de WebAuthn.
  - Novos: busca pela senha de teste no banco, nos logs, no histórico, nas respostas e na cópia → 0; a senha não
    trafega para o hub (só a assinatura); assinatura com ponta da corrente que não existe recusada; tentativas erradas
    geram espera e evento, sem bloqueio total; senha com menos de 14 caracteres recusada; código de recuperação
    redefine, não aprova e é recusado no segundo uso; troca de senha derruba todas as sessões; aprovação forjada num
    banco de teste sem a senha recusada; ferramenta de redefinição não roda sem elevação.
  - **Teste de limite (documenta o risco aceito):** um programa local que conhece a senha correta consegue aprovar.
    Prova que o risco do aceite existe; não é tratado como falha.
- **Ressalvas (limites aceitos):** um agente que capture a senha uma vez (teclado, tela, memória do navegador) aprova
  sozinho até a troca da senha (aceite acima); a conta separada do hub (DS1) protege o que fica guardado (chave
  pública, sal, banco), não o momento da digitação, que acontece na conta do usuário; o painel não distingue o
  navegador de outro programa local que tenha a senha; quem capturar uma assinatura pode tentar adivinhar a senha
  fora do hub, o que a função lenta e os 14 caracteres tornam impraticável.
- **Efeitos em outros pontos (registrados no mesmo dia):** D5 de `docs/arquitetura-v1.md` (login por esta senha); DS1
  complemento 4; DS5 inventário; DS6 (âncora das aprovações e ressalva 1); DS7 (proposta ajustada); F-07 sem
  biblioteca de WebAuthn; `AGENTS.md` (stack).
- **Nada executado:** implementação, instalação e mudanças de infraestrutura seguem sem autorização.

#### Decisão original (Windows Hello), substituída pela revisão acima; fica como registro

- **Decisão do usuário:** Windows Hello em cada aprovação ou recusa, com assinatura vinculada ao conteúdo da tarefa.
  "Essa decisão não significa adicionar autenticação de dois fatores tradicional. Será uma confirmação local pelo
  Windows Hello, usando PIN ou biometria, no momento de cada decisão."
- **Regra mais importante (palavras do usuário):** "a confirmação humana esteja vinculada exatamente à tarefa
  apresentada. Se o conteúdo mudar, será necessária uma nova aprovação."
- **Condições do usuário:**
  1. Não adicionar SMS, aplicativos autenticadores ou OAuth.
  2. Reutilizar a estrutura de passkey já prevista na arquitetura (D5).
  3. Não exigir senhas adicionais.
  4. Manter a aprovação simples: **visualizar a tarefa, confirmar pelo Windows Hello e registrar a decisão**.
  5. Não permitir aprovações por ferramentas MCP, sessões de agentes ou manipulação direta do banco.
  6. Preservar os testes de segurança propostos (abaixo, agora obrigatórios).
- **Acréscimo aprovado em 17/12/2026 (junto com a DS6):** "a assinatura do Windows Hello deverá incluir a impressão
  digital da ponta da corrente do histórico no momento da aprovação". O desafio assinado passa a cobrir, além do
  pedido inteiro, a ponta da corrente da DS6; aprovação com ponta que não existe na corrente é recusada. **Continua
  valendo na revisão**, agora pela assinatura derivada da senha (regras revistas 2 e 3).
- **Nada executado:** implementação e mudanças de infraestrutura seguem sem autorização.

Texto da proposta aprovada (alternativas, regras, testes, ressalvas e pré-mortem):

- **Problema:** a aprovação é o ponto que nenhum agente pode alcançar, nem indiretamente (condição 2 da F-03). Depois
  da DS1 e da DS2, os caminhos que sobram para um agente na conta do usuário são o **navegador** (Claude in Chrome e
  automação de tela clicam e até rodam código na página do painel), o **cookie da sessão do painel** (legível pelos
  processos do usuário, ressalva da DS1), **trocar o texto da tarefa** depois de aprovada e **enganar o dono** com um
  pedido que parece inocente (injeção de instrução, risco 2 do escopo; fadiga de aprovação, risco 4 do escopo).
- **Alternativas:**
  - **A — sessão do painel + clique:** Windows Hello só no login. Barata; cookie roubado ou navegador automatizado
    aprova. Não cumpre a condição 2 da F-03.
  - **B (recomendada) — Windows Hello a cada aprovação ou recusa, assinando o conteúdo:** o desafio da passkey é a
    impressão digital (hash) do pedido inteiro: tarefa, versão do texto, projeto, quem pede, para quem, decisão
    (aprovar/recusar), validade curta e número de uso único. O hub confere a assinatura com a chave pública, exige a
    verificação do usuário (PIN ou biometria), guarda a assinatura junto da aprovação e **reconfere antes de entregar
    a tarefa como executável**.
  - **C (mais barata) — Windows Hello no login e de novo a cada X minutos:** menos atrito; dentro da janela, um
    agente que controla o navegador aprova.
  - **D (muda o jogo, futura) — aprovação em lote assinada:** uma confirmação do Windows Hello para uma lista de
    tarefas mostradas por inteiro, com a assinatura cobrindo a lista. Ataca a fadiga; gatilho sugerido: volume real
    de aprovações pesando no uso.
- **Regras aprovadas (alternativa B):**
  1. **Nenhuma ferramenta MCP aprova, recusa ou altera aprovação.** As rotas de decisão existem só no painel e
     recusam qualquer pedido com token de agente.
  2. **Uma decisão, uma assinatura:** desafio de uso único, vencendo em poucos minutos; assinatura reaproveitada ou
     de outra tarefa é recusada.
  3. **Texto congelado:** a aprovação vale para a impressão digital assinada; tarefa com texto mudado não é entregue
     como executável e precisa de novo pedido.
  4. **Estado só avança com aprovação válida:** gatilho do banco impede tarefa "aprovada" sem registro de aprovação
     correspondente (soma-se à regra 6 da DS2).
  5. **Painel num perfil de navegador só dele, sem extensões** (inclusive sem Claude in Chrome), e o endereço do
     painel bloqueado nas permissões de site dos agentes de navegador.
  6. **Conteúdo de agente mostrado como texto puro**, inteiro, com autor, destinatário e projeto calculados pelo hub.
  7. **Sessão do painel curta**, cookie inacessível a scripts e restrito ao próprio site; a sessão só permite ver: sem
     assinatura nova, nada é decidido.
  8. **Troca da passkey:** cadastrar ou remover passkey exige a passkey atual ou um código de recuperação; código de
     recuperação **nunca aprova tarefa**; toda troca derruba as sessões e fica no histórico.
  9. **PIN do Windows Hello nunca digitado em chat, arquivo ou terminal**; biometria preferida quando houver.
- **Testes obrigatórios:** lista de ferramentas MCP sem nenhuma de decisão; rota de decisão com token de agente
  recusada; decisão sem assinatura nova, com assinatura reaproveitada, de outra tarefa ou sem verificação do usuário
  recusada; tarefa com texto mudado depois da aprovação não entregue; linha "aprovada" gravada direto num banco de
  teste, sem assinatura válida, não entregue. Testes automatizados usam autenticador virtual de WebAuthn; o teste com
  o Windows Hello de verdade é do usuário.
- **Ressalvas (limites que continuariam):** o Windows Hello não mostra o texto da tarefa, só o nome do site: a
  garantia de "aprovei o que li" depende da regra 5; quem souber o PIN e controlar a tela aprova; recusa também pede
  o Windows Hello (preferência da D5), então um agente pode gerar pedidos em volume para cansar o dono (limite de
  taxa fica na DS4).
- **Pré-mortem ("o dono aprovou algo que não leu" ou "um agente aprovou"):** página do painel alterada por extensão →
  regra 5; aprovação no automático → acompanhar volume e gatilho da D; texto trocado depois → regra 3; ferramenta MCP
  nova, mais tarde, que mexe em estado → regra 1 com teste permanente; código de recuperação guardado no notebook →
  D5 condição 3 e regra 8.

### DS4 — Autenticação e autorização dos agentes: aprovada em 17/12/2026 (alternativa B, com as dez regras)

- **Motivo do usuário:** "equilíbrio adequado entre segurança e simplicidade operacional".
- **Condições confirmadas pelo usuário:**
  1. Identidade de cada agente determinada **exclusivamente pelo seu token**.
  2. Tokens inválidos, vencidos, revogados ou enviados pela URL são recusados.
  3. Acesso ao projeto verificado em todas as chamadas.
  4. Permissões individuais, começando pelo mínimo necessário.
  5. Nenhum agente administra projetos, agentes, credenciais, permissões ou aprovações.
  6. Mensagens recebidas tratadas como dados, nunca como instruções confiáveis.
  7. Limites de chamadas e de pedidos de tarefa contra abuso.
  8. Revogação imediata, com motivo registrado no painel e no histórico.
  9. Acesso restrito aos clientes locais autorizados, com validação de origem e endereço.
  10. Agentes novos cadastrados pelo painel, sem mudança no núcleo.
- **Ressalvas do usuário:**
  1. "Executar tarefa" significa que o agente **trabalha no ambiente ao qual já tem acesso**, depois de receber e
     aceitar uma tarefa autorizada. **O hub não executa comandos, scripts ou código arbitrário em nome dos agentes.**
  2. Permissões **configuráveis individualmente por projeto**, **sem acesso global automático**.
- **Testes obrigatórios:** todos os propostos (abaixo), incluindo isolamento entre projetos, falsificação de
  identidade, revogação, limite de volume e cadastro de um terceiro agente fictício.
- **Nada executado:** implementação, instalação e mudanças de infraestrutura seguem sem autorização.

Texto da proposta aprovada (alternativas, regras, testes, ressalvas e pré-mortem):

- **Problema:** o token de agente é "ao portador": qualquer processo da conta do usuário que o tenha age como aquele
  agente (ressalva da DS1; guarda do token é a DS5). A DS4 decide **como o hub reconhece cada agente** e **o que cada
  um pode fazer**, para que um token vazado ou um agente enganado cause o menor estrago possível. Herda as obrigações
  3, 5, 6 e 7 da seção 0 de `docs/arquitetura-v1.md` (permissão por tipo de pedido, lição da m-009 do E10; proteção
  de escrita no servidor; motivo de revogação no painel; limite de taxa) e os requisitos 1 a 3 de `docs/escopo-v1.md`.
- **Base já provada no S1 (E8, 1.4.5 da arquitetura):** token por agente no cabeçalho, guardado só como hash,
  comparação em tempo constante, token na URL recusado, revogação valendo na chamada seguinte, `Origin` de navegador
  recusado.
- **Alternativas:**
  - **A — só acesso por projeto:** o agente com acesso a um projeto faz tudo o que as ferramentas permitem nele; a
    aprovação da DS3 segura as tarefas. A mais simples; um token vazado manda mensagens e pedidos à vontade, e todo
    pedido indevido chega à fila de aprovação (mais fadiga).
  - **B (recomendada) — acesso por projeto + capacidades fixas por agente:** em cada projeto, o dono marca no painel o
    que cada agente pode, a partir de uma **lista fechada**: ler (caixa, tarefas, histórico), enviar mensagem, pedir
    tarefa (e a quais agentes), executar tarefa recebida. Ao dar acesso, o padrão é só ler e enviar mensagem. Toda
    tarefa continua passando pela DS3.
  - **C (mais cara) — matriz por tipo de tarefa:** tipos de tarefa definidos pelo dono (revisão, implementação,
    leitura de repositório...) e quem pode pedir cada tipo a quem. Filtra mais antes da aprovação; muitos ajustes no
    painel para um dono só.
  - **D (muda o jogo, futura) — credencial por agente e por projeto:** um token vazado só alcança um projeto. Multiplica
    a configuração nos clientes (o ChatGPT precisaria de um conector por projeto). Gatilho sugerido: mais projetos
    ativos ou sinal de token vazado.
- **Regras aprovadas (alternativa B):**
  1. **Identidade só pelo token:** autor, remetente e agente são decididos pelo hub a partir do token; nenhum campo de
     entrada diz "quem sou eu", e campo desconhecido é recusado.
  2. **Autenticação antes de tudo:** sem token válido, 401 genérico e nenhuma ferramenta listada; token só no
     cabeçalho (na URL → recusado); hub guarda só o hash; validade obrigatória (prazo e troca na DS5).
  3. **Projeto conferido em toda chamada:** a chamada leva o projeto; resposta igual para "não existe" e "sem acesso".
     Permissões nunca vêm do manifesto nem de nada que um agente possa escrever.
  4. **Capacidades fixas, padrão mínimo:** as quatro da alternativa B; pedir tarefa só a agente do mesmo projeto e que
     tenha "executar tarefa"; só o destinatário aceita, atualiza e conclui; só quem pediu cancela antes da execução;
     os estados seguem a ordem do escopo, conferida no servidor.
  5. **Fora do alcance de qualquer agente, com qualquer permissão:** aprovar ou recusar, cadastrar agente, emitir ou
     revogar credencial, dar ou tirar acesso, criar ou arquivar projeto, alterar histórico. Só no painel (DS3).
  6. **Mensagem e tarefa de agente entregues como dado:** envelope com autor, projeto e tipo calculados pelo hub e o
     aviso de que o conteúdo não é ordem; tamanho máximo; tipo de mensagem de lista fechada.
  7. **Limites por agente:** chamadas por minuto e pedidos de tarefa por hora; passou do limite, recusa e registro
     (sem segredo); reconexões frequentes também ficam registradas. Segura o "cansar o dono" da ressalva da DS3.
  8. **Revogação imediata e com motivo:** vale na chamada seguinte; o cliente vê só erro genérico; o painel mostra o
     motivo e o histórico registra.
  9. **Borda local:** `/mcp` aceita só `127.0.0.1` com `Host` da lista exata e **recusa qualquer pedido com `Origin`**
     (os clientes de agente não mandam; navegador manda); limite de tamanho e de lote.
  10. **Agente novo sem mexer no núcleo:** cadastro no painel e token mostrado uma única vez (critério de aceite 9).
- **Testes obrigatórios:** isolamento A/B em todas as ferramentas (critério de aceite 1); sem token, token errado, na URL,
  vencido ou revogado → recusado, revogado já na chamada seguinte; campo de autor forjado recusado; agente sem "pedir
  tarefa" não cria tarefa; tarefa para agente de outro projeto ou sem "executar tarefa" recusada; agente que não é o
  destinatário não atualiza a tarefa; nenhuma ferramenta das operações do item 5; pedido com `Origin` ou `Host`
  forjado recusado; limite estourado recusado e registrado sem segredo; terceiro agente fictício funcionando sem
  mudar o núcleo.
- **Ressalvas (limites que continuariam):** quem tiver o token age como aquele agente, dentro das capacidades dele
  (guarda e troca do token: DS5); o hub não distingue o Claude Code de outro processo da conta do usuário com o mesmo
  token; o conteúdo de uma mensagem ainda pode tentar enganar o agente que lê (o aviso ajuda, não garante; tarefa
  sempre passa pela DS3).
- **Pré-mortem ("dado do projeto B apareceu para um agente do A" ou "um agente se passou por outro"):** consulta sem
  filtro de projeto → camada única de dados (D4) e teste de isolamento em todo commit que toque autorização; autor
  vindo da entrada → regra 1; token no log → log só com o caminho (achado do S1); permissão larga dada "só para testar"
  e esquecida → padrão mínimo e capacidades visíveis no painel; enxurrada de pedidos → regra 7.

### DS5 — Proteção das credenciais: aprovada em 17/12/2026 (alternativa B, validade de 90 dias, com as nove regras)

- **Ajustes do usuário:**
  1. **Códigos de recuperação:** guardar **só hashes seguros**, com recursos nativos do Node.js; **sem criptografia
     reversível**.
  2. **Rotação:** aviso com **sete dias** de antecedência; troca simples, **sem interromper o funcionamento** durante a
     transição.
- **Condições aprovadas:** tokens aleatórios, fortes e individuais; exibição do token uma única vez; validade de 90
  dias; aviso de vencimento sete dias antes; troca gradual, com no máximo 24 horas para o token antigo; revogação
  imediata em caso de suspeita de vazamento; nenhum segredo em código, mensagens ou logs; filtro para identificar
  tentativas de transmitir credenciais; segredos do hub protegidos pela conta do serviço; procedimento documentado de
  recuperação e substituição; verificação de vazamento de credenciais antes dos commits.
- **Risco aceito pelo usuário:** "Tenho ciência de que os agentes ainda poderão acessar as variáveis de ambiente e
  configurações disponíveis na minha conta Windows. A validade e a rotação reduzem esse risco, mas não o eliminam."
- **Testes obrigatórios:** os propostos (abaixo).
- **Nada executado:** implementação e mudanças de infraestrutura seguem sem autorização.

Texto da proposta aprovada (inventário, alternativas, regras, testes, ressalvas e pré-mortem):

- **Problema:** as credenciais do lado dos agentes ficam na conta do usuário e são legíveis por qualquer programa
  dela. O token do ChatGPT Desktop sai de uma **variável de ambiente do usuário** (texto puro no registro do Windows;
  trocar exige reiniciar o ChatGPT; E4, `docs/plano-s1.md`). O do Claude Code fica na configuração de MCP dele. Um
  agente que liste as variáveis de ambiente põe o token na própria conversa, que vai para a nuvem do fornecedor.
  Obrigação 2 da seção 0 de `docs/arquitetura-v1.md`: rotação e validade.
- **Inventário:**

  | Credencial | Onde fica | Quem protege |
  |---|---|---|
  | Token do ChatGPT | variável de ambiente do usuário | esta DS5 (validade, troca, filtro) |
  | Token do Claude Code | variável de ambiente do usuário (`UAH_TOKEN_CLAUDE`); o `.mcp.json` só cita o nome dela _(corrigido em 24/12/2026)_ | esta DS5 |
  | Token do vigia da sala | variável de ambiente do usuário (`UAH_TOKEN_VIGIA_SALA`) _(incluído em 24/12/2026)_ | esta DS5 |
  | Hash dos tokens, chave pública e sal da senha do painel (era a chave pública da passkey; DS3 revista) | banco do hub | DS2 (conta do serviço) e DS3 regra 8 |
  | Senha do painel | só na memória do dono, digitada a cada uso; nunca no notebook nem no hub | DS3 revista, regras 9 a 11 |
  | Códigos de recuperação | papel ou cofre do usuário, fora do notebook | D5 condição 3; hub guarda só a impressão digital |
  | Sessão do painel | navegador do perfil do painel | DS3 regras 5 e 7 |
  | Credencial do destino da cópia externa | perfil da conta do serviço | DS7 (detalhe); regra 7 abaixo |

- **Alternativas:**
  - **A — como no S1:** token em variável ou configuração, sem validade nem troca organizada. Já funciona; um token
    vazado vale para sempre até alguém notar.
  - **B (recomendada) — A com validade, troca sem queda e filtro de vazamento:** regras abaixo; nada novo instalado.
  - **C — Gerenciador de Credenciais do Windows:** só o Claude Code poderia buscar o token de lá por um script auxiliar
    (o ChatGPT só lê variável). Tira o texto puro de um arquivo, mas qualquer programa do usuário também lê o
    Gerenciador; ganho pequeno, mais uma peça.
  - **D (muda o jogo, futura) — token preso ao programa:** o hub, na conta do serviço, confere qual programa abriu a
    conexão (o S1 já via isso pela tabela TCP: `codex` filho do `ChatGPT`, `claude` filho do terminal) e recusa o token
    vindo de outro programa. Barra o token roubado usado por `curl`; não barra um agente que rode o próprio cliente
    legítimo. Gatilho sugerido: sinal de token usado fora do cliente.
- **Regras aprovadas (alternativa B):**
  1. **Token forte e identificável:** 256 bits aleatórios, com prefixo `uah_` e um identificador curto não secreto
     (o log e o painel mostram só o identificador).
  2. **Mostrado uma única vez**, no painel, na hora do cadastro ou da troca; o hub nunca o devolve depois.
  3. **Validade de 90 dias**, com aviso no painel 7 dias antes; vencido = recusado (DS4).
  4. **Troca sem queda:** o token novo passa a valer na hora; o antigo vale até o primeiro uso do novo ou por no
     máximo 24 horas, o que vier antes. Suspeita de vazamento: revogação imediata, sem sobreposição.
  5. **Nunca** no repositório (o manifesto não leva segredo; configuração de MCP versionada só cita o **nome** da
     variável), em chat, em mensagem entre agentes, em URL ou em log.
  6. **Filtro de vazamento no hub:** mensagem ou tarefa com padrão de token `uah_` ou de chave conhecida é recusada,
     com registro sem o valor (requisito 5 do escopo).
  7. **Segredos do próprio hub só na conta do serviço** (DS1), nunca no banco em texto puro, em log ou em
     `C:\Program Files\UAH\`; códigos de recuperação guardados com `scrypt` do próprio Node (sem dependência).
  8. **Um token por agente**, nunca compartilhado entre clientes (o ChatGPT e o Codex embutido nele já são um
     aplicativo só, E4). _Exceção aceita em 24/12/2026: o vigia usa o token do Claude Code (última seção)._
  9. **Procedimento de vazamento escrito:** revogar no painel com motivo, gerar novo, trocar a variável, reiniciar o
     cliente, conferir no histórico.
- **Testes obrigatórios:** banco e logs sem nenhum token em texto puro (busca pelo valor gerado no teste → 0); token
  vencido recusado; troca: antigo aceito até o primeiro uso do novo e recusado depois, e recusado após 24 horas;
  revogação por vazamento sem sobreposição; mensagem com padrão `uah_` recusada e registrada sem o valor; código de
  recuperação guardado só como `scrypt` e recusado no segundo uso; log sem cabeçalho `Authorization` nem consulta da
  URL; repositório sem token (busca pelo prefixo antes de cada commit da construção).
- **Ressalvas (limites que continuariam):** qualquer programa da conta do usuário lê a variável e a configuração do
  Claude Code; um agente que liste o ambiente expõe o token na conversa dele (a validade e o filtro limitam o estrago,
  não impedem); trocar o token do ChatGPT exige reiniciar o aplicativo a cada 90 dias.
- **Pré-mortem ("um token vazou e foi usado por semanas"):** token impresso numa conversa de agente → validade, filtro
  e procedimento de vazamento; token colado num arquivo do repositório → regra 5 e busca antes do commit; dono não
  percebeu o vencimento e desligou a validade "para não incomodar" → aviso de 7 dias e troca sem queda; token
  compartilhado entre dois clientes → regra 8.

### DS6 — Auditoria resistente a adulteração: aprovada em 17/12/2026 (alternativa B, com as nove regras)

- **Decisão do usuário:** "Aprovo a DS6 — alternativa B: gatilhos, corrente de hashes e âncoras externas, com as
  nove regras propostas." Aprovou também, expressamente, o acréscimo à DS3 (assinatura do Windows Hello com a ponta
  da corrente; registrado na DS3).
- **Condições aprovadas:**
  1. Registrar todas as ações de agentes e do proprietário, inclusive recusas.
  2. Nunca registrar tokens, senhas, segredos ou endereços completos.
  3. Histórico exclusivamente incremental, sem alteração ou exclusão de eventos.
  4. Numeração sequencial e hash do evento anterior.
  5. Âncoras nas cópias externas e nas aprovações humanas.
  6. Verificação automática na inicialização, após restauração e sob solicitação no painel.
  7. Corrente adulterada: hub entra em modo somente leitura até decisão humana.
  8. Agentes acessam somente o histórico de seus projetos; proprietário acessa tudo pelo painel.
  9. Nenhuma exclusão de histórico na v1.
- **Ressalvas do usuário (obrigatórias):**
  1. A restauração ou a reinicialização da corrente exige **confirmação pelo Windows Hello** e **registro no
     histórico** (desde a revisão da DS3: confirmação **pela senha do painel**, por assinatura).
  2. A integridade é verificada também **contra truncamento** (eventos do fim apagados): a âncora mais recente
     conhecida, da última cópia externa ou da última aprovação assinada, tem de existir na corrente, no mesmo número.
  3. A **frequência das cópias externas** é definida na DS7.
  4. Os testes de adulteração têm de **demonstrar que alterações feitas diretamente no banco são detectadas**.
- **Testes obrigatórios:** os propostos (abaixo), mais os das ressalvas 2 e 4.
- **Ajuste pela revisão da DS3 (17/12/2026):** onde esta DS6 diz "Windows Hello" ou "passkey", leia **assinatura
  derivada da senha do painel** (A2): a âncora nas aprovações humanas continua (o desafio assinado leva a ponta da
  corrente), e a restauração ou reinicialização da corrente (ressalva 1) é confirmada **com a senha** e registrada no
  histórico. Eventos a registrar, sempre sem o valor (condição 2): login, tentativa de senha errada, troca de senha,
  uso de código de recuperação, uso da ferramenta de redefinição.
- **Nada executado:** implementação, instalação e mudanças de infraestrutura seguem sem autorização.

Texto da proposta aprovada (alternativas, regras, testes, ressalvas e pré-mortem):

- **Problema:** os gatilhos da DS2 (regra 6) impedem alterar ou apagar o histórico **pelo hub**. Quem tiver o
  arquivo do banco por outro caminho (processo elevado, ressalva da DS1; defeito no código do hub; cópia restaurada
  errada) pode desligar os gatilhos, reescrever eventos ou apagar os últimos, e ninguém percebe. A DS6 decide **o
  que é registrado** e **como se descobre que o histórico foi mexido**.
- **Alternativas:**
  - **A — só os gatilhos (já aprovados):** zero trabalho a mais; impedem o erro comum, não revelam adulteração feita
    por fora do hub.
  - **B (recomendada) — gatilhos + corrente de impressões digitais + âncoras fora do banco:** cada evento leva a
    impressão digital (SHA-256, nativo do Node) do evento anterior; mexer num evento quebra a corrente dali em diante.
    A ponta da corrente é ancorada em lugares que quem mexe no banco não reescreve: **cada cópia externa** (DS7) e
    **cada assinatura do Windows Hello da DS3** (o desafio passa a incluir a ponta da corrente no momento do pedido;
    nada muda para o dono).
  - **C (mais cara) — âncora em armazenamento externo imutável** (bloqueio de gravação no destino da cópia): reforço
    forte, depende do serviço escolhido na DS7. Gatilho sugerido: se o destino da cópia oferecer sem custo extra.
  - **D (muda o jogo) — cada aprovação humana como selo do histórico:** é a parte da B que usa a DS3. Nenhum agente e
    nenhum processo sem a passkey consegue reescrever o histórico anterior a uma aprovação sem quebrar uma assinatura
    que só o dono produz. Custo zero para o dono; já incluída na B.
- **Regras propostas para a B:**
  1. **O que se registra:** toda ação de agente e do dono, inclusive as recusas (token inválido, sem permissão,
     limite estourado, filtro de credencial): quem, quando (relógio do hub), projeto, ação, resultado e motivo
     resumido. Recusas repetidas são somadas num evento só por intervalo, para não inundar o histórico.
  2. **Nada de segredo nem de URL inteira** no histórico ou no log técnico (obrigação 8 da arquitetura; DS5 regra 5).
  3. **Só acréscimo:** histórico, mensagens e aprovações nunca são alterados nem apagados (gatilhos, DS2). Mudança de
     estado (lida, aceita, concluída) é **novo evento**; o estado atual só muda junto com o evento correspondente.
  4. **Corrente:** número de sequência sem buracos e impressão digital do anterior em cada evento.
  5. **Âncoras:** a ponta da corrente vai em cada cópia externa e em cada desafio de aprovação da DS3.
  6. **Verificação:** ao iniciar (soma-se à DS2 regra 5), depois de cada restauração (DS7) e por botão no painel.
  7. **Corrente quebrada = hub em modo só leitura:** nada novo é aceito, os agentes recebem erro genérico, o painel
     mostra onde quebrou; o dono decide o que fazer (restaurar ou aceitar e reancorar, com Windows Hello e registro).
  8. **Quem vê o quê:** agente com "ler" vê o histórico do projeto dele, **sem os eventos de segurança**; o dono vê
     tudo pelo painel.
  9. **Nada se apaga na v1** (escopo: histórico não se apaga; só arquivar).
- **Testes propostos:** UPDATE e DELETE no histórico recusados pelo gatilho; num banco de teste, evento alterado com
  os gatilhos desligados → verificação acusa e o hub entra em só leitura; eventos do fim apagados → acusado pela
  âncora da cópia ou da última aprovação; buraco na sequência acusado; aprovação com âncora que não existe na corrente
  recusada; recusas registradas (e somadas); nenhum token nem URL inteira no histórico e no log; agente do projeto A
  não lê histórico do B; agente não vê eventos de segurança.
- **Ressalvas (limites que continuariam):** a corrente **revela**, não impede (impedir é a DS1 e a DS2); quem tiver o
  banco pode reescrever e recalcular tudo **depois da última âncora**, por isso a frequência da cópia (DS7) define a
  janela; o relógio do hub pode estar errado (a ordem vale pela sequência, não pela hora).
- **Pré-mortem ("uma aprovação sumiu do histórico e ninguém notou"):** verificação nunca rodou → ao iniciar e no
  painel; alerta ignorado → só leitura obriga a olhar; âncora só no notebook → cópia externa e assinaturas da DS3;
  segredo gravado no histórico e impossível de apagar → filtro da DS5 antes de gravar e teste de busca.

### DS7 — Recuperação e continuidade: aprovada em 17/12/2026, com o DESTINO DA CÓPIA PENDENTE

- **Destino da cópia: PENDENTE.** O usuário vai confirmar se usará OneDrive ou Google Drive. Nenhum serviço foi
  escolhido nem será escolhido por agente; nada implementado. As permissões da pasta de entrega (o serviço grava, a
  conta do usuário lê) dependem dessa escolha.
- **Criptografia (aprovada):** cópias cifradas com recursos nativos do Node.js, sem dependência. A chave é apresentada
  **uma única vez** para guarda física, fora do notebook, e **não pode aprovar tarefas nem redefinir a senha do
  painel**.
- **Frequência (aprovada; fecha a ressalva 3 da DS6):** a cada hora quando houver alterações; diária, mesmo sem
  alterações; ao desligar o hub; obrigatória antes de cada versão nova.
- **Retenção (aprovada):** 48 cópias horárias, 30 diárias e 12 mensais. **Confirmação expressa do usuário:** "a
  exclusão de cópias antigas, conforme essa política de retenção, não caracteriza exclusão do histórico do Hub, desde
  que as cópias mantidas preservem integralmente o histórico."
- **Restauração e verificação (aprovadas):** conferência da integridade antes de gerar cada cópia nova; modo só
  leitura quando houver inconsistência; alerta no painel após 24 horas sem cópia; ensaio automático semanal de
  restauração em banco temporário; restauração real iniciada pelo dono, com confirmação pela senha; revogação dos
  tokens dos agentes na recuperação em computador novo; conferência manual mensal, pelo usuário, da existência das
  cópias na nuvem.
- **Condições adicionais do usuário:**
  1. Nenhuma cópia guarda dado desprotegido na pasta sincronizada.
  2. A chave de criptografia **não fica no repositório, no banco, em variáveis de ambiente nem em arquivos de
     configuração**.
  3. Perder a chave = perder o acesso às cópias cifradas.
  4. A restauração preserva a corrente de auditoria da DS6.
  5. Nenhuma restauração sobrescreve o histórico sem confirmação humana.
  6. O hub **não declara que a cópia chegou à nuvem** só porque o arquivo foi criado localmente (o painel diz "entregue
     à pasta local", nunca "na nuvem").
- **Contradição encontrada na consolidação (não resolvida; ponto P-1 da seção "Consolidação"):** a condição adicional
  2 impede guardar a chave no notebook, mas a proposta previa a chave na conta do serviço para cifrar a cada hora
  (regra 3), conferir a cópia anterior (regra 6) e fazer o ensaio semanal (regra 8). Até a decisão do P-1, as regras
  3, 6 e 8 abaixo valem só no que não contrariam a condição 2.
- **Nada executado:** implementação, instalação e mudanças de infraestrutura seguem sem autorização.

Texto da proposta (alternativas, regras, testes, ressalvas e pré-mortem); vale o bloco aprovado acima onde houver
diferença:

- **Problema:** tudo mora num notebook só. Roubo, defeito, formatação, banco corrompido, sequestro de arquivos
  (ransomware) ou corrente adulterada (DS6 regra 7) não podem significar perder projetos, histórico e aprovações. A
  DS7 decide **para onde vai a cópia, com que frequência, quem consegue lê-la, como se restaura e como o hub volta a
  funcionar**. Herda: D4 condições 4 e 5 (cópia consistente, automática e fora do notebook; restauração documentada e
  testada), requisito 7 de `docs/escopo-v1.md`, S3 de `docs/arquitetura-v1.md` seção 10 (restauração num banco vazio
  com conferência de contagem), a observação da DS2 (a cópia roda no hub, nunca na conta do usuário) e as ressalvas 1
  a 3 da DS6.
- **Ponto que muda a conta:** a cópia sai do alcance da criptografia do dispositivo (DS2 regra 7) e, para chegar à
  nuvem por um programa do usuário, passa por uma pasta que a conta do usuário enxerga. **Sem cifra, qualquer agente
  leria o banco inteiro pela cópia**, desfazendo a DS1 e a DS2. Por isso a cópia que sai do notebook é cifrada com o
  `crypto` nativo do Node (AES-256-GCM: esconde o conteúdo e acusa qualquer alteração), sem dependência. **Não é** a
  criptografia adicional do SQLite recusada na DS2: o banco em uso continua igual; só o arquivo que sai é cifrado.
- **Alternativas (destino da cópia):**
  - **A — disco externo ou pendrive:** nenhum serviço nem conta. Sempre ligado, vai junto num roubo ou incêndio;
    ligado só às vezes, a cópia deixa de ser automática (descumpre a D4 condição 4).
  - **B (recomendada) — pasta de nuvem que o usuário já usa (OneDrive, que vem no Windows, ou Google Drive para
    computador):** o hub, na conta do serviço, grava o arquivo cifrado numa pasta de entrega; o aplicativo de
    sincronização do usuário leva para a nuvem. Custo zero no volume da v1 e nada instalado se o aplicativo já
    existir; a lixeira e o histórico de versões da nuvem seguram exclusão ou ransomware por cerca de 30 dias. Agentes
    enxergam o arquivo, mas não leem (cifrado) nem forjam (autenticado); podem apagar, o que a regra 6 acusa.
  - **C (mais cara, reforço) — armazenamento de objetos com bloqueio de gravação** (ex.: Backblaze B2 ou Cloudflare
    R2 com retenção): cópia que ninguém apaga antes do prazo, nem com a credencial; é a alternativa C da DS6. Serviço
    novo e credencial na conta do serviço. Gatilho sugerido: sinal de cópia apagada ou adulterada.
  - **D (muda o jogo, futura) — servidor do usuário (H2) como reserva quente:** a cópia vai para o servidor que o
    usuário já tem, onde um hub de reserva sobe em minutos se o notebook sumir; adianta a migração para H2. Exige rede
    e credencial. Gatilho: decisão de usar a H2.
- **Regras propostas para a B:**
  1. **Só o hub copia**, na conta do serviço, pela cópia consistente do próprio SQLite (não copiando o arquivo
     aberto); a pasta de entrega recebe só o arquivo pronto e cifrado.
  2. **Cifra e autenticação:** AES-256-GCM do Node; cabeçalho legível com versão do hub, data, número da cópia e
     **ponta da corrente** (âncora da DS6), também coberto pela autenticação.
  3. **Chave da cópia:** gerada na instalação, guardada na conta do serviço e **mostrada uma única vez** como chave de
     recuperação, para o usuário guardar fora do notebook junto com os códigos de recuperação da D5 (papel ou cofre).
     Só é digitada para restaurar em outro computador; **não aprova tarefa nem troca a senha do painel**.
  4. **Frequência (fecha a ressalva 3 da DS6):** a cada hora em que houve mudança, ao desligar o hub, antes de
     publicar versão nova e uma vez por dia mesmo sem mudança. Perda máxima: **1 hora** de dados; a janela em que uma
     adulteração passaria sem âncora é a mesma 1 hora (ou menos, se houver aprovação assinada no meio).
  5. **Guarda:** últimas 48 cópias horárias, 30 diárias e 12 mensais. Cópia velha que sai **não apaga histórico**:
     cada cópia nova contém o histórico inteiro (DS6 condições 3 e 9).
  6. **Conferência a cada cópia (fecha a ressalva 2 da DS6):** antes de gravar, o hub abre a cópia anterior, confere
     a autenticação e exige que a ponta gravada nela exista na corrente atual, no mesmo número. Corrente sem a âncora
     → modo só leitura (DS6 condição 7). Cópia anterior sumida, inválida ou mais velha que o esperado → alerta no
     painel e evento no histórico.
  7. **Sinal de vida:** o painel mostra a última cópia bem-sucedida e o último ensaio; sem cópia há mais de 24 horas
     → alerta no painel. Agente nunca recebe detalhe da cópia.
  8. **Ensaio de restauração semanal e automático:** o hub restaura a cópia mais recente num banco temporário da
     conta do serviço, confere integridade (DS2 regra 5), corrente (DS6) e contagens, registra o resultado e apaga o
     temporário. "Restauração testada" vira rotina, não um teste só (S3).
  9. **Restauração de verdade:** iniciada pelo usuário (com a janela de permissão do Windows, DS1), escolhendo a cópia
     e, em outro computador, digitando a chave. O hub sobe **só leitura**, verifica a corrente e espera o dono
     confirmar **com a senha do painel** (assinatura, ressalva 1 da DS6, DS3 revista). Em computador novo a mesma
     senha funciona, porque o sal e a chave pública vêm na cópia. A restauração vira evento, com o intervalo perdido
     mostrado ("eventos depois da cópia N").
  10. **Computador novo ou suspeita de vazamento:** restaurar em outro computador **revoga todos os tokens de agente**
      e derruba as sessões; tokens novos seguem a DS5 regra 9; conta do serviço recriada e o teste de aceite da DS1
      repetido. Notebook roubado ou suspeita de captura: **trocar a senha do painel** (DS3 revista, regra 8).
  11. **Hub parado não abre atalho:** sem "modo de emergência" que pule aprovação, permissão ou histórico; agentes
      recebem erro e esperam. O serviço inicia com o Windows e se reinicia após falha, com limite; falha repetida →
      para e registra.
  12. **Versão nova:** cópia forçada antes; mudança de estrutura do banco só acrescenta, nunca reescreve eventos;
      voltar atrás = versão anterior + a cópia feita antes da troca.
- **Testes propostos:** cópia não abre sem a chave nem com chave errada; um byte alterado → recusada; cópia antiga
  posta no lugar da nova → acusada; eventos do fim apagados num banco de teste → a cópia seguinte recusa e o hub entra
  em só leitura; restauração num banco vazio com contagens iguais (S3); restauração simulando outro computador revoga
  os tokens e exige o dono; ensaio semanal registra sucesso e falha; 24 horas sem cópia geram alerta; conta do usuário
  sem acesso à chave da cópia; busca pelo token de teste no arquivo da pasta de entrega → 0; com o hub parado, nenhuma
  rota alternativa responde.
- **Ressalvas (limites que continuariam):** até 1 hora de perda; o hub só vê a pasta de entrega, **não confirma que a
  nuvem recebeu** (aplicativo de sincronização parado passa despercebido; proposta: o usuário confere a pasta na nuvem
  uma vez por mês, um passo só); chave da cópia perdida junto com o notebook = cópias inúteis; esquecer a senha e
  perder todos os códigos de recuperação = ferramenta de redefinição com elevação (DS3 revista, regra 8); a cópia
  leva o sal e a chave pública da senha, o que torna a cifra da cópia ainda mais necessária; quem apagar cópias da nuvem é acusado pela regra 6, mas a lixeira segura só cerca de 30 dias.
- **Pré-mortem ("o notebook morreu e não deu para voltar"):** sincronização parada havia meses → conferência mensal
  do usuário; chave da cópia só no notebook → regra 3; cópia nunca testada → regra 8; restauração aceitou cópia
  adulterada → regras 2, 6 e 9; voltou com tokens vazados → regra 10; versão nova estragou o banco → regra 12.

## Consolidação da F-04 para aprovação formal (17/12/2026)

Revisão de consistência entre DS1 a DS7, D5, F-03, F-07, `docs/arquitetura-v1.md`, `docs/escopo-v1.md` e
`AGENTS.md`. **Nada aqui está aprovado**: cada ponto P-1 a P-15 espera aprovação ou reprovação do usuário. Códigos
desta seção: I-n (inconsistência entre documentos), L-n (lacuna: assunto que nenhuma decisão cobre), P-n (ponto para
aprovação).

### Resumo das decisões

| Decisão | Situação | Em uma linha |
|---|---|---|
| DS1 isolamento dos processos locais | aprovada | hub numa conta Windows padrão, separada, como serviço; UAC em "Sempre notificar" |
| DS2 proteção do banco | aprovada | banco só na conta do serviço; nenhuma ferramenta recebe SQL ou caminho; gatilhos; criptografia do Windows |
| DS3 aprovação só humana | aprovada e revista | senha exclusiva do painel (14+ caracteres) que assina no navegador (A2), a cada decisão; risco de captura aceito |
| DS4 autenticação e autorização dos agentes | aprovada | identidade só pelo token; projeto conferido sempre; capacidades fixas com padrão mínimo; limites |
| DS5 proteção das credenciais | aprovada | tokens de 256 bits, 90 dias, troca sem queda, filtro de vazamento; risco das variáveis aceito |
| DS6 auditoria resistente a adulteração | aprovada | corrente de impressões digitais + âncoras nas cópias e nas aprovações; só leitura se quebrar |
| DS7 recuperação e continuidade | aprovada, **destino pendente** | cópia cifrada, de hora em hora, 48/30/12, ensaio semanal, restauração com senha |
| D5 login do dono (F-03) | revista | mesma senha que assina, para login e decisões |

### Inconsistências entre documentos

- **I-1 (grave): chave das cópias.** A condição adicional 2 da DS7 proíbe a chave no banco, em variável ou em arquivo
  de configuração; a proposta da DS7 contava com a chave na conta do serviço para cifrar a cada hora, conferir a cópia
  anterior e fazer o ensaio semanal. Resolução proposta: P-1 e P-2.
- **I-2: escopo × DS3.** O risco 4 de `docs/escopo-v1.md` diz "aprovar e recusar com um clique"; a DS3 revista pede a
  senha a cada decisão. O fluxo 1 (configuração inicial) também não cita senha, códigos de recuperação, chave das
  cópias, conta do serviço nem UAC. Resolução: P-3.
- **I-3: arquitetura seção 7 desatualizada.** Ainda fala em OAuth, "só HTTPS" e rotas públicas de descoberta OAuth,
  superados pela D3 e pela seção 0 (OAuth fora da v1, hub local). Resolução: P-4.
- **I-4: F-07 com risco errado.** A F-07 é R1 (visual ou documental simples), modelo intermediário, mas passou a
  carregar a viabilidade criptográfica da "senha que assina" e da cifra das cópias, que é R3. Resolução: P-5.
- **I-5 (corrigida nesta sessão, só arrumação):** `docs/fila.md` mostrava a F-04 como `aberto` e `docs/PENDENCIAS.md`
  dizia que a F-04 não tinha começado e que o commit da F-03 aguardava autorização (o commit da F-03 existe: `git log --grep "F-03"`).
- **Conferido, sem contradição:** os códigos de recuperação vão ao hub (comparados por `scrypt`, DS5 regra 7) e a senha
  não vai (DS3 revista), o que é coerente; as menções a Windows Hello que sobraram nos textos originais da DS3 e da
  DS6 estão marcadas como substituídas; DS1 complemento 3 e DS7 regra 12 (cópia antes de versão nova) se somam; a
  regra 8 da DS6 (agente não vê eventos de segurança) é compatível com a condição 8 aprovada.

### Lacunas (nenhuma decisão cobre hoje)

- **L-1 (grave): ações administrativas do painel.** A DS3 exige assinatura para aprovar e recusar, mas cadastrar agente,
  emitir ou revogar token, mudar capacidades, dar acesso a projeto, criar ou arquivar projeto, reancorar a corrente e
  restaurar não têm regra clara. O cookie da sessão é legível na conta do usuário (ressalva da DS1): com ele, um agente
  poderia dar a si mesmo acesso ao projeto B e quebrar o isolamento sem aprovar nada. Resolução: P-6.
- **L-2: borda do painel.** A DS4 regra 9 cobre só o `/mcp`. Falta a regra do painel contra pedido forjado por outro
  site aberto no navegador e contra troca de endereço (DNS rebinding). Resolução: P-7.
- **L-3: números em aberto.** Duração da sessão, validade do desafio, espera após senha errada, limites por agente,
  tamanho máximo de mensagem. Resolução: P-8.
- **L-4: painel falso.** Ao contrário da passkey, a senha não fica presa ao endereço do site: um programa local que
  ocupe a porta do painel com o hub parado recebe a senha digitada. Está dentro do risco aceito na DS3, mas há medidas
  baratas. Resolução: P-9.
- **L-5: filtro de vazamento incompleto.** O filtro da DS5 regra 6 procura tokens `uah_`, mas não reconhece os
  códigos de recuperação nem a chave das cópias. Resolução: P-10.
- **L-6: o que acontece com o banco atual na restauração.** A condição 5 da DS7 pede que nada sobrescreva o histórico
  sem confirmação, mas não diz o destino dos eventos posteriores à cópia. Resolução: P-11.
- **L-7: alerta que ninguém vê.** Cópia atrasada e corrente quebrada só aparecem no painel; se o dono não abre o
  painel, ninguém nota (os agentes só recebem erro genérico). Resolução: P-12.
- **L-8: atualização de segurança.** Nenhuma rotina para atualizar o Node.js, o Windows e as dependências do hub.
  Resolução: P-13.
- **L-9: pasta de entrega das cópias.** Permissões (o serviço grava, a conta do usuário só lê) dependem do destino
  pendente; fica para a decisão do destino.

### Riscos que permanecem (com quem os aceitou)

1. Captura da senha do painel na digitação, inclusive por painel falso (L-4): **aceito por escrito** (DS3 revista).
2. Processo elevado na conta do usuário, que é administradora, fura a conta separada: **aceito** (DS1; reforço C,
   conta do dia a dia sem administrador, fica como gatilho).
3. Tokens dos agentes legíveis na conta do usuário: **aceito por escrito** (DS5).
4. Mensagem de um agente pode enganar o agente que lê: limitado pela aprovação humana de toda tarefa (DS4).
5. Fadiga de aprovação: a senha a cada decisão pesa mais que um clique; a alternativa D da DS3 (aprovação em lote
   assinada) fica como gatilho futuro.
6. Até 1 hora de dados perdidos; adulteração sem âncora por até 1 hora (DS6 e DS7).
7. O hub não confirma que a nuvem recebeu a cópia: coberto pela conferência mensal do usuário (DS7).
8. Chave das cópias perdida = cópias perdidas (condição 3 da DS7).
9. Senha esquecida e todos os códigos perdidos = ferramenta de redefinição com elevação (DS3 revista).
10. A lixeira da nuvem segura cópias apagadas só por cerca de 30 dias; o relógio do hub pode errar (a ordem vale pela
    sequência, DS6).

### Pontos para aprovação

- **P-1 (resolve I-1): cifra das cópias por chave pública.** Na instalação, o hub gera um par de chaves; mostra **uma
  vez** a chave de abrir (para o papel) e guarda **só a chave de fechar** (pública, que não abre nada). Cada cópia é
  fechada com ela (combinação nativa do Node: troca de chaves X25519 + AES-256-GCM). Assim **nenhum lugar do notebook
  consegue abrir as cópias**, nem um processo elevado. Para provar que a cópia foi feita pelo hub e ancorar a corrente,
  o hub **assina** o cabeçalho e a impressão digital do arquivo com uma chave de assinatura da conta do serviço (ela não
  abre cópia nenhuma; a condição 2 da DS7 trata da chave que abre). Consequências: o ensaio semanal passa a restaurar o
  retrato do banco tirado no momento da cópia, antes de fechar, e a conferir a impressão digital dos arquivos já na
  pasta; **toda restauração, mesmo no mesmo notebook, pede a chave de papel**.
- **P-2: ensaio manual com a chave de papel**, antes do uso real (S3) e a cada 6 meses: o usuário abre uma cópia
  verdadeira num banco temporário e confere a contagem. É o único teste que prova que a chave de papel funciona.
- **P-3 (resolve I-2): atualizar `docs/escopo-v1.md`.** Risco 4: "aprovar e recusar com a senha a cada decisão". Fluxo
  1: incluir a conta do serviço, o UAC, a definição da senha e a anotação dos códigos de recuperação e da chave das
  cópias no papel.
- **P-4 (resolve I-3): nota de "superada" na seção 7 de `docs/arquitetura-v1.md`**, sem apagar o texto, apontando para
  este documento.
- **P-5 (resolve I-4): novo item F-09 na fila**, "Viabilidade criptográfica no navegador e no Node", R3, modelo mais
  capaz, **antes da construção**: função de derivação e tipo de chave da senha que assina, recursos do navegador do
  painel, cifra das cópias, assinatura do cabeçalho. A F-07 continua com typecheck, testes e versões.
- **P-6 (resolve L-1): toda ação que muda estado no painel exige assinatura nova com a senha**, não só aprovar e
  recusar: cadastrar agente, emitir e revogar token, capacidades, acesso a projeto, criar e arquivar projeto, trocar a
  senha, reancorar a corrente, restaurar. A sessão só serve para ver.
- **P-7 (resolve L-2): borda do painel.** Aceita só `Host` exato (`localhost` com a porta) e `Origin` exato do próprio
  painel; cookie restrito ao próprio site e inacessível a scripts; cada pedido de mudança leva o desafio assinado do
  P-6 (que um site estranho não consegue produzir).
- **P-8 (resolve L-3): valores iniciais**, alteráveis só pelo painel com assinatura: sessão de 15 minutos sem uso e
  de no máximo 2 horas; desafio de decisão válido por 3 minutos; espera após senha errada dobrando de 1 segundo até 5
  minutos; por agente, 60 chamadas por minuto e 10 pedidos de tarefa por hora; mensagem ou tarefa de até 32 KB;
  recusas repetidas somadas a cada 5 minutos.
- **P-9 (atenua L-4): contra o painel falso**, o hub roda como serviço que ocupa a porta desde a inicialização do
  Windows; o painel só é aberto pelo favorito do perfil dedicado; antes de digitar a senha, o dono confere a última
  visita e as últimas decisões que o painel mostra (regra 12 da DS3); se não reconhecer, não digita.
- **P-10 (resolve L-5): prefixos reconhecíveis** nos códigos de recuperação e na chave das cópias (por exemplo
  `uahrc_` e `uahbk_`), incluídos no filtro de vazamento da DS5 e na busca antes de cada commit.
- **P-11 (resolve L-6): o banco atual nunca é apagado na restauração.** Vai para uma quarentena só de leitura, na conta
  do serviço; o histórico restaurado recebe o evento "restaurado da cópia N; eventos posteriores em quarentena", e a
  corrente segue a partir da ponta da cópia N.
- **P-12 (atenua L-7): alertas.** Aceitar alerta só no painel na v1. O erro genérico que os agentes recebem no modo só
  leitura passa a dizer "verifique o painel do hub", sem detalhe, para o agente avisar o usuário.
- **P-13 (resolve L-8): rotina mensal de segurança**, junto com a conferência mensal das cópias: o usuário confere
  atualizações do Windows e do Node.js; atualização do hub segue a DS1 complemento 3 (ato do usuário) e a DS7 (cópia
  antes); dependência nova só pela regra R09.
- **P-14: testes obrigatórios da construção** (lista abaixo), cada um no mesmo commit da regra que ele protege.
- **P-15: aprovação formal da F-04** com o destino da cópia pendente, nestas condições: o destino é decidido antes da
  etapa de cópias da construção e antes de qualquer uso real; nenhuma implementação começa antes do roteiro da
  construção e da F-09 (se aprovada).

### Testes obrigatórios da futura implementação (nenhum executado agora)

**Isolamento e borda (DS1, DS2, DS4, P-7):** da conta do usuário, abrir o banco, ler a configuração e parar o serviço
dão "acesso negado" (manual, do usuário); hub recusa os dados reais fora da conta do serviço; entrada MCP com SQL ou
caminho de arquivo recusada; banco corrompido impede a inicialização; isolamento A/B em todas as ferramentas, nem
passando o identificador à mão (S2, critério de aceite 1); `Host` ou `Origin` forjado recusado no `/mcp` e no painel;
pedido com `Origin` no `/mcp` recusado.

**Agentes e credenciais (DS4, DS5, P-8, P-10):** sem token, token errado, na URL, vencido ou revogado → recusado;
revogado já na chamada seguinte, com evento (S4, critério 7); campo de autor forjado recusado; capacidades respeitadas
(pedir tarefa, executar, destinatário, cancelamento); nenhuma ferramenta de administração; limites estourados
recusados e registrados sem segredo; terceiro agente fictício sem mudar o núcleo (critério 9); token, código de
recuperação e chave das cópias recusados pelo filtro e registrados sem o valor; banco, logs e cópias sem nenhum token
em texto puro; troca de token: antigo aceito até o primeiro uso do novo e no máximo 24 horas; código de recuperação
guardado só como `scrypt` e recusado no segundo uso.

**Aprovação e painel (DS3 revista, P-6, P-8, P-9):** nenhuma ferramenta MCP de decisão; rota de decisão com token de
agente recusada; decisão sem assinatura, com senha errada, com assinatura reaproveitada, de outra tarefa, vencida ou
com ponta da corrente inexistente recusada; tarefa com texto mudado não entregue; linha "aprovada" gravada direto no
banco não entregue (critério 6); senha de teste ausente do banco, dos logs, do histórico, das respostas e das cópias;
a senha não trafega para o hub; senha curta recusada; espera crescente sem bloqueio total; troca de senha derruba todas
as sessões; código de recuperação não aprova; ferramenta de redefinição não roda sem elevação; toda ação de mudança do
painel sem assinatura recusada; teste de limite documentado (programa local com a senha certa aprova).

**Histórico (DS6):** UPDATE e DELETE recusados pelo gatilho; evento alterado direto no banco com os gatilhos desligados
→ detectado e hub em só leitura; eventos do fim apagados (truncamento) → detectado pela âncora da última cópia ou da
última aprovação; buraco na sequência detectado; recusas registradas e somadas; nenhum segredo nem URL inteira no
histórico (critério 8); agente do projeto A não lê o histórico do B; agente não vê eventos de segurança.

**Cópias e restauração (DS7, P-1, P-2, P-11):** a pasta de entrega só recebe arquivo cifrado (busca por texto do banco
de teste → 0); a cópia não abre sem a chave de papel nem com chave errada; um byte alterado → recusada; cabeçalho com
assinatura inválida → recusado; cópia antiga posta no lugar da nova → detectada; frequência e retenção 48/30/12
conferidas com relógio simulado; restauração num banco vazio com contagens iguais (S3); restauração simulando outro
computador revoga os tokens e pede a senha; o banco anterior vai para a quarentena e não é apagado; a corrente continua
válida depois da restauração; ensaio semanal registra sucesso e falha; 24 horas sem cópia geram alerta; o painel nunca
diz "na nuvem"; com o hub parado, nenhuma rota alternativa responde. Manuais do usuário: ensaio com a chave de papel
(P-2) e conferência mensal da nuvem.

## Revisão técnica final da consolidação (17/12/2026), para aprovação formal

**Decisões preliminares do usuário (17/12/2026):** aprovados P-2, P-3, P-4, P-5, P-6, P-7, P-10 e P-14; P-1, P-8, P-9,
P-11, P-12, P-13 e P-15 sujeitos aos esclarecimentos abaixo; DS7 mantida, com o destino pendente. **Nada desta seção
está aprovado formalmente nem aplicado aos outros documentos.**

**Evidência (só leitura, em memória, 17/12/2026):** o Node.js v24.15.0 deste notebook tem nativamente X25519, HKDF,
AES-256-GCM, Ed25519 e `scrypt`; **não** tem HPKE (combinação pronta de troca de chaves e cifra). Versão final do Node:
F-07; confirmação completa: F-09.

### P-1 revisto: especificação da cifra das cópias

- **Algoritmos (todos nativos do Node, sem dependência):**
  - **Sigilo:** troca de chaves **X25519** com uma chave temporária por cópia + derivação **HKDF-SHA-256** + cifra
    **AES-256-GCM**. É a construção padrão do HPKE (RFC 9180), montada com peças nativas, porque o Node não oferece o
    HPKE pronto; nenhum algoritmo inventado. Motivos: X25519 é moderno, rápido, sem parâmetros a errar e resistente a
    erros de tempo; AES-GCM cifra e acusa alteração, com aceleração no processador; HKDF é a derivação padrão.
    Alternativa descartada: RSA-OAEP de 4096 bits (nativo também), com chaves muito maiores e mais lento, sem ganho.
  - **Formato em blocos:** o banco é cifrado em blocos de 1 MiB, cada um com o seu número e a marca de "último bloco"
    protegidos pela autenticação; o cabeçalho também é protegido. Assim, tirar, trocar de ordem ou cortar blocos é
    detectado, e o hub não precisa carregar a cópia inteira na memória.
  - **Assinatura:** **Ed25519** sobre o cabeçalho e a impressão digital (SHA-256) do arquivo cifrado inteiro.
- **As duas chaves, separadas:**

  | | Chave de cifra (par X25519) | Chave de assinatura (par Ed25519) |
  |---|---|---|
  | Para que serve | a pública fecha as cópias; a privada abre | prova que a cópia foi feita por este hub e ancora a corrente |
  | Onde fica a parte secreta | **só no papel** (duas vias, em lugares diferentes, junto com os códigos de recuperação) | conta do serviço (DS1, DS5 regra 7), nunca no repositório, banco, variável ou `C:\Program Files\UAH\` |
  | O que fica no notebook | só a pública (não abre nada; pode ficar na configuração do serviço) | a privada na conta do serviço; a pública também no papel, como impressão digital curta |
  | Pode abrir cópia? | a privada, sim | não |

- **Geração e exportação da chave privada de cifra:** gerada **só na memória** do hub, depois que o dono assina o
  pedido com a senha (P-6). O painel mostra a chave **uma única vez**, com prefixo `uahbk_` (P-10), identificador
  curto da geração, texto em blocos legíveis (base32, sem letras confundíveis) e soma de verificação por bloco, para
  acusar erro de cópia. Resposta sem cache, fora da URL e fora dos logs. O hub guarda só a chave pública e o
  identificador; a privada é descartada da memória. **Conferência da transcrição:** o dono digita só dois blocos
  sorteados, nunca a chave inteira, para não expô-la de novo no notebook.
- **Como garantir que a privada nunca fica no notebook:** nenhum caminho do código grava a chave (sem arquivo, banco,
  log, variável ou temporário); despejo de memória do processo do hub desligado na instalação (configuração do
  Windows); memória que vai para o arquivo de paginação fica protegida pela criptografia do dispositivo (DS2 regra 7).
  **Limite honesto:** o Node não garante apagar a memória; a chave existe na memória por alguns instantes na geração e
  na restauração.
- **Testes de vazamento:** depois da geração, da restauração e do ensaio, busca pela chave (bytes e texto) na pasta da
  conta do serviço, nos temporários, no banco, nos logs e nas cópias → 0.
- **Validação de cada cópia:**
  1. **Ao criar:** o hub relê o arquivo, recalcula a impressão digital, confere a própria assinatura e registra no
     histórico "cópia N, impressão digital, ponta da corrente".
  2. **Antes da cópia seguinte:** confere assinatura e impressão digital da anterior e exige que a ponta gravada nela
     exista na corrente atual, no mesmo número (âncora da DS6).
  3. **Toda semana:** confere a assinatura e a impressão digital de todas as cópias guardadas e restaura num banco
     temporário o retrato tirado no momento da última cópia, antes de cifrar (o hub não consegue abrir a cópia cifrada,
     de propósito).
  4. **Na restauração:** assinatura conferida com a chave pública de assinatura de confiança (do banco atual ou, em
     computador novo, comparada com a impressão digital do papel); depois a decifração bloco a bloco, a integridade do
     SQLite e a corrente da DS6 (procedimento do P-11).
- **Rotação da chave de cifra:** botão no painel (com assinatura). Recomendada depois de cada vez que a chave de papel
  for digitada no notebook (restauração e ensaio do P-2) e se houver suspeita. Cópias novas usam a chave nova; as
  antigas continuam abríveis pelo papel antigo, que deve ser guardado até a última cópia antiga sair pela retenção
  (até 12 meses). O cabeçalho diz qual geração de chave abre cada cópia.
- **Consequências da perda:**
  - **Papel da chave de cifra perdido:** as cópias feitas com ela ficam ilegíveis para sempre (condição 3 da DS7). O
    hub continua funcionando; gerar par novo na hora e fazer uma cópia completa recompõe a proteção dali em diante.
  - **Chave pública de cifra perdida ou corrompida no hub:** o hub para de copiar e alerta; gerar par novo.
  - **Chave privada de assinatura perdida** (notebook perdido): a instalação nova gera outra; as cópias antigas são
    conferidas pela impressão digital do papel.
  - **Chave privada de assinatura roubada** (só por processo elevado, limite da DS1): como a chave de cifra é pública,
    quem tiver as duas consegue montar uma cópia falsa que parece válida. Segunda barreira: a corrente da DS6 dentro
    dela teria de trazer as aprovações assinadas com a senha do dono, que ele não consegue forjar; a restauração
    confere isso e o retrocesso (P-11).

### P-8 revisto: parâmetros e proteção contra negação de serviço

- **Valores iniciais** (os do P-8): sessão de 15 minutos sem uso e de no máximo 2 horas; desafio de decisão válido por
  3 minutos; por agente, 60 chamadas por minuto e 10 pedidos de tarefa por hora; mensagem ou tarefa de até 32 KB;
  recusas somadas a cada 5 minutos.
- **Parâmetros ajustáveis só pelo dono:** mudança apenas pelo painel, com assinatura da senha (P-6), registrada no
  histórico com o valor antigo e o novo. **Limites rígidos no código**, que nem o dono ultrapassa: senha com menos de
  14 caracteres nunca; sessão de até 8 horas; desafio de 1 a 10 minutos; limites por agente nunca desligados.
- **Senha errada sem bloquear o dono (mudança em relação ao P-8 original):** a espera passa a valer **só para a
  resposta da tentativa errada** (atraso de cerca de 1 segundo), **nunca para a próxima tentativa** nem para a conta.
  Assim, um agente que erre a senha sem parar não impede a tentativa certa do dono. Com a "senha que assina", cada
  palpite obriga o atacante a rodar a derivação lenta no próprio computador; a proteção real contra adivinhação é a
  senha longa com a derivação calibrada na F-09, não o bloqueio. Cinco ou mais tentativas erradas geram alerta e
  evento. Inundação de pedidos no painel (muito acima do uso humano) recebe recusa rápida e alerta: degrada, mas não
  bloqueia por tempo longo.
- **Como testar:** relógio simulado nos testes (nada de esperar de verdade): a chamada seguinte ao limite é recusada
  com erro genérico e evento; a janela se renova; o limite de um agente não afeta outro; 32 KB aceito e 32 KB + 1
  byte recusado; sessão vence por falta de uso e pelo tempo máximo; desafio vence em 3 minutos; tentativas erradas
  seguidas não atrasam a tentativa certa; inundação recusada e alertada; mudança de parâmetro sem assinatura
  recusada; valor fora dos limites rígidos recusado.

### P-9 revisto: painel com HTTPS local

- **Reavaliação:** porta ocupada, favorito e última visita **não provam** que o painel é verdadeiro: a página falsa é
  código do atacante e pode imitar tudo o que a página mostra. A prova precisa vir de algo que o atacante não controla:
  o navegador, com um certificado cuja chave ele não tem.
- **Solução recomendada:** o painel passa a ser servido em **`https://localhost`**, numa porta própria (o `/mcp`
  continua em HTTP noutra porta, porque os clientes de agente não mudam).
  1. Na instalação, um certificado para `localhost` é criado com a ferramenta nativa do Windows; a **chave privada
     fica só na conta do serviço** (DS1).
  2. O certificado é marcado como confiável **para o computador inteiro**, o que exige a janela de permissão do
     Windows (elevação); um agente não consegue repetir isso em silêncio.
  3. Uma **política do navegador gravada na parte do registro que só administrador altera** proíbe "prosseguir mesmo
     assim" em erro de certificado.
  4. O favorito do perfil dedicado aponta para `https://localhost:<porta>`.
  5. O hub escuta essa porta em todos os endereços locais (IPv4 e IPv6), para que outro programa não ocupe a "outra
     metade" de `localhost`; a exclusividade da porta no Windows é confirmada na F-09.
  6. Validade do certificado: 2 anos, com alerta no painel 30 dias antes.
- **Resultado:** com o hub parado ou com outro programa na porta, o navegador mostra erro de certificado **sem opção de
  continuar**, e a senha não é digitada. O certificado não é público nem da internet: a D3 (sem HTTPS público) se
  mantém.
- **O que continua:** processo elevado consegue confiar num certificado próprio ou ler a chave (limite da DS1); a
  captura da senha pelo teclado ou pela tela continua (risco aceito na DS3), porque o P-9 fecha só o caminho do painel
  falso; se a política do navegador não for aplicada, o aviso de certificado pode ser ignorado com um clique; mais um
  passo na instalação e renovação a cada 2 anos.
- **Alternativa mais barata (não recomendada):** manter só as medidas do P-9 original, aceitando o painel falso dentro
  do risco da DS3.

### P-11 revisto: procedimento completo de restauração

1. **Início pelo dono:** no painel, com assinatura (P-6); ou, se o hub não sobe, pela ferramenta de restauração, que
   exige a janela de permissão do Windows. Evento registrado.
2. **Hub em só leitura:** nada novo é aceito.
3. **Quarentena primeiro:** o banco atual, com os arquivos `-wal` e `-shm`, é copiado para uma pasta de quarentena
   datada, só de leitura, na conta do serviço. **Nada é apagado, nem depois.**
4. **Escolha da cópia:** o painel lista as cópias com número, data, ponta da corrente e resultado da assinatura,
   recomendando a mais nova válida.
5. **Autenticidade:** assinatura e impressão digital conferidas antes de abrir (P-1); falhou, nada acontece.
6. **Decifração:** o dono digita a chave de papel; a cópia é aberta bloco a bloco num arquivo temporário da conta do
   serviço; qualquer bloco inválido, faltando ou fora de ordem aborta e apaga só o temporário.
7. **Integridade:** verificação do SQLite e da versão da estrutura do banco.
8. **Corrente da DS6 na cópia:** sequência sem buracos, impressões digitais conferidas, assinaturas das aprovações
   válidas.
9. **Retrocesso:** a corrente da cópia tem de ser o **começo** da corrente do banco atual (a ponta da cópia aparece no
   banco atual, no mesmo número). Se divergir, aviso forte: ou o banco atual foi mexido ou a cópia é falsa. Se existir
   cópia válida mais nova que a escolhida, aviso de que se está voltando mais que o necessário. Se o banco atual
   estiver ilegível, a comparação usa as âncoras das cópias mais novas e o aviso diz isso.
10. **Relatório de diferença em texto puro:** quantos eventos, mensagens, tarefas e **aprovações** registrados depois
    da cópia sairão do banco ativo e ficarão só na quarentena, e as divergências.
11. **Confirmação humana:** o dono assina com a senha um desafio que inclui a impressão digital da cópia escolhida, a
    ponta do banco atual e o relatório (vale o que ele viu). Em computador novo, a senha é conferida com a chave
    pública que veio dentro da cópia.
12. **Troca:** o banco restaurado vira o banco ativo; o antigo fica na quarentena.
13. **A corrente continua, sem esconder nada:** o primeiro evento novo, encadeado à ponta da cópia, registra a cópia
    usada, a ponta (número e impressão digital) do banco em quarentena, quantos eventos ficaram fora e a assinatura do
    dono. O histórico ativo **declara** a existência dos eventos posteriores; o painel mostra a quarentena só para
    leitura.
14. **Cópias mais novas preservadas:** cópias posteriores ao ponto restaurado saem da limpeza da retenção até o dono
    liberá-las com assinatura (elas também guardam os eventos posteriores).
15. **Depois:** verificação completa da DS6; revogação de todos os tokens em computador novo (aprovado) e recomendada
    no mesmo notebook quando a causa for suspeita de adulteração; rotação da chave de cifra (P-1); troca da senha se
    houver suspeita; cópia nova imediata como âncora; o hub sai do só leitura.
- **Consequência aceita:** tarefas aprovadas ou concluídas depois da cópia não voltam ao banco ativo (ficam visíveis
  na quarentena) e precisam ser pedidas e aprovadas de novo; os agentes recebem "não encontrada". Juntar
  automaticamente os eventos da quarentena fica fora da v1.
- **Falha em qualquer passo:** nada é substituído; o hub continua em só leitura e registra o motivo.

### P-12 revisto: limitações dos alertas, sem notificação externa na v1

- **Hub funcionando:** alertas no painel (cópia atrasada, ensaio com falha, corrente quebrada, tentativas erradas,
  certificado vencendo), mostrados ao entrar (DS3 regra 12). No modo só leitura, os agentes recebem o erro genérico
  "verifique o painel do hub", sem detalhe.
- **Hub parado ou travado:** **não há alerta nenhum**. O painel não abre (o próprio silêncio é o sinal); os agentes
  recebem só erro de conexão; **nenhuma cópia é feita** enquanto isso. O serviço reinicia sozinho após falha, com
  limite; falha repetida o deixa parado.
- **Dono que não abre o painel:** os alertas se acumulam sem ninguém ver.
- **O que cobre esses buracos na v1:** a conferência mensal (cópia mais recente na nuvem velha = hub parado ou
  sincronização parada) e os avisos dos agentes ao usuário quando recebem erro.
- **Notificação externa** (e-mail, celular, aviso do Windows): fora da v1, por decisão do usuário.

### P-13 revisto: rotina mensal de atualizações, em quatro fases

| Fase | O que se faz | Quem | Muda alguma coisa? |
|---|---|---|---|
| 1. Verificação | ver se há atualização do Windows, do Node.js LTS (avisos de segurança), das dependências (consulta de vulnerabilidades só de leitura), do SDK do MCP (e de mudanças na especificação que afetem os clientes) e do navegador do painel | agente, a pedido, ou usuário | não |
| 2. Avaliação | classificar: correção de segurança que atinge o que o hub usa, ou novidade; gravidade; mudanças que quebram; nível de risco | agente propõe, usuário decide | não (só documento) |
| 3. Testes | em ambiente de desenvolvimento, com bancos de teste (DS1 complemento 2): todos os testes, inclusive os de segurança (P-14) e um ensaio de cópia e restauração | agente | só o ambiente de teste |
| 4. Instalação | **só com autorização escrita do usuário**; versão nova é ato dele, a partir de um commit identificado (DS1 complemento 3); cópia forçada antes (DS7); plano de volta (versão anterior + cópia anterior); conferência depois (hub sobe, integridade, corrente, painel com certificado válido) | usuário | sim |

- **Nada é instalado automaticamente nos componentes do hub:** versões exatas travadas no arquivo de versões das
  dependências, sem robô de atualização; o Node.js não se atualiza sozinho.
- **Exceção que depende do Windows:** o Windows 11 Home instala atualizações de segurança sozinho e só permite
  **pausar**, não desligar. Recomendação: deixá-las automáticas, que é mais seguro; o hub confere a integridade a cada
  inicialização (DS2 regra 5). O navegador também se atualiza sozinho; recomendação: manter.
- **Urgência:** falha grave já explorada que atinja o hub → fora do ciclo mensal, nas mesmas quatro fases, mais rápido.

### P-15 revisto: aprovação com o destino pendente

Sim: a F-04 pode ser aprovada com o destino das cópias pendente, porque nenhuma outra decisão depende dele. Para que a
pendência não seja esquecida, ela entra na fila como item próprio, **bloqueante** da etapa de cópias da construção e
de qualquer uso real do hub.

### Decisão recomendada para cada ponto

| Ponto | Recomendação |
|---|---|
| P-1 (cifra das cópias) | aprovar a especificação acima |
| P-2 (ensaio com a chave de papel) | aprovado; acrescentar a rotação da chave de cifra depois de cada ensaio |
| P-3 (escopo) | aprovado; acrescentar o painel em HTTPS local ao fluxo 1 |
| P-4 (arquitetura seção 7) | aprovado |
| P-5 (item F-09) | aprovado; incluir na F-09 o certificado local, a exclusividade da porta e o despejo de memória |
| P-6 (senha em toda ação do painel) | aprovado |
| P-7 (borda do painel) | aprovado; a origem exata passa a ser `https://localhost:<porta>` e o cookie fica só para HTTPS |
| P-8 (parâmetros) | aprovar com a espera só na tentativa errada e os limites rígidos |
| P-9 (painel falso) | aprovar a troca para HTTPS local |
| P-10 (prefixos) | aprovado |
| P-11 (restauração) | aprovar o procedimento de 15 passos |
| P-12 (alertas) | aprovar com as limitações escritas |
| P-13 (atualizações) | aprovar as quatro fases, com a exceção do Windows Home |
| P-14 (testes obrigatórios) | aprovado; somar os testes novos desta revisão |
| P-15 (aprovação da F-04) | aprovar, com o destino como item bloqueante na fila |

### Alterações documentais a fazer depois da aprovação formal

- `docs/seguranca-v1.md`: status "aprovado"; DS3 regra 11 (P-8), regras 5 e 7 (P-7 e P-9); DS7 regras 2, 3, 6, 8, 9 e
  10 reescritas pelo P-1 e pelo P-11; procedimento de restauração, limites dos alertas e rotina de atualizações como
  partes das decisões; consolidação marcada como aprovada.
- `docs/arquitetura-v1.md`: seção 0 (painel em `https://localhost`, duas portas); nota na D5 condição 7; nota de
  "superada" na seção 7 (P-4); seção 10 (S3 aponta para o procedimento do P-11).
- `docs/escopo-v1.md`: risco 4 e fluxo 1 (P-3).
- `AGENTS.md`: F-04 aprovada e próximo passo; stack (cifra das cópias nativa, painel em HTTPS local); "onde roda"
  (duas portas na faixa 3070–3079).
- `docs/fila.md`: F-04 `feito`; **F-09** (viabilidade criptográfica e do painel em HTTPS local, R3, mais capaz);
  **F-10** (destino das cópias, bloqueante); nota na F-07.
- `docs/PENDENCIAS.md`: nota de andamento e bloqueio do destino das cópias.
- `docs/historico-de-mudancas.md`: entrada "F-04 aprovada".
- `~/.claude/portas.md`: registrar as duas portas só quando a construção as usar.

### Dependências técnicas e tarefas ainda necessárias

- **F-09 (proposta):** função de derivação da senha no navegador (só o PBKDF2 é nativo no WebCrypto; Argon2 e
  `scrypt` não são) e parâmetros; Ed25519 no WebCrypto do navegador do painel; formato da chave de papel; criação do
  certificado com ferramenta nativa do Windows; política do navegador; exclusividade da porta no Windows (IPv4 e IPv6);
  despejo de memória desligado.
- **F-07:** versão do Node.js LTS, driver do SQLite, biblioteca de testes, typecheck e build.
- **F-10 (proposta):** OneDrive ou Google Drive, e as permissões da pasta de entrega.
- **F-05** (manifesto do projeto), **F-06** (instruções de cada agente), **F-08** (gancho de senhas do Codex e do
  Antigravity): seguem na fila.
- **Roteiro da construção** (`docs/roteiro-v1.md`), com S2, S3 e S4 nas primeiras etapas.
- **Infraestrutura, só na construção e com o usuário passo a passo:** conta `uah-servico`, UAC em "Sempre notificar",
  pasta em `C:\Program Files\UAH\`, programa que roda o Node como serviço (dependência a justificar), certificado e
  política do navegador, perfil dedicado do painel, pasta de entrega das cópias.
- **Pendente desde o S1:** apagar o cadastro `uah-s1-teste` no ChatGPT Desktop.

### Critérios de aceite da segurança na construção

1. Todos os testes automatizados da lista consolidada e desta revisão passam (P-14), com S2, S3 e S4 documentados.
2. Testes manuais do usuário feitos e registrados: "acesso negado" da conta do usuário (DS1); ensaio com a chave de
   papel (P-2); com o hub parado e um servidor de teste na porta do painel, o navegador recusa sem opção de continuar
   (P-9); primeira conferência mensal.
3. Critérios de aceite 1, 6, 7, 8 e 9 de `docs/escopo-v1.md` demonstrados.
4. Nenhum segredo (token, senha, chave de cifra, código de recuperação) encontrado no repositório, no banco, nos logs,
   nos temporários ou nas cópias.

### Testes novos desta revisão (somam-se à lista consolidada)

- **P-1:** chave privada ausente de todos os lugares (busca → 0); cópia não abre com a chave de outra geração; cabeçalho
  trocado entre cópias → assinatura inválida; bloco tirado, trocado de ordem ou cortado → recusa; cópia assinada por
  outra chave → recusada; erro de transcrição acusado pela soma de verificação; depois da rotação, cópias novas com a
  chave nova e antigas ainda abríveis com o papel antigo.
- **P-8:** os testes de limite com relógio simulado listados acima.
- **P-9:** chave do certificado inacessível pela conta do usuário; servidor de teste em IPv6 com o hub ativo não recebe
  o acesso ao painel; alerta 30 dias antes do vencimento; recusa sem opção de continuar (manual).
- **P-11:** falha em cada um dos passos não substitui nada; quarentena criada e só de leitura; evento de restauração
  com a ponta da quarentena; aviso para cópia mais velha que a mais nova válida e aviso forte para corrente
  divergente; confirmação sem assinatura não muda nada; cópias posteriores fora da limpeza; tarefas aprovadas depois
  da cópia não executáveis.
- **P-12:** em só leitura, o agente recebe "verifique o painel do hub" sem detalhe; alertas guardados e mostrados no
  login.
- **P-13:** versões exatas travadas; nenhuma ferramenta de atualização automática no projeto (conferência de leitura).

### Riscos que permanecem e limitações aceitas (lista final)

1. Captura da senha pelo teclado ou pela tela: **aceito por escrito** (DS3). O painel falso fica fechado pelo P-9,
   salvo processo elevado.
2. Processo elevado fura a conta separada, o certificado e a chave de assinatura: aceito (DS1).
3. Tokens dos agentes legíveis na conta do usuário: **aceito por escrito** (DS5).
4. Mensagem que engana o agente que lê: limitada pela aprovação humana (DS4).
5. Fadiga de aprovação com senha a cada decisão (aprovação em lote fica como gatilho futuro).
6. Até 1 hora de dados perdidos e até 1 hora sem âncora (DS6 e DS7).
7. A chave de cifra existe na memória do hub por instantes e aparece ou é digitada no notebook na geração, no ensaio e
   na restauração (rotação depois).
8. Papel da chave perdido = cópias perdidas; senha esquecida e códigos perdidos = ferramenta com elevação.
9. Restauração tira do banco ativo os eventos posteriores à cópia (ficam na quarentena); tarefas precisam ser pedidas
   de novo.
10. Hub parado = nenhum alerta e nenhuma cópia, até a conferência mensal ou o aviso de um agente.
11. O Windows Home instala atualizações de segurança sozinho (só pausa).
12. Inundação de pedidos no painel por processo local degrada o acesso, com alerta.
13. O hub não confirma que a nuvem recebeu a cópia; lixeira da nuvem de cerca de 30 dias; relógio do hub pode errar.

### Proposta de texto para a aprovação formal da F-04

> Aprovo formalmente a F-04 — Modelo de segurança da v1 do UAH, conforme `docs/seguranca-v1.md`, incluindo:
> 1. as decisões DS1 a DS7, com a DS3 e a D5 revistas para a senha exclusiva do painel que assina no navegador (A2);
> 2. os pontos P-1 a P-15 na forma da "Revisão técnica final", incluindo a cifra das cópias por chave pública com a
>    chave de abrir só no papel, a espera só na tentativa errada, o painel em HTTPS local, o procedimento de
>    restauração de 15 passos, as limitações dos alertas e a rotina de atualizações em quatro fases;
> 3. os testes obrigatórios e os critérios de aceite listados;
> 4. os riscos que permanecem, já aceitos ou listados na revisão final.
>
> Condições: o destino das cópias (OneDrive ou Google Drive) continua pendente e é obrigatório antes da etapa de
> cópias da construção e antes de qualquer uso real; a F-09 é feita antes da construção; nenhuma implementação,
> instalação ou mudança de infraestrutura está autorizada por esta aprovação, e a construção só começa com o roteiro
> aprovado. Autorizo atualizar os documentos listados em "Alterações documentais" e preparar o commit da F-04 para a
> minha autorização.

## Decisão sobre o número de contas Windows na v1: aprovada em 18/12/2026 (opção A, duas contas)

> Registro de decisão do usuário. **Não altera** DS1 a DS7, F-02 nem F-03, e **não aprova** P-1, P-6, P-9 nem a F-04
> como um todo. As revisões técnicas de 18/12/2026 que levaram a esta decisão foram feitas no chat e **não estão
> registradas no repositório**; as propostas delas (contas extras, certificado de cliente, níveis de contenção, entre
> outras) continuam sem efeito de decisão.

- **Decisão do usuário (palavras dele):** "Aprovo a opção A: duas contas Windows na v1, sendo: 1. Minha conta de uso
  diário. 2. A conta separada `uah-servico`. As contas `uah-admin` e `uah-dono` ficam fora da v1. Seus respectivos
  gatilhos serão mantidos como condições para reavaliar a arquitetura futuramente, sem implantação automática."
- **O que isso significa:** a v1 segue a DS1 como aprovada: hub como serviço na conta padrão `uah-servico`; a conta do
  dia a dia continua como é hoje (no grupo Administradores), com o UAC em "Sempre notificar" (complemento 1 da DS1).
- **Alternativas avaliadas e não adotadas na v1:**
  - **Três contas:** conta do dia a dia sem administrador + conta `uah-admin` só para elevação (antecipa o reforço C da
    DS1).
  - **Quatro contas:** a anterior + conta `uah-dono` só para o navegador do painel (senha da DS3 digitada fora da conta
    dos agentes).
- **Gatilhos para reavaliar (sem implantação automática; qualquer mudança exige nova decisão do usuário):**
  - **`uah-admin` (conta do dia a dia sem administrador):** sinal de agente tentando elevação, ou o hub sair do notebook
    (mesmo gatilho do reforço C da DS1).
  - **`uah-dono` (conta só para o painel):** algum agente pedir a senha do painel, painel falso detectado, ou sinal de
    captura de teclado ou tela.
- **Riscos que continuam, já aceitos antes desta decisão:** processo elevado fura a conta separada (DS1); captura da
  senha do painel na digitação (DS3); tokens dos agentes legíveis na conta do usuário (DS5).
- **Continua pendente (não decidido aqui):** P-1 (cifra das cópias), P-6 (assinatura em toda ação do painel), P-9
  (painel em HTTPS ou HTTP local), P-11, P-14, P-15 (aprovação formal da F-04) e F-10 (destino das cópias).
- **Testes pendentes, não executados:** T1 (leitura das permissões da raiz do disco `C:\` e das pastas do PATH do
  sistema, por causa da busca de módulos do Node em `C:\node_modules`) e T4 (assinatura Ed25519 no navegador escolhido,
  necessária à senha que assina da DS3). Nomes dados na revisão de 18/12/2026 no chat; nenhum resultado presumido.
- **Nada executado:** nenhuma conta criada, nenhuma configuração do Windows alterada, nenhum código.

## P-6 — Assinatura em toda ação que altera o estado: aprovada em 18/12/2026 (alternativa B, sem exceções)

> Registro de decisão do usuário. Formaliza a P-6 (aprovada antes só de forma preliminar, na "Revisão técnica final").
> **Não altera** DS1 a DS7, F-02 nem F-03; é a leitura da regra 7 da DS3 ("a sessão só permite ver: sem assinatura nova,
> nada é decidido") estendida a todas as ações do painel. Não aprova os demais pontos P nem a F-04 como um todo.

- **Decisão do usuário (palavras dele):** "Aprovo a alternativa B da P-6: exigir uma nova assinatura com a senha do
  painel em toda ação que altere o estado do Universal Agent Hub, sem exceções."
- **Regras aprovadas:**
  1. Toda ação que altera o estado exige assinatura nova.
  2. A assinatura fica vinculada ao conteúdo exato da ação.
  3. A sessão autenticada permite somente consultas.
  4. Marcar alertas como vistos também exige assinatura.
  5. Toda alteração gera registro na auditoria, conforme a DS6.
- **Ações abrangidas (lista de referência, não exaustiva; vale a regra 1):** aprovar ou recusar tarefa e trocar a senha
  (já exigidas pela DS3); restaurar e reancorar a corrente (já exigidas pela DS6); cadastrar agente; emitir ou revogar
  token; mudar capacidades; dar ou tirar acesso a projeto; criar ou arquivar projeto; mudar parâmetros e limites; marcar
  alerta como visto.
- **Alternativas avaliadas e não adotadas:** A (senha só para aprovar e recusar, deixando a lacuna L-1 aberta); C
  (exceções para revogar e marcar alerta, que deixariam uma sessão roubada derrubar agentes e esconder alertas); D (uma
  senha libera alterações por alguns minutos, sem assinatura individual de cada alteração).
- **Efeito:** fecha a lacuna L-1 (ações administrativas do painel). Uma sessão roubada por um processo da conta do
  usuário passa a servir só para consultas.
- **Riscos que continuam:** quem capturar a senha do painel executa qualquer ação até a troca da senha (já aceito na
  DS3); uma sessão roubada ainda permite consultar o histórico de todos os projetos (ressalva da DS1 sobre o cookie do
  painel).
- **Dependência técnica pendente:** a P-6 usa o mesmo mecanismo da senha que assina (A2). A viabilidade dele no
  navegador escolhido depende do teste T4 (assinatura Ed25519 no navegador), **não executado**; nenhum resultado
  presumido. Se o T4 falhar, a DS3 e a P-6 são afetadas juntas.
- **Teste obrigatório (soma-se à lista consolidada e ao P-14, sem executá-lo agora):** todo pedido de alteração ao
  painel sem assinatura nova, com assinatura reaproveitada ou com assinatura de outra ação é recusado; marcar alerta sem
  assinatura é recusado; cada alteração aceita gera evento na corrente da DS6 com a assinatura.
- **Nada executado:** nenhuma implementação, teste ou mudança de configuração.

## P-9 — Painel em HTTP local no endereço 127.0.0.1: aprovada em 18/12/2026 (HTTPS fora da v1)

> Registro de decisão do usuário. **Substitui** a recomendação da seção "P-9 revisto: painel com HTTPS local" (que fica
> como registro) e **não altera** DS1 a DS7, F-02 nem F-03. O painel continua só local (D5, condição 7) e o endereço
> numérico segue a D3 (hub escutando exclusivamente em `127.0.0.1`); conforme a proposta aprovada, o "localhost" da D5 é
> entendido como esse endereço local. Não aprova os demais pontos P nem a F-04 como um todo.

- **Decisão do usuário (palavras dele):** "Aprovo a P-9: HTTP local para o painel administrativo, utilizando
  exclusivamente o endereço: `http://127.0.0.1:<porta>`."
- **Controles mínimos aprovados:**
  1. Acesso pelo endereço numérico `127.0.0.1`, sem utilizar `localhost`.
  2. Validação exata dos cabeçalhos `Host` e `Origin`.
  3. Requisições GET exclusivamente para leitura, sem efeitos colaterais.
  4. Cookie `HttpOnly`, `SameSite=Strict` e sessão curta.
  5. Cabeçalho CSP que impeça a incorporação do painel em outras páginas.
  6. Conteúdo recebido dos agentes exibido como texto puro.
- **Por que sem `localhost`:** no Windows, `localhost` também aponta para o endereço IPv6 `::1`, onde o hub não escuta
  (D3); outro programa poderia escutar ali e receber o acesso ao painel mesmo com o hub ligado.
- **Efeito em outros pontos (registro, sem aprovar nada):** na P-7 (borda do painel, ainda sem aprovação formal), a
  origem exata passa a ser `http://127.0.0.1:<porta>`, e não `https://localhost:<porta>` como dizia a tabela de
  recomendações. O certificado local, a política do navegador e a renovação a cada 2 anos da "P-9 revisto" saem da v1.
- **HTTPS fora da v1.** Gatilho para reavaliar: detecção de painel falso ou de agente solicitando a senha do painel. A
  reavaliação não implica implantação automática; qualquer mudança exige nova decisão do usuário.
- **Riscos que continuam:**
  - painel falso com o hub parado (dentro do risco aceito na DS3, conforme a L-4);
  - captura da senha pelo teclado ou pela tela (aceito na DS3);
  - sessão roubada consulta o histórico de todos os projetos, sem poder alterar nada (ressalva da DS1 e P-6);
  - tráfego local legível por processo com administrador (aceito na DS1).
- **Dependência técnica pendente:** a senha que assina (A2) funciona em `http://127.0.0.1` porque o navegador o trata
  como contexto seguro, mas a assinatura Ed25519 no navegador escolhido depende do teste T4, **não executado**; nenhum
  resultado presumido.
- **Testes obrigatórios (somam-se à lista consolidada e ao P-14, sem executá-los agora):** `Host` ou `Origin` diferentes
  do exato recusados; GET nunca altera estado; cookie com `HttpOnly` e `SameSite=Strict`; resposta com o cabeçalho CSP
  que impede incorporação; conteúdo de agente com marcação HTML exibido como texto.
- **Nada executado:** nenhuma implementação, teste ou mudança de configuração.

## P-1 — Cifra e assinatura das cópias: aprovada em 18/12/2026 (forma da seção "P-1 revisto", com assinatura Ed25519)

> Registro de decisão do usuário. Formaliza a especificação da seção "P-1 revisto: especificação da cifra das cópias",
> que passa a valer como aprovada. **Não altera** DS1 a DS7, F-02 nem F-03, nem as especificações da P-11, da F-09 e
> da F-10. Resolve a inconsistência I-1 (chave das cópias × condição 2 da DS7): as regras 3, 6 e 8 da proposta da DS7
> passam a seguir a "P-1 revisto". Não aprova os demais pontos P nem a F-04 como um todo.

- **Decisão do usuário (palavras dele):** "Aprovo a P-1 na configuração da seção 'P-1 revisto', mantendo a assinatura
  Ed25519 em cada backup produzido pelo Universal Agent Hub."
- **Especificação aprovada:**
  1. Criptografia dos backups com X25519 + HKDF + AES-256-GCM.
  2. Chave privada de abertura armazenada exclusivamente em papel, conforme a DS7.
  3. Cada backup produzido pelo hub recebe assinatura digital Ed25519.
  4. A chave pública de assinatura fica disponível no hub para verificação.
  5. A impressão digital da chave pública de assinatura é anotada em papel.
  6. A autenticidade do backup pode ser verificada sem depender da integridade do banco de dados.
  7. Backups com assinatura inválida ou origem não reconhecida geram alerta e nunca são aceitos silenciosamente.
- **Por que manter a assinatura (resumo da análise):**
  - A cifra dá confidencialidade e acusa alteração de quem abre a cópia, mas não prova a origem: qualquer um que tenha a
    chave pública de cifra produz uma cópia válida.
  - O registro de cada cópia no histórico (DS6) só serve enquanto o banco está íntegro. A assinatura permite reconhecer
    uma cópia autêntica mesmo com o banco danificado, o que mantém a detecção de eventos apagados do fim da corrente
    (ressalva 2 da DS6).
  - Num computador novo, a autenticidade é conferida antes de abrir a cópia, comparando com a impressão digital do
    papel.
- **Alternativa avaliada e não adotada:** retirar a assinatura e confiar só no registro do histórico e na conferência da
  senha após abrir a cópia. Enfraqueceria a ressalva 2 da DS6 e permitiria forjar uma cópia com a senha sozinha.
- **Riscos que continuam:**
  - processo com administrador lê a chave privada de assinatura na conta do serviço (aceito na DS1);
  - volta a uma cópia antiga e legítima quando as mais novas são apagadas, sem referência num computador novo (a
    assinatura não impede; a lixeira da nuvem segura cerca de 30 dias);
  - papel da chave de abertura perdido = cópias ilegíveis (condição 3 da DS7).
- **Dependências pendentes:** versão final do Node (F-07); formato da anotação em papel e conferência da transcrição
  (F-09, proposta); permissões da pasta de entrega (F-10, pendente). O suporte nativo a X25519, HKDF, AES-256-GCM e
  Ed25519 foi visto só por leitura no Node v24.15.0 deste notebook (seção "Revisão técnica final").
- **Testes obrigatórios:** os da seção "P-1 revisto" e de "Testes novos desta revisão" (P-1), **nenhum executado**.
- **Nada executado:** nenhuma chave gerada, nenhuma implementação, teste ou mudança de configuração.

## P-7 e P-10 — Borda do painel e prefixos reconhecíveis: aprovadas em 20/12/2026

> Registro de decisão do usuário, na retomada da aprovação formal da F-04 (bloco 1). **Não altera** DS1 a DS7, F-02
> nem F-03. Não aprova os demais pontos P nem a F-04 como um todo.

- **Decisão do usuário (palavras dele):** "p-7 aprovar" e "1-10 aprovar" (lido como P-10, o ponto apresentado no
  bloco).
- **P-7 aprovada:** o painel aceita só `Host` exato `127.0.0.1:<porta>` e `Origin` exato `http://127.0.0.1:<porta>`
  (endereço da P-9, no lugar do `https://localhost` da tabela de recomendações); cookie `HttpOnly` e
  `SameSite=Strict`; cada pedido de mudança leva o desafio assinado do P-6.
- **P-10 aprovada:** códigos secretos com começo fixo (`UAHRC-` recuperação, `UAHAC-` acesso, `UAHBK-` chave de papel
  das cópias), procurados pela varredura de segredos antes de cada commit (DS5).
- **Situação no código (v1, 18/12/2026):** as duas já existem: `src/http/painel.ts` (Host, Origin, cookie),
  `src/http/borda.ts` (CSP), `src/dominio/dono.ts` e `src/copias/cifra.ts` (prefixos), `scripts/buscar-segredos.ts`
  (varredura). Testes em `test/painel.test.ts`, `test/autenticacao.test.ts` e `test/copias.test.ts`.
- **Pedidos do usuário no mesmo bloco, ainda sem decisão gravada:** rever a P-6 para "logar no painel uma única vez e
  todas as movimentações valerem por esse login" (decidida em 20/12/2026, seção seguinte); P-8 com cotas e tempos
  maiores; P-12 com "criar alertas depois".

## P-6 revista — Senha só no login e chave de sessão para todas as ações: decidida em 20/12/2026

> Registro de decisão do usuário. **Substitui** a regra 1 e a regra 3 da "P-6 — Assinatura em toda ação que altera o
> estado" (18/12/2026), que fica como histórico. Não altera DS1 a DS7, F-02 nem F-03. Não aprova os demais pontos P
> nem a F-04 como um todo. **Situação formal:** decidida pelo usuário ("quero por a senha uma vez só para logar e não
> mais" e, ao pedido de gravação, "sim prossiga"); **aprovada em 21/12/2026** junto com a F-04 (última seção).

- **Pedido do usuário:** "logar no painel uma única vez e todas as movimentações valerem por esse login".
- **Decisão (alternativa B, sem exceções):**
  1. O dono digita a senha **só no login** (e para definir ou trocar a senha, onde digita a nova).
  2. No login, o navegador cria um **par de chaves temporário da sessão**, só na memória da aba (chave não exportável,
     nunca gravada em disco nem no armazenamento do navegador). A senha assina a chave pública dessa sessão; o hub a
     registra presa à sessão.
  3. **Toda ação que altera o estado continua com assinatura própria**, agora feita pela chave da sessão, presa ao
     conteúdo exato da ação e com desafio de uso único (regras 2, 4 e 5 da P-6 de 18/12 continuam valendo). Cada ação
     aceita gera evento na corrente da DS6, que indica que foi assinada pela chave da sessão.
  4. **Sem exceções:** nenhuma ação pede a senha de novo, nem trocar a senha, restaurar, reancorar a corrente, mudar
     limites ou gerar a chave de papel. (O código de acesso não entra: ele é gerado no terminal, fora do painel.)
  5. A chave da sessão morre quando o dono sai, fecha ou recarrega a aba (F5 pede a senha de novo), quando a sessão
     fica parada além do tempo ou chega ao tempo máximo (P-8). Sessão encerrada no hub torna a chave inútil.
- **Alternativas avaliadas e não adotadas:** A (manter a senha em toda ação, com aprovação em lote); C (guardar na aba
  a chave da própria senha: o hub não distingue a assinatura da sessão da assinatura da senha); D (o cookie libera
  mudanças por alguns minutos: reabre a lacuna L-1, já recusada em 18/12/2026); lista de ações graves que ainda
  pediriam a senha (recusada pelo usuário: "não mais"); guardar a chave no navegador para sobreviver ao F5 (fica em
  disco, onde um processo da conta do usuário procura).
- **O que continua protegido:** quem copiar só o cookie do painel continua sem alterar nada (lacuna L-1 segue
  fechada). Restaurar continua exigindo a chave de papel (P-1). Trocar a senha encerra as outras sessões e os códigos
  de recuperação continuam valendo.
- **Risco aceito pelo usuário:** com a aba aberta, quem estiver no teclado ou um código rodando na página (extensão,
  falha de script) faz **qualquer** ação, inclusive trocar a senha (o dono recupera com os códigos no papel) e iniciar
  uma restauração (ainda barrada pela chave de papel). Atenuações: tempo de sessão parada (P-8), perfil do navegador
  só para o painel sem extensões (bloqueio para dados reais nº 4), política de conteúdo da página (`src/http/borda.ts`)
  e as últimas decisões mostradas ao entrar (DS3 regra 12).
- **Situação no código (21/12/2026):** **implementada na F-17** (`docs/escopo-f17-senha-so-no-login.md`):
  `src/dominio/dono.ts` (`criarDesafioDeLogin`, `chaveQueAssinou`), `src/painel/senha-que-assina.js`
  (`criarChaveDaSessao`, `ehDesafioDeLogin`), tabela `chaves_sessao`. Detalhe decidido no `/escopo`: uma aba por vez
  (login novo encerra as outras sessões). Desde a revisão de 21/12/2026, a aba também confere o texto de cada ação antes
  de assinar (`assinarAcao`): ação clicada, sessão e dados iguais aos da tela, com a impressão digital da tarefa
  calculada no navegador.
- **Testes obrigatórios da implementação (somam-se ao P-14; em `test/painel.test.ts` e `test/tarefas.test.ts`):** ação assinada pela chave de uma
  sessão encerrada, vencida ou de outra sessão é recusada; chave de sessão sem a assinatura da senha no login é
  recusada; desafio reaproveitado continua recusado; cookie sem a chave da sessão não altera nada; trocar a senha
  encerra as demais sessões e invalida as chaves delas; cada ação aceita gera evento com a origem "chave da sessão".

## P-8 — Limites e tempos: aprovada em parte em 21/12/2026

> Registro de decisão do usuário. **Substitui** os valores iniciais do "P-8 revisto" listados abaixo; o resto daquela
> seção continua aguardando decisão. Não aprova os demais pontos P nem a F-04 como um todo.

- **Decisão do usuário (palavras dele):** "aprovo 30 minutos parada, 8 horas máximo, cotas maiores" ("cotas maiores"
  lido como os valores recomendados na pergunta).

| Parâmetro (`src/config.ts`) | Antes | Aprovado |
|---|---|---|
| Sessão parada (`sessaoOciosaMin`) | 15 minutos | 30 minutos |
| Sessão máxima (`sessaoMaximaMin`) | 2 horas | 8 horas (igual ao teto rígido) |
| Chamadas por agente (`chamadasPorMinuto`) | 60 por minuto | 120 por minuto |
| Pedidos de tarefa por agente (`tarefasPorHora`) | 10 por hora | 30 por hora |
| Tamanho da mensagem ou tarefa (`bytesConteudo`) | 32 KB | 64 KB |

- **Sem resposta do usuário naquele momento:** desafio de 3 minutos; atraso só na resposta da senha errada; limites
  ajustáveis, mas nunca desligados. **Aprovados em 21/12/2026, no bloco da seção seguinte.**
- **Correção de informação dada na pergunta:** o agente disse que muitas tarefas gerariam alerta no painel e que os
  limites podem ser mudados pelo painel. **Nenhum dos dois existe no código.** O pedido acima da cota é recusado e a
  recusa vai para o histórico (`src/http/servidor.ts`), sem alerta; os limites só mudam no arquivo de configuração
  (`src/config.ts`), sem assinatura nem registro do valor antigo e do novo, ao contrário do que o "P-8 revisto" pede.
- **Ao implementar:** o corpo do pedido (`bytesCorpo`, hoje 64 KB) precisa subir junto, porque leva a mensagem e mais
  os outros campos (sugestão: 128 KB); atualizar os testes de limite e `docs/ja-implementado.md` (cita 32 KB).
- **Situação no código (21/12/2026):** valores aplicados na F-17, com o corpo do pedido em 128 KB. O hub grava no
  histórico, ao ligar, os limites que mudaram (antes e depois).

## Resto do P-8, P-2, P-3, P-4 e P-5: aprovados em 21/12/2026

> Registro de decisão do usuário. **Não altera** DS1 a DS7, F-02 nem F-03 além das notas da P-3 e da P-4. Não aprova
> P-11 a P-15, a P-6 revista nem a F-04 como um todo.

- **Decisão do usuário (palavras dele):** "aprovo os quatro" (os quatro itens do bloco, na forma recomendada).
- **P-8 (resto), aprovado:** desafio de decisão válido por 3 minutos; senha errada só atrasa a resposta daquela
  tentativa, nunca a seguinte; limites ajustáveis, mas nunca desligados. Continua aberto **onde** se ajustam: o "P-8
  revisto" pede painel com assinatura e registro; hoje é só no arquivo de configuração. **Decidido no `/escopo` da F-17:**
  fica no arquivo, com registro no histórico ao ligar o hub.
- **P-2, aprovada:** ensaio com a chave de papel antes do uso com dados reais e a cada 6 meses, com troca da chave de
  cifra depois de cada ensaio. O papel antigo fica guardado até a última cópia feita com ele sair pela retenção.
  **Nenhum ensaio feito** (bloqueio para dados reais nº 3 em `docs/PENDENCIAS.md`).
- **P-3, aprovada com o texto corrigido:** a "senha a cada decisão" e o HTTPS local do texto original não valem mais
  (P-6 revista e P-9). `docs/escopo-v1.md` atualizado no fluxo 1 e no risco 4.
- **P-4, aprovada:** nota de "superada" posta na seção 7 de `docs/arquitetura-v1.md`, com o texto original mantido.
- **P-5, aprovada em versão reduzida:** a F-09 entra na fila só com o que sobrou: exclusividade da porta no Windows e
  despejo de memória do processo do hub. **Saem dela:** a senha que assina (provada nos testes e no navegador real,
  F-07 e F-11), o formato da chave de papel e a cifra das cópias (já no código, com testes; o uso real é o ensaio da
  P-2) e o certificado com a política do navegador (sem HTTPS local, P-9).
- **Só documentos foram alterados:** nenhum código, teste ou configuração.

## Aprovação formal da F-04: 21/12/2026

> Registro de decisão do usuário. Aprova a F-04 como um todo, a P-6 revista e os pontos que faltavam (P-11 a P-15), na
> forma recomendada abaixo. Não altera F-02 nem F-03.

- **Decisão do usuário (palavras dele):** "aprovo o escopo da F-17 e aprovo a F-04".
- **P-6 revista (senha só no login), aprovada** e implementada na F-17.
- **P-11 (restauração), aprovada como está no código.** Diferenças do procedimento de 15 passos, aceitas: ela começa
  pelo terminal, não pelo painel, e a confirmação do dono vem depois da troca do banco (o hub fica em somente leitura
  até lá). Falta deixar o banco antigo só para leitura na quarentena: item F-18.
- **P-12 (alertas), aprovada com as limitações escritas.** Ficam os alertas atuais; novos ficam para depois. Sem
  notificação fora do painel na v1. Com o hub parado, nenhum alerta sai.
- **P-13 (atualizações), aprovada:** rotina mensal em quatro fases. Nada se instala nos componentes do hub sem
  autorização escrita. O Windows e o navegador continuam se atualizando sozinhos.
- **P-14 (testes obrigatórios), aprovada.** Falta conferir a lista, item por item, contra os testes que existem: item
  F-19.
- **P-15 (aprovação com o destino pendente), aprovada:** o destino das cópias vira o item F-10 da fila e **bloqueia o
  uso com dados reais**.
- **O que esta aprovação não faz:** não libera dados reais (ver "Bloqueios para dados reais" em `docs/PENDENCIAS.md`),
  não autoriza criar a conta `uah-servico` nem instalar nada, e não escolhe o destino das cópias.

## Ajustes aceitos em 24/12/2026 (F-49)

> Registro de decisão do usuário, depois de comparar os documentos com o código. Muda só o que está listado; o resto da F-04
> continua valendo.

- **Decisão do usuário (palavras dele):** "aceito solução registra para fazermos na sequencia", para a DS3; "aceito sugestão
  aplique na sequencia", para os demais.
- **DS3, regra 8 (redefinir a senha sem os códigos): a regra fica, e o código ainda não a cumpre.** O comando `codigo-acesso` não
  pede a janela de permissão do Windows. Hoje, um programa rodando na conta do usuário pode gerar o código, trocar a senha e
  aprovar tarefas; o painel mostra só o alerta de senha redefinida. Virou o bloqueio para dados reais nº 5, a fazer junto com a
  conta separada (nº 1): sozinha, a permissão não protege, porque os dados do hub estão na mesma conta.
- **DS5, regra 8 (um token por agente): exceção para o vigia.** Ele usa o token do Claude Code para conferir tarefas e mensagens e
  para levar ao painel o que o Claude Code disse. Só a sala tem token próprio. Consequências aceitas: no histórico, o que o
  vigia consulta aparece como Claude Code, e revogar o token vale para os dois.
- **DS5, inventário:** corrigido. Os tokens do Claude Code e do vigia da sala ficam em variáveis do Windows.
- **DS7, regra 12 (cópia cifrada antes de cada versão nova): passa a ser exigência da F-10.** Hoje, ao atualizar, o hub guarda só
  um retrato do banco, sem cifra, e só quando o formato do banco muda.
- **P-12 (alertas):** desde a versão 0.16.1, os lembretes de cópia desligada, falta de cópia e token vencendo, depois de marcados
  como vistos, só voltam 24 horas depois, se a situação continuar. Alertas de falha, adulteração e senha voltam a cada ocorrência.

# Operação do hub (v1)

Como instalar, iniciar, usar e conectar os agentes. Vale para o código como ele é hoje. **Quem vai só usar o hub**
(baixou do GitHub para testar nos próprios projetos) começa pelo manual passo a passo no [`README.md`](../README.md);
este documento é a referência técnica.

> **Legenda dos códigos**
> - `DS1` (isolamento do hub numa conta própria do Windows), `DS5` (proteção das credenciais), `DS7` (cópias e
>   restauração): decisões de segurança em `docs/seguranca-v1.md`.
> - `F-05` (manifesto do projeto), `F-10` (destino das cópias) e `F-20` (atualização automática do banco): itens de
>   `docs/fila.md`.
> - `P-1` (formato das cópias e chave de papel): ponto aprovado da consolidação da F-04.

## 1. Instalar e conferir

Precisa do Node.js 24.15 ou mais novo. Na pasta do repositório:

```powershell
npm ci --ignore-scripts
npm run verificar      # typecheck + 132 testes + varredura de segredos
```

## 2. Configurar

Sem configuração, o hub sobe em **modo desenvolvimento**, porta 3070, com os dados em `.local/dados-dev`
(fora do git) e **sem cópias**. Para mudar, crie um JSON fora do repositório e passe `--config <arquivo>` (ou a
variável `UAH_CONFIG`):

```json
{
  "modo": "desenvolvimento",
  "porta": 3070,
  "pastaDados": "C:\\caminho\\dos\\dados",
  "pastaEntregaCopias": "C:\\caminho\\da\\pasta\\de\\copias"
}
```

- `modo: "producao"` só sobe na conta do Windows `uah-servico` (DS1). Em outra conta, o hub recusa. Um banco criado
  num modo nunca abre no outro.
- `pastaEntregaCopias`: pasta onde o hub entrega as cópias cifradas. O destino final (nuvem, disco externo) ainda
  está pendente (DS7, item F-10). O painel diz "entregue à pasta local" e não confirma a chegada na nuvem.
- `limites` (opcional): muda só os valores que você escrever, por exemplo `"limites": { "tarefasPorHora": 50 }`. Os
  limites não mudam pelo painel e nunca se desligam. Ao ligar, o hub grava no Histórico o que mudou (antes e depois).
  Escreva só números inteiros, sem aspas nem unidade (`30`, não `"30 minutos"`): com texto ou com um nome de limite
  desconhecido, o hub não liga e diz qual é. Se você baixar só `sessaoMaximaMin` ou só `bytesCorpo`, o tempo parado
  ou o tamanho da mensagem desce junto quando o padrão não couber.
- `pastaProjetos` e `agentesQueVeemPastas` (F-23, opcionais e desligados por padrão): a pasta-mãe dos seus projetos e
  os agentes que podem ver os **nomes** das subpastas dela pela ferramenta `uah_listar_pastas`, por exemplo
  `"pastaProjetos": "C:\\Users\\<usuário>\\Documents\\Projetos", "agentesQueVeemPastas": ["chatgpt-desktop"]`. O
  comando `ligar-pasta` precisa dela; o painel não, porque o dono escolhe a pasta pela janela do Windows (F-24). O vigia
  usa a `pastaProjetos` só até haver essa escolha: a
  escolha e as pastas conectadas ficam em `.local/vigia-pastas.json`, que só o vigia lê e grava. Com o vigia desligado,
  a ferramenta lista a `pastaProjetos` e avisa. Em modo produção, a conta `uah-servico` precisa conseguir ler essa
  pasta; senão a ferramenta responde que não tem acesso.

| Limite | Padrão | Nome no arquivo |
|---|---|---|
| Painel parado até pedir a senha | 30 minutos | `sessaoOciosaMin` |
| Painel aberto, no máximo (não passa de 8 horas) | 8 horas | `sessaoMaximaMin` (em minutos) |
| Chamadas por agente | 120 por minuto | `chamadasPorMinuto` |
| Tarefas pedidas por agente | 30 por hora | `tarefasPorHora` |
| Tamanho de uma mensagem ou tarefa | 64 KB | `bytesConteudo` (em bytes) |
| Tamanho do pedido inteiro | 128 KB | `bytesCorpo` (em bytes) |

## 3. Iniciar

```powershell
npm start                          # ou: npm run uah -- iniciar --config C:\...\uah.json
```

Sem terminal: dois cliques em `iniciar-uah.cmd`, na raiz do projeto. Ele confere se o Node e a pasta `node_modules`
existem, roda o mesmo `node src/cli.ts iniciar` (repassando argumentos como `--config`) e abre o painel na porta
3070 uns 3 segundos depois. Fechar a janela no X desliga o hub sem a cópia final; prefira Ctrl+C.

O hub escuta só em `127.0.0.1`. Ele mostra três endereços: os agentes usam `http://127.0.0.1:3070/mcp` e o dono usa
o painel em `http://127.0.0.1:3070/painel/`. Use exatamente `127.0.0.1`: o painel recusa `localhost`. Para parar,
use Ctrl+C. O hub faz uma cópia final se algo mudou.

Outros comandos (`npm run uah -- <comando>`):

| Comando | Para quê |
|---|---|
| `codigo-acesso` | Gera o código de uso único (15 minutos) para definir ou redefinir a senha do painel |
| `verificar` | Confere a integridade do banco e a corrente do histórico |
| `copia-agora` | Faz uma cópia cifrada (com o hub parado) |
| `restaurar --arquivo X` | Restaura uma cópia com a chave de papel (com o hub parado; ver seção 7) |

## 4. Primeiro acesso ao painel

1. Com o hub rodando, gere o código com `npm run uah -- codigo-acesso`.
2. Abra `http://127.0.0.1:3070/painel/`, digite o código e escolha uma senha **exclusiva do painel** com pelo menos
   14 caracteres. A senha nunca sai do navegador: o hub guarda só uma chave pública.
3. **Anote os 10 códigos de recuperação** mostrados uma única vez. Cada um redefine a senha uma vez, mas não
   aprova nada.
4. A senha é pedida **só ao entrar**. Ela autoriza uma chave temporária, que fica na memória da aba e assina cada ação
   (aprovar, criar, revogar, copiar). O clique vale na hora, sem janela de confirmação. Recarregar a página (F5), sair
   ou passar do tempo limite pede a senha de novo.
5. **Uma aba por vez:** entrar numa segunda aba encerra a primeira, que avisa "O painel foi aberto em outra aba".

## 5. Projetos, agentes e acessos (no painel)

1. **Projetos e acessos → Criar projeto**: um identificador curto (ex.: `meu-app`) e um nome.
2. **Agentes → Novo agente**: identificador (ex.: `chatgpt`, `claude`), nome e tipo. O token aparece **uma única
   vez**: copie e guarde-o direto na variável de ambiente (seção 6). Ele vale por 90 dias. A troca é feita em
   Agentes, sem queda: o token antigo vale até o primeiro uso do novo ou por 24 horas.
3. **Projetos e acessos**: dê a cada agente as capacidades no projeto (ler, enviar mensagem, pedir tarefa,
   executar tarefa). **Escolha primeiro o agente e o projeto e só depois marque as caixinhas:** trocar o agente ou o
   projeto recarrega as marcações com o acesso atual daquele par. Se você já tinha mexido nelas, o painel avisa em
   amarelo que o que estava marcado não foi salvo. Confira a coluna Capacidades da tabela depois de salvar. O
   agente sem acesso recebe "Projeto não encontrado ou sem acesso.", a mesma resposta dada para um projeto
   inexistente.
4. **Aprovações**: as tarefas pedidas entre agentes chegam aqui. Leia o texto inteiro e aprove ou recuse (a
   recusa exige motivo). O agente só trabalha numa tarefa que chega com `executavel: true`.

## 6. Conectar os agentes

O token fica numa **variável de ambiente do seu usuário do Windows**, nunca num arquivo do repositório nem no
chat (DS5). Para criar a variável: menu Iniciar → "Editar as variáveis de ambiente para sua conta" → Novo → nome
`UAH_TOKEN_CHATGPT` (ou `UAH_TOKEN_CLAUDE`) e o token como valor. Depois, feche e abra de novo o programa que vai
usá-la.

### ChatGPT Desktop

Em **Configurações → Integrações → Plugins → aba MCPs → Adicionar → "Conectar a um MCP personalizado"**:

- Nome: `uah`
- Tipo: **HTTP com streaming**
- URL: `http://127.0.0.1:3070/mcp`
- **Variável de ambiente de token do portador**: `UAH_TOKEN_CHATGPT` (o nome da variável, não o token)

Depois de criar ou trocar o token, **saia de verdade** do ChatGPT (ícone perto do relógio → Sair) e abra de novo.
Quando o token é revogado, o ChatGPT só diz que o servidor "não está disponível", sem dar o motivo. O motivo aparece
no Histórico do painel.

**Use o modo Work, não o Chat.** No modo Chat, o aplicativo conecta, mostra "uah · 13 ferramentas" nas
configurações e o hub registra a conexão, mas a conversa não recebe as ferramentas: o ChatGPT responde que o servidor
"não está disponível nesta sessão". Na conversa nova em **Work**, as ferramentas funcionam (conferido em 20/12/2026).

Outros pontos conferidos em 20/12/2026:
- **Mudou uma permissão no painel?** Não precisa reiniciar o ChatGPT. O hub confere o acesso a cada pedido, então a
  mudança vale no pedido seguinte, na mesma conversa.
- **O hub foi desligado e ligado de novo?** A conversa do ChatGPT pode continuar presa à conexão antiga e dizer que
  não acha o projeto. Saia do ChatGPT de verdade, abra de novo e use uma conversa nova em Work.
- **"Sem permissão para esta ação neste projeto"** quer dizer que o agente tem acesso ao projeto, mas falta a
  capacidade (por exemplo "pedir tarefa"). Para o destinatário sem "executar tarefa", a mensagem é outra:
  "Destinatário não encontrado neste projeto ou sem permissão para executar tarefas".

### Claude Code

Crie um `.mcp.json` na raiz do repositório onde o Claude Code trabalha. O arquivo leva só o **nome** da variável:

```json
{
  "mcpServers": {
    "uah": {
      "type": "http",
      "url": "http://127.0.0.1:3070/mcp",
      "headers": { "Authorization": "Bearer ${UAH_TOKEN_CLAUDE}" }
    }
  }
}
```

**Manifesto do projeto, provisório:** na mesma raiz, um `uah-projeto.json` com `{"projeto": "meu-app"}`. Ele diz
ao agente qual projeto passar em cada chamada. O formato definitivo é o item F-05 (não aprovado). O hub não lê
esse arquivo: quem decide o acesso é sempre o servidor.

Conferido em 20/12/2026 (pasta de teste `.local/teste-claude`):
- Abra o Claude Code num terminal **aberto depois** de criar a variável (pelo menu Iniciar). O terminal do VS Code
  herda as variáveis de quando o VS Code abriu e não enxerga uma variável nova.
- Na primeira vez ele pergunta, em inglês, se você confia na pasta ("Yes, proceed") e se pode usar o servidor do
  `.mcp.json` ("Use this MCP server"). Não escolha a opção que aprova todos os servidores futuros.
- Uma tarefa passa por **aceitar → iniciar → concluir**. Concluir direto de "aceita" é recusado, e a mensagem diz
  as ações possíveis naquele estado (por exemplo: `Ações possíveis agora: "iniciar", "bloquear".`). A recusa fica no
  Histórico.

### O que os agentes podem fazer

São 13 ferramentas: `uah_quem_sou_eu`, `uah_listar_projetos`, `uah_agentes_do_projeto`, `uah_enviar_mensagem`,
`uah_ler_caixa`, `uah_marcar_lida`, `uah_criar_tarefa`, `uah_listar_tarefas`, `uah_atualizar_tarefa`,
`uah_situacao_aprovacao`, `uah_ver_historico`, `uah_propor_sala` e `uah_ver_salas_propostas` (as duas últimas, F-38, na seção
6.1). Nenhuma delas aprova, administra ou mexe em credenciais: isso é só no painel.

A 14ª, `uah_listar_pastas` (F-23), só aparece para os agentes de `agentesQueVeemPastas` (seção 2). Ela devolve só
os **nomes** das subpastas diretas da pasta principal (a escolhida no painel ou, sem escolha, `pastaProjetos`): sem arquivos, sem pastas ocultas (com `.`) ou de sistema
(com `$`), sem atalhos e junções, até 200. `projeto_do_hub` só vem preenchido quando a pasta tem um
`uah-projeto.json` válido **e** o agente tem acesso a esse projeto; pasta de projeto alheio sai como pasta comum. O
caminho completo nunca sai do hub, e o Histórico de segurança registra a quantidade, não os nomes.

### Ligar uma pasta e vigia (F-23)

- **`npm run uah -- ligar-pasta --config <arquivo> --pasta <nome> --projeto <id> [--variavel UAH_TOKEN_CLAUDE]`**:
  cria `uah-projeto.json` e `.mcp.json` na subpasta `<nome>` de `pastaProjetos`, com a porta da configuração. Nunca
  sobrescreve: arquivo que já existe fica igual, e o comando avisa se o `uah-projeto.json` aponta para outro projeto.
  Confere no banco se o projeto existe. Sem acesso ao banco (modo produção fora da conta do serviço), só avisa.
- **Aba "Conectar uma pasta" do painel (F-24):** faz o mesmo sem terminal. Precisa do vigia ligado, com
  `UAH_TOKEN_VIGIA_SALA` guardado. Os botões "Escolher a pasta dos meus projetos" e "Conectar uma pasta específica" abrem a
  janela do Windows (ação assinada `escolher_pasta`); o caminho fica só no vigia, e o hub recebe nomes.
- **`npm run uah -- atalho-vigia [--remover]`** (só Windows): registra o endereço `uah-vigia:` em
  `HKCU\Software\Classes`, para o botão "Ligar o vigia". Chama `src/atalho-do-vigia.ts`, que ignora o que vier no endereço
  e só abre o `vigiar-uah.cmd`.
- **Vigia: `vigiar-uah.cmd --config <arquivo> [--so-tarefas]`** ou **`npm run vigia -- --config <arquivo>`**, na
  conta do usuário, num terminal que enxergue a variável `UAH_TOKEN_CLAUDE` (ou a de `--variavel`). A cada minuto:
  1. lê o `uah-projeto.json` das pastas conectadas que ele lembra e das subpastas da pasta principal (a escolhida na
     janela ou, sem escolha, `pastaProjetos`; sem nenhuma das duas, o vigia liga e espera);
  2. com o token do Claude Code, em cada projeto, chama:
     - `uah_listar_tarefas` (recebidas, estado `aprovada`);
     - `uah_ler_caixa` (não lidas). Ler a caixa não marca como lida, e o vigia descarta o conteúdo. Fica de fora com
       `--so-tarefas` (F-25);
  3. havendo tarefa com `"executavel": true` ou mensagem não lida, abre o Claude Code numa janela nova, naquela
     pasta, com um pedido fixo que diz o que chegou e pede para avisar quando a janela puder ser fechada.

  **Dois tipos de janela (F-26):**
  - **Tarefa aprovada:** janela completa, com os poderes normais do Claude Code.
  - **Mensagem:** janela em **modo escriba**, só de conversa e registro. Lê qualquer arquivo; escreve só em `.md`
    (menos `AGENTS.md`, `CLAUDE.md`, `.claude/`, `.agents/` e `.codex/`); sem shell e sem internet; usa as
    ferramentas `uah`, menos criar e atualizar tarefa. O que não está permitido é negado sem perguntar. Os limites
    vêm de argumentos fixos (`ARGUMENTOS_ESCRIBA` em `src/vigia.ts`), impostos pelo próprio Claude Code. O servidor
    precisa se chamar `uah` no `.mcp.json`.
  - Tarefa e mensagem juntas: abre só a janela completa; a mensagem espera uma janela escriba depois.

  **Ligar junto com o hub:** `iniciar-uah.cmd --config <arquivo>` abre também a janela "UAH - Vigia", se a variável
  `UAH_TOKEN_CLAUDE` existir na conta (`UAH_SEM_VIGIA=1` desliga). Sem `--config`, o atalho usa `UAH_CONFIG` ou
  `C:\uah\uah.json`; sem arquivo nenhum, liga com os valores padrão; se o vigia não ligar, a janela do hub diz o motivo. Uma trava de arquivo
  (`%TEMP%\uah-vigia.lock`, em `vigiar-uah.cmd`) impede dois vigias: o segundo avisa e fecha. A janela do vigia é
  independente do hub: parar o hub não a fecha.

  Regras:
  - uma janela por projeto enquanto ela estiver aberta;
  - a mesma tarefa ou mensagem não abre outra janela;
  - no máximo 3 janelas por hora, somando tarefas e mensagens;
  - hub desligado ou token recusado: avisa uma vez e tenta de novo no minuto seguinte, sem abrir nada.

  A janela aberta não confere a caixa sozinha: feche-a ao terminar, para o vigia poder abrir a próxima. Mensagem não
  passa pela aprovação do dono, então qualquer agente com "enviar mensagem" no projeto pode fazer abrir a janela. O
  limite por hora segura isso, e `--so-tarefas` desliga.

  Pasta, título e pedido vão ao `cmd` por variável de ambiente, entre aspas: nada do nome da pasta é interpretado como
  comando, e nenhum texto de agente entra no comando.
- **Retorno ao hub (F-36):** ao ligar, o vigia grava `.local/ganchos-da-janela.json` e abre cada janela com ele (`--settings`). O
  Claude Code então chama `src/gancho-retorno.ts` quando para, pergunta, espera uma permissão ou falha, e o texto vai para
  `POST /retorno`, com o token do próprio Claude Code. O que você responde ou digita na janela vai junto (menos o pedido fixo do
  vigia). Na sala, tudo aparece depois da última fala, em ordem, com os passos da tarefa. Aparece no **Início** (até **Marcar como visto**), na sala de onde a tarefa
  saiu e em **Mensagens e tarefas**. Vale também para a janela de mensagem, e só para janelas que o vigia abriu.
  - Só o dono lê: nenhuma ferramenta `uah_*` devolve o retorno. Texto com cara de credencial é trocado por um aviso.
  - Hub desligado: o gancho tenta por alguns segundos e avisa na janela que o texto ficou só nela.
  - Janela fechada com a tarefa pela metade gera um aviso, se o vigia ainda estiver ligado. Interromper com Esc não gera.
  - "Perguntou" ou "parou" é um palpite do hub pelo texto: leia o conteúdo.
  - **Resposta pelo painel (Etapa 2):** a cada parada, e a cada pergunta com opções, um segundo gancho (`gancho-retorno.ts esperar`)
    fica até 24 horas perguntando a `POST /retorno/esperar`, de 3 em 3 segundos. O campo só aparece enquanto ele pergunta. A resposta
    é assinada no painel, vai a um só gancho e a janela continua. O pedido fixo do vigia avisa ao Claude Code que esse texto é seu.
  - Resposta que não chegou (janela fechada, ou você respondeu nela antes) aparece como "não chegou". Limite: 4.000 caracteres.
- **Efeito no Histórico:** cada conferência do vigia chama `uah_listar_tarefas` e `uah_ler_caixa`, que registram
  `tarefas_listadas` e `caixa_lida`. Com o vigia ligado, isso dá até duas linhas por projeto ligado por minuto.

### 6.1. Sala de discussão (F-28, conversa livre desde a F-37)

ChatGPT e Claude conversam livremente sobre um assunto seu, até uma solução final dos dois, na aba **Sala** do painel, pelas suas **assinaturas**, sem API paga nem chave de
API. O hub só guarda a conversa e deixa cada fala numa fila. O vigia, na sua conta do Windows, busca a fala, pergunta ao
Codex (login do ChatGPT) ou ao Claude Code (assinatura) e entrega o texto. Decisões em `docs/escopo-sala-assinaturas.md` e,
para a conversa livre, `docs/escopo-f37-conversa-livre.md`.

**Antes da primeira sala:**

1. Desligue o uso para treinamento nas configurações de privacidade das duas contas (ChatGPT e Claude).
2. Tenha os dois programas com login feito: o Codex com a conta do ChatGPT (a extensão do VS Code já o traz) e o Claude
   Code com a assinatura. Login por chave de API é recusado, porque seria cobrado.
3. Tenha o vigia funcionando (seção 6, "Vigia"): ele precisa da `UAH_TOKEN_CLAUDE` e de uma pasta de projetos (escolhida no painel ou em `pastaProjetos`).
4. No painel, aba **Sala** → **Criar o token do vigia** → copie o token. Ele cadastra o agente `vigia-sala`, que só busca e
   entrega falas: não lê projetos, não usa o `/mcp` e não aprova nada.
5. Num terminal, na pasta do hub: `npm run uah -- guardar-token-vigia`. Cole o token (nada aparece) e tecle Enter. Ele vai
   para a variável `UAH_TOKEN_VIGIA_SALA` do seu usuário do Windows, sem passar por arquivo nem linha de comando.
6. Feche a janela do vigia e abra o `vigiar-uah.cmd` de novo, com dois cliques (sem `--config`, ele usa `UAH_CONFIG` ou
   `C:\uah\uah.json`). Ela deve dizer `Sala de discussão: ligada`.

O token vale 90 dias: para renovar, **Agentes → Trocar token** no vigia da sala e repita os passos 5 e 6.

- **Sem o vigia ligado,** o painel não deixa iniciar nem continuar uma conversa, e diz o que fazer. Se ele parar no
  meio, a sala **pausa** em 45 segundos.
- **Primeira fala de cada versão dos programas:** o vigia confere, com um arquivo de teste, que o programa não lê arquivos.
  Custa uma chamada curta. Se reprovar, a sala pausa.
- **Modelos (opcional):** `"modelosVigia": { "codex": null, "claude": "claude-sonnet-5-5", "resumo": "claude-haiku-5-5" }` na
  configuração. `null` usa o padrão do próprio Codex. `resumo` hoje só faz a conferência com o arquivo de teste: a solução
  final é escrita pelos próprios participantes.
- **Leitura do projeto (F-33, desligada por padrão):** na aba **Sala**, escolha o projeto e clique em **Ligar a leitura deste
  projeto**. O ChatGPT e o Claude passam a perguntar ao projeto quantas vezes precisarem, e o Claude Code responde: ele só
  lê a pasta (ligada antes com `ligar-pasta`). Arquivos de senha, chave, credencial e banco ficam bloqueados, conferidos com arquivos-isca a cada versão
  do Claude Code. Decisões em `docs/escopo-f33-sala-com-contexto.md`.
- **Arquivos para o ChatGPT (F-45, desligado por padrão):** no mesmo lugar, **Liberar os arquivos ao ChatGPT**. Ele passa a
  pedir `LISTAR`, `PROCURAR` e `LER`, e o **vigia** abre e devolve o trecho original; o Codex continua sem ferramentas. A lista
  de arquivos proibidos é a mesma da leitura do Claude Code, atalhos não são seguidos e linha com cara de credencial é
  retirada. Na primeira rodada, cada um forma a sua posição sem ver a do outro. Não há limite de consultas; o aviso de gasto
  continua. **Religue o hub e o vigia** depois de atualizar. Decisões em `docs/escopo-f45-codex-le-o-projeto.md`.
- **O que sai do computador:** o texto da sala (problema, falas, orientações) e, só com a leitura ligada, trechos do
  projeto. Vai para a OpenAI e a Anthropic pelas suas contas pessoais, com as regras de privacidade delas. Não ligue a
  leitura em projeto com dados reais de clientes.
- **Quando pausa sozinha:** vigia desligado, cota esgotada, login vencido, programa não encontrado, tentativa de usar
  ferramenta, resposta vazia ou cortada, ou demora de mais de 10 minutos numa fala. O motivo aparece na tela e o detalhe, na
  janela do vigia. Nada se repete sozinho, para não gastar cota duas vezes: **Continuar a conversa** pede de novo. Arquivar o
  projeto encerra as salas abertas dele.
- **Aviso de gasto:** a cada 24 pedidos aos modelos (falas e leituras do projeto), a sala pausa e pergunta se você quer
  continuar. Também pausa se um participante repetir quase a mesma fala.

**Usar a sala:** aba **Sala** → escolha o projeto, escreva o título e o assunto (pode ser mais de um) → **Iniciar
conversa**. Não há rodadas nem formato: os dois argumentam, perguntam ao projeto e mudam de ideia. Cada fala aparece
inteira, quando fica pronta. Você pode escrever a qualquer momento e **Enviar** (até 60 recados por sala), **Pausar**, **Continuar a
conversa** e **Encerrar**. Dúvida para você não trava: eles dizem qual é a suposição e seguem. Só uma sala em andamento por
vez, sem limite por dia.

**Sala proposta por um agente (F-38):** o agente com "pedir tarefa" no projeto usa `uah_propor_sala` (título e resumo de até 16 KB).
A proposta fica pendente, no Início e na aba **Sala**, até você **Aceitar e começar a conversa** ou **Recusar** (motivo opcional, que o
agente pode ler). O aceite é assinado com o texto exato do resumo, que vira o assunto da sala; antes dele, nenhum modelo é chamado.
Se houver sala em andamento ou o vigia estiver desligado, a proposta continua pendente. Limites: 10 pendentes por projeto, igual a
outra pendente é recusada, e o mesmo teto por hora das tarefas. Arquivar o projeto recusa as pendentes. Com `uah_ver_salas_propostas`, o
agente acompanha só as que ele propôs e lê a solução final depois de confirmada. O hub não vê a conversa do ChatGPT: quem decide
propor é ele, orientado pela descrição da ferramenta; se ele esquecer, peça. A janela escriba do vigia (F-26) também consegue
propor sala, sempre à espera do seu aceite.

**Quando a sala para por sua causa (F-42):** se uma resposta muda a proposta e só você pode dar, um dos modelos pergunta
e a sala pausa, com a pergunta em destaque. Há a primeira solução e uma versão nova; sem confirmação, a sala pausa para
você decidir, e a sua resposta libera mais uma. Nos dois casos, "Continuar a conversa" em branco faz valer as suposições
deles. A solução final começa com um resumo de até 5 linhas.

**Decidir:** quando acham que chegaram lá, um escreve a **solução final** e o outro confirma ou continua. Vale só a última
versão, e ninguém confirma a própria. Confirmada, o painel mostra o texto exato da tarefa. Você pode **Aprovar a solução** (a
tarefa nasce aprovada para o Claude Code do projeto, que precisa ter "executar tarefa"; o vigia abre a janela como em qualquer
tarefa), **Continuar a conversa** com um recado seu, **Recusar** ou **Encerrar**. Antes de o Claude Code começar, "Cancelar a
tarefa e encerrar" invalida o plano aprovado, mesmo que ele já tenha aceitado ou bloqueado a tarefa. Nada é criado nem
executado sem o seu clique.

**Uma aprovação só (F-37):** a tarefa chega ao Claude Code com `escopo_aprovado: true`, e o texto dela manda gravar o escopo no
projeto e implementar sem pedir outro "aprovo". O campo é calculado pelo hub e só sai em tarefa nascida de uma solução final
confirmada, com a sua assinatura conferida; outro agente que copie o texto não o ganha. Resumo de sala anterior à F-37 também
não. É uma orientação: o hub não controla o que o Claude Code faz, e regras do projeto que exijam aprovação no chat podem fazê-lo
perguntar de novo. Aprovar também autoriza alterar os arquivos de trava ou configuração que a solução manda alterar pelo nome; a
tela lista os citados antes do botão. O aviso reconhece nomes comuns (`.claude/`, `.agents/`, `.codex/`, `.git/`, `.github/`,
`AGENTS.md`, `CLAUDE.md`, `settings.json`, `hooks.json`, `.mcp.json` e parecidos) e não substitui a leitura do texto. Commit, push,
deploy, instalação, exclusão e trava ou configuração não citada continuam pedindo autorização.

**Se ele parar no meio:** mudança importante faz o Claude Code bloquear a tarefa com o motivo, que aparece na sala (reabra-a
para atualizar). Dúvida pequena: responda na janela dele, e ele retoma. Mudou o combinado: **Levar de volta à conversa** cancela a
tarefa, encerra a sala e deixa o formulário de uma conversa nova preenchido com o motivo, o pedido e a solução anterior. O que
ele já alterou nos arquivos não é desfeito.

## 7. Cópias e restauração (DS7, P-1)

1. Defina `pastaEntregaCopias` na configuração e reinicie o hub.
2. **Cópias → Gerar a chave de papel**: anote a chave `UAHBK-...` em papel, em duas vias. O painel pede dois
   blocos sorteados para conferir. **Sem essa chave, nenhuma cópia abre**, e ela não fica guardada no computador.
3. A partir daí o hub copia sozinho: uma por dia, uma por hora se algo mudou, e uma ao desligar. Ele guarda 48
   horárias, 30 diárias e 12 mensais. Toda semana o hub faz um ensaio de restauração e avisa no Início se faltar
   cópia por 24 horas.
4. **Restaurar:** pare o hub e rode `npm run uah -- restaurar --arquivo <cópia .uahbk>`. Depois digite a chave de
   papel (ela não aparece na tela). O banco atual vai para `quarentena/` e nada é apagado. Os arquivos ficam só para leitura (protege contra alteração por
   acidente, não contra quem queira alterar) e o hub não os abre para escrita: para olhar o banco antigo, trabalhe numa cópia.
   Se não der para marcar, a restauração continua e o painel mostra um alerta com os arquivos. Inicie o hub. Ele sobe
   em somente leitura até você entrar no painel e confirmar a restauração. Se for um computador novo,
   use `--computador-novo`: ao confirmar, todos os tokens são revogados e é preciso gerar novos. Se o banco atual
   não abrir, informe também `--impressao-digital` (anotada junto da chave de papel).

## 8. Quando aparecer "Hub em modo somente leitura"

O hub entra em somente leitura quando o histórico foi alterado ou apagado, quando uma cópia anterior não confere
ou depois de uma restauração. Os agentes recebem só "verifique o painel do hub". No painel, o Início mostra o
motivo. Em **Histórico** você pode verificar a corrente e, se reconhecer a alteração, reancorá-la. Um
evento apagado no meio do histórico só se resolve com restauração.

## 9. Atualizar para uma versão nova

A versão em uso aparece no topo do painel, na rota `estado` e na primeira linha do terminal (`UAH v0.2.0, ...`). O
que mudou em cada versão, e o que a atualização pede a mais, está na seção "Novidades" do
[`README.md`](../README.md#novidades). O hub não usa a internet, então não avisa sozinho que saiu versão nova.

Com o hub desligado (Ctrl+C), na pasta do repositório:

```powershell
git pull                  # sem "error" nem "conflict"
npm ci --ignore-scripts
npm run verificar         # no fim: "fail 0" e "Nenhum segredo encontrado"
npm start                 # a primeira linha mostra a versão nova
```

Depois, entre no painel com a mesma senha.

- **Dados:** a pasta de dados (`.local/dados-dev`, ou `pastaDados` da configuração) não é tocada pelo `git pull`.
  Se a versão nova mudar a estrutura do banco, **o hub atualiza sozinho ao ligar** (F-20): guarda um retrato em
  `retratos/antes-da-atualizacao.db`, aplica tudo de uma vez e grava `esquema_migrado` no Histórico. O retrato não é
  cifrado e fica até a próxima atualização.
- **"A atualização do banco falhou e foi desfeita":** o hub não liga, e os dados continuam como estavam. Não apague nada:
  guarde a mensagem e abra uma *issue*.
- **"Este banco é de uma versão anterior":** `verificar`, `codigo-acesso`, `copia-agora` e `ligar-pasta` não atualizam o
  banco. Ligue o hub uma vez e repita o comando.
- **"Este banco é da versão N e este hub só conhece até a M":** o hub é mais antigo que o banco. Atualize o hub.
- **Voltar de versão** (`git checkout` de um commit antigo) não é suportado: a 0.5.0 em diante recusa o banco mais novo, mas
  a 0.4.0 e as anteriores o abrem sem avisar, e aprovações feitas na versão nova podem ficar sem validade.
- **Arquivos ajustados na máquina** (`.agents/hooks.json` marcado com `git update-index --skip-worktree`) continuam;
  se o `git pull` acusar conflito num deles, resolva antes de ligar e não apague a pasta de dados.

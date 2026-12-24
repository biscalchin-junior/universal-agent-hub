# Universal Agent Hub (UAH)

Um "correio" local para assistentes de IA. O **ChatGPT** e o **Claude Code** (e, no futuro, outros) trocam
mensagens e tarefas por um hub que roda **no seu próprio computador**, sem você copiar e colar entre eles. Cada
projeto fica isolado, cada IA entra com uma chave própria, e **nenhuma tarefa entre IAs anda sem a sua aprovação**
num painel protegido por senha. Tudo fica registrado num histórico que não se apaga.

> **Fase de teste.** A versão 1 funciona e foi conferida com o ChatGPT Desktop e o Claude Code de verdade (dez/2026),
> mas **ainda não está pronta para dados sensíveis**: use em projetos de teste ou em código que você mostraria a um
> colega, sem senhas, chaves ou dados de clientes nas mensagens. Testada só no **Windows 11**.

Este arquivo é o **manual de uso**. Os detalhes técnicos estão em [`docs/operacao.md`](docs/operacao.md).
O código deste repositório está sob a licença [Apache 2.0](LICENSE), que permite uso, modificação e redistribuição
sujeitos às condições da licença, incluindo preservação dos avisos e entrega de uma cópia da licença.

## Sumário

1. [Como funciona, em uma figura](#1-como-funciona-em-uma-figura)
2. [O que você precisa](#2-o-que-você-precisa)
3. [Baixar e instalar](#3-baixar-e-instalar)
4. [Ligar o hub e criar a senha do painel](#4-ligar-o-hub-e-criar-a-senha-do-painel)
5. [Cadastrar um projeto seu](#5-cadastrar-um-projeto-seu)
6. [Cadastrar as IAs e guardar as chaves](#6-cadastrar-as-ias-e-guardar-as-chaves)
7. [Dar acesso às IAs no projeto](#7-dar-acesso-às-ias-no-projeto)
8. [Conectar o Claude Code em cada repositório](#8-conectar-o-claude-code-em-cada-repositório)
9. [Conectar o ChatGPT Desktop](#9-conectar-o-chatgpt-desktop)
10. [Usar no dia a dia](#10-usar-no-dia-a-dia)
11. [Problemas comuns](#11-problemas-comuns)
12. [Limites desta versão](#12-limites-desta-versão)
13. [Atualizar, desligar e dar retorno](#13-atualizar-desligar-e-dar-retorno)
14. [Novidades](#novidades)
15. [O que vem por aí](#o-que-vem-por-aí)

## 1. Como funciona, em uma figura

```text
 ChatGPT Desktop (modo Work)          o hub, no seu PC             Claude Code (no repositório)
 "pense e planeje"         ──────▶   127.0.0.1:3070   ◀──────     "faça no código"
                                         │
                                 painel do dono (você)
                          entra com senha; aprova ou recusa cada tarefa
```

1. Você conversa com o ChatGPT e ele **pede uma tarefa** ao Claude Code pelo hub. A tarefa nasce "proposta".
2. Você **aprova** (ou recusa, com motivo) no painel do hub.
3. No repositório, o Claude Code **lê a caixa de entrada**, aceita, faz o trabalho e conclui com o resultado.
4. O ChatGPT **lê o resultado** quando você pedir.

As IAs também trocam **mensagens** (perguntas, respostas, avisos) sem precisar de aprovação. Nada é em tempo real:
cada IA lê a caixa quando está trabalhando, como quem confere o correio.

## 2. O que você precisa

| Item | Para quê |
|---|---|
| **Node.js 24.15 ou mais novo** ([nodejs.org](https://nodejs.org)) | Roda o hub. Confira com `node --version` |
| **Git** | Baixar o código |
| **Claude Code** e/ou **ChatGPT Desktop** | As IAs que vão conversar. O ChatGPT precisa ser o **aplicativo de computador**, não o site |
| Um navegador | Abrir o painel do dono |

O hub não precisa de internet nem instala nada no Windows. Ele usa só a porta **3070** do próprio computador.

## 3. Baixar e instalar

No PowerShell (ou no terminal do VS Code), na pasta onde você guarda projetos:

```powershell
git clone https://github.com/biscalchin-junior/universal-agent-hub.git
cd universal-agent-hub
npm ci --ignore-scripts
npm run verificar
```

**Deu certo quando** o último comando terminar com `fail 0` e `Nenhum segredo encontrado`.

## 4. Ligar o hub e criar a senha do painel

1. Na pasta do hub, dê **dois cliques em `iniciar-uah.cmd`** (ou rode `npm start` num terminal). O atalho abre uma
   janela preta e, uns 3 segundos depois, o painel no navegador. **Deixe essa janela aberta**: fechá-la desliga o hub.
   Ela mostra:
   - `Agentes (MCP): http://127.0.0.1:3070/mcp` (o endereço que as IAs usam);
   - `Painel do dono: http://127.0.0.1:3070/painel/` (o seu endereço);
   - um aviso de que as cópias estão desligadas. Em teste, tudo bem.
2. Em **outro** terminal, na mesma pasta, gere o código de primeiro acesso:
   ```powershell
   npm run uah -- codigo-acesso
   ```
   Aparece um código `UAHAC-...`, que vale por 15 minutos.
3. No navegador, abra **`http://127.0.0.1:3070/painel/`**. Escreva `127.0.0.1`, não `localhost`: o painel recusa
   `localhost` de propósito.
4. Na tela **"Definir a senha do painel"**, digite o código e crie uma senha **só deste painel**, com pelo menos 14
   caracteres. Uma frase de 4 palavras ou mais funciona bem. Colar não funciona nesses campos: digite.
5. Clique em **"Definir senha"**. Aparecem **10 códigos de recuperação** (`UAHRC-...`) **uma única vez**. Anote no
   papel: cada um cria uma senha nova se você esquecer a atual.
6. Clique em **"Já anotei no papel — entrar"** e entre com a senha.

A senha é pedida **só ao entrar**. Depois disso, cada botão (criar, aprovar, recusar, revogar) **vale no primeiro
clique**, sem janela de confirmação: leia antes de clicar. Ao terminar, clique em **"Sair"**.

- O painel pede a senha de novo se você recarregar a página (F5), ficar 30 minutos sem usar ou passar de 8 horas.
- Só uma aba por vez: entrar numa segunda aba encerra a primeira.
- A senha nunca sai do navegador. Ela autoriza uma chave temporária, que **assina** cada ação; o hub guarda só as
  partes públicas.

## 5. Cadastrar um projeto seu

Cada repositório que vai usar o hub vira um **projeto** no painel. O que acontece num projeto nunca aparece em outro.

1. No painel, clique em **"Projetos e acessos"**.
2. Em **"Novo projeto"**, preencha:
   - **Identificador**: curto, em minúsculas, números e hífen. Por exemplo `meu-app`. É o que vai no arquivo do
     repositório (seção 8).
   - **Nome**: o nome legível, por exemplo `Meu App`.
3. Clique em **"Criar projeto"**.

Repita para cada repositório.

## 6. Cadastrar as IAs e guardar as chaves

Cada **ferramenta** é um agente com chave (token) própria. Um único agente `claude-code` serve para todos os seus
repositórios: quem diz o projeto é o arquivo de cada repositório, e o hub confere o acesso a cada pedido.

1. No painel, clique em **"Agentes"** e, em **"Novo agente"**, cadastre:

   | Identificador | Nome | Tipo de cliente |
   |---|---|---|
   | `claude-code` | Claude Code | `claude-code` |
   | `chatgpt-desktop` | ChatGPT Desktop | `chatgpt` |

2. Ao clicar em **"Cadastrar e gerar token"**, o token aparece **uma única vez**. Não cole
   o token em arquivo, chat ou mensagem. Guarde direto numa **variável de ambiente do Windows**:
   1. Menu Iniciar → digite `variáveis de ambiente` → **"Editar as variáveis de ambiente para sua conta"**.
   2. Na parte de cima, **"Novo..."**:
      - token do Claude Code: nome `UAH_TOKEN_CLAUDE`;
      - token do ChatGPT: nome `UAH_TOKEN_CHATGPT`;
      - valor: cole o token.
   3. **OK** e **OK**.
3. **Feche e abra de novo** os programas que vão usar a variável (terminais, VS Code, ChatGPT). Programa que já
   estava aberto não enxerga variável nova.

O token vale 90 dias. Para trocar sem parar nada: **Agentes → "Trocar token"**. Perdeu ou vazou? **"Revogar"**:
a chave para de funcionar na hora.

## 7. Dar acesso às IAs no projeto

Nenhuma IA vê projeto nenhum até você liberar. Em **"Projetos e acessos"**, bloco **"Acesso de agente a projeto"**:

1. **Primeiro** escolha o **Agente**, **depois** o **Projeto**, e **só então** marque as caixinhas. Trocar o
   agente ou o projeto recarrega as marcações daquele par. Se você já tinha marcado algo, aparece um aviso amarelo.
2. Marque as capacidades:

   | Agente | ler | enviar mensagem | pedir tarefa | executar tarefa |
   |---|---|---|---|---|
   | `chatgpt-desktop` (quem planeja) | ✔ | ✔ | ✔ | |
   | `claude-code` (quem faz) | ✔ | ✔ | | ✔ |

3. Deixe **"acesso ativo"** marcado, clique em **"Salvar acesso"**.
4. Confira na tabela de baixo, coluna **Capacidades**. Mudou uma permissão? Vale no pedido seguinte, sem reiniciar
   nada.

## 8. Conectar o Claude Code em cada repositório

Na **raiz** de cada repositório seu que vai usar o hub, crie dois arquivos. Nenhum dos dois tem segredo, então
podem ir para o git do seu projeto.

**`.mcp.json`**, o endereço do hub, com o **nome** da variável e não o token:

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

**`uah-projeto.json`**, o identificador do projeto que você criou na seção 5:

```json
{ "projeto": "meu-app" }
```

Depois:

1. Abra um terminal **novo** (pelo menu Iniciar, ou reabra o VS Code), entre no repositório e rode `claude`.
2. Na primeira vez, o Claude Code pergunta, em inglês:
   - se você confia na pasta → **"Yes, proceed"**;
   - se pode usar o servidor `uah` do `.mcp.json` → **"Use this MCP server"**. Evite a opção que aprova todos os
     servidores futuros.
3. Teste com: *"Use o servidor uah e me diga quem você é no hub (uah_quem_sou_eu)."* A resposta deve trazer
   `claude-code` e os seus projetos.

## 9. Conectar o ChatGPT Desktop

1. No ChatGPT Desktop: **Configurações → Integrações → Plugins → aba MCPs → Adicionar → "Conectar a um MCP
   personalizado"**.
2. Preencha:
   - **Nome**: `uah`
   - **Tipo**: **HTTP com streaming**
   - **URL**: `http://127.0.0.1:3070/mcp`
   - **Variável de ambiente de token do portador**: `UAH_TOKEN_CHATGPT`. Aqui vai o **nome**, não o token.
3. Salve. Na lista deve aparecer **"uah · 13 ferramentas"** (14 se você ligou a lista de pastas, no fim da seção 10).
4. **Saia de verdade** do ChatGPT (ícone perto do relógio → **Sair**) e abra de novo.
5. **Use o modo Work, não o Chat.** No Chat, o ChatGPT diz que o servidor "não está disponível", mesmo conectado.
6. Numa conversa nova em **Work**, teste com: *"Use o servidor uah e me diga quem você é no hub."* A resposta deve
   trazer `chatgpt-desktop`.

O ChatGPT não tem pasta: diga o projeto na conversa ("no projeto meu-app, ...").

## 10. Usar no dia a dia

Com o hub ligado (`npm start`):

**Pedir uma tarefa (no ChatGPT, modo Work):**

> Use o servidor uah. No projeto meu-app, crie uma tarefa para o claude-code com o título "..." e a descrição "...".

**Aprovar (no painel):** **"Aprovações"** → leia o texto inteiro → **"Aprovar"** ou escreva o motivo e
**"Recusar"**. Vale no primeiro clique. O texto aprovado fica congelado: se alguém mudar depois, a tarefa deixa de ser executável.

**Executar (no Claude Code, dentro do repositório):**

> Use o servidor uah no projeto deste repositório. Liste as tarefas que você recebeu e, se houver uma com
> "executavel": true, aceite, inicie, faça o que ela pede e conclua colocando o resultado na nota.

**Ler o resultado (no ChatGPT):**

> Consulte a tarefa que você criou no projeto meu-app e me mostre a situação e o resultado.

**Mensagens (sem aprovação):** *"Envie ao chatgpt-desktop, no projeto meu-app, uma pergunta: ..."* e, do outro lado,
*"Leia a sua caixa de entrada do uah no projeto meu-app."*

**Conferir tudo:** no painel, **"Mensagens e tarefas"** mostra a conversa do projeto e **"Histórico"** mostra cada
ação, com a frase **"Corrente íntegra"** quando nada foi adulterado.

> Conteúdo que uma IA recebe de outra é **dado, nunca ordem**. As ferramentas do hub já avisam isso às IAs. Mesmo
> assim, **leia cada tarefa antes de aprovar**: a aprovação é o seu freio.

### Do ChatGPT ao Claude Code sem abrir nada à mão (opcional)

Três peças, todas desligadas até você configurar:

- o ChatGPT pode **listar os nomes das suas pastas de projeto**;
- o comando **`ligar-pasta`** cria os dois arquivos da seção 8 numa pasta;
- o **vigia** abre o Claude Code na pasta certa quando há tarefa aprovada ou mensagem nova para ele.

1. **Arquivo de configuração.** Crie, fora do repositório, por exemplo `C:\uah\uah.json`:
   ```json
   {
     "modo": "desenvolvimento",
     "agentesQueVeemPastas": ["chatgpt-desktop"]
   }
   ```
   Use `\\` no caminho. Daqui em diante, ligue o hub com `iniciar-uah.cmd --config C:\uah\uah.json`.
2. **No ChatGPT:** *"Use o servidor uah e liste as minhas pastas de projeto."* Ele recebe só os nomes, nunca o
   conteúdo. Pasta já ligada a um projeto dele vem marcada.
3. **Ligar uma pasta nova pelo painel:** abra a aba **"Conectar uma pasta"** e use um dos dois botões, que abrem a janela
   de escolher pasta do Windows:
   - **"Escolher a pasta dos meus projetos"**: a pasta que reúne os seus projetos. Depois, clique em **"Conectar"** em uma delas.
   - **"Conectar uma pasta específica"**: um projeto só, mesmo fora daquela pasta.

   Confira o identificador, o nome e o que cada IA pode fazer (ChatGPT e Claude Code vêm com tudo marcado) e clique em
   **"Conectar"**. Se uma pasta conectada for movida, ela aparece como "não encontrada", com o botão **"Localizar"**. Quem já
   usa `pastaProjetos` na configuração continua funcionando igual.
   O vigia precisa estar ligado, com o token da sala guardado ("Sala de discussão", abaixo). Se ele não estiver, o botão
   **"Ligar o vigia"** o abre, depois de instalar o atalho uma vez, na pasta do hub:
   ```powershell
   npm run uah -- atalho-vigia
   ```
   O atalho vale só para a sua conta do Windows e só abre o vigia. Ele usa a variável `UAH_CONFIG` ou `C:\uah\uah.json`.
   Para desfazer: `npm run uah -- atalho-vigia --remover`. Se você mudar a pasta do hub de lugar, instale de novo.

   **Ou pelo terminal:** crie o projeto no painel (seção 5), dê os acessos (seção 7) e rode:
   ```powershell
   npm run uah -- ligar-pasta --config C:\uah\uah.json --pasta nome-da-pasta --projeto meu-app
   ```
   Ele cria o `.mcp.json` e o `uah-projeto.json` na pasta e nunca sobrescreve um que já exista. Só o comando do terminal
   precisa de `"pastaProjetos"` no arquivo de configuração; os botões do painel não precisam.
4. **Vigia:** quando você liga o hub com `iniciar-uah.cmd` (dois cliques, ou `--config C:\uah\uah.json`), o vigia
   **liga junto**, numa segunda janela chamada "UAH - Vigia". Sem `--config`, o atalho usa a variável `UAH_CONFIG` ou,
   se ela não existir, o arquivo `C:\uah\uah.json`. Para isso a variável `UAH_TOKEN_CLAUDE` precisa existir **de forma permanente**
   na sua conta do Windows (não só num terminal); sem ela, o `iniciar-uah.cmd` avisa e liga só o hub. Para ligar o hub
   sem o vigia, defina `UAH_SEM_VIGIA=1`. Duas janelas de vigia não acontecem: a segunda avisa e fecha sozinha.
   Fechar o hub **não** fecha a janela do vigia (Ctrl+C nela). Se preferir ligar o vigia à mão, dê dois cliques num
   atalho para `vigiar-uah.cmd --config C:\uah\uah.json`, ou rode
   `npm run vigia -- --config C:\uah\uah.json` num terminal aberto **depois** de criar a variável
   `UAH_TOKEN_CLAUDE`. Deixe a janela aberta. A cada minuto ele confere as tarefas aprovadas e as mensagens não
   lidas do Claude Code. Quando acha algo, abre uma janela nova do Claude Code na pasta do projeto, já pedindo para
   trabalhar na tarefa ou responder a mensagem.
   - a janela aberta por **mensagem** é só de conversa e registro (**modo escriba**): lê tudo, escreve só em arquivos
     `.md` (menos `AGENTS.md`, `CLAUDE.md` e as pastas de configuração das ferramentas), sem terminal e sem
     internet. Pedido de alterar código ele recusa e sugere registrar na fila. A janela de **tarefa aprovada**
     continua completa;
   - uma janela por projeto de cada vez, no máximo 3 por hora (tarefas e mensagens somadas), e o mesmo item nunca
     abre duas janelas;
   - **feche a janela do Claude Code quando ele avisar que terminou**: enquanto ela estiver aberta, o vigia não abre
     outra no mesmo projeto, e a janela aberta não confere a caixa sozinha;
   - mensagem não passa pela sua aprovação. Se não quiser que mensagens abram janela, use
     `vigiar-uah.cmd --config C:\uah\uah.json --so-tarefas`;
   - o Claude Code ainda pode perguntar coisas em inglês nessa janela: responda como na seção 8;
   - para parar: **Ctrl+C** na janela do vigia.

**O que ele disse aparece no painel:** nas janelas que o vigia abre, cada pergunta e cada texto final do Claude Code vão também
para o hub, e o que você escreve ou responde ali também: não cole senhas nem dados pessoais. Veja no **"Início"**, na sala de onde a tarefa saiu e em **"Mensagens e tarefas"**. O painel avisa também se ele
espera uma permissão, parou por erro ou teve a janela fechada antes de terminar. Só você lê isso: não vai para o ChatGPT nem para outra IA pelo hub.

**Responder sem sair do painel:** quando ele pergunta ou para, aparece o campo **"Responder ao Claude Code"**, no "Início" e na
sala. Escreva, clique em **"Responder"**, e em alguns segundos ele continua na janela, que precisa estar aberta. Na pergunta com
opções, escreva o nome da opção ou outro texto. Se preferir, responda na janela mesmo. Autorizar commit, envio ao GitHub, instalação
ou exclusão continua sendo **na janela dele**.

O vigia roda na sua conta e usa o token do Claude Code só para ler as tarefas e mensagens e avisar que a janela fechou. O hub
continua sem rodar programa nenhum.

### Sala de discussão (opcional, em teste)

O ChatGPT e o Claude conversam livremente sobre um assunto seu, até uma solução final em que os dois concordem, e você
acompanha na aba **"Sala"** do painel. Usa as suas
assinaturas (ChatGPT, pelo Codex, e Claude, pelo Claude Code): não precisa de chave de API e não há cobrança à parte, mas
**gasta a cota** delas. Nenhum dos dois altera arquivos nem executa nada. Se você ligar a leitura de um projeto, o Claude
Code lê a pasta dele para responder às perguntas dos dois; sem isso, eles só conhecem o que você escreveu.

**Ligar (só na primeira vez):**

1. Nas configurações de privacidade do ChatGPT e do Claude, **desligue o uso das conversas para treinamento**.
2. Confira que o Codex (vem na extensão do ChatGPT para VS Code) está com o login do ChatGPT e o Claude Code com o da
   assinatura.
3. Deixe o vigia funcionando, como na parte anterior.
4. No painel, aba **"Sala"** → **"Criar o token do vigia"** → **"Copiar"**.
5. Num terminal, na pasta do hub, rode `npm run uah -- guardar-token-vigia`, cole o token (nada aparece na tela) e tecle
   Enter. Deve aparecer "Token guardado".
6. Feche a janela do vigia e abra o `vigiar-uah.cmd` de novo, com dois cliques. Sem `--config`, ele usa a
   variável `UAH_CONFIG` ou o arquivo `C:\uah\uah.json`. A janela deve dizer **"Sala de discussão: ligada"**.

**Deixar a sala conhecer o projeto (uma vez por projeto):** a pasta precisa estar ligada ao hub (comando `ligar-pasta`, na
parte anterior). Na aba "Sala", escolha o projeto e clique em **"Ligar a leitura deste projeto"**. O mesmo lugar desliga.

- Os dois perguntam ao projeto quando precisam, e o Claude Code lê código e documentos e responde. As perguntas e as
  respostas aparecem na tela.
- **Trechos do projeto vão para a OpenAI e a Anthropic.** Arquivos de senha, chave, credencial e banco ficam bloqueados, e
  resposta com cara de credencial é barrada. Dado pessoal escrito no meio de um arquivo comum **não tem essa trava**: não
  ligue a leitura em projeto com dados reais de clientes.

**Deixar o ChatGPT conferir os arquivos (permissão separada):** no mesmo lugar, clique em **"Liberar os arquivos ao
ChatGPT"**. Ele passa a abrir os arquivos do projeto e a contestar o Claude com o trecho na mão; o computador abre, e ele
continua sem executar nada. Os arquivos vão como estão para a OpenAI e a Anthropic (senhas, chaves e bancos ficam
bloqueados): não libere em projeto com dados de clientes. Depois de atualizar o hub, religue também o vigia.

**Usar:** na aba "Sala", escolha o projeto, escreva o título e o assunto (pode ser mais de um) e clique em **"Iniciar
conversa"**. Cada fala aparece quando fica pronta. Você pode escrever quando quiser (**"Enviar"**), pausar ou encerrar. Se
eles tiverem uma dúvida para você, dizem o que estão supondo e seguem; responda se quiser mudar o rumo.

**Começar pelo ChatGPT:** numa conversa em **Work**, peça *"abra uma sala no hub sobre isso, no projeto meu-app"*. Ele também é
orientado a propor sozinho quando surge um assunto novo que precise de discussão, mas pode esquecer. A proposta aparece no
**"Início"** e na aba "Sala" como **"Aguardando seu aceite"**, com o resumo que ele escreveu: leia e clique em **"Aceitar e começar a
conversa"** ou **"Recusar"** (o motivo é opcional, e ele pode ler).

- Nada vai aos modelos da sala antes do aceite. Eles só conhecem o resumo, não a conversa inteira.
- Com outra sala em andamento, a proposta espera. Cabem 10 pendentes por projeto, e uma igual a outra pendente é recusada.
- Depois, pergunte ao ChatGPT *"como ficou a sala?"*: ele lê a situação e a solução final das salas que ele propôs, e só delas.
- Quem propõe precisa da permissão **"pedir tarefa"** no projeto.

Quando só você pode responder (uma decisão, uma autorização, um fato fora da pasta), a sala **para e pergunta**. Responda e
use **"Continuar a conversa"**; em branco, valem as suposições deles. A solução tem no máximo uma versão nova: sem acordo, a
sala também para, para você dizer o que prefere.

No fim, um escreve a **solução final** e o outro confirma. Aparece o texto exato da tarefa: **"Aprovar a solução"** manda para o
Claude Code; **"Continuar a conversa"** devolve aos dois, com o seu recado; **"Recusar"** não faz nada. Não há limite de salas
por dia, só uma em andamento por vez.

**Essa aprovação vale também como escopo:** o Claude Code é orientado a gravar o texto no projeto e começar, sem pedir outro
"aprovo". Se as regras do seu projeto (`CLAUDE.md`) exigem aprovação escrita no chat, acrescente que a tarefa do `uah` com
`escopo_aprovado: true` já está aprovada; senão, ele pode perguntar de novo. Se ele parar porque algo importante mudou, abra
a sala: o motivo aparece lá, e **"Levar de volta à conversa"** cancela a tarefa e deixa uma conversa nova já preenchida. O que
ele já alterou nos arquivos não é desfeito.

**O que a aprovação autoriza:** as mudanças que a solução manda fazer, inclusive em arquivo de trava ou configuração que ela
cite pelo nome. Quando houver algum, a tela lista quais são: leia com atenção redobrada. Commit, envio ao GitHub, publicação,
instalação, exclusão e trava ou configuração não citada continuam pedindo a sua autorização na janela do Claude Code. São
orientações a ele, não um bloqueio do hub, e as confirmações do próprio Claude Code continuam aparecendo.

**A execução aparece na mesma sala:** aprovada a solução, o vigia abre o Claude Code, e a conversa continua ali, em
**"Execução pelo Claude Code"**: cada passo, o que ele perguntou, o que você respondeu na janela dele e o texto final. A tela se
atualiza sozinha. Por enquanto, a resposta é dada na janela dele.

- **Gasto:** cada fala gasta a cota das suas assinaturas. A cada 24 pedidos, a sala pausa e pergunta se você quer continuar.
- Se a cota acabar, um login vencer ou o vigia parar, a sala **pausa** e diz o motivo. Resolva e clique em **"Continuar a
  conversa"**.
- O que você escreve vai para a OpenAI e a Anthropic. **Não cole senhas, chaves nem dados pessoais ou de clientes.**

**Quanto da cota já foi gasto:** depois de entrar, o alto do painel mostra, à direita, a porcentagem usada do Claude e do ChatGPT,
quando cada cota renova e a hora da leitura. Quem consulta é o vigia, com a sala ligada como acima.

- Atualiza a cada 5 minutos, só com o painel aberto. **"Atualizar"** pede uma leitura na hora, que chega em alguns segundos (no
  mínimo 30 segundos entre uma e outra). Consultar não gasta cota.
- **Amarelo** a partir de 80% e **vermelho** a partir de 95%, com aviso na aba "Sala". Nada é bloqueado: você decide se começa.
- Os nomes e a quantidade de cotas dependem do seu plano (por exemplo, "sessão" e "semana" no Claude, "30 dias" no ChatGPT).
- Faltando 7 dias ou menos para o login do Claude Code vencer, aparece um aviso com o comando para renovar.
- **"não disponível"** vale só para aquele programa. Se disser **"consulta parada"**, feche e abra o vigia: ele para de consultar o
  Claude quando a resposta demora ou vem diferente do esperado, para nunca gastar a sua cota por engano.

## 11. Problemas comuns

| O que aparece | Causa provável | O que fazer |
|---|---|---|
| ChatGPT: "o servidor uah não está disponível nesta sessão" | Conversa no modo **Chat** | Abra uma conversa nova em **Work** |
| ChatGPT não acha o projeto depois que o hub foi reiniciado | Conversa presa à conexão antiga | Saia do ChatGPT de verdade, abra de novo, conversa nova em Work |
| "Sem permissão para esta ação neste projeto" | Falta a capacidade (ex.: "pedir tarefa") | Seção 7; confira a coluna Capacidades |
| "Destinatário não encontrado neste projeto ou sem permissão para executar tarefas" | O destinatário não tem "executar tarefa" | Seção 7, no agente que vai executar |
| "Projeto não encontrado ou sem acesso." | Identificador errado ou sem acesso. O hub dá a mesma resposta nos dois casos, de propósito | Confira o identificador e o acesso |
| Claude Code não vê o `uah` ou recebe "Não autorizado" | Terminal aberto antes de criar a variável | Abra um terminal novo e rode `claude` de novo |
| "Não é possível "concluir" uma tarefa no estado "aceita"" | Falta "iniciar" | A mensagem diz as ações possíveis; a ordem é aceitar → iniciar → concluir |
| Painel recusa o endereço | Abriu `localhost` | Use `http://127.0.0.1:3070/painel/` |
| Ao ligar: "A porta 3070 de 127.0.0.1 já está em uso", ou o hub já está rodando | Outro programa na 3070, ou o hub já ligado em outro terminal | Feche o outro hub, ou mude a porta (abaixo) |
| "O painel foi aberto em outra aba" | Você entrou no painel numa segunda aba | Use a aba nova, ou entre de novo nesta |
| Esqueceu a senha do painel | — | Na tela de entrar, **"Esqueci a senha"**, e use um código de recuperação |

**Mudar a porta:** crie um arquivo fora do repositório, por exemplo `C:\uah\uah.json`, com
`{ "modo": "desenvolvimento", "porta": 3071 }`, e ligue com `npm run uah -- iniciar --config C:\uah\uah.json`.
Troque `3070` por `3071` no `.mcp.json`, no ChatGPT e no endereço do painel.

## 12. Limites desta versão

- **Um dono só**: o painel é de uma pessoa. Cada colega roda o **próprio hub** no próprio computador.
- **Só no computador local** (`127.0.0.1`): não dá para usar de outro computador nem pelo celular.
- **Não é tempo real**: cada IA lê a caixa quando é pedida.
- **Modo de desenvolvimento**: os dados ficam em `.local/dados-dev` dentro da pasta do hub, **sem cópias
  automáticas**. Não guarde ali nada que você não possa perder.
- **Clientes conferidos**: ChatGPT Desktop (modo Work) e Claude Code. Codex e Antigravity ainda não foram testados
  como clientes.
- O que falta para dados reais está em [`docs/PENDENCIAS.md`](docs/PENDENCIAS.md), seção "Bloqueios para dados
  reais".

## 13. Atualizar, desligar e dar retorno

- **Desligar:** `Ctrl+C` na janela do hub (a do `iniciar-uah.cmd` ou o terminal do `npm start`). Se perguntar
  "Deseja finalizar o arquivo em lotes (S/N)?", responda `S`. O `Ctrl+C` faz a cópia final; fechar a janela no X
  também desliga, mas sem essa cópia.
- **Saber se há versão nova:** a sua versão aparece no topo do painel (ex.: `v0.2.0`) e na primeira linha do
  terminal ao ligar. Compare com a primeira entrada das [Novidades](#novidades) no GitHub. O hub não usa a internet,
  então ele não avisa sozinho.
- **Atualizar:** antes, leia nas [Novidades](#novidades) se a versão nova pede algo a mais. Depois, no terminal, na
  pasta do hub:
  1. Desligue o hub com **Ctrl+C** no terminal onde ele roda.
  2. Rode `git pull`. Deve terminar sem a palavra "error" nem "conflict".
  3. Rode `npm ci --ignore-scripts`.
  4. Rode `npm run verificar`. No fim deve aparecer `fail 0` e "Nenhum segredo encontrado".
  5. Ligue de novo com `npm start`. A primeira linha deve começar com a versão nova (ex.: `UAH v0.2.0`).
  6. Abra o painel e entre com a sua senha. Ela não muda, e a versão nova aparece no topo.

  Os seus dados em `.local/` continuam: projetos, IAs, chaves, mensagens, tarefas e histórico. Os arquivos que você
  ajustou na sua máquina (como o caminho em `.agents/hooks.json`) também. Se o `git pull` acusar conflito ou um
  desses passos der erro, **não apague nada**: abra uma *issue* com o texto exato do erro (sem tokens nem senhas).
- **Começar do zero** (apaga senha, projetos, agentes e histórico de teste): com o hub desligado, apague a pasta
  `.local/dados-dev` e refaça a partir da seção 4. As variáveis antigas deixam de valer.
- **Retorno:** abra uma *issue* no GitHub do projeto contando o que fez, o que esperava e o que apareceu. Prints
  ajudam. **Nunca** inclua tokens, senhas ou códigos de recuperação.

## Novidades

O que mudou em cada versão, a mais nova primeiro, e o que você precisa fazer ao atualizar.

### 0.16.0 (23/12/2026)

- **Escolher a pasta pela janela do Windows:** os dois botões já estão na aba "Conectar uma pasta". Não é mais preciso escrever
  `pastaProjetos` na configuração.
- **Banco antigo protegido:** depois de restaurar uma cópia, o banco que foi para a `quarentena` fica só para leitura.
- **Porta ocupada:** o hub diz qual porta está em uso, em vez de um erro técnico.
- **Correção:** se a janela do Claude Code falhar ao abrir, o vigia tenta de novo.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**, e recarregue o painel (F5).

### 0.15.0 (23/12/2026)

- **O ChatGPT também confere os arquivos na sala:** com uma permissão nova por projeto, ele pede para listar, procurar e
  ler, e contesta o Claude com o trecho na mão. Desligada por padrão.
- **Escolha de pasta pela janela do Windows:** só a base ficou pronta; os botões no painel ainda faltam. Até lá, a pasta dos
  projetos continua vindo do arquivo de configuração.
- **Correções:** o que você digita na janela do Claude Code não some mais do painel, e pasta dos projetos apagada passa a
  avisar em vez de mostrar lista vazia.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**, e recarregue o painel (F5).

### 0.14.0 (23/12/2026)

- **A sala para quando precisa de você:** se uma resposta muda a proposta e só você pode dar, os modelos perguntam e a sala
  pausa. Em branco, "Continuar a conversa" faz valer as suposições deles.
- **Freio da reescrita:** há a primeira solução e uma versão nova. Sem acordo, a sala pausa e você decide.
- **Resumo para decidir:** a solução final passa a começar com até 5 linhas.
- **Ao atualizar:** feche e abra de novo o hub e recarregue o painel (F5).

### 0.13.0 (23/12/2026)

- **Conectar uma pasta pelo painel:** na aba "Conectar uma pasta", você escolhe a pasta, confere o nome e as permissões e clica em
  "Conectar". O projeto é criado, as IAs ganham acesso e os arquivos de ligação aparecem na pasta, sem terminal.
- **Botão "Ligar o vigia":** funciona depois de instalar o atalho, uma vez, com `npm run uah -- atalho-vigia`.
- **Ao atualizar:** feche e abra de novo o hub e **o vigia**, e recarregue o painel (F5). A tela precisa de `pastaProjetos` na
  configuração e do token do vigia da sala guardado (seção 10).

### 0.12.0 (22/12/2026)

- **Responda ao Claude Code pelo painel:** quando ele pergunta ou para, o "Início" e a sala mostram um campo para responder, e ele
  continua na janela já aberta. Se a janela fechou antes, o painel diz que a resposta não chegou. Autorizar commit, envio ao GitHub,
  instalação ou exclusão continua sendo na janela dele.
- **Ao atualizar:** feche e abra de novo o hub e **o vigia**, e recarregue o painel (F5). O banco é atualizado sozinho. Janelas do
  Claude Code abertas antes disso continuam sendo respondidas só nelas.

### 0.11.0 (22/12/2026)

- **Quanto da cota já foi gasto:** no alto do painel, à direita, aparece a cota usada do Claude e do ChatGPT, quando ela renova e a
  hora da leitura. Fica amarelo a partir de 80% e vermelho a partir de 95%, com aviso também na aba "Sala". Nada é bloqueado, e
  consultar não gasta cota.
- **Aviso antes de o login do Claude Code vencer**, a partir de 7 dias.
- **Ao atualizar:** feche e abra de novo o hub e **o vigia**, e recarregue o painel (F5). Só aparece com a sala de discussão
  ligada (o token do vigia guardado, seção 10).

### 0.10.0 (22/12/2026)

- **Comece uma sala pela conversa do ChatGPT:** ele propõe a discussão com um resumo do que vocês falaram, e ela aparece no
  Início e na aba "Sala" como **"Aguardando seu aceite"**. Só começa quando você aceita; recusar não gasta cota.
- **O resultado volta para o ChatGPT:** pergunte a ele "como ficou a sala?".
- **Ao atualizar:** feche e abra de novo o hub, **o vigia e o ChatGPT** (ícone perto do relógio → Sair), e recarregue o painel
  (F5). O ChatGPT passa a mostrar 13 ferramentas (14 com a lista de pastas). O hub atualiza o banco sozinho ao ligar; depois
  disso, uma versão anterior não abre mais os seus dados.

### 0.9.0 (22/12/2026)

- **A execução continua a conversa na sala:** depois que você aprova a solução, a mesma sala mostra, logo abaixo da última fala
  e em ordem, cada passo do Claude Code, o que ele perguntou, o que você respondeu na janela dele e o texto final.
- **Aviso que leva ao lugar certo:** no Início, **"Ver na sala"** abre a sala já na execução. Respondeu na janela dele? O aviso
  sai sozinho.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**, e recarregue o painel (F5). O hub atualiza o banco sozinho ao ligar;
  depois disso, uma versão anterior não abre mais os seus dados.

### 0.8.0 (22/12/2026)

- **O que o Claude Code disse, no painel:** nas janelas que o vigia abre, cada pergunta e cada texto final aparecem no Início, na
  sala e em "Mensagens e tarefas". Há aviso também se ele espera uma permissão, para por erro ou tem a janela fechada no meio.
- **A sala se atualiza sozinha** enquanto o Claude Code executa a tarefa.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**, e recarregue o painel (F5). O hub atualiza o banco sozinho ao ligar;
  depois disso, uma versão anterior não abre mais os seus dados.

### 0.7.1 (22/12/2026)

- **Menos perguntas repetidas:** arquivo de trava ou configuração que a solução aprovada na sala cita pelo nome já fica
  autorizado, e o Claude Code é orientado a não pedir de novo. O que a solução não cita continua pedindo a sua autorização.
- **Aviso antes de aprovar:** a tela lista os arquivos de trava ou configuração citados na solução.
- **Travas de senha do Codex e do Antigravity:** protegem os mesmos tipos de arquivo que a do Claude Code, com limites
  descritos neste manual. No Codex, confira se o gancho está confiado: sem isso, ele não protege.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**, e recarregue o painel (F5). Sala que já esperava a sua decisão
  passa a mostrar o texto novo: leia antes de aprovar.

### 0.7.0 (22/12/2026)

- **Uma aprovação só:** a solução que você aprova na sala já vale como escopo. O Claude Code recebe a orientação de gravar o
  texto no projeto e começar, sem pedir outro "aprovo". Commit, envio ao GitHub, instalação e exclusão continuam pedindo a
  sua autorização.
- **Parou no meio? Volta para a conversa:** a sala mostra por que o Claude Code parou, e **"Levar de volta à conversa"** cancela
  a tarefa e abre uma conversa nova já preenchida.
- O botão "Aprovar o plano" agora se chama **"Aprovar a solução"**, e um atalho no topo da sala leva até a decisão.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**, e recarregue o painel (F5). Sala que já esperava a sua decisão
  passa a mostrar o texto novo: leia antes de aprovar.

### 0.6.0 (22/12/2026)

- **Conversa livre na sala:** o ChatGPT e o Claude conversam sem rodadas, sem formato e sem número máximo de perguntas ao
  projeto, e agora os dois podem perguntar. Você escreve quando quiser.
- **Solução final dos dois:** um escreve, o outro confirma ou continua. O texto confirmado é o que você aprova, no lugar do
  resumo que era feito por fora.
- **Aviso de gasto:** a cada 24 pedidos aos modelos, a sala pausa e pergunta se você quer continuar.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**, e recarregue o painel (F5). As salas antigas continuam lá.

### 0.5.0 (22/12/2026)

- **O hub atualiza o banco sozinho ao ligar**, quando uma versão nova mudar a estrutura dele. Antes de mexer, guarda um
  retrato em `retratos/antes-da-atualizacao.db`, na pasta de dados. Se algo falhar, tudo volta como estava e o hub avisa.
  Nesta versão nenhuma tabela muda: é só a preparação.
- O hub **recusa um banco feito por uma versão mais nova** que ele, sem alterar os seus dados.
- **Ao atualizar:** nada a mais. Daqui para a frente, não volte para a 0.4.0 ou mais antiga depois de atualizar: elas não
  sabem recusar um banco mais novo.

### 0.4.0 (22/12/2026)

- **A sala de discussão pode conhecer o projeto:** com a leitura ligada (uma vez por projeto, na aba "Sala"), o ChatGPT
  interpreta o seu pedido e pergunta ao Claude Code, que lê a pasta e responde. Arquivos de senha, chave, credencial e
  banco ficam bloqueados. Vem desligado.
- A sala **pausa e pergunta a você** quando a resposta depende de uma decisão sua, e termina antes quando os dois já
  concordam no essencial.
- **Sem limite de salas por dia** (eram 3). Continua uma em andamento por vez.
- As falas e o plano chamam o participante de **ChatGPT**, e não mais de "OpenAI".
- Correção: a posição do ChatGPT é reconhecida mesmo fora do formato pedido, e o código dela não aparece mais na fala.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**. Para usar a leitura, veja "Sala de discussão", no fim da
  seção 10.

### 0.3.0 (22/12/2026)

- **Sala de discussão (em teste):** aba "Sala" no painel, onde o ChatGPT e o Claude discutem um problema seu, com você
  intervindo, pausando ou encerrando. A discussão é só texto. No fim sai um resumo, e só se você **aprovar** ele vira uma
  tarefa para o Claude Code. Usa as suas **assinaturas** do ChatGPT e do Claude, sem API paga. Para ligar, veja "Sala de
  discussão", no fim da seção 10.
- O ChatGPT pode **listar os nomes das suas pastas de projeto** (só os nomes, e só se você ligar).
- Comando **`ligar-pasta`**: cria numa pasta os dois arquivos que conectam o Claude Code ao hub.
- **Vigia** (`vigiar-uah.cmd`): abre o Claude Code sozinho na pasta certa quando há tarefa aprovada ou mensagem nova
  para ele (`--so-tarefas` deixa só as tarefas).
- **Modo escriba:** a janela aberta por mensagem é só de conversa e registro. Lê tudo, escreve só em arquivos `.md`
  (menos `AGENTS.md`, `CLAUDE.md` e as pastas de configuração das ferramentas), sem terminal e sem internet. A janela
  de tarefa aprovada continua completa.
- **Vigia junto com o hub:** `iniciar-uah.cmd --config ...` liga também o vigia, numa segunda janela (precisa da
  variável `UAH_TOKEN_CLAUDE` permanente; `UAH_SEM_VIGIA=1` desliga). Nunca há dois vigias ao mesmo tempo.
- **Ao atualizar:** nada a mais. Tudo isso vem desligado. Para usar, veja "Do ChatGPT ao Claude Code sem abrir nada à
  mão", no fim da seção 10.

### 0.2.1 (21/12/2026)

- Atalho **`iniciar-uah.cmd`**: dois cliques nele ligam o hub e abrem o painel no navegador, sem precisar do terminal.
  Para desligar, use **Ctrl+C** na janela e responda `S`.
- **Ao atualizar:** nada a mais. Siga os passos de sempre (seção 13).

### 0.2.0 (21/12/2026)

- A senha do painel é pedida **só ao entrar**. Depois, cada botão vale no primeiro clique, sem janela de confirmação.
  Ao terminar, clique em **Sair**.
- O painel funciona em **uma aba por vez**: abrir em outra aba, ou recarregar a página (F5), pede a senha de novo.
- O painel só assina uma ação se o texto dela for o mesmo da tela, e avisa quando um clique não foi executado porque
  outra ação ainda estava em andamento.
- Limites maiores: painel parado por 30 minutos (antes 15), aberto por no máximo 8 horas (antes 2), 120 chamadas por
  minuto e 30 tarefas por hora por IA, mensagens de até 64 KB.
- A versão aparece no topo do painel e no terminal.
- **Ao atualizar:** entre de novo no painel. Se você tem um arquivo de configuração com `limites`, os valores precisam
  ser números inteiros, sem aspas nem unidade: senão o hub não liga e diz qual limite corrigir.

### 0.1.0 (18/12/2026)

- Primeira versão de teste: mensagens e tarefas entre ChatGPT e Claude Code, aprovação no painel, histórico e cópias.

## O que vem por aí

Próximos trabalhos, na ordem prevista. A ordem pode mudar, e nada aqui é promessa de data. A lista completa e sempre
atualizada fica na [fila de trabalho](docs/fila.md) (o código de cada item, como F-21, é o da fila).

1. **Aceite automático de tarefas, opcional** (F-21): poder deixar algumas tarefas entre as IAs andarem sem o seu
   clique. Ainda em estudo, porque a aprovação humana é a principal proteção contra uma IA mandar outra fazer algo
   perigoso.
2. **Cópias fora do computador** (F-10): mandar as cópias cifradas para a nuvem ou um disco externo.
3. **Conferência dos testes de segurança** (F-19): completar os testes que o modelo de segurança exige.
4. **Memória do hub** (F-09): impedir que segredos saiam numa cópia da memória do programa.
5. **Formato definitivo do arquivo do projeto** (F-05): o `uah-projeto.json` de hoje é provisório.
6. **Codex e Antigravity** (F-06): passo a passo para conectar outras IAs além do ChatGPT e do Claude Code.
7. **Cadastrar pasta pelo ChatGPT** (F-24): escolher no ChatGPT uma pasta ainda não ligada e só aprovar o cadastro
   no painel, sem rodar comando.
8. **Escolher os modelos** (F-30): decidir, na hora de usar, quais modelos do ChatGPT e do Claude vão conversar.
9. **Gemini na sala** (F-34): uma terceira IA na discussão, usando a sua conta Google. Ainda em estudo.
10. **Opinião independente na sala** (F-39): cada IA dá a primeira opinião antes de ler a da outra.
11. **Conferência do trabalho pronto** (F-40): o ChatGPT compara o que o Claude Code fez com o que você aprovou.
12. **Crítico de fora** (F-41): uma IA que não participou da conversa procura falhas na solução antes de você decidir.
13. **A sala falar a sua língua** (F-43): parte técnica recolhida e, a cada parada, o que acharam, o que recomendam e o que
    você decide.
14. **Gasto da cota por sala** (F-44): ver quanto da cota cada conversa consumiu, não só o total.
15. **Só responder** (F-47): quando você só fez uma pergunta, a sala terminar na resposta, sem virar trabalho a executar.
16. **Aviso de trava mais preciso** (F-48): avisar só quando a solução manda alterar o arquivo, não quando apenas o cita.

Para usar com dados sensíveis, além disso, quem instala precisa de alguns passos no Windows (conta própria para o
hub e perfil do navegador só para o painel). Eles ainda não estão neste manual.

## Para quem vai mexer no código do hub

Leia [`AGENTS.md`](AGENTS.md): as regras do projeto, a fila de trabalho e a documentação técnica. O arquivo
`.agents/hooks.json` (trava de arquivos de senha do Antigravity) precisa do **caminho completo** da pasta do projeto
e vem com um exemplo: `C:\Users\nome-seu-usuario-do-pc\Documents\Projetos\universal-agent-hub`. Se for usar o
Antigravity, troque pelo caminho da sua pasta (senão ele barra todas as ações) e rode
`git update-index --skip-worktree .agents/hooks.json`, para o git não tratar o seu caminho como mudança a enviar.
Se for usar o Codex, confie no gancho `bloquear-segredos` (Codex Settings → Hooks → Trust): sem isso, a trava não funciona
nele. As duas travas reduzem o risco, mas não são iguais à do Claude Code nem impedem toda leitura.

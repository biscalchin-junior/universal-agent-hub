# Manual do Universal Agent Hub (UAH)

Da instalação ao uso de cada funcionalidade. Vale para a versão **0.16.1**. O número da sua versão aparece no topo do painel.

O hub é um "correio" que roda no seu computador. O **ChatGPT** e o **Claude Code** trocam mensagens e tarefas por ele, sem
você copiar e colar entre os dois. Nenhuma tarefa entre IAs anda sem a sua aprovação.

> **Ainda não use com dados sensíveis.** Trabalhe em projetos de teste ou em código que você mostraria a um colega, sem
> senhas, chaves nem dados de clientes. O que falta para isso está na [parte 21](#21-limites-desta-versão).

**Como ler:** 🧪 marca o que passou nos testes automáticos, mas ainda não foi conferido na tela por uma pessoa.

## Sumário

**Colocar para funcionar**

1. [O que você precisa](#1-o-que-você-precisa)
2. [Baixar e instalar](#2-baixar-e-instalar)
3. [Ligar o hub e criar a senha](#3-ligar-o-hub-e-criar-a-senha)
4. [Cadastrar as IAs e guardar as chaves](#4-cadastrar-as-ias-e-guardar-as-chaves)
5. [Ligar o vigia](#5-ligar-o-vigia)
6. [Conectar as pastas dos seus projetos](#6-conectar-as-pastas-dos-seus-projetos)
7. [Conectar o ChatGPT](#7-conectar-o-chatgpt)

**Usar no dia a dia**

8. [O painel, aba por aba](#8-o-painel-aba-por-aba)
9. [Tarefas e mensagens](#9-tarefas-e-mensagens)
10. [Sala de discussão](#10-sala-de-discussão)
11. [Acompanhar e responder ao Claude Code](#11-acompanhar-e-responder-ao-claude-code)
12. [Quanto da cota já foi gasto](#12-quanto-da-cota-já-foi-gasto)

**Cuidar do hub**

13. [Projetos, IAs e permissões](#13-projetos-ias-e-permissões)
14. [Senha, códigos e sessão](#14-senha-códigos-e-sessão)
15. [Cópias de segurança e restauração](#15-cópias-de-segurança-e-restauração)
16. [Histórico e modo somente leitura](#16-histórico-e-modo-somente-leitura)
17. [Arquivo de configuração](#17-arquivo-de-configuração)
18. [Comandos do terminal](#18-comandos-do-terminal)
19. [Desligar, atualizar e recomeçar](#19-desligar-atualizar-e-recomeçar)
20. [Problemas comuns](#20-problemas-comuns)
21. [Limites desta versão](#21-limites-desta-versão)

---

# Colocar para funcionar

## 1. O que você precisa

| Item | Para quê |
|---|---|
| **Windows 11** | O único sistema em que foi testado |
| **Node.js 24.15 ou mais novo** ([nodejs.org](https://nodejs.org)) | Roda o hub. Confira com `node --version` |
| **Git** | Baixar e atualizar o hub |
| **Claude Code**, com a sua assinatura | A IA que mexe nos arquivos |
| **ChatGPT Desktop** | A IA que planeja. Precisa ser o **aplicativo de computador**, não o site |
| **Codex** (vem na extensão do ChatGPT para o VS Code) | Só para a sala de discussão |

O hub não usa a internet e só atende ao próprio computador, na porta 3070. Quem usa a internet são o ChatGPT e o Claude.

## 2. Baixar e instalar

No PowerShell, na pasta onde você guarda projetos:

```powershell
git clone https://github.com/biscalchin-junior/universal-agent-hub.git
cd universal-agent-hub
npm ci --ignore-scripts
npm run verificar
```

**Deu certo quando** o último comando terminar com `fail 0` e `Nenhum segredo encontrado`.

Neste manual, "a pasta do hub" é a pasta `universal-agent-hub` que apareceu aí.

## 3. Ligar o hub e criar a senha

1. Na pasta do hub, dê **dois cliques em `iniciar-uah.cmd`**. Abre uma janela preta e, uns 3 segundos depois, o painel no
   navegador. **Deixe a janela aberta**: fechá-la desliga o hub.
2. Abra um terminal na pasta do hub e gere o código do primeiro acesso, que vale 15 minutos:
   ```powershell
   npm run uah -- codigo-acesso
   ```
   Se você já criou o [arquivo de configuração](#17-arquivo-de-configuração), acrescente `--config C:\uah\uah.json`.
3. No painel, em **"Definir a senha do painel"**, digite o código `UAHAC-...` e crie uma senha **só deste painel**, com pelo
   menos 14 caracteres. Uma frase de quatro palavras funciona bem. Colar não funciona nesses campos.
4. Clique em **"Definir senha"**. Aparecem **10 códigos de recuperação** (`UAHRC-...`), **uma única vez**. Anote no papel.
5. Clique em **"Já anotei no papel — entrar"** e entre com a senha.

O endereço do painel é **`http://127.0.0.1:3070/painel/`**. Escreva `127.0.0.1`: ele recusa `localhost` de propósito.

> Depois de entrar, **cada botão vale no primeiro clique**, sem janela de confirmação. Leia antes de clicar.

## 4. Cadastrar as IAs e guardar as chaves

Cada IA entra no hub com uma chave própria, chamada **token**. Um só cadastro do Claude Code serve para todos os seus
projetos.

1. No painel, aba **"Agentes"**, em **"Novo agente"**, cadastre as duas:

   | Identificador | Nome | Tipo de cliente |
   |---|---|---|
   | `claude-code` | Claude Code | `claude-code` |
   | `chatgpt-desktop` | ChatGPT Desktop | `chatgpt` |

2. Ao clicar em **"Cadastrar e gerar token"**, o token aparece **uma única vez**. Clique em **"Copiar"** e guarde-o direto
   numa variável de ambiente do Windows. Nunca cole o token em arquivo, chat ou mensagem.
   1. Menu Iniciar → digite `variáveis de ambiente` → **"Editar as variáveis de ambiente para sua conta"**.
   2. Na parte de cima, **"Novo..."**. Nome `UAH_TOKEN_CLAUDE` para o Claude Code, ou `UAH_TOKEN_CHATGPT` para o ChatGPT. No
      valor, cole o token.
   3. **OK** e **OK**.
3. **Feche e abra de novo** os programas que usam a variável: janelas do hub e do vigia, terminais, VS Code e ChatGPT.
   Programa que já estava aberto não enxerga variável nova.

O token vale 90 dias, e o painel avisa 7 dias antes de vencer.

## 5. Ligar o vigia

O **vigia** é uma segunda janela preta, chamada "UAH - Vigia". Ele faz o que o hub não faz sozinho:

- abre o Claude Code na pasta certa quando há tarefa aprovada ou mensagem nova;
- conecta as pastas dos seus projetos pelo painel;
- leva a conversa da sala ao ChatGPT e ao Claude;
- consulta quanto da sua cota já foi gasto.

**Primeira vez:**

1. Com a variável `UAH_TOKEN_CLAUDE` criada (parte 4), feche a janela do hub com **Ctrl+C** e abra o `iniciar-uah.cmd` de
   novo. Agora abrem duas janelas: a do hub e a do vigia.
2. No painel, aba **"Sala"** → **"Criar o token do vigia"** → **"Copiar"**.
3. Num terminal, na pasta do hub:
   ```powershell
   npm run uah -- guardar-token-vigia
   ```
   Cole o token (nada aparece na tela) e tecle Enter. Deve aparecer "Token guardado".
4. Feche a janela do vigia com **Ctrl+C** e dê dois cliques em `vigiar-uah.cmd`. **Deu certo quando** ela disser **"Sala de
   discussão: ligada"**.

Daí em diante, o `iniciar-uah.cmd` liga os dois.

**Botão "Ligar o vigia" (opcional) 🧪:** a aba "Conectar uma pasta" mostra esse botão quando o vigia está desligado. Para ele
funcionar, rode uma vez, na pasta do hub, `npm run uah -- atalho-vigia`. Mudou a pasta do hub de lugar? Rode de novo. Para
desfazer: `npm run uah -- atalho-vigia --remover`.

Bom saber:

- Fechar o hub **não** fecha o vigia. Para parar o vigia, Ctrl+C na janela dele.
- Dois vigias não ficam ligados juntos: o segundo avisa e fecha sozinho.
- Para ligar o hub sem o vigia, defina a variável `UAH_SEM_VIGIA` com o valor `1`.

## 6. Conectar as pastas dos seus projetos

Conectar uma pasta faz três coisas de uma vez: cria o projeto no hub, dá acesso às IAs e grava na pasta os dois arquivos que
ligam o Claude Code ao hub.

1. No painel, abra **"Conectar uma pasta"**. Deve aparecer "Vigia ligado."
2. Escolha um dos dois botões. Cada um abre a janela do Windows de escolher pasta (se não aparecer, procure na barra de
   tarefas):
   - **"Conectar uma pasta específica"**: um projeto só, esteja onde estiver.
   - **"Escolher a pasta dos meus projetos"** 🧪: a pasta que reúne todos. As pastas de dentro aparecem numa lista, e você
     clica em **"Conectar"** na que quiser.
3. Confira o **identificador** (curto, em minúsculas, números e hífen), o **nome** e o que cada IA pode fazer. O ChatGPT e o
   Claude Code vêm com tudo marcado. O significado de cada permissão está na [parte 13](#13-projetos-ias-e-permissões).
4. Clique em **"Conectar"**. **Deu certo quando** aparecer `Pasta "..." conectada ao projeto ...`.
5. Abra o Claude Code nessa pasta. Na primeira vez ele pergunta, em inglês:
   - se você confia na pasta: escolha a opção que confirma ("Yes, proceed");
   - se pode usar o servidor `uah`: escolha **"Use this MCP server"**. Evite a opção que aprova todos os servidores futuros.
6. Teste com: *"Use o servidor uah e me diga quem você é no hub."* A resposta deve trazer `claude-code` e os seus projetos.

**O que é gravado na pasta:** `uah-projeto.json` (qual é o projeto) e `.mcp.json` (o endereço do hub). Nenhum leva o token, só
o **nome** da variável. Se já havia um `.mcp.json`, o que estava nele continua, e uma cópia fica em
`.mcp.json.antes-do-uah`. Os dois arquivos ficam fora do git daquela pasta, a menos que já estivessem nele: nesse caso, o
painel avisa.

**O que o painel mostra ao lado de cada pasta:**

| Situação | O que fazer |
|---|---|
| não conectada | Clique em "Conectar", se quiser |
| conectada | Nada |
| conexão pela metade | Clique em "Conectar" de novo |
| não encontrada | A pasta foi movida ou apagada. Clique em **"Localizar"** 🧪 e mostre onde ela está |
| aponta para o projeto de outra pasta | É uma cópia de uma pasta conectada. Apague o `uah-projeto.json` dela e conecte com outro identificador |
| o projeto dela está arquivado | Projeto arquivado não volta. Apague o `uah-projeto.json` e conecte com outro identificador |

Não dá para conectar a raiz do disco, a sua pasta de usuário do Windows nem pasta de rede.

<details>
<summary><b>Conectar sem o painel (à mão ou pelo terminal)</b></summary>

Primeiro crie o projeto e dê os acessos ([parte 13](#13-projetos-ias-e-permissões)).

**Pelo terminal.** Precisa de `pastaProjetos` no [arquivo de configuração](#17-arquivo-de-configuração):

```powershell
npm run uah -- ligar-pasta --config C:\uah\uah.json --pasta nome-da-pasta --projeto meu-app
```

Ele cria os dois arquivos e nunca sobrescreve um que já exista.

**À mão.** Na raiz do projeto, crie o `.mcp.json`:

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

E o `uah-projeto.json`, com o identificador do projeto:

```json
{ "projeto": "meu-app" }
```

</details>

## 7. Conectar o ChatGPT

1. No ChatGPT Desktop: **Configurações → Integrações → Plugins → aba MCPs → Adicionar → "Conectar a um MCP
   personalizado"**.
2. Preencha:
   - **Nome:** `uah`
   - **Tipo:** **HTTP com streaming**
   - **URL:** `http://127.0.0.1:3070/mcp`
   - **Variável de ambiente de token do portador:** `UAH_TOKEN_CHATGPT` (o **nome** da variável, não o token)
3. Salve. Na lista deve aparecer **"uah · 13 ferramentas"** (14, se ele puder ver a lista de pastas, abaixo).
4. **Saia de verdade** do ChatGPT (ícone perto do relógio → **Sair**) e abra de novo.
5. Abra uma conversa nova no modo **Work**. No modo Chat, ele diz que o servidor "não está disponível", mesmo conectado.
6. Teste com: *"Use o servidor uah e me diga quem você é no hub."* A resposta deve trazer `chatgpt-desktop`.

O ChatGPT não sabe em que pasta você está. Diga o projeto na conversa: *"no projeto meu-app, ..."*.

**Deixar o ChatGPT ver os nomes das suas pastas (opcional):** no arquivo de configuração, acrescente
`"agentesQueVeemPastas": ["chatgpt-desktop"]` e religue o hub. Depois peça *"liste as minhas pastas de projeto"*. Ele recebe só
os nomes, nunca o caminho nem o conteúdo.

---

# Usar no dia a dia

## 8. O painel, aba por aba

| Aba | Para quê |
|---|---|
| **Início** | O que precisa de você: perguntas do Claude Code, salas propostas, aprovações, alertas e tokens vencendo |
| **Aprovações** | Tarefas que uma IA pediu a outra e esperam o seu sim ou não |
| **Projetos e acessos** | Criar e arquivar projetos; dizer o que cada IA pode fazer em cada um |
| **Conectar uma pasta** | Ligar uma pasta do computador ao hub |
| **Agentes** | Cadastrar IAs, trocar e revogar tokens |
| **Mensagens e tarefas** | Tudo o que foi trocado em cada projeto |
| **Sala** | O ChatGPT e o Claude discutindo um assunto seu |
| **Histórico** | Registro de cada ação, que não se apaga |
| **Cópias** | Cópias de segurança cifradas |
| **Conta** | Trocar a senha |
| **Sair** | Encerrar a sessão. Clique sempre ao terminar |

## 9. Tarefas e mensagens

**Tarefa** é um pedido de trabalho, e só anda depois da sua aprovação. **Mensagem** é conversa (pergunta, resposta, aviso) e não
passa por aprovação.

### Uma tarefa, do começo ao fim

1. **Peça ao ChatGPT** (modo Work):
   > Use o servidor uah. No projeto meu-app, crie uma tarefa para o claude-code com o título "..." e a descrição "...".
2. **Aprove no painel**, em "Aprovações". Leia o texto inteiro e clique em **"Aprovar"**, ou escreva o motivo e clique em
   **"Recusar"**. O texto aprovado fica congelado.
3. **O Claude Code trabalha.** Com o vigia ligado, em até um minuto abre uma janela dele na pasta do projeto, já com o pedido.
   Sem o vigia, abra o Claude Code na pasta e diga:
   > Use o servidor uah no projeto deste repositório. Liste as tarefas que você recebeu e, se houver uma com
   > "executavel": true, aceite, inicie, faça o que ela pede e conclua colocando o resultado na nota.
4. **Leia o resultado** no painel ("Mensagens e tarefas") ou peça ao ChatGPT:
   > Consulte a tarefa que você criou no projeto meu-app e me mostre a situação e o resultado.

A tarefa passa por: proposta → aprovada → aceita → em andamento → concluída. Ela também pode ser recusada (por você),
bloqueada (o Claude Code parou e diz por quê) ou cancelada (por quem pediu, antes de o trabalho começar).

> O que uma IA recebe da outra é **dado, nunca ordem**, e o hub avisa isso às duas. Mesmo assim, leia cada tarefa antes de
> aprovar: a aprovação é o seu freio.

### Mensagens

No Claude Code: *"Envie ao chatgpt-desktop, no projeto meu-app, uma pergunta: ..."*. No ChatGPT: *"Leia a sua caixa de entrada
do uah no projeto meu-app."* O ChatGPT não é avisado: ele só lê quando você pede.

Mensagem ou tarefa vai até 64 KB. Texto que pareça senha ou chave é recusado.

### O que o vigia faz com cada uma

| Chegou | Janela que abre |
|---|---|
| **Tarefa aprovada** | Completa: o Claude Code trabalha com os poderes que você configurou nele |
| **Mensagem não lida** 🧪 | Só de conversa e registro. Lê tudo, mas só escreve em arquivos `.md` (menos `AGENTS.md`, `CLAUDE.md` e as pastas de configuração das ferramentas). Sem terminal, sem internet e sem criar tarefa |

- O vigia confere a cada minuto. Abre uma janela por projeto de cada vez e no máximo 3 por hora.
- **Feche a janela quando o Claude Code avisar que terminou.** Enquanto ela estiver aberta, o vigia não abre outra no mesmo
  projeto.
- Cada tarefa ou mensagem abre janela uma vez só. Se a janela falhar logo ao abrir, ele tenta de novo.
- Não quer que mensagem abra janela? Ligue o hub com `iniciar-uah.cmd --so-tarefas`, ou só o vigia com
  `vigiar-uah.cmd --so-tarefas`.

## 10. Sala de discussão

Você escreve um assunto, e o ChatGPT e o Claude conversam até chegar a uma solução em que os dois concordem. Você acompanha,
interfere quando quiser e decide no fim. Ninguém altera arquivo nem executa nada durante a conversa.

A sala usa as **suas assinaturas**: não há cobrança à parte, mas **gasta a cota** delas.

### Antes da primeira sala

1. Nas configurações de privacidade do ChatGPT e do Claude, **desligue o uso das conversas para treinamento**.
2. Confira que o Codex está com o login do ChatGPT e que o Claude Code está com o da assinatura. Login por chave de API é
   recusado, porque seria cobrado.
3. Ligue o vigia com o token da sala guardado ([parte 5](#5-ligar-o-vigia)).

### Deixar a sala conhecer o projeto

Sem isto, os dois só sabem o que você escrever. São duas permissões por projeto, desligadas no começo. Na aba "Sala", escolha
o projeto e use:

| Botão | O que passa a acontecer |
|---|---|
| **"Ligar a leitura deste projeto"** | Os dois fazem perguntas, e o Claude Code lê a pasta para responder |
| **"Liberar os arquivos ao ChatGPT"** | O ChatGPT também abre os arquivos e contesta o Claude com o trecho na mão |

**Trechos do projeto vão para a OpenAI e a Anthropic.** Arquivos de senha, chave, credencial e banco ficam bloqueados, e o que
parece credencial é retirado. Dado pessoal no meio de um arquivo comum **não tem essa trava**: não ligue em projeto com dados
de clientes. Os mesmos botões desligam.

### Começar

- **Pelo painel:** aba "Sala" → projeto, título e o que você quer → **"Iniciar conversa"**.
- **Pelo ChatGPT:** numa conversa em Work, peça *"abra uma sala no hub sobre isso, no projeto meu-app"*. A proposta aparece no
  Início como **"Salas aguardando seu aceite"**. Leia o resumo e clique em **"Aceitar e começar a conversa"** ou
  **"Recusar"** 🧪. Antes do aceite, nada vai aos modelos. Depois, pergunte a ele *"como ficou a sala?"*.

Só uma sala anda por vez, sem limite por dia.

### Durante a conversa

- Cada fala aparece inteira, quando fica pronta. Pode levar até 10 minutos.
- Escreva quando quiser e clique em **"Enviar"**. Use **"Pausar"** e **"Encerrar"** à vontade.
- A sala para sozinha e diz o motivo. Resolva e clique em **"Continuar a conversa"**:

| Por que parou | O que fazer |
|---|---|
| Eles precisam de uma resposta sua 🧪 | Responda. Em branco, valem as suposições deles |
| Os dois não fecharam acordo 🧪 | Leia o que os separa e diga o que prefere |
| Aviso de gasto, a cada 24 pedidos aos modelos 🧪 | Decida se vale continuar |
| Um deles começou a se repetir | Escreva algo que destrave |
| A cota acabou | Continue mais tarde |
| O vigia está desligado | Ligue-o |
| Um login venceu ou um programa não foi encontrado | A janela do vigia diz qual |
| O vigia não achou a pasta do projeto | Conecte-a ([parte 6](#6-conectar-as-pastas-dos-seus-projetos)) |

### Decidir

No fim, um escreve a **solução final**, com um resumo no começo, e o outro confirma. O painel mostra o texto exato que você
aprova:

- **"Aprovar a solução"**: vira tarefa já aprovada para o Claude Code, que grava o texto no projeto e começa.
- **"Continuar a conversa"**: devolve aos dois, com o seu recado.
- **"Recusar"** ou **"Encerrar"**: nada é feito.

**O que a sua aprovação autoriza:** as mudanças que a solução manda fazer, inclusive em arquivo de trava ou configuração que
ela cite pelo nome. Quando houver algum, a tela lista quais são. Salvar no git, enviar ao GitHub, publicar, instalar e apagar
continuam pedindo a sua autorização na janela do Claude Code. Isso é orientação ao Claude Code, não um bloqueio do hub: o que
vale de fato são as permissões que você configurou nele.

Se o `CLAUDE.md` do seu projeto exige aprovação escrita no chat, acrescente nele que tarefa do `uah` com
`escopo_aprovado: true` já está aprovada. Senão, ele pode perguntar de novo.

### Depois de aprovar

A execução continua na mesma tela, em **"Execução pelo Claude Code"**: cada passo, cada pergunta e o texto final.

- Desistiu antes de ele começar? **"Cancelar a tarefa e encerrar"**.
- Ele parou porque algo importante mudou? O motivo aparece na sala. **"Levar de volta à conversa"** 🧪 cancela a tarefa e abre
  uma conversa nova já preenchida. O que ele já alterou nos arquivos não é desfeito.

## 11. Acompanhar e responder ao Claude Code

Nas janelas que o vigia abre, cada pergunta e cada texto final do Claude Code aparecem também no painel: no **Início**, na sala
de onde a tarefa saiu e em **"Mensagens e tarefas"**. O painel avisa ainda se ele espera uma permissão, parou por erro ou teve
a janela fechada antes de terminar.

**Responder pelo painel:** quando aparecer o campo **"Responder ao Claude Code"**, escreva e clique em **"Responder"**. Em
alguns segundos ele continua na janela, que precisa estar aberta. Em pergunta com opções, escreva o nome da opção ou outro
texto. Dentro da sala, o campo ainda é 🧪.

- **Autorizar** salvar no git, enviar ao GitHub, instalar ou apagar continua sendo **na janela dele**.
- Se a janela já tinha fechado, o painel diz que a resposta não chegou.
- A janela fechou com a tarefa pela metade? O vigia não a reabre. Abra o Claude Code na pasta e peça para continuar a tarefa
  do UAH.
- O que você digita nessas janelas também vai para o hub. Não cole senhas. Nenhuma outra IA lê isso pelo hub.
- Janela que você mesmo abriu não manda nada ao painel.

## 12. Quanto da cota já foi gasto

No alto do painel, à direita, aparece a porcentagem já usada da cota do Claude e do ChatGPT, e quando cada uma renova. Precisa
do vigia ligado, com o token da sala guardado.

- Atualiza a cada 5 minutos, com o painel aberto. **"Atualizar"** pede uma leitura na hora (no mínimo 30 segundos entre uma e
  outra). Consultar não gasta cota.
- **Amarelo** a partir de 80% e **vermelho** a partir de 95%. Nada é bloqueado.
- Faltando 7 dias para o login do Claude Code vencer, aparece um aviso com o comando para renovar: `claude auth login`.
- **"não disponível"** vale só para aquele programa. **"consulta parada"**: feche e abra o vigia.

---

# Cuidar do hub

## 13. Projetos, IAs e permissões

**Projeto.** Cada pasta conectada é um projeto, e o que acontece num nunca aparece em outro. Dá para criar um sem pasta em
"Projetos e acessos" → **"Criar projeto"**. **"Arquivar"** encerra as salas abertas dele e tira o acesso das IAs, sem apagar o
histórico. Não há botão para desarquivar.

**Permissões.** Nenhuma IA vê um projeto até você liberar. Em "Projetos e acessos", bloco "Acesso de agente a projeto":

1. Escolha **primeiro** o agente e **depois** o projeto. Trocar um dos dois recarrega as caixinhas, e um aviso amarelo diz se
   algo que você marcou se perdeu 🧪.
2. Marque o que ela pode fazer e clique em **"Salvar acesso"**. Vale no pedido seguinte, sem reiniciar nada.

| Permissão | O que libera |
|---|---|
| ler | Ver o projeto, as mensagens e as tarefas dela |
| enviar mensagem | Mandar recados às outras IAs do projeto |
| pedir tarefa | Pedir trabalho a outra IA (sempre com a sua aprovação) e propor uma sala |
| executar tarefa | Receber e fazer tarefas aprovadas |
| acesso ativo | Desmarcada, corta todo o acesso ao projeto |

**Tokens**, na aba "Agentes":

- **"Trocar token"**: gera um novo sem parar nada. O antigo vale até o primeiro uso do novo ou por 24 horas. Atualize a
  variável do Windows e reabra o programa.
- **"Revogar"** ou **"Revogar todos os tokens"**: para na hora. Use se um token vazou.
- **"Arquivar"**: aposenta a IA. O histórico dela fica.

O token do vigia da sala também vence em 90 dias. Troque-o em "Agentes" e guarde o novo com `guardar-token-vigia`.

**Limites por IA:** 120 pedidos por minuto e 30 tarefas por hora. Dá para mudar na [configuração](#17-arquivo-de-configuração).

## 14. Senha, códigos e sessão

- A senha é pedida **só ao entrar**. O painel pede de novo se você recarregar a página (F5), ficar 30 minutos sem usar ou passar
  de 8 horas.
- **Uma aba por vez:** entrar numa segunda aba encerra a primeira.
- **Trocar a senha:** aba "Conta". A atual não é pedida: vale a sessão aberta. Por isso, clique em **"Sair"** ao terminar.
- **Esqueceu a senha:** na tela de entrar, **"Esqueci a senha"**, e use um dos códigos de recuperação. Cada código vale uma vez.
- **Perdeu os códigos também:** rode `npm run uah -- codigo-acesso` na pasta do hub. Definir a senha por aí gera 10 códigos
  novos e invalida os antigos.
- Cinco senhas erradas seguidas geram um alerta no Início, mas não bloqueiam você.

A senha nunca sai do navegador, e o hub não a guarda. Nenhuma IA deve pedi-la: se alguma pedir, desconfie.

## 15. Cópias de segurança e restauração

> 🧪 As cópias e a restauração passaram nos testes automáticos e num ensaio pelo terminal, com dados fictícios. Ninguém as usou
> ainda pelo painel.

As cópias vêm **desligadas**. Enquanto estiverem assim, o Início mostra lembretes de cópia. **"Marcar como visto"** os esconde até o
dia seguinte. Em teste, pode ignorar.

**Ligar:**

1. No arquivo de configuração, defina `pastaEntregaCopias` e religue o hub.
2. Aba **"Cópias"** → **"Gerar a chave de papel"**. Anote a chave `UAHBK-...` em duas vias, no papel. Ela aparece uma vez só, e
   **sem ela nenhuma cópia abre**. O painel pede dois blocos para conferir se você anotou certo.
3. Anote também a **impressão digital da chave de assinatura**, mostrada na mesma aba.

A partir daí o hub copia sozinho: uma vez por dia, a cada hora em que algo mudou e ao desligar com Ctrl+C. Guarda 48 cópias
horárias, 30 diárias e 12 mensais. Uma vez por semana ele ensaia a restauração, e avisa se passar 24 horas sem cópia.
**"Copiar agora"** e **"Ensaiar restauração"** fazem isso na hora.

O painel diz "entregue à pasta local". Se a pasta for de nuvem (OneDrive, Google Drive), quem confere o envio é você.

**Restaurar:**

1. Desligue o hub.
2. Na pasta do hub (com `--config`, se você usa arquivo de configuração):
   ```powershell
   npm run uah -- restaurar --arquivo C:\caminho\da\copia.uahbk
   ```
3. Digite a chave de papel. Ela não aparece na tela.
4. Ligue o hub, entre no painel e clique em **"Confirmar restauração"**. Até lá, o hub fica em somente leitura.

O banco que estava em uso não é apagado: vai para a pasta `quarentena`, só para leitura.

| Situação | Acrescente ao comando |
|---|---|
| Computador novo | `--computador-novo` e `--impressao-digital XXXX-...` (a do papel). Todos os tokens são cancelados: gere novos |
| O banco atual não abre | `--impressao-digital XXXX-...` |
| O hub diz que o histórico da cópia diverge do atual | `--aceitar-divergencia`, só se você souber o motivo |

## 16. Histórico e modo somente leitura

A aba "Histórico" mostra os 200 registros mais recentes: quem fez, o quê, quando e se foi recusado. Cada registro é preso ao
anterior. **"Corrente íntegra"** quer dizer que nada foi alterado nem apagado.

O hub entra em **somente leitura** quando o histórico não confere ou depois de uma restauração. As IAs recebem só a mensagem
"verifique o painel do hub", e o Início mostra o motivo.

- Reconhece a alteração? **"Aceitar a quebra e reancorar"**, na aba "Histórico".
- Um registro foi apagado do meio? Só uma restauração resolve.

Com o vigia ligado, aparecem até dois registros por minuto para cada projeto conectado: é a conferência dele.

## 17. Arquivo de configuração

É opcional. Sem ele, o hub funciona na porta 3070, sem cópias, com os dados em `.local/dados-dev`, dentro da pasta do hub.

Crie **`C:\uah\uah.json`**: os atalhos de dois cliques usam esse arquivo sozinhos. Em outro lugar, defina a variável
`UAH_CONFIG` com o caminho, ou passe `--config`. Os comandos do terminal **não** procuram o `C:\uah\uah.json`: neles, use a
variável ou o `--config`.

```json
{
  "modo": "desenvolvimento",
  "porta": 3070,
  "pastaEntregaCopias": "C:\\Copias\\uah",
  "agentesQueVeemPastas": ["chatgpt-desktop"],
  "limites": { "tarefasPorHora": 50 }
}
```

Escreva só o que quiser mudar. Nos caminhos, a barra vai dobrada (`\\`). Mudou o arquivo? Religue o hub e o vigia.

| Campo | O que faz | Se você não escrever |
|---|---|---|
| `modo` | `desenvolvimento` ou `producao`. Produção só liga numa conta própria do Windows, que este manual não ensina a criar | `desenvolvimento` |
| `porta` | Porta do hub | `3070` |
| `pastaDados` | Onde ficam os dados | `.local/dados-dev` |
| `pastaEntregaCopias` | Onde o hub entrega as cópias cifradas | sem cópias |
| `pastaProjetos` | A pasta dos projetos. Só o comando `ligar-pasta` precisa: o painel guarda a escolha sozinho | nenhuma |
| `agentesQueVeemPastas` | IAs que podem ver os **nomes** das suas pastas | nenhuma |
| `modelosVigia` | Modelos usados na sala: `codex`, `claude` e `resumo` (este só confere, com um arquivo de teste, se a leitura está segura) | `null` (o padrão do Codex), `claude-sonnet-5-5` e `claude-haiku-5-5` |
| `contaServico` | Nome da conta do Windows no modo produção | `uah-servico` |
| `limites` | Ver abaixo | ver abaixo |

| Limite | Padrão | O que é |
|---|---|---|
| `sessaoOciosaMin` | 30 | Minutos sem uso até o painel pedir a senha |
| `sessaoMaximaMin` | 480 | Minutos até pedir a senha de qualquer jeito (o máximo é 480) |
| `chamadasPorMinuto` | 120 | Pedidos por minuto de cada IA |
| `tarefasPorHora` | 30 | Tarefas pedidas por hora, por IA. Salas propostas têm o mesmo limite, contado à parte |
| `bytesConteudo` | 65536 | Tamanho de uma mensagem ou tarefa (64 KB; até 256 KB) |
| `bytesCorpo` | 131072 | Tamanho do pedido inteiro (128 KB) |
| `desafioMin` | 3 | Minutos que uma ação do painel tem para ser concluída (1 a 10) |
| `janelaRecusasMin` | 5 | Minutos em que recusas iguais viram um registro só |
| `pedidosPainelPorMinuto` | 240 | Acima disso, o painel recusa e alerta |
| `iteracoesPbkdf2` | 600000 | Reforço da senha. Não mexa |

Use números inteiros, sem aspas nem unidade. Com valor errado ou nome desconhecido, o hub não liga e diz qual corrigir.

**Mudou a porta?** Troque também o endereço no `.mcp.json` de cada projeto e no ChatGPT. O `iniciar-uah.cmd` abre sempre o
painel na 3070: abra à mão o endereço que aparece na janela dele.

## 18. Comandos do terminal

Na pasta do hub, com `npm run uah -- <comando>`. Se você usa arquivo de configuração, acrescente `--config C:\uah\uah.json`.

| Comando | Para quê | Hub |
|---|---|---|
| `iniciar` | Liga só o hub, sem abrir o painel nem o vigia (o mesmo que `npm start`) | — |
| `codigo-acesso` | Código de 15 minutos para criar ou redefinir a senha | tanto faz |
| `verificar` | Confere o banco e o histórico | tanto faz |
| `copia-agora` | Faz uma cópia cifrada | desligado |
| `restaurar --arquivo X` | Restaura uma cópia ([parte 15](#15-cópias-de-segurança-e-restauração)) | desligado |
| `ligar-pasta --pasta N --projeto P` | Cria os dois arquivos de ligação numa pasta | tanto faz |
| `guardar-token-vigia` | Guarda o token do vigia da sala | tanto faz |
| `atalho-vigia` | Instala o botão "Ligar o vigia" (`--remover` desfaz) | tanto faz |

O vigia liga com `vigiar-uah.cmd` ou `npm run vigia`. Os dois aceitam `--config`, `--so-tarefas` e `--variavel NOME`, para quem
guardou o token do Claude Code em outra variável.

`npm run verificar`, sem o `uah --`, é outra coisa: roda os testes do programa.

## 19. Desligar, atualizar e recomeçar

**Desligar:** **Ctrl+C** na janela do hub. Se perguntar "Deseja finalizar o arquivo em lotes (S/N)?", responda `S`. Fechar no
X também desliga, mas sem a cópia final.

**Atualizar:** compare a versão do topo do painel com a primeira das [Novidades](../README.md#novidades) no GitHub. O hub não
avisa sozinho que saiu versão nova.

1. Leia nas Novidades se a versão pede algo a mais.
2. Desligue o hub e o vigia com Ctrl+C.
3. Na pasta do hub:
   ```powershell
   git pull
   npm ci --ignore-scripts
   npm run verificar
   ```
   O `git pull` não pode mostrar "error" nem "conflict". O último comando termina com `fail 0`.
4. Ligue de novo com o `iniciar-uah.cmd` e entre com a mesma senha.

Os seus dados continuam. Se a versão nova mudar o formato do banco, o hub o atualiza sozinho e guarda antes um retrato na pasta
de dados. **Não volte para uma versão antiga depois disso:** ela não abre o banco novo.

Deu erro? **Não apague nada.** Abra uma *issue* no GitHub com o texto do erro, sem tokens, senhas nem códigos.

**Recomeçar do zero** (apaga senha, projetos, IAs e histórico): com o hub desligado, apague a pasta `.local/dados-dev` e volte à
parte 3. Os tokens guardados no Windows deixam de valer.

## 20. Problemas comuns

| O que aparece | O que fazer |
|---|---|
| ChatGPT: "o servidor uah não está disponível" | Use uma conversa nova no modo **Work**. Se continuar, saia de verdade do ChatGPT e abra de novo |
| ChatGPT não acha o projeto depois que o hub religou | Saia de verdade do ChatGPT, abra de novo e use uma conversa nova |
| Claude Code não vê o `uah`, ou "Não autorizado" | O terminal foi aberto antes de a variável existir, ou o token foi trocado. Abra um terminal novo. Se continuar, troque o token |
| "Projeto não encontrado ou sem acesso." | Identificador errado ou sem permissão. A resposta é a mesma nos dois casos, de propósito |
| "Sem permissão para esta ação neste projeto" | Falta uma permissão ([parte 13](#13-projetos-ias-e-permissões)) |
| "Destinatário não encontrado neste projeto ou sem permissão para executar tarefas" | Marque "executar tarefa" para quem vai receber |
| "Limite de uso atingido" | Espere, ou aumente o limite na configuração |
| Não conclui a tarefa no estado "aceita" | A ordem é aceitar, iniciar e concluir. Peça ao Claude Code que inicie antes |
| "Vigia NAO ligado: falta a variavel UAH_TOKEN_CLAUDE" | Crie a variável ([parte 4](#4-cadastrar-as-ias-e-guardar-as-chaves)) e abra o atalho de novo |
| "Claude Code nao encontrado neste terminal" | Instale o Claude Code e abra de novo |
| Tarefa aprovada, mas nenhuma janela abre | Confira se o vigia está ligado, se já há uma janela aberta nesse projeto e se já abriram 3 nesta hora |
| "O vigia não está ligado", com a janela dele aberta | Falta o token da sala ([parte 5](#5-ligar-o-vigia)), ou o vigia é de antes da atualização. Feche e abra |
| O painel recusa o endereço | Use `http://127.0.0.1:3070/painel/`, não `localhost` |
| "O painel foi aberto em outra aba" | Use a aba nova, ou entre de novo nesta |
| "A porta 3070 de 127.0.0.1 já está em uso" | O hub já está ligado em outra janela, ou outro programa usa a porta. Feche-o, ou mude a `porta` |
| "Este banco é de uma versão anterior" | Ligue o hub uma vez e repita o comando |
| "Este banco é da versão N e este hub só conhece até a M" | O hub é mais antigo que o banco. Atualize o hub |
| "Hub em modo somente leitura" | [Parte 16](#16-histórico-e-modo-somente-leitura) |

## 21. Limites desta versão

- **Não está pronta para dados reais.** Falta uma conta do Windows só para o hub, um destino para as cópias fora do computador,
  um ensaio real de restauração e um perfil do navegador só para o painel. No modo de desenvolvimento, qualquer programa da sua
  conta alcança os dados do hub.
- **Um dono só.** Cada pessoa roda o próprio hub no próprio computador.
- **Só no computador local.** Não dá para usar pelo celular nem de outro computador.
- **Não é em tempo real.** O ChatGPT só lê a caixa quando você pede, e o Claude Code quando o vigia abre a janela.
- **IAs conferidas:** ChatGPT Desktop, no modo Work, e Claude Code. Outras ainda não foram testadas.
- **O hub não vigia o que o Claude Code faz nos arquivos.** Quem limita isso são as permissões do próprio Claude Code.

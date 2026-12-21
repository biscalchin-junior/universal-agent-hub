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

**Deu certo quando** o último comando terminar com `pass 60`, `fail 0` e `Nenhum segredo encontrado`.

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
3. Salve. Na lista deve aparecer **"uah · 11 ferramentas"**.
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
| `npm start` termina com erro `EADDRINUSE` ou diz que o hub já está rodando | Outro programa na 3070, ou o hub já ligado em outro terminal | Feche o outro hub, ou mude a porta (abaixo) |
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
3. **Proteção depois de restaurar uma cópia** (F-18): o banco antigo passa a ficar só para leitura.
4. **Conferência dos testes de segurança** (F-19): completar os testes que o modelo de segurança exige.
5. **Atualização automática do banco** (F-20): atualizar de versão sem nunca precisar apagar os dados.
6. **Porta e memória do hub** (F-09): impedir que outro programa ocupe a porta do hub ou leia segredos da memória.
7. **Formato definitivo do arquivo do projeto** (F-05): o `uah-projeto.json` de hoje é provisório.
8. **Codex e Antigravity** (F-06): passo a passo para conectar outras IAs além do ChatGPT e do Claude Code.
9. **Travas de senha do Codex e do Antigravity** (F-08): proteger os mesmos arquivos que o Claude Code já protege.

Para usar com dados sensíveis, além disso, quem instala precisa de alguns passos no Windows (conta própria para o
hub e perfil do navegador só para o painel). Eles ainda não estão neste manual.

## Para quem vai mexer no código do hub

Leia [`AGENTS.md`](AGENTS.md): as regras do projeto, a fila de trabalho e a documentação técnica. O arquivo
`.agents/hooks.json` (trava de arquivos de senha do Antigravity) precisa do **caminho completo** da pasta do projeto
e vem com um exemplo: `C:\Users\nome-seu-usuario-do-pc\Documents\Projetos\universal-agent-hub`. Se for usar o
Antigravity, troque pelo caminho da sua pasta (senão ele barra todas as ações) e rode
`git update-index --skip-worktree .agents/hooks.json`, para o git não tratar o seu caminho como mudança a enviar.

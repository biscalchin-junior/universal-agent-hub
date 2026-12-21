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
npm run verificar      # typecheck + 69 testes + varredura de segredos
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

**Use o modo Work, não o Chat.** No modo Chat, o aplicativo conecta, mostra "uah · 11 ferramentas" nas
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

São 11 ferramentas: `uah_quem_sou_eu`, `uah_listar_projetos`, `uah_agentes_do_projeto`, `uah_enviar_mensagem`,
`uah_ler_caixa`, `uah_marcar_lida`, `uah_criar_tarefa`, `uah_listar_tarefas`, `uah_atualizar_tarefa`,
`uah_situacao_aprovacao` e `uah_ver_historico`. Nenhuma delas aprova, administra ou mexe em credenciais: isso é só
no painel.

## 7. Cópias e restauração (DS7, P-1)

1. Defina `pastaEntregaCopias` na configuração e reinicie o hub.
2. **Cópias → Gerar a chave de papel**: anote a chave `UAHBK-...` em papel, em duas vias. O painel pede dois
   blocos sorteados para conferir. **Sem essa chave, nenhuma cópia abre**, e ela não fica guardada no computador.
3. A partir daí o hub copia sozinho: uma por dia, uma por hora se algo mudou, e uma ao desligar. Ele guarda 48
   horárias, 30 diárias e 12 mensais. Toda semana o hub faz um ensaio de restauração e avisa no Início se faltar
   cópia por 24 horas.
4. **Restaurar:** pare o hub e rode `npm run uah -- restaurar --arquivo <cópia .uahbk>`. Depois digite a chave de
   papel (ela não aparece na tela). O banco atual vai para `quarentena/` e nada é apagado. Inicie o hub. Ele sobe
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
  Tabela nova é criada ao ligar (`CREATE TABLE IF NOT EXISTS`). **Mudança em tabela que já existe ainda não é
  aplicada sozinha** (item F-20 da fila): quando uma versão precisar disso, as Novidades dirão o que fazer.
- **Voltar de versão** (`git checkout` de um commit antigo) não é suportado: aprovações feitas na versão nova podem
  ficar sem validade na antiga.
- **Arquivos ajustados na máquina** (`.agents/hooks.json` marcado com `git update-index --skip-worktree`) continuam;
  se o `git pull` acusar conflito num deles, resolva antes de ligar e não apague a pasta de dados.

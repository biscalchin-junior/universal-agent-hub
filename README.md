# Universal Agent Hub (UAH)

Um "correio" local para assistentes de IA. O **ChatGPT** e o **Claude Code** (e, no futuro, outros) trocam
mensagens e tarefas por um hub que roda **no seu próprio computador**, sem você copiar e colar entre eles. Cada
projeto fica isolado, cada IA entra com uma chave própria, e **nenhuma tarefa entre IAs anda sem a sua aprovação**
num painel protegido por senha. Tudo fica registrado num histórico que não se apaga.

> **Fase de teste.** A versão 1 funciona e foi conferida com o ChatGPT Desktop e o Claude Code de verdade (dez/2026),
> mas **ainda não está pronta para dados sensíveis**: use em projetos de teste ou em código que você mostraria a um
> colega, sem senhas, chaves ou dados de clientes nas mensagens. Testada só no **Windows 11**.

## Como funciona, em uma figura

```text
 ChatGPT Desktop (modo Work)          o hub, no seu PC             Claude Code (na pasta do projeto)
 "pense e planeje"         ──────▶   127.0.0.1:3070   ◀──────     "faça no código"
                                         │
                                 painel do dono (você)
                          entra com senha; aprova ou recusa cada tarefa
```

1. O ChatGPT **pede uma tarefa** ao Claude Code pelo hub.
2. Você **aprova ou recusa** no painel.
3. O Claude Code faz o trabalho na pasta do projeto e devolve o resultado.
4. O ChatGPT lê o resultado quando você pedir.

Há também uma **sala de discussão**, em que os dois conversam sobre um assunto seu até uma solução que você aprova ou não.

## Começar

Você precisa do **Windows 11**, do **Node.js 24.15 ou mais novo**, do **Git**, do **Claude Code** e do **ChatGPT Desktop**.

```powershell
git clone https://github.com/biscalchin-junior/universal-agent-hub.git
cd universal-agent-hub
npm ci --ignore-scripts
npm run verificar
```

Quando aparecer `fail 0` e `Nenhum segredo encontrado`, dê dois cliques em `iniciar-uah.cmd` e siga o manual.

## Manual

**[docs/manual.md](docs/manual.md)**: instalação, conexão das IAs, uso de cada tela, sala de discussão, cópias, configuração,
problemas comuns, atualização e limites desta versão.

**Retorno:** abra uma *issue* no GitHub do projeto contando o que fez, o que esperava e o que apareceu. **Nunca** inclua tokens,
senhas nem códigos de recuperação.

## Novidades

O que mudou em cada versão, a mais nova primeiro, e o que você precisa fazer ao atualizar. Os passos da atualização estão no
[manual, parte 19](docs/manual.md#19-desligar-atualizar-e-recomeçar).

### 0.16.1 (24/12/2026)

- **Um manual só:** [docs/manual.md](docs/manual.md) vai da instalação ao uso de cada função.
- **Avisos que voltavam sem parar:** depois de "Marcar como visto", os lembretes de cópia desligada e de token vencendo só voltam
  no dia seguinte, se a situação continuar. Avisos de falha continuam aparecendo a cada vez.
- **Correção:** sem a pasta dos projetos escolhida, as pastas não aparecem mais como "fora da pasta dos projetos".
- **Ao atualizar:** feche e abra de novo o hub e recarregue o painel (F5).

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
- **Escolha de pasta pela janela do Windows:** só a base ficou pronta; os botões no painel vieram na 0.16.0.
- **Correções:** o que você digita na janela do Claude Code não some mais do painel, e pasta dos projetos apagada passa a
  avisar em vez de mostrar lista vazia.
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**, e recarregue o painel (F5).

### 0.14.0 (23/12/2026)

- **A sala para quando precisa de você:** se uma resposta muda a proposta e só você pode dar, os modelos perguntam e a sala
  pausa. Em branco, "Continuar a conversa" faz valer as suposições deles.
- **Freio da reescrita:** há a primeira solução e uma versão nova. Sem acordo, a sala pausa e você decide.
- **Resumo para decidir:** a solução final passa a começar com até 5 linhas.
- **Ao atualizar:** feche e abra de novo o hub e recarregue o painel (F5).

<details>
<summary><b>Versões anteriores (0.1.0 a 0.13.0)</b></summary>

### 0.13.0 (23/12/2026)

- **Conectar uma pasta pelo painel:** na aba "Conectar uma pasta", você escolhe a pasta, confere o nome e as permissões e clica em
  "Conectar". O projeto é criado, as IAs ganham acesso e os arquivos de ligação aparecem na pasta, sem terminal.
- **Botão "Ligar o vigia":** funciona depois de instalar o atalho, uma vez, com `npm run uah -- atalho-vigia`.
- **Ao atualizar:** feche e abra de novo o hub e **o vigia**, e recarregue o painel (F5). A tela precisa do token do vigia da sala
  guardado (manual, parte 5).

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
  ligada (o token do vigia guardado; manual, parte 5).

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
- **Travas de senha do Codex e do Antigravity:** protegem os mesmos tipos de arquivo que a do Claude Code, com limites. No
  Codex, confira se o gancho está confiado: sem isso, ele não protege.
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
- **Ao atualizar:** feche e abra de novo o hub **e o vigia**. Para usar a leitura, veja o manual, parte 10.

### 0.3.0 (22/12/2026)

- **Sala de discussão (em teste):** aba "Sala" no painel, onde o ChatGPT e o Claude discutem um problema seu, com você
  intervindo, pausando ou encerrando. A discussão é só texto. No fim sai um resumo, e só se você **aprovar** ele vira uma
  tarefa para o Claude Code. Usa as suas **assinaturas** do ChatGPT e do Claude, sem API paga. Para ligar, veja o manual,
  partes 5 e 10.
- O ChatGPT pode **listar os nomes das suas pastas de projeto** (só os nomes, e só se você ligar).
- Comando **`ligar-pasta`**: cria numa pasta os dois arquivos que conectam o Claude Code ao hub.
- **Vigia** (`vigiar-uah.cmd`): abre o Claude Code sozinho na pasta certa quando há tarefa aprovada ou mensagem nova
  para ele (`--so-tarefas` deixa só as tarefas).
- **Modo escriba:** a janela aberta por mensagem é só de conversa e registro. Lê tudo, escreve só em arquivos `.md`
  (menos `AGENTS.md`, `CLAUDE.md` e as pastas de configuração das ferramentas), sem terminal e sem internet. A janela
  de tarefa aprovada continua completa.
- **Vigia junto com o hub:** `iniciar-uah.cmd --config ...` liga também o vigia, numa segunda janela (precisa da
  variável `UAH_TOKEN_CLAUDE` permanente; `UAH_SEM_VIGIA=1` desliga). Nunca há dois vigias ao mesmo tempo.
- **Ao atualizar:** nada a mais. Tudo isso vem desligado. Para usar, veja o manual, partes 5 a 7.

### 0.2.1 (21/12/2026)

- Atalho **`iniciar-uah.cmd`**: dois cliques nele ligam o hub e abrem o painel no navegador, sem precisar do terminal.
  Para desligar, use **Ctrl+C** na janela e responda `S`.
- **Ao atualizar:** nada a mais. Siga os passos de sempre.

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

</details>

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
hub e perfil do navegador só para o painel). Eles ainda não estão no manual.

## Para quem vai mexer no código do hub

Leia [`AGENTS.md`](AGENTS.md): as regras do projeto, a fila de trabalho e a documentação técnica. O arquivo
`.agents/hooks.json` (trava de arquivos de senha do Antigravity) precisa do **caminho completo** da pasta do projeto
e vem com um exemplo: `C:\Users\nome-seu-usuario-do-pc\Documents\Projetos\universal-agent-hub`. Se for usar o
Antigravity, troque pelo caminho da sua pasta (senão ele barra todas as ações) e rode
`git update-index --skip-worktree .agents/hooks.json`, para o git não tratar o seu caminho como mudança a enviar.
Se for usar o Codex, confie no gancho `bloquear-segredos` (Codex Settings → Hooks → Trust): sem isso, a trava não funciona
nele. As duas travas reduzem o risco, mas não são iguais à do Claude Code nem impedem toda leitura.

## Licença

O código está sob a licença [Apache 2.0](LICENSE), que permite uso, modificação e redistribuição sujeitos às condições da
licença, incluindo preservação dos avisos e entrega de uma cópia da licença.

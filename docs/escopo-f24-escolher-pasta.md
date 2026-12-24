# Escopo: escolher as pastas por uma janela do Windows

Data: 23/12/2026 · **Status: aprovado** pelo usuário por escrito no chat ("aprovo") · Item **F-24** da fila · risco **R3**

> **Legenda dos códigos**
> - `F-24` (Cadastro de pasta pedido pelo agente): item de `docs/fila.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): resumo no `AGENTS.md`.

- **Problema:** quem instala o UAH precisa escrever o caminho das pastas (`pastaProjetos`) num arquivo, à mão. Sem isso, o
  vigia nem liga.
- **Decisão:** dois botões **sempre visíveis** na aba "Conectar uma pasta":
  - "Escolher a pasta dos meus projetos": abre a janela do Windows e lista as subpastas;
  - "Conectar uma pasta específica": abre a janela e vai direto para a confirmação de nome e permissões.
- **Já existe (avaliado):** a tela e a conexão (`docs/escopo-f24-conectar-pasta.md`), o vigia na conta do usuário e o
  `pastaProjetos`. Falta escolher a pasta sem editar arquivo e conectar uma pasta de fora dela. A página do navegador não
  obtém o caminho completo de uma pasta, por isso quem abre a janela é o vigia.
- **Alternativas descartadas:** perguntar a pasta só na primeira vez que o vigia liga (não conecta projetos fora dela).
- **Fora de escopo:** desconectar pasta, escolher várias de uma vez, outros sistemas além do Windows e o cadastro de pasta
  pedido pelo ChatGPT.

## Regras e bordas decididas

1. A janela abre na frente do navegador, já na última pasta usada. A tela avisa que há uma janela aberta.
2. O vigia lembra a pasta escolhida e todas as conectadas. Trocar de pasta não desliga nada.
3. Só o dono escolhe o caminho, clicando na janela. O hub não manda nem recebe caminho, só nomes.
4. Projeto escolhido como se fosse a pasta de todos: a tela avisa e oferece conectar só ele.
5. Pasta conectada que foi movida ou apagada aparece como "não encontrada", e o dono a localiza de novo.
6. A raiz do disco, a pasta de usuário do Windows e pastas de rede são recusadas como projeto.
7. Duas pastas com o mesmo nome: a segunda é recusada, com explicação.
8. Cancelar a janela não muda nada.
9. Sem nada configurado, o vigia liga mesmo assim e a tela convida a escolher a pasta.
10. O ChatGPT, se liberado, vê os nomes da última pasta escolhida. Com o vigia desligado, é avisado disso.
11. Quem já usa `pastaProjetos` continua funcionando sem fazer nada.

- **Dados e privacidade:** nasce um arquivo na conta do Windows do usuário, fora do git, com os caminhos das pastas. Só o vigia
  lê e grava.
- **Riscos e plano B:** janela escondida atrás do navegador (testar de verdade); quebrar o vigia, a sala ou a lista do ChatGPT,
  que usam essa pasta (testes para os três); janela que não abre em algum computador (o `pastaProjetos` continua como reserva).
- **Critério de pronto:** testes passando e o usuário, sem `uah.json`, escolher uma pasta pela janela, conectar um projeto de
  fora dela e o Claude Code abrir nele com uma tarefa.
- **Perguntas ainda abertas:** nenhuma.

## Etapas

| Etapa | O quê | Modelo |
|---|---|---|
| 1 | Vigia e hub: janela do Windows, pastas lembradas, lista do ChatGPT e testes | mais capaz |
| 2 | Botões e avisos na tela, manual e versão nova | intermediário |

## Andamento

- 23/12/2026: escopo aprovado.
- **23/12/2026: Etapa 1 feita**, com testes em pastas fictícias e janela de mentira. O programa da janela compila no Windows,
  e o usuário confirmou que ela abre (`node src/janela-de-pasta.ts`, só teste, sem gravar nada). Para a Etapa 2:
  - ação assinada `escolher_pasta`: `{ modo: 'principal' | 'uma' | 'localizar', pasta }` (`pasta` só no `localizar`);
  - a consulta `GET /painel/api/pastas` ganhou `sem_principal`, `principal_sumida` e `escolha` (`andando`, `feita`, `cancelada`
    ou `falhou`, com `motivo`, `pasta` a confirmar e `parece_projeto`). Motivos a traduzir: `FALHAS_DA_ESCOLHA` e
    `vigia_desligado`. Cada pasta pode vir com `fora`, `sumida`, `homonima` (há outra com o mesmo nome, que ficou de fora:
    explicar) e `copia`;
  - os botões ficam sempre visíveis; "uma" feita abre a confirmação de `pasta`; situação `nao_encontrada` ganha "Localizar";
  - o manual ainda diz que a tela precisa de `pastaProjetos`.

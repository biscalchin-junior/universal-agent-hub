# Escopo: atualização automática do banco

Data: 22/12/2026 · **Status: aprovado** pelo usuário em 22/12/2026 ("Aprovo", escrito no chat depois do resumo) · Item **F-20** da fila · risco **R3**

> **Legenda dos códigos**
> - `F-20`: este item; `F-10` (Destino das cópias), `F-18` (Banco antigo só para leitura depois da restauração), `F-24`
>   (Cadastro de pasta pedido pelo agente), `F-34` (Gemini como terceiro participante da sala): itens de `docs/fila.md`.
> - `R3`: risco de login, dado sensível, dinheiro ou regra crítica (`AGENTS.md`, "Regras do framework e risco").

Nasceu do plano da sala de discussão aprovado pelo dono em 22/12/2026. Fatos e provas: `docs/auditoria-f08-f19-f20.md`,
seção 3.

- **Problema:** quando a estrutura do banco mudar, quem já usa o hub fica com a estrutura antiga e o hub falha, ou precisa
  apagar os dados. E o hub abre, sem avisar, um banco feito por uma versão mais nova que ele.
- **Decisão:** ao ligar, o hub compara a versão do banco com a dele:
  - **igual:** abre como hoje;
  - **mais antiga:** guarda um retrato do banco, atualiza numa transação só e registra no histórico;
  - **mais nova:** recusa abrir, sem mudar os dados, e diz para atualizar o hub.
- **Já existe (avaliado):** transação exclusiva e conferência da corrente do histórico no próprio hub; retrato e transação do
  SQLite. Não precisa de dependência nova. Falta a lista ordenada de mudanças e a comparação de versão.
- **Alternativas descartadas:**
  - *Só acrescentar tabelas novas, como hoje* (a mais barata): resolve parte dos casos, mas não muda uma tabela existente,
    como a F-34 exige.
  - *Exportar tudo e importar num banco novo:* reescreveria o histórico e perderia a corrente de conferência.
  - *Exigir a cópia cifrada antes de atualizar:* prenderia a correção à F-10, ainda sem decisão.
- **Fora de escopo:** voltar o banco para uma versão antiga; mudar de verdade alguma tabela agora (isso vem na F-24 ou na
  F-34); deixar a quarentena só para leitura (F-18); recriar tabela que outras referenciam, que não foi provado.

## Regras e bordas

1. **Quem atualiza:** só o hub ao ligar (depois da trava contra dois hubs) e a restauração. `verificar`, `codigo-acesso` e
   `copia-agora` recusam banco antigo e pedem para ligar o hub. Assim, a linha de comando não atualiza o banco debaixo de um
   hub antigo ligado.
2. **Ordem:** conferir modo e versão em conexão só de leitura → retrato → `BEGIN IMMEDIATE` → reler a versão → aplicar cada
   mudança → conferir chaves estrangeiras e corrente → registrar `esquema_migrado` → gravar a versão → `COMMIT`.
3. **Retrato:** por `VACUUM INTO`, que é síncrono como a abertura do banco (o `backup()` é assíncrono). Tem de ser feito
   **antes** da transação: dentro dela o SQLite recusa. É conferido (integridade e corrente) antes de seguir. Fica em
   `retratos/`, um por atualização, sem cifra, na mesma pasta protegida do banco; o próximo só o substitui depois de conferido.
4. **Falhou qualquer passo:** tudo volta, o hub não liga e a mensagem diz onde está o retrato. Nunca segue pela metade.
5. **Histórico intocado:** nenhuma mudança altera a tabela `eventos`: a impressão digital cobre todas as colunas dela.
6. **Corrente já quebrada antes de atualizar:** a atualização exige o **mesmo resultado** da conferência antes e depois. O hub
   abre em somente leitura, como hoje, e o dono ainda consegue reancorar.
7. **Bancos "versão 1" com tabelas faltando:** são completados pelo `CREATE TABLE IF NOT EXISTS` de hoje, sem perda, e só
   então seguem. Esse passo não roda em banco de versão maior que 1, para não recriar o que uma mudança futura tirar.
8. **Restauração:**
   - a ponta da cópia é conferida **antes** de atualizar: o evento `esquema_migrado` muda a ponta, e hoje o código a
     confere depois de abrir o banco para escrita. Sem isso, **toda cópia antiga passaria a ser recusada**;
   - cópia de versão mais nova é recusada antes de qualquer troca;
   - banco atual de versão mais nova **não** conta como corrompido: a restauração para, em vez de mandá-lo para a quarentena.
9. **Banco do modo errado** (produção ou desenvolvimento) é recusado antes do retrato e da atualização.

- **Dados/privacidade:** nasce um retrato sem cifra na pasta de dados do hub, igual ao que o ensaio semanal já guarda. Nada
  sai do notebook.
- **Riscos e plano B:**
  - mudança futura mal escrita: a transação volta, e há o retrato;
  - queda de energia no meio: o SQLite desfaz ao reabrir; não dá para testar de forma confiável, só simular a queda do processo;
  - hub 0.4.0 ou mais antigo **não** sabe recusar banco novo, e isso não tem conserto retroativo: avisar nas "Novidades".
- **Critério de pronto** (testes com mudanças de mentira, já que nenhuma real entra agora):
  1. banco antigo atualiza; eventos 1..N idênticos, um `esquema_migrado` encadeado e corrente íntegra;
  2. ligar de novo não atualiza nem registra nada;
  3. falha injetada em cada passo deixa versão, tabelas e eventos como estavam, com o retrato abrindo;
  4. banco de versão mais nova é recusado, com `uah.db` e `uah.db-wal` idênticos byte a byte (o Windows pode criar arquivos
     auxiliares `-shm` e `-wal` vazio, o que não muda dado);
  5. banco "versão 1" incompleto converge sem perda;
  6. dois processos tentando atualizar: só um atualiza;
  7. processo derrubado no meio: ao religar, atualiza por inteiro;
  8. cópia antiga restaura e atualiza; cópia ou banco atual de versão mais nova param sem trocar nada;
  9. comandos da linha de comando recusam banco antigo com a orientação certa;
  10. `npm run verificar` verde.
- **Etapas e modelo de IA recomendado:** 1. comparação de versão, retrato e atualização, com testes (mais capaz);
  2. restauração, linha de comando, manual e "Novidades" (mais capaz).
- **Decidido na aprovação:** o último retrato fica guardado até a próxima atualização; esta versão entra sem nenhuma mudança
  real de tabela.
- **Perguntas ainda abertas:** nenhuma.

## Andamento

- **22/12/2026, Etapas 1 e 2:** feitas (versão 0.5.0). Os 10 critérios de pronto têm teste, quase todos em
  `test/atualizacao-banco.test.ts`, com passos de mentira.

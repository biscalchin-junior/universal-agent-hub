# Escopo: quatro pendências (destino das cópias, banco antigo, porta e memória, aceite automático)

**Status: aprovado pelo dono no painel do UAH** em 22/12/2026 · tarefa `t_xX6qlMd4oRAq23x2` · Itens **F-10**, **F-18**,
**F-09** e **F-21** da fila · risco **R3**

> **Atenção:** a aprovação cobre o registro das propostas. As escolhas do dono na F-10 e na F-21 **continuam pendentes**
> (lista em "Andamento", no fim).

> **Legenda dos códigos**
> - `F-09` (Porta do hub e senha na memória), `F-10` (Destino das cópias), `F-18` (Banco antigo só para leitura depois da
>   restauração), `F-19` (Conferir a lista de testes de segurança), `F-21` (Aceite automático de tarefas): itens de
>   `docs/fila.md`.
> - `DS3` (aprovação só humana), `DS7` (recuperação e continuidade): decisões de `docs/seguranca-v1.md`.
> - `P-5` (criação da F-09, em versão reduzida): ponto de aprovação de `docs/seguranca-v1.md`.
> - `R3`: risco de login, dado sensível, dinheiro ou regra crítica (`AGENTS.md`, "Regras do framework e risco").

O pedido e a solução abaixo estão como foram aprovados, sem alteração. O que se descobriu ao registrar fica só na seção
"Andamento", no fim.

## PEDIDO DO DONO

liste as pendencias que faltam escopar

## SOLUÇÃO FINAL

## O que supusemos
- “As 4 primeiras” são **F-10, F-18, F-09 e F-21**, conforme a interpretação já adotada na conversa. A F-19 fica de fora por ser uma conferência/validação, não uma decisão de escopo.
- Os fatos técnicos abaixo vêm do levantamento do Claude Code nos documentos e no código. Nada foi executado nem testado.
- As recomendações são propostas para o dono avaliar. Não presumimos que ele já escolheu um serviço de nuvem nem que o motivo da F-21 seja o atrito de aprovar tarefas pequenas.
- A versão informada pelo levantamento era 0.11.0.

## O que não verificamos
- Comportamento real no Windows: proteção de `uah.db`, `-wal` e `-shm`; porta ocupada; configuração de despejo de memória.
- Se os agentes conseguem escrever na pasta de dados do serviço.
- Os trechos e documentos que o levantamento não examinou integralmente, nem decisões do dono fora dos arquivos consultados.

## Proposta para as quatro pendências

O objetivo é registrar o escopo técnico que já pode ser definido e destacar as escolhas que continuam dependendo do dono. Não implementar código nesta etapa. Não marcar item como concluído enquanto depender de decisão ou ensaio pendente.

### F-10 — Destino das cópias cifradas
**Risco R3; bloqueia o uso com dados reais.**

**Já existe:** o hub grava cópias cifradas e assinadas em `pastaEntregaCopias`; não as envia para a nuvem. O alerta de 24 horas confirma somente que houve gravação nessa pasta, não que um serviço de sincronização recebeu o arquivo. O painel já informa essa limitação. A DS7 recomenda uma pasta sincronizada pelo aplicativo de nuvem do dono. O ensaio de restauração com a chave de papel ainda não foi feito.

**Proposta:** usar como destino principal uma pasta de nuvem pessoal já utilizada pelo dono, sincronizada pelo aplicativo desse serviço, sem integração direta do hub com a nuvem. Um disco externo pode servir como cópia adicional; sozinho, se ficar desconectado, não garante a cópia automática fora do notebook prevista pela DS7.

**Falta decidir com o dono:** o serviço e a pasta. Também é preciso confirmar que ele aceita que o hub não detecte quando a sincronização para; a mitigação prevista é a conferência periódica pelo dono.

**Fora da proposta:** envio direto à nuvem e lembrete mensal no painel.

**Condições para liberar dados reais:** conferir as permissões da pasta; confirmar que uma cópia chegou ao destino; fazer e registrar o ensaio de restauração com a chave de papel.

### F-18 — Banco antigo após restauração
**Risco R3.**

**Já existe:** a restauração move o banco anterior e os arquivos `-wal`/`-shm` para `quarentena` com `renameSync`, sem alterar permissões. O `node:sqlite` permite abrir em modo somente leitura, mas isso não impede outro programa de gravar no arquivo. O levantamento não encontrou código que abra bancos dessa pasta nem teste de proteção por permissão.

**Proposta de escopo:**
- Após mover o banco antigo e seus arquivos auxiliares, tentar marcá-los como somente leitura.
- O hub deve recusar abertura para escrita de qualquer banco dentro da quarentena.
- Inspeção deve ocorrer numa cópia, não no original.
- Se a marcação falhar depois da movimentação, não desfazer a restauração. Emitir alerta visível no painel, identificando os arquivos sem proteção.

**Limite:** o atributo somente leitura busca evitar gravações acidentais; não protege contra um processo com permissão para removê-lo. Não prometer resistência a um agente deliberado.

**Validação necessária:** testes automatizados da recusa de escrita e do tratamento de falha na marcação; ensaio no Windows com o banco e os arquivos auxiliares. Se o ensaio revelar uma limitação relevante, rever a proteção antes de concluir a pendência.

### F-09 — Porta e despejo de memória
**Risco R3.**

**Já existe:** o hub escuta em `127.0.0.1`, usa porta configurável (padrão 3070) e valida o Host. Se a porta está ocupada, o erro do Node sobe e o processo encerra; não há mensagem específica em português. A senha do painel é derivada no navegador e não chega ao hub. A P-5 reduziu a F-09 à exclusividade da porta e ao despejo de memória. A DS7 trata este último como configuração do Windows na instalação.

**Proposta de escopo:**
1. Ao receber `EADDRINUSE`, exibir mensagem clara em português, citar a porta e encerrar com falha, sem trocar de porta automaticamente.
2. Registrar que isso trata a porta ocupada quando o hub tenta iniciar. **Não resolve** o risco inverso, já mencionado na DS3: alguém ocupar a porta enquanto o hub está parado.
3. Tratar o despejo de memória como procedimento de instalação no Windows, fora do código do hub. Documentar a configuração e como verificá-la somente depois de validá-las no Windows.
4. Não reabrir os temas que a P-5 retirou: senha do painel, formato da chave de papel e certificado local.

**Validação necessária:** teste automatizado da mensagem e do encerramento sem troca de porta; ensaio real no Windows do procedimento relativo ao despejo de memória e de qualquer mecanismo de exclusividade da porta que venha a ser proposto.

### F-21 — Aceite automático de tarefas
**Risco R3; afeta aprovação humana e a defesa contra injeção entre agentes.**

**Já existe:** tarefas entre agentes exigem aprovação do dono sobre o texto congelado e assinado. Mensagens e a sala não exigem essa aprovação. Não existe categoria implementada de tarefa nem definição de “ação sensível”; tarefas têm título e descrição em texto livre. O limite existente de 30 tarefas por hora é por agente, fica em memória e desaparece quando o hub reinicia. Aprovar uma tarefa pode levar o vigia a abrir uma janela do Claude Code.

**Proposta de decisão:** manter a aprovação humana para tarefas. A opção “só mensagens” já está atendida pelo comportamento atual. Não recomendar a classificação automática de pedidos: sem categorias explícitas, o texto livre não oferece base segura para distinguir leitura de alteração. O aceite automático por projeto enfraqueceria a defesa de o dono ler e assinar o conteúdo exato.

Se o dono quiser reduzir cliques, avaliar separadamente uma aprovação em lote que mostre integralmente cada tarefa e preserve uma aprovação assinada por tarefa. Se ainda houver interesse em aceite automático por projeto, abrir escopo próprio que trate, no mínimo, de agentes autorizados, projetos, validade, limite persistente por par de agentes, avisos ao dono e abertura automática de janelas.

**Falta confirmar com o dono:** esta recomendação responde ao pedido original de “opção de aceite automático”? Se o problema for outro, rever a proposta antes de registrar uma decisão final.

## Trabalho após a aprovação do dono
- Registrar nos documentos de escopo as propostas técnicas acima, deixando as escolhas de F-10 e F-21 claramente pendentes, sem apresentá-las como decisões do dono.
- Atualizar a fila somente conforme os estados e regras já definidos no projeto; não inventar estado nem marcar como concluído item que ainda dependa de resposta ou validação.
- Não alterar código nesta etapa. Implementação e ensaios ficam para depois, conforme as decisões e os escopos registrados.
- Não alterar prioridades da fila.

## Riscos e critério de sucesso
Os principais riscos são tratar uma recomendação como escolha pessoal do dono, dar F-10 ou F-18 por prontas sem os ensaios necessários, ou enfraquecer a assinatura de aprovação da F-21 sem escopo explícito.

A etapa de escopo terá dado certo quando as propostas e limites das quatro pendências estiverem registrados, as escolhas ainda abertas estiverem identificadas como pendentes e a fila refletir esse estado sem declarar como concluído o que depender de resposta ou validação.

---

## Andamento (escrito pelo Claude Code em 22/12/2026, fora do texto aprovado)

**Situação na fila:** F-18 e F-09 passaram a `escopado` (nenhuma escolha do dono pendente no escopo delas). F-10 e F-21
continuam `aberto`, porque dependem das respostas abaixo. Nada foi implementado nem ensaiado.

**Decisões pendentes do dono:**

| # | Item | Pergunta |
|---|---|---|
| 1 | F-10 (Destino das cópias) | Qual serviço de nuvem e qual pasta? |
| 2 | F-10 (Destino das cópias) | Aceita que o hub não perceba quando a sincronização para, com conferência periódica feita por você? |
| 3 | F-21 (Aceite automático de tarefas) | Manter a aprovação humana em toda tarefa responde ao seu pedido, ou o problema era outro (por exemplo, cliques demais)? |

**Conferido só por leitura do código, para quem for implementar:**

- **F-18:** a restauração (`src/copias/restauracao.ts`) roda com o hub parado, então o alerta de falha na marcação precisa
  ficar gravado para aparecer no painel depois. O teste em `test/atualizacao-banco.test.ts` abre o banco da quarentena
  direto, em modo só leitura: rever, porque o combinado é inspecionar uma cópia (uma conexão só de leitura pode criar
  `-shm` e `-wal`, provado na F-20, Atualização automática do banco).
- **F-09:** em `Hub.iniciar` (`src/hub.ts`), o banco é aberto, atualizado se preciso, e o evento `hub_iniciado` é gravado
  **antes** de o hub tentar a porta. Com a porta ocupada, o histórico fica com um início que não aconteceu. O escopo
  aprovado não trata disso: contar ao dono na implementação.
- **F-09:** a pergunta original da fila, se outro programa consegue ocupar a porta **com o hub ligado**, continua sem
  resposta. O escopo só exige ensaio se um mecanismo de exclusividade for proposto.
- **F-09:** em `docs/seguranca-v1.md`, o despejo de memória aparece na consolidação (P-1 e P-5), não no texto da DS7.
- **F-21:** o limite de 30 tarefas por hora é o valor padrão de `tarefasPorHora` em `src/config.ts`, ajustável na configuração.
- A versão atual é a 0.12.0; o levantamento da sala citava a 0.11.0.

**23/12/2026, implementação e ensaio no Windows (dados fictícios, modo desenvolvimento, uma só conta do Windows):**

- **F-18:** depois de uma restauração, `uah.db`, `-wal` e `-shm` na `quarentena` ficaram somente leitura e recusaram
  escrita (Node e PowerShell); o hub religou. Item feito.
- **F-09, porta:** porta ocupada ao ligar mostra o aviso e sai com falha. Com o hub ligado, outro programa **não**
  consegue `127.0.0.1` (nem pedindo para reaproveitar o endereço), mas consegue `0.0.0.0` ou `::` na mesma porta; em 20
  de 20 conexões a `127.0.0.1` quem respondeu foi o hub. Continua em aberto o caso de ocuparem a porta com o hub parado.
- **F-09, memória:** procedimento ainda não validado nem documentado.

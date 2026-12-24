# Auditoria: travas de senha, testes de segurança e atualização do banco (22/12/2026)

> **Legenda dos códigos**
> - `F-08` (Ampliar o gancho de senhas do Codex e do Antigravity), `F-18` (Banco antigo só para leitura depois da
>   restauração), `F-19` (Conferir a lista de testes de segurança), `F-20` (Atualização automática do banco), `F-24`
>   (Cadastro de pasta pedido pelo agente), `F-28` (Sala de discussão no painel), `F-34` (Gemini como terceiro participante da sala): itens de `docs/fila.md`.
> - `P-1` (cifra das cópias), `P-6` (senha e chave de sessão), `P-8` (limites), `P-9` (painel em HTTP local), `P-11`
>   (restauração), `P-12` (alertas), `P-13` (atualizações), `P-14` (testes obrigatórios) e `DS1` a `DS7`:
>   `docs/seguranca-v1.md`.

Pedida pelo plano da sala de discussão aprovado pelo dono em 22/12/2026. Só leitura: nenhum código foi mudado por causa
dela. **Resultado provisório** até as provas com o Codex e o Antigravity reais.

## 1. F-08: gancho de senhas

> **Resolvido em 22/12/2026**, com prova nos programas reais: `docs/licoes-aprendidas.md`, "Receitas provadas". O texto abaixo é
> o retrato de antes.

Método: os dois ganchos (`.agents/hooks/bloquear-segredos.ps1` e `.sh`) receberam pedidos fictícios nos formatos do Codex
e do Antigravity. Nenhum arquivo citado foi aberto. Os quatro resultados foram iguais em todas as linhas.

| Nome citado no pedido | Resultado |
|---|---|
| `.env`, `.env.local`, `.envrc`, `*.pem`, `*.key`, `*.dump`, `*.sqlite` | barra |
| `*.p12`, `*.pfx`, `id_rsa`, `id_ed25519` | **passa** |
| `*credentials*.json`, `service-account*.json`, `secrets.*` | **passa** |
| `README.md`, `.env.example` | passa (certo) |
| Escrita: comando de terminal, `apply_patch`, `write_to_file`, inclusive num `.env` | passa (por projeto) |
| `search_web` do Antigravity | passa |

- O `.envrc` **já é barrado**: a linha da F-08 na fila dizia o contrário.
- O gancho só cuida de **leitura**, por decisão escrita no cabeçalho dele. Quem impede escrita é o modo de permissão de cada
  ferramenta, que não foi provado aqui.
- **Não provado:** se o Codex e o Antigravity instalados chamam mesmo o gancho, e a recusa de escrita em cada um.

**Regra de ordem do plano** ("via de escrita sem trava: a segurança vem antes; só via de leitura: a F-20 vem primeiro"): o
gancho deixa a escrita passar, então, ao pé da letra, a F-08 vem antes. Como isso é uma escolha de projeto do gancho e não um
defeito, **a ordem final é do dono**.

## 2. F-19: lista da P-14 contra os testes que existem

Método: leitura dos testes de `test/` contra a lista consolidada, os testes novos da revisão e os das P-6 e P-9. Coberto e
omitido abaixo: isolamento, autenticação, credenciais, limites, assinatura no painel e corrente do histórico, salvo os
pontos citados.

**Sem teste:**

| Tema | O que falta | Observação |
|---|---|---|
| Cópias (DS7) | Cópia antiga posta no lugar da nova | O código confere (`conferirCopiaAnterior`) |
| Cópias (DS7) | Frequência de 1 hora e de 24 horas, com relógio simulado | `tique` em `src/hub.ts` |
| Cópias (DS7) | Ensaio semanal que **falha** gera alerta e evento | Só o sucesso é testado |
| Cópias (DS7) | O painel nunca dizer que a cópia está "na nuvem" | |
| Cópias (P-1) | Cabeçalho trocado entre cópias; bloco tirado, trocado de ordem ou cortado | Só um byte alterado é testado |
| Cópias (P-1) | Depois de trocar a chave de papel, a cópia antiga ainda abre com o papel antigo | |
| Cópias (P-1) | Busca pela chave privada no banco e nos registros | |
| Cópias (DS3, DS5) | Senha e tokens ausentes também **dentro** das cópias | Banco e registros já são testados |
| Restauração (P-11) | Falha em cada passo não troca nada | Só a divergência da corrente é testada |
| Restauração (P-11) | Confirmar sem assinatura não muda nada | |
| Restauração (P-11) | Tarefa aprovada depois da cópia não fica executável | |
| Restauração (P-11) | Sem banco atual, exigir a impressão digital do papel | |
| Restauração (P-11) | Evento de restauração leva a ponta da quarentena | O código grava |
| Histórico (DS6) | URL inteira nunca gravada no histórico | O registro técnico é testado |
| Painel (P-9) | Texto de agente com marcação HTML aparece como texto | O painel não usa `innerHTML` |
| Painel (P-8) | Atraso na resposta da senha errada | O teste só prova que não há bloqueio |
| Alertas (P-12) | Alertas aparecem ao entrar no painel | Só a gravação é testada |

**Parcial:**

- **Retenção 48/30/12:** o teste usa 100 cópias de hora em hora (cerca de 4 dias) e não chega aos limites de 30 dias nem de
  12 meses.
- **Fim do histórico apagado:** testado pela âncora da última cópia. Pela âncora da última **aprovação**, a tarefa deixa de
  valer (`src/dominio/tarefas.ts`), mas não achei o hub entrando em somente leitura por esse motivo.

**Regra sem código, não só sem teste:**

- **Quarentena só para leitura:** resolvida pela F-18 em 23/12/2026.
- **Redefinição da senha só com elevação:** `codigo-acesso` (`src/cli.ts`) confere a conta do serviço em produção; não achei
  conferência de elevação. Desde 24/12/2026 é o bloqueio para dados reais nº 5 (`docs/PENDENCIAS.md`).

**Manuais, do dono:** "acesso negado" da conta pessoal, ensaio com a chave de papel e conferência mensal do destino.
Versões exatas travadas (P-13): conferido no `package.json`.

## 3. F-20: o que o banco permite hoje

Fatos do código:

- `versao_esquema` é gravada como 1 e nunca comparada. **Hoje o hub abre um banco marcado com a versão 99 sem recusar**
  (provado com banco fictício).
- Tabelas novas entraram com `CREATE TABLE IF NOT EXISTS` sem mudar a versão. Há, portanto, bancos "versão 1" com conjuntos
  de tabelas diferentes.
- `new Banco(...)` é chamado pelo hub, pela linha de comando e pela restauração. Quem abrir primeiro faria a atualização.
- A cópia cifrada depende da chave de papel e da pasta de entrega. Sem elas, não existe cópia antes de atualizar.

| Mudança prevista | Basta `ALTER TABLE`? |
|---|---|
| Permissão "ver pastas" em `acessos` (F-24) | Sim, coluna nova com valor padrão |
| Autor novo em `sala_falas` (F-34) | Não: a lista de autores é um `CHECK`; a tabela precisa ser recriada |

Prova com banco fictício (2.000 eventos, SQLite 3.51.3, com o modo defensivo e as chaves estrangeiras ligados): coluna nova,
recriação de `sala_falas`, gatilhos, conferência da corrente e troca da versão couberam **numa transação só**. Com falha
injetada no fim, tudo voltou ao que era; sem falha, levou 21 ms e a corrente continuou íntegra. Vale para `sala_falas`, que
nenhuma outra tabela referencia; recriar tabela referenciada (como `agentes` ou `tarefas`) **não foi provado**.

## 4. Complemento: segunda tarefa da sala (22/12/2026)

Provas no Windows, Node 24.15.0, com bancos fictícios já apagados:

| Pergunta | Resultado |
|---|---|
| Ler a versão e recusar muda o banco? | Em conexão só de leitura, `uah.db` e um `-wal` pendente ficam idênticos. O SQLite cria `-shm` (e um `-wal` vazio, se não havia) e os deixa na pasta |
| E em conexão de escrita, como hoje? | Depois de uma queda, só abrir e fechar já junta o `-wal` ao `uah.db`: os arquivos mudam |
| Dá para tirar o retrato sem esperar (síncrono)? | Sim, `VACUUM INTO`, também em modo defensivo. Não roda dentro de transação e recusa destino que já existe |

Leitura do código:

- **Corrente:** a impressão digital cobre todas as colunas de `eventos` (`hashDoEvento`). Nenhuma atualização pode mudá-las.
- **Restauração (achado novo):** `restaurar` abre a cópia para escrita e só depois compara a ponta com o cabeçalho. Se abrir
  passar a registrar um evento de atualização, toda cópia antiga será recusada. E o banco atual que não abre, por qualquer
  motivo, é tratado como corrompido e pode ir para a quarentena.
- **F-24:** a permissão "ver pastas" também caberia numa tabela nova, como a F-28 fez, sem esperar a F-20. A escolha fica para
  o escopo da F-24. A F-34 precisa mesmo da F-20.
- **F-08:** o `.sh` lido por inteiro confirma a seção 1. As extensões estão em `RE_EXT` e os nomes de teste dos curingas em
  `CANDIDATOS`. Cuidado: `secrets.*` ao pé da letra barraria código comum, como `secrets.token_hex` do Python.
- **F-19:** `test/copias.test.ts` e `test/auditoria.test.ts` relidos por inteiro, e `test/operacao.test.ts` da linha 100 em
  diante: as lacunas de cópias e restauração da seção 2 se confirmam. Os outros testes não foram relidos.

A F-20 foi implementada no mesmo dia, com esses pontos resolvidos (`test/atualizacao-banco.test.ts`). As seções 3 e 4 descrevem o
código de antes dela.

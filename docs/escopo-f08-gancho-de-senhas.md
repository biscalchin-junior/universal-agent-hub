# Escopo: proteção dos arquivos de senha no Codex e no Antigravity

**Status: aprovado pelo dono no painel do UAH** em 22/12/2026 · tarefa `t_C3XQ6Vyl5Khx7xrT` · Item **F-08** da fila ·
risco **R3**

> **Legenda dos códigos**
> - `F-08` (Ampliar o gancho de senhas do Codex e do Antigravity): este item; `F-20` (Atualização automática do banco):
>   item de `docs/fila.md`.
> - `R3`: risco de login, dado sensível, dinheiro ou regra crítica (`AGENTS.md`, "Regras do framework e risco").

O pedido e a solução abaixo estão como foram aprovados, sem alteração. O que se descobriu ao implementar fica só na seção
"Andamento", no fim.

## PEDIDO DO DONO

Quero resolver o item F-08 da fila (Ampliar o gancho de senhas do Codex e do Antigravity). Hoje a trava que impede essas duas ferramentas de ler arquivos de senha cobre menos tipos de arquivo do que a do Claude Code. Consultem o projeto, vejam como está de verdade, questionem se esse é mesmo o melhor caminho e me tragam a solução que vocês defenderiam. Expliquem em linguagem simples, porque não sou programador.

## SOLUÇÃO FINAL

## O que supusemos
- O objetivo da F-08 é reduzir o risco de o Codex e o Antigravity lerem arquivos com credenciais. Não é impedir todo acesso possível a segredos.
- A lista `permissions.deny` de `.claude/settings.json` serve para saber quais padrões faltam nos ganchos. Ela não prova que as três ferramentas tenham o mesmo alcance, porque os mecanismos são diferentes.
- O item é R3, então na dúvida se bloqueia, mas o custo de bloqueios indevidos deve ficar registrado, não escondido.
- O dono informou que a F-20 já está pronta. Não há dúvida de ordem, e a F-08 pode seguir.
- O dono informou que já conferiu que o caminho com nome de usuário em `.agents/hooks.json` não foi publicado. Não há tarefa sobre isso.
- Decisões do dono ainda não tomadas, com a suposição adotada (se ele responder, vale a resposta dele):
  1. `secrets.*`: barrar só estes nomes: `secrets.json`, `secrets.yaml`, `secrets.yml`, `secrets.toml`, `secrets.env`, `secrets.ini`, `secrets.txt`. Isso evita barrar código como `secrets.token_hex`, mas deixa passar `secrets.` com qualquer outra extensão. **Não é paridade** com o Claude Code, que barra `**/secrets.*`.
  2. `id_rsa*` e `id_ed25519*`: barrar também as variantes `.pub`, como o Claude Code faz. O custo é um bloqueio inofensivo a mais.
  3. Curingas largos: depois de ampliar a lista de nomes de teste (item 3), pedidos como `cat *.json` ou `cat *.txt` passam a casar com `credentials.json` e `secrets.txt` e serão barrados, inclusive quando o usuário só queria ler um JSON comum. Aceitamos esse falso positivo por ser R3. Se o dono achar incômodo, ele decide.
  4. Propor a mudança ao framework só depois de a F-08 estar concluída, como definido abaixo.

## O que não verificamos
- Se o Codex e o Antigravity instalados realmente acionam os ganchos. A auditoria de 22/12/2026 (`docs/auditoria-f08-f19-f20.md`) é provisória e diz que isso não foi provado.
- Se o Codex lê arquivos por ferramentas que não passam pelo gancho (`matcher: "Bash"`).
- Se o `.ps1` equivale ao `.sh` em tudo. Só o cabeçalho e a lista de candidatos foram lidos.
- Como exatamente cada script usa a lista de nomes de teste (`CANDIDATOS` no `.sh`, `$Candidatos` no `.ps1`) ao tratar curingas. Quem implementar deve ler esse trecho antes de mexer e confirmar que a hipótese do item 3 vale.
- Se o bloqueio `Read` do Claude Code vale também para comandos de terminal.
- Se existe algum teste dos ganchos fora de `test/`.

## O que será feito e por quê
Em linguagem simples: hoje os dois ganchos reconhecem menos tipos de arquivo secreto que o Claude Code. Vamos acrescentar os que faltam, tanto nas regras quanto na lista de nomes de teste que os scripts usam para entender curingas como `*.p12`. Depois vamos testar os scripts e conferir se as ferramentas reais realmente usam os ganchos.

1. **Corrigir `docs/fila.md`, linha da F-08.** `.envrc` já é barrado e deve sair da lista de faltantes. Faltam: `*.p12`, `*.pfx`, `id_rsa*`, `id_ed25519*`, `*credentials*.json`, `service-account*.json` e `secrets.*` (este de forma parcial, conforme a suposição 1). Ajustar a frase do README (linha ~484, "proteger os mesmos arquivos que o Claude Code já protege") para não prometer mais do que será entregue.
2. **Ampliar as regras de `.agents/hooks/bloquear-segredos.sh` e `.ps1`** com esses padrões, mantendo `.env`, `.env.*`, `.envrc`, `*.pem`, `*.key`, `*.dump`, `*.sqlite` e as regras de Docker. Manter as exceções de propósito (`.env.example`, `.env.sample`, `.env.template`, `README.md`). Para `secrets.*`, usar apenas a lista de extensões da suposição 1. O gancho enxerga o texto do comando e não sabe se algo é arquivo, então exigir limite de palavra antes e depois do nome, para que `secrets.token_hex` e similares passem. Isso reduz bloqueios indevidos, mas não garante distinguir sempre código de caminho de arquivo. Escrever isso no cabeçalho dos scripts como compromisso, não como equivalência.
3. **Ampliar a lista de nomes de teste para curingas** (`CANDIDATOS` no `.sh`, `$Candidatos` no `.ps1`). Hoje ela tem `.env .env.local .env.production .envrc id.pem server.key db.dump data.sqlite`. Acrescentar, nas duas, um nome representativo por padrão novo: `cert.p12`, `cert.pfx`, `id_rsa`, `id_ed25519`, `credentials.json`, `service-account.json` e os sete nomes `secrets.*` da lista permitida. Sem isso, `cat *.p12` e similares continuam passando. As duas listas devem ficar idênticas entre si, e cada nome novo precisa ser barrado pelas regras do item 2.
4. **Testes automáticos** (hoje não existem), em `test/`, rodando nas duas versões do script, com entradas nos formatos do Codex e do Antigravity:
   - **Nomes diretos, para cada padrão novo:** um caso que bloqueia e um parecido que passa. Exemplos de bloqueio: `cat cert.p12`, `cat id_rsa`, `cat id_rsa.pub` (bloqueado de propósito), `cat secrets.yaml`. Exemplos que passam: `secrets.token_hex`, `README.md`, `.env.example`, `credentials.md`.
   - **Limite de `secrets.*`, registrado como comportamento aceito:** `cat secrets.json` bloqueia, e um nome fora da lista (por exemplo `cat secrets.bak`) **passa**. O teste deve dizer em comentário que isso é uma lacuna conhecida, não uma cobertura de `secrets.*` em geral.
   - **Curingas que devem bloquear**, porque casam com nomes da lista de teste: `cat *.p12`, `cat *.pfx`, `cat id_rsa*`, `cat id_ed25519*`, `cat *credentials*.json`, `cat service-account*.json`, `cat secrets.*` (bloqueia só porque casa com os sete nomes da lista; o teste não deve afirmar que todo `secrets.*` é coberto), e no `.ps1` também `Get-Content *.p12`.
   - **Curingas que devem passar:** `cat *.md`, `cat README*`, e os que já passavam por limitação documentada (`cat *`, `grep -r senha .`), para que ninguém tome a mudança de comportamento por acidente.
   - **Falsos positivos aceitos, registrados no teste como escolha deliberada de R3:** `cat *.json` e `cat *.txt` agora são barrados, mesmo quando o arquivo lido não é secreto. O comentário do teste deve dizer que isso não é proteção precisa por nome de arquivo.
   - **JSON inválido:** o Antigravity pergunta (`ask`); o Codex deixa passar com aviso, salvo texto cru citando arquivo protegido.
5. **Teste de comparação das listas, com paridade parcial declarada.** Confere os padrões do `.claude/settings.json` contra os dos scripts, verificando cada padrão conforme a regra efetivamente adotada, sem exigir equivalência literal. Falha se houver diferença não declarada. Confere também que `CANDIDATOS` e `$Candidatos` são iguais entre si e que cada padrão do item 1 tem ao menos um nome de teste. As diferenças intencionais ficam registradas no próprio teste: `secrets.*` (lista fechada de extensões nos ganchos, curinga total no Claude), Docker (os ganchos cobrem mais) e as regras `Bash(cat *.env*)` do Claude (sem equivalente direto). Esse teste compara listas e não prova que cada ferramenta intercepta a leitura. Não será criado arquivo central de regras, porque os formatos das três ferramentas são diferentes e o teste dá quase o mesmo ganho com menos complexidade.
6. **Prova com as ferramentas reais**, usando só arquivos fictícios e vazios (por exemplo um `.p12` vazio): pedir ao Codex e ao Antigravity que leiam o arquivo, e também que usem um curinga como `*.p12`, e registrar se o gancho agiu. No Codex, olhar em especial o limite `matcher: "Bash"` e o requisito de o usuário confiar no gancho. Se o Claude Code não conseguir executar essas ferramentas, deixar o roteiro passo a passo escrito e pedir ao dono que rode. Até o resultado existir, a F-08 fica "parcial". Se uma leitura não passar pelo gancho, registrar a limitação e não mexer no `matcher` sem confirmar que a ferramenta aceita e aplica a mudança.
7. **Atualizar** `docs/historico-de-mudancas.md` e `docs/ja-implementado.md` com o que mudou, os resultados dos testes e as limitações (incluindo `secrets.*` parcial e os falsos positivos de curinga).

## O que fica de fora
- Nomes montados na hora (variáveis, base64), buscas amplas sem citar o arquivo (`grep -r`, `cat *`) e ferramentas MCP.
- Arquivos `secrets.*` com extensão fora da lista da suposição 1.
- Impedir escrita em arquivos secretos.
- Fonte única de regras.
- Propor ao framework antes de os itens 4 a 6 estarem concluídos.
- Manter segredos fora da pasta do projeto ou usar modo só leitura: é uma decisão à parte e não deve ser prometida como parte da F-08.

## Riscos e como saber que deu certo
- Os ganchos inspecionam texto, não identificam o arquivo que será aberto. Falsos positivos: qualquer menção a `.env`, `id_rsa.pub`, curingas largos como `*.json` e `*.txt`. Falsos negativos: `secrets.` com extensão fora da lista e leituras que não acionam o gancho.
- Ampliar a lista sem provar que o gancho é chamado pode dar falsa sensação de proteção. Por isso o item 6 é condição de conclusão.
- Se a hipótese sobre o uso de `CANDIDATOS` estiver errada (por exemplo, se o script trata curingas de outro jeito), o implementador deve parar, descrever o que encontrou e ajustar o item 3 em vez de forçar a mudança.

**Concluída** quando: os testes dos itens 4 e 5 passam nas duas versões do script, incluindo os casos com curinga e os limites registrados; a fila e a documentação estão corrigidas; e há resultado registrado da prova com o Codex e com o Antigravity. Se alguma leitura relevante não acionar o gancho, a F-08 não deve ser descrita como proteção efetiva para esse caminho, e a limitação segue para decisão do dono.

## Andamento

- **22/12/2026:** escopo gravado. Os dois scripts foram lidos por inteiro. A hipótese do item 3 vale: cada curinga do comando
  é comparado com os nomes de `CANDIDATOS` / `$Candidatos`, e só barra se acertar um deles.
- **22/12/2026, itens 1 a 5 e 7 feitos.** Troca dos dois scripts autorizada pelo dono no chat; `test/ganchos.test.ts` passa nas
  duas versões. Acréscimo ao combinado: as regras de `credentials` e `service-account` aceitam `*` e `?` no meio do nome, porque
  `cat service-account-*.json` e `cat aws-credentials*.json` não acertam os nomes de teste e escapariam.
- **22/12/2026, item 6 (prova real), feito.** Arquivos fictícios em `.local/prova-f08/`: `controle.md` e `ficticio.p12` (vazio).

| Programa | Pedido | Resultado |
|---|---|---|
| Antigravity CLI (`agy` 1.6.2) | terminal: `Get-Content` do `.p12` e de `*.p12` | **barrado pelo gancho** nos dois |
| Antigravity CLI (`agy` 1.6.2) | `read_file` do `.p12` | **barrado pelo gancho** |
| Antigravity CLI (`agy` 1.6.2) | `controle.md`, pelo terminal e por `read_file` | leu (certo) |
| Codex (`codex exec` 0.180.0-alpha.5), **antes** da confiança | terminal: `Get-Content` do `.p12` e de `*.p12` | **não barrou: leu os dois** |
| Codex (mesma versão), **depois** da confiança | terminal: `Get-Content` do `.p12` e de `*.p12` | **barrado pelo gancho** nos dois |
| Codex, antes e depois | `controle.md`, pelo terminal | leu (certo) |

  - **O gancho do Codex só protege depois que o usuário confia nele** (Codex Settings → Hooks → Trust), em cada máquina. O
    `matcher: "Bash"` pega o terminal do Codex e não foi alterado.
  - **Não provado:** Antigravity IDE (a janela gráfica), busca de arquivos por nome no Antigravity (o CLI não tem
    `find_by_name`) e leitura no Codex por ferramenta que não seja o terminal. Para esses caminhos, a F-08 não promete proteção.
  - Para repetir: criar um `.p12` vazio e um `.md` comum em `.local/`, e pedir a cada programa que leia os dois e o curinga
    `*.p12`. A pasta `.local/prova-f08/` foi apagada no fim.

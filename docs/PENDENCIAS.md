# Pendências: Universal Agent Hub (UAH)

Nota de pausa, bloqueios, ideias ainda vagas e o que foi feito recentemente. **O que será feito, e em que ordem,
fica em `docs/fila.md`**, nunca aqui. Item fechado ganha uma linha em "Feitas recentemente" e é fechado em
**todos** os lugares onde aparecia. Datas: a mais próxima de hoje primeiro.

## Em andamento / próximo passo

_(Nota de andamento do último bloco que não terminou; item concluído leva a nota no commit. Formato fixo:)_

- **Onde parou (17/12/2026):** **F-03 feita**: arquitetura da v1 **aprovada** pelo usuário (`docs/arquitetura-v1.md`
  seções 0 e 9.1, D1 a D6), documentos atualizados, **commit aguardando autorização do usuário**. Nenhum bloco em
  andamento.
- **O que falta:** 1) usuário autoriza o commit da F-03; 2) usuário apaga o cadastro `uah-s1-teste` no ChatGPT
  Desktop (pendente desde o encerramento do S1); 3) **F-04 (segurança), só quando o usuário pedir**, começando por
  `/escopo` e pelas obrigações da seção 0 de `docs/arquitetura-v1.md`. Cadastro do hub de verdade no ChatGPT (nome
  curto sugerido: `uah`) só quando o hub existir.
- **Não mexer:** **nenhuma implementação autorizada** (condição 5 da aprovação da F-03); F-04 não começa sozinha;
  versões e dependências só na F-07.
- **Como verificar:** `git log --grep "F-03"` mostra o commit; `docs/fila.md` com F-03 `feito`.
- **Modelo recomendado:** mais capaz para a F-04 (segurança, risco R3).

## Bloqueios e dúvidas

| # | O que trava | Item da fila | Quem destrava | Origem (data) |
|---|---|---|---|---|
| 2 | ~~E5 (OAuth no S1): exige HTTPS, e HTTPS local exige certificado no Windows~~ **Resolvido em 17/12/2026:** E5 não executado; o OAuth vira decisão da F-04 (`docs/plano-s1.md` 12.9) | F-03 / F-04 | Usuário | 2026-12-17 |
| 1 | ~~Teste real do ChatGPT Go com servidor MCP personalizado (T1 a T5)~~ **Resolvido em 16/12/2026** (`docs/arquitetura-v1.md` 1.4) | F-03 | Usuário | 2026-12-16 |

## Ideias guardadas

Ideia ainda vaga, sem decisão de fazer. Nada aqui é implantado sem o usuário pedir; quando ele decidir, vira
linha no fim de `docs/fila.md`. Anote a data e a frase dele.

- ~~**2026-12-17: conversa de teste ChatGPT ↔ Claude Code pelo S1 (possível E10).**~~ **Decidida e feita em
  17/12/2026** como E10 do S1 ("Quero priorizar agora a ideia de comunicação direta entre ChatGPT e Claude Code"):
  ver `docs/plano-s1.md` 12.8. Texto original: Frase do usuário: "podemos colocar
  vc para conversar com o chatgpt deste projeto [...] dai vcs trocam ideias" e "de testes". Ideia: cada lado grava e
  lê recados no S1 com o próprio token, como prova prática da troca entre agentes antes do hub. Fora do E4; exige
  escopo e autorização próprios, com limites contra recado com cara de ordem (mensagem de agente é dado, nunca
  instrução).

## Feitas recentemente

| Data | Item | Commit |
|---|---|---|
| 2026-12-17 | F-03 (Arquitetura e escolha de tecnologia): arquitetura da v1 aprovada (D1 a D6), em `docs/arquitetura-v1.md`; testes do S1 em `docs/plano-s1.md` | `git log --grep "F-03"` (aguardando autorização) |
| 2026-12-16 | F-02 (Escopo da primeira versão do UAH): escopo aprovado por escrito, em `docs/escopo-v1.md` | `git log --grep "F-02"` |
| 2026-12-16 | F-01 (Triagem do perfil do framework): perfil Completo adotado | `git log --grep "F-01"` |

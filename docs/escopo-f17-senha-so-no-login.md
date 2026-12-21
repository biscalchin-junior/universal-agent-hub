# Escopo — Senha só no login e limites novos (F-17)

Data: 21/12/2026 · Status: **aprovado** em 21/12/2026 ("aprovo o escopo da F-17 e aprovo a F-04") · Risco: R3

> **Legenda dos códigos**
> - F-04 (Modelo de segurança do hub), F-16 (Atualização previsível para quem testa), F-17 (Senha só no login e limites
>   novos): itens de `docs/fila.md`.
> - P-6 (assinatura das ações do painel), P-8 (limites e tempos): pontos da F-04, em `docs/seguranca-v1.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): resumo no `AGENTS.md`.

- **Problema:** o painel pede a senha em toda ação. O dono quer digitá-la só ao entrar, sem perder a proteção contra
  cookie copiado, e aprovou limites maiores.

## Decisão

1. **Chave de sessão.** No login, a aba cria um par Ed25519 não exportável, só na memória. O texto do desafio de login
   leva a chave pública, e a senha assina esse texto. Depois, cada ação é assinada pela chave da sessão, com desafio de
   uso único preso ao conteúdo.
2. **Nenhuma ação pede senha nem janela de confirmação.** Vale no primeiro clique. Continuam os campos que já existem:
   motivo ao recusar tarefa, revogar e arquivar agente; senha nova ao trocar a senha.
3. **Uma aba por vez.** Login novo encerra as outras sessões. A aba antiga avisa que o painel foi aberto em outra aba.
   Recarregar a página (F5) pede a senha.
4. **Limites:** sessão parada 30 min; máxima 8 h; 120 chamadas por minuto; 30 tarefas por hora; mensagem 64 KB; corpo
   do pedido 128 KB.
5. **Limites no arquivo de configuração, com registro.** Ao ligar, o hub compara com os últimos valores e grava no
   histórico o antes e o depois.

## Fora de escopo

Tela para mudar limites; alertas novos; várias abas ao mesmo tempo; guardar a chave no disco; desarquivar projeto;
número de versão e migração geral do banco (F-16).

## Regras e bordas

- Chave de sessão encerrada, vencida ou de outra sessão: recusada. Assinar ação direto com a chave da senha: recusado.
- Aprovação antiga (assinada pela senha) continua válida. Aprovação nova é reconferida em cadeia: a senha assinou a
  chave da sessão, e a chave da sessão assinou a decisão, emitida dentro do prazo da sessão.
- Assinatura de ação inválida gera evento, mas não conta como "senha errada".
- Voltar para a versão antiga do hub deixa as aprovações novas sem validade (ela não conhece a chave de sessão).

## Dados

Tabela nova `chaves_sessao`, imutável: chave pública, texto e assinatura do login. Nenhum segredo. É criada com
`CREATE TABLE IF NOT EXISTS`, então o banco atual continua servindo sem migração.

## Riscos e plano B

1. **Clique errado vale na hora** (aceito). Não há como desfazer pelo painel: arquivar projeto ou agente e revogar
   token. Trocar a chave de papel no clique errado mostra a chave nova uma única vez. Plano B: ligar a confirmação só
   nessas ações.
2. **Aba aberta faz tudo** (aceito na P-6 revista). Atenuação: 30 min parada, perfil do navegador só para o painel.
3. **Erro no login tranca o dono para fora.** Plano B: códigos de recuperação e volta ao commit anterior.

## Alternativas descartadas

Só aumentar os tempos (não tira a senha); guardar na aba a chave da senha; cookie liberar mudanças; aprovar em lote.

## Critério de pronto

- `npm run verificar` verde, com testes novos: sessão encerrada, vencida e de outra aba; chave não assinada pela senha;
  cookie sem a chave não altera nada; desafio reaproveitado; trocar a senha invalida as chaves; origem no evento;
  aprovação antiga ainda válida; banco da versão atual abre sem perda; chave privada nunca chega ao hub.
- Limites: 64 KB passa e 64 KB + 1 byte não; 30 min e 8 h com relógio simulado; mudança no arquivo aparece no histórico.
- Conferência do dono no navegador: entrar uma vez, criar projeto, aprovar tarefa sem senha, F5 e segunda aba.

## Etapas e modelo

Uma sessão, um commit. Mais capaz (login e assinatura). Revisão independente antes do commit.

## Perguntas ainda abertas

Nenhuma neste escopo.

## Andamento

- **21/12/2026:** implementado, com os testes automáticos passando. Faltam a conferência do dono no navegador e a
  revisão independente. A revisão feita pelo próprio agente achou um ponto e corrigiu: a aba só assina com a senha o
  texto de login no formato exato, para um programa que se passe pelo hub não embutir uma aprovação nele.
- **21/12/2026, conferência do dono no navegador:** concluída. Entrar uma vez, criar projeto e aprovar tarefa sem
  senha, F5 pede a senha e a segunda aba encerra a primeira, com o aviso. Achado, corrigido e conferido: o menu
  continuava visível na tela de entrar (`src/painel/estilo.css`). Falta a revisão independente.
- **21/12/2026, revisão do código (`/code-review`):** quatro pontos confirmados e corrigidos, com testes (ver
  `docs/historico-de-mudancas.md`): conferência do texto antes de assinar, aviso de ação não executada, configuração
  antiga que deixava de ligar e limite escrito como texto.
- **21/12/2026, conferência das correções no navegador:** concluída pelo dono. Criar projeto com clique duplo (uma
  vez só), aprovar uma tarefa e recusar outra (com o aviso quando o motivo está vazio), conferir em "Mensagens e
  tarefas" (aprovada sem "APROVAÇÃO INVÁLIDA", recusada com o motivo) e trocar a senha (aviso, novo login e "Senha
  trocada em" no Início). **Item pronto.**

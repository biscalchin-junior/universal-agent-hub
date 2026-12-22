# Escopo — Do ChatGPT ao Claude Code na pasta certa (F-23)

Data: 21/12/2026 · Status: **aprovado** em 21/12/2026 ("aprovo", escrito no chat depois do resumo) · Risco: R3

> **Legenda dos códigos**
> - F-05 (Manifesto do projeto), F-20 (Atualização automática do banco), F-23 (Do ChatGPT ao Claude Code na pasta
>   certa), F-24 (Cadastro de pasta pedido pelo agente): itens de `docs/fila.md`.
> - DS1 (isolamento dos processos locais: o hub roda na conta Windows `uah-servico`): decisão de `docs/seguranca-v1.md`.
> - risco R3 (Auth, Dados Sensíveis, Pagamentos e Regras Críticas): resumo no `AGENTS.md`.

- **Problema:** as tarefas que o ChatGPT cria ficam paradas até o usuário lembrar de abrir o Claude Code na pasta
  certa, e ligar uma pasta ao hub exige criar dois arquivos à mão. O usuário quer ligar o começo ao fim.

## Decisão (Etapa A)

1. **Configuração do dono**, no arquivo de configuração do hub (não no painel): `pastaProjetos` (pasta-mãe dos
   projetos) e `agentesQueVeemPastas` (agentes que podem ver a lista). Desligado por padrão.
2. **Ferramenta MCP `uah_listar_pastas`**, só para os agentes da lista: devolve só os **nomes** das subpastas diretas
   (sem arquivos, sem pastas ocultas ou com ponto, sem atalhos e junções, até 200). Marca o `projeto` só quando a pasta
   tem `uah-projeto.json` válido **e** o agente tem acesso a esse projeto; senão não diz nada, para não revelar projeto
   alheio. Não abre nenhum outro arquivo. Fica no histórico de segurança, sem os nomes.
3. **Comando `npm run uah -- ligar-pasta --pasta <nome> --projeto <id>`**, rodado pelo usuário: cria
   `uah-projeto.json` e `.mcp.json` na subpasta, só se não existirem (nunca sobrescreve). O projeto precisa existir.
4. **Vigia** (`npm run vigia` e atalho `vigiar-uah.cmd`), na conta Windows do usuário: a cada 60 s varre a pasta-mãe,
   lê o `uah-projeto.json` de cada subpasta e pergunta ao hub, com o token do Claude Code e só leitura
   (`uah_listar_tarefas`), se há tarefa **aprovada e executável** ainda não aceita. Havendo, abre uma janela nova do
   Claude Code naquela pasta com pedido fixo, sem nenhum texto vindo de agente.

## Já existe (avaliado)

`uah_listar_projetos` (só os cadastrados), `uah_listar_tarefas` com `executavel`, `iniciar-uah.cmd`, e o `/loop` do
Claude Code (conferir a caixa com uma sessão aberta; gasta token a cada conferência).

## Alternativas descartadas

O ChatGPT disparar a janela (agente rodando programa; injeção de instrução). O hub abrir a janela (pela DS1 ele roda na
conta `uah-servico`, e a janela não apareceria na tela do usuário). Varrer o disco inteiro. Configurar pelo painel
agora (exige migração do banco, e a F-20 ainda está aberta).

## Fora de escopo (vai para a F-24)

Pedido de cadastro feito pelo agente e aprovado no painel; permissão "ver pastas" no painel; ler conteúdo de arquivos;
Claude Code sem janela; vigia para Codex e Antigravity.

## Regras e bordas

- Uma janela por projeto enquanto ela estiver aberta; a mesma tarefa não abre janela duas vezes; no máximo 3 janelas
  por hora.
- Hub desligado: o vigia espera e tenta de novo, sem abrir nada.
- Pasta sem `uah-projeto.json` é ignorada. O hub não guarda caminho de pasta.
- A janela é interativa: o usuário vê as perguntas do Claude Code.

## Dados e privacidade

Nasce só a lista de nomes de pastas, vista pelos agentes que o dono escolher; nada é gravado. Muda parcialmente a regra
"acesso do hub ao repositório" da v1 (só nomes; nota em `docs/escopo-v1.md`). A regra "execução de código pelo hub"
continua: o hub não executa nada; o vigia é um programa à parte.

## Riscos e plano B

- Janelas demais: limites acima e Ctrl+C no vigia.
- Nomes de pasta sensíveis: desligado por padrão e só nomes.
- O Claude Code para numa pergunta em inglês: a janela fica aberta para o usuário responder.

## Critério de pronto

`npm run verificar` verde com testes novos (lista de pastas: sem permissão recusa, só nomes, ignora arquivos e ocultas,
marca projeto só com acesso; vigia: abre só com tarefa aprovada, não repete, respeita o limite; `ligar-pasta` não
sobrescreve) **e** teste real do usuário: o ChatGPT lista as pastas → cria a tarefa → o dono aprova no painel → em até
cerca de 1 minuto a janela do Claude Code abre na pasta certa.

## Etapas e modelo de IA recomendado

A1 ferramenta e configuração (mais capaz, R3); A2 `ligar-pasta` (intermediário); A3 vigia (mais capaz). Uma sessão,
um commit (F-23).

## Perguntas ainda abertas

Nenhuma. O formato definitivo do manifesto continua sendo a F-05 (manifesto do projeto).

# Histórico de mudanças: Universal Agent Hub (UAH)

Cada alteração pedida, **antes → depois**. Entrada nova vai **no topo**, nunca no fim.

> **Legenda dos códigos**
> - `F-01` a `F-08`: itens de `docs/fila.md` (título na coluna "Item" de lá).

Modelo:

```markdown
## AAAA-MM-DD: título curto
- **Pedido:** o que o usuário pediu, com as palavras dele.
- **Antes:** como era.
- **Depois:** como ficou.
- **Onde:** arquivos, rotas e telas.
- **Atenção:** o que pode surpreender quem mexer depois.
```

---

## 2026-12-16: Projeto iniciado com o padrão de orientações

- **Pedido:** `/iniciar-projeto` para as ferramentas Claude Code, OpenAI Codex e Google Antigravity, com
  "instruções específicas para cada agente", regras que impeçam a leitura de `.env`, credenciais, tokens e
  segredos, arquitetura multiagente, independência do UAH em relação aos projetos conectados e nenhuma
  implementação do hub antes da aprovação do escopo e da arquitetura.
- **Antes:** pasta vazia, sem git.
- **Depois:** repositório git local (branch `master`, sem remoto, sem commit); `AGENTS.md` com a descrição do
  UAH e uma tabela de instruções por ferramenta; `CLAUDE.md`; `docs/` (fila com F-01 a F-08 abertos, pendências,
  histórico, já implementado, lições); bloqueio de arquivos de senha nas três ferramentas; skills
  `retomar-sessao` e `fechar-sessao` para o Claude Code e para o Codex/Antigravity.
- **Onde:** `AGENTS.md`, `CLAUDE.md`, `docs/`, `.claude/settings.json`, `.claude/skills/`, `.agents/skills/`,
  `.agents/hooks/`, `.agents/hooks.json`, `.codex/hooks.json`, `.gitignore`, `.local/sessoes-ativas.md`.
- **Atenção:** a lista de bloqueio do Claude Code (`.claude/settings.json`) foi ampliada além do modelo do
  framework (certificados `*.p12`/`*.pfx`, chaves SSH, arquivos de credencial, `secrets.*`, `.envrc`); os ganchos
  do Codex e do Antigravity ainda cobrem só a lista do framework, e igualar é o item F-08. O gancho do
  Antigravity guarda o caminho completo da pasta: se ela mudar de lugar, ajuste `.agents/hooks.json`.

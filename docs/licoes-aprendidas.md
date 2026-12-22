# Lições aprendidas: Universal Agent Hub (UAH)

Erros já cometidos (pelo código ou por um agente) e o que foi removido de propósito. Leia antes de mexer em
área sensível. Entrada nova no topo.

## Erros e lições

```markdown
### AAAA-MM-DD: título
- **O que aconteceu:**
- **Causa:**
- **Como evitar:**
```

### 2026-12-22: Claude Code sem ferramentas ainda lê arquivo citado com `@`
- **O que aconteceu:** `claude -p --tools ""` mostrou lista de ferramentas vazia, mas devolveu o conteúdo de um arquivo-isca só
  porque o texto enviado citava `@arquivo`.
- **Causa:** quem anexa o arquivo é o próprio programa, antes de chamar o modelo. `--disallowedTools Read` não impede.
- **Como evitar:** negar `Read` em `permissions.deny` (por `--settings`) **e** trocar `@` por `＠` em texto que não é seu. Provar
  bloqueio com arquivo-isca, nunca só pela lista de ferramentas. Receita em `docs/escopo-sala-assinaturas.md`.

### 2026-12-20: ChatGPT Desktop no modo Chat não recebe as ferramentas MCP
- **O que aconteceu:** na conferência do ChatGPT no hub da v1, o aplicativo conectou com o token certo, listava
  "uah · 11 ferramentas" e o log do hub mostrava `initialize` e `tools/list` com `chatgpt-desktop`, mas a conversa
  respondia que o servidor "não está disponível nesta sessão". Reiniciar o ChatGPT não resolveu.
- **Causa:** a conversa estava no modo **Chat**. Os conectores MCP rodam pelo Codex embutido e só chegam à conversa no
  modo **Work**. No S1 (17/12/2026) não se anotou o modo usado.
- **Como evitar:** sempre conversar em **Work** ao usar o hub (`docs/operacao.md` seção 6). Para diagnosticar, o log
  `logs/hub.log` da pasta de dados separa "conectou e listou" (sem `tools/call`) de "chamou a ferramenta".

## Removidos de propósito (não recriar)

| Data | O que saiu | Por quê |
|---|---|---|
| 2026-12-22 | API paga da sala: `src/provedores/`, `test/provedores.test.ts`, `modelosSala`, comando `guardar-chave` (F-28) | A sala usa só as assinaturas, pelo vigia (`docs/escopo-sala-assinaturas.md`). `test/vigia-sala.test.ts` falha se um endereço ou chave de API de provedor voltar a `src/` |

## Preservados de propósito (parecem mortos, mas não são)

| Arquivo | Quem usa |
|---|---|

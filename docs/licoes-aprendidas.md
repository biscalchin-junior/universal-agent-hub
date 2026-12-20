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

## Preservados de propósito (parecem mortos, mas não são)

| Arquivo | Quem usa |
|---|---|

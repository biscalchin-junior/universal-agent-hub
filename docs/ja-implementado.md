# Já implementado: Universal Agent Hub (UAH)

O que **já existe e funciona hoje**, por área. Leia a seção do assunto antes de começar e atualize a linha no
fim de toda sessão que mude comportamento.

**Situação:** ✅ testado · 🟡 funciona, sem teste automatizado · 🔌 nunca validado com o serviço real · ⛔ esqueleto/incompleto

## Hub MCP

Nada implementado ainda: depende do escopo da primeira versão e da arquitetura (ver `docs/fila.md`).

| Funcionalidade | Situação | Onde (arquivo/rota/tela) | Observação |
|---|---|---|---|

## Orientações e proteção do repositório

| Funcionalidade | Situação | Onde (arquivo/rota/tela) | Observação |
|---|---|---|---|
| Bloqueio de leitura de arquivos de senha no Claude Code | 🟡 | `.claude/settings.json` | Vale na hora; não testado nesta pasta. |
| Bloqueio de arquivos de senha no Codex | 🔌 | `.codex/hooks.json`, `.agents/hooks/bloquear-segredos.*` | Só vale depois que o usuário confia no gancho no Codex. |
| Bloqueio de arquivos de senha no Antigravity | 🔌 | `.agents/hooks.json`, `.agents/hooks/bloquear-segredos.ps1` | Usa o caminho completo da pasta; conferir uma vez pedindo para mostrar o `.env`. |

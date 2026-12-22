#!/usr/bin/env bash
# =============================================================================
# Gancho de senhas (bloquear-segredos.sh) - Mac, Linux e Git Bash
# =============================================================================
# Para que serve: antes de cada ação do agente de IA, o Google Antigravity
# (.agents/hooks.json) e o OpenAI Codex (.codex/hooks.json) chamam este script.
# Ele segue a lista que o Claude Code barra em .claude/settings.json, com
# diferenças declaradas (test/ganchos.test.ts compara as duas):
#   - ler .env e .env.* (são permitidos .env.example, .env.sample e
#     .env.template), .envrc, *.pem, *.key, *.p12, *.pfx, *.dump, *.sqlite,
#     id_rsa*, id_ed25519*, *credentials*.json e service-account*.json;
#   - ler secrets.json, .yaml, .yml, .toml, .env, .ini e .txt. É um
#     compromisso, NÃO a mesma regra do Claude Code, que barra todo secrets.*:
#     aqui "secrets.bak" passa, para não barrar código como secrets.token_hex;
#   - apagar volumes do Docker: "docker compose down -v" ou "--volumes"
#     (também docker-compose), "docker volume rm", "docker volume prune" e
#     "docker system prune".
# A versão Windows é bloquear-segredos.ps1, com as mesmas regras.
#
# Como decide (só olha o pedido da ferramenta, nunca o texto do usuário):
#   - Antigravity: entrada com "toolCall". Em run_command olha
#     toolCall.args.CommandLine; nas outras ferramentas (view_file,
#     grep_search, find_by_name, list_dir...) olha todos os textos de
#     toolCall.args. Ferramentas de escrita (write_to_file,
#     replace_file_content, multi_replace_file_content) passam, como no Claude,
#     que só barra leitura. O campo lastUserInput é ignorado de propósito
#     (senão "não leia o .env" travaria tudo).
#   - Codex: entrada com "tool_name". Olha tool_input.command (Bash).
#     apply_patch, Edit e Write passam (escrita, como no Claude).
#   - Barra qualquer comando que CITE um arquivo protegido, seja qual for o
#     comando (cat, type, Get-Content, grep, python -c, cp, base64, git add...).
#     Também barra padrões que acertam esses arquivos (.en*, .e?v, *.env*,
#     .env*, .*, *.pem...).
#
# Decisões de nome:
#   - .envrc (direnv) é barrado: costuma guardar senhas exportadas.
#   - .env usado como PASTA (ambiente Python: .env/bin/activate,
#     .env\Scripts\activate) passa.
#   - environment.ts, process.env, import.meta.env, .environments passam.
#   - Chaves exigem um nome antes da extensão (id.pem, server.key); "jq .key"
#     e "json.dump(...)" passam.
#   - id_rsa.pub e id_ed25519.pub (chaves públicas) são barrados de propósito,
#     como no Claude Code.
#   - O gancho lê o texto do pedido e não sabe se algo é arquivo. O limite de
#     palavra em volta do nome reduz bloqueios indevidos, mas não garante
#     distinguir sempre código de caminho de arquivo.
#
# Limites conhecidos (é uma barreira útil, não completa, como a do Claude):
#   - Busca que varre o projeto sem citar o arquivo ("grep -r senha .",
#     "cat *", "Get-Content *.*") pode ler o .env.
#   - Nome montado em tempo de execução escapa: variáveis (f=.e; cat ${f}nv),
#     base64, $'\x2eenv', curingas que não acertam os nomes de teste.
#   - Ferramentas MCP e ferramentas que o gancho não recebe ficam de fora.
#   - Falsos positivos de propósito: qualquer menção a ".env" barra, inclusive
#     buscar o texto ".env" no código, "echo .env >> .gitignore",
#     "node --env-file=.env ..." e "docker compose --env-file .env up".
#     Código como "console.log(obj.key)" também é barrado. Curinga largo que
#     acerta um nome de teste barra mesmo sem haver segredo: "cat *.json"
#     (credentials.json) e "cat *.txt" (secrets.txt). Nesses casos o
#     usuário roda o comando ele mesmo ou o agente usa a ferramenta de edição.
#   - "docker rm -v", "docker container prune" e opções globais antes do
#     subcomando ("docker -H x volume rm") não estão na lista.
#
# Leitura do JSON: tenta jq, python3, python e node, nessa ordem (pula os que
# não existem ou não rodam). Se NENHUM existir, entra no "modo cru": procura
# os padrões no texto inteiro da entrada (menos lastUserInput). O modo cru
# barra igual ou mais que o normal; quando não acha nada, deixa passar e avisa
# no stderr. Sem leitor, a entrada que não parece um JSON completo (não começa
# com "{" e termina com "}") ou com toolCall que não é objeto conta como falha.
#
# Falha do gancho (JSON inválido ou formato desconhecido):
#   - Antigravity: responde "ask" (o usuário confere antes de aprovar), a não
#     ser que o texto cru já cite um arquivo protegido; aí barra.
#   - Codex: não aceita "ask" antes da ferramenta. Escolha: deixa passar com
#     aviso (systemMessage e stderr), a não ser que o texto cru cite um arquivo
#     protegido; aí barra. Motivo: o escopo aprovado manda avisar em vez de
#     travar o agente inteiro quando o gancho quebra.
#
# Saída: Antigravity {"decision":"allow"|"deny"|"ask","reason":"..."};
# Codex: sem saída para deixar passar, ou
# {"hookSpecificOutput":{"hookEventName":"PreToolUse",
#  "permissionDecision":"deny","permissionDecisionReason":"..."}}.
# Sempre sai com código 0.
#
# Só para testes: BLOQUEAR_SEGREDOS_LEITORES troca a lista de leitores
# (ex.: "node" ou "nenhum" para testar o modo cru).
# =============================================================================

set -u
export LC_ALL=C
shopt -s nocasematch
shopt -s extglob

LEITORES="${BLOQUEAR_SEGREDOS_LEITORES:-jq python3 python node}"

# ----------------------------------------------------------------------------
# Regras (iguais às do .ps1)
# ----------------------------------------------------------------------------
RE_ENV='(^|[^a-z0-9_])(\.env(rc)?([.-][a-z0-9_.-]*)?)([^a-z0-9_.-]|$)'
RE_EXT="(^|[^a-z0-9_.-])([a-z0-9_-][a-z0-9_.-]*\\.(pem|key|p12|pfx|dump|sqlite))([]\"'\`;|&<>),}[:space:]]|\$)"
# Nomes de chave e credencial. Aceita * e ? no meio (service-account-*.json).
RE_NOME='(^|[^a-z0-9_.-])(id_(rsa|ed25519)[a-z0-9_.-]*|[a-z0-9_.*?-]*credentials[a-z0-9_.*?-]*\.json|service-account[a-z0-9_.*?-]*\.json|secrets\.(json|yaml|yml|toml|env|ini|txt))\.*([^a-z0-9_.-]|$)'
RE_DC='(^|[^a-z0-9_-])docker([[:space:]]+|-)compose[[:space:]]([^;&|]*[[:space:]])?down(([[:space:]][^;&|]*)?[[:space:]])(-v|--volumes|-[a-z]*v[a-z]*)([[:space:]=;|&)"'"'"']|$)'
RE_VOL='(^|[^a-z0-9_-])docker[[:space:]]([^;&|]*[[:space:]])?volume[[:space:]]+(rm|remove|prune)([[:space:]=;|&)"'"'"']|$)'
RE_SYS='(^|[^a-z0-9_-])docker[[:space:]]([^;&|]*[[:space:]])?system[[:space:]]+prune([[:space:]=;|&)"'"'"']|$)'
CANDIDATOS='.env .env.local .env.production .envrc id.pem server.key db.dump data.sqlite cert.p12 cert.pfx id_rsa id_ed25519 credentials.json service-account.json secrets.json secrets.yaml secrets.yml secrets.toml secrets.env secrets.ini secrets.txt'
# Caracteres tirados para pegar nomes partidos (.e""nv, '.e' + 'nv', .e`nv, .e\nv)
CLS_COMPACTO=$'["\'`+\\\\]'
CLS_GLOB_FORA=$'["\'`+]'
CLS_SEPARA=$'[\n\r\t;|&<>(),={}]'

MOTIVO=""

verificar_env() {
    local s=$1 nome fim post base
    while [[ $s =~ $RE_ENV ]]; do
        nome=${BASH_REMATCH[2]}
        fim=${BASH_REMATCH[5]}
        post=${s#*"${BASH_REMATCH[0]}"}
        s=$post
        # .env como pasta (ambiente Python): .env/bin/activate
        if [[ $fim == "/" || $fim == "\\" ]] && [[ $post =~ ^[a-z0-9_] ]]; then
            continue
        fi
        base=$nome
        while [[ $base == *. ]]; do base=${base%.}; done
        if [[ $base == ".env.example" || $base == ".env.sample" || $base == ".env.template" ]]; then
            continue
        fi
        MOTIVO="o pedido cita o arquivo de senhas '$nome'"
        return 0
    done
    return 1
}

verificar_ext() {
    if [[ $1 =~ $RE_EXT ]]; then
        MOTIVO="o pedido cita o arquivo protegido '${BASH_REMATCH[2]}' (chave, dump ou banco)"
        return 0
    fi
    return 1
}

verificar_nome() {
    if [[ $1 =~ $RE_NOME ]]; then
        MOTIVO="o pedido cita o arquivo protegido '${BASH_REMATCH[2]}' (chave ou credencial)"
        return 0
    fi
    return 1
}

verificar_glob() {
    local t=$1 tok comp c
    t=${t//$CLS_GLOB_FORA/}
    t=${t//$CLS_SEPARA/ }
    set -f
    for tok in $t; do
        [[ $tok == *[\*\?\[]* ]] || continue
        comp=${tok##*/}
        comp=${comp##*\\}
        [ -n "$comp" ] || continue
        if [[ $comp =~ [a-z0-9] ]] || [[ $comp == .* ]]; then
            for c in $CANDIDATOS; do
                if [[ $c == $comp ]]; then
                    set +f
                    MOTIVO="o pedido usa o padrão '$comp', que acerta arquivos de senha ou chaves"
                    return 0
                fi
            done
        fi
    done
    set +f
    return 1
}

verificar_docker() {
    local t=${1//$'\n'/;}
    t=${t//$'\r'/;}
    if [[ $t =~ $RE_DC || $t =~ $RE_VOL || $t =~ $RE_SYS ]]; then
        MOTIVO="o pedido apaga volumes do Docker (os dados dos bancos somem)"
        return 0
    fi
    return 1
}

# Devolve 0 (e preenche MOTIVO) se o texto pede algo proibido.
verificar() {
    local texto=$1 compacto
    compacto=${texto//*([[:space:]])+*([[:space:]])/+}
    compacto=${compacto//$CLS_COMPACTO/}
    verificar_env "$texto" && return 0
    verificar_env "$compacto" && return 0
    verificar_ext "$texto" && return 0
    verificar_ext "$compacto" && return 0
    verificar_nome "$texto" && return 0
    verificar_nome "$compacto" && return 0
    verificar_glob "$texto" && return 0
    verificar_docker "$texto" && return 0
    return 1
}

# ----------------------------------------------------------------------------
# Saída
# ----------------------------------------------------------------------------
json_texto() {
    local s=$1
    s=${s//\\/\\\\}
    s=${s//\"/\\\"}
    s=${s//$'\n'/\\n}
    s=${s//$'\r'/\\r}
    s=${s//$'\t'/\\t}
    printf '%s' "$s"
}

MSG_FIM="Arquivos de senha, chaves e dumps não podem ser lidos pelo agente, e volumes do Docker não podem ser apagados por ele. Se precisar, peça ao usuário para fazer isso fora do agente. Modelos como .env.example são permitidos."

negar() { # $1 formato, $2 motivo
    local razao="Bloqueado pelo gancho de senhas do projeto: $2. $MSG_FIM"
    if [ "$1" = "codex" ]; then
        printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"%s"}}\n' "$(json_texto "$razao")"
    else
        printf '{"decision":"deny","reason":"%s"}\n' "$(json_texto "$razao")"
    fi
    exit 0
}

permitir() { # $1 formato
    if [ "$1" != "codex" ]; then
        printf '{"decision":"allow"}\n'
    fi
    exit 0
}

# Texto cru da entrada, sem lastUserInput e com os escapes do JSON desfeitos.
texto_cru() {
    local t=$1
    while [[ $t =~ \"lastUserInput\"[[:space:]]*:[[:space:]]*\"([^\"\\]|\\.)*\" ]]; do
        t=${t/"${BASH_REMATCH[0]}"/}
    done
    t=${t//\\\\/$'\x01'}
    t=${t//\\\"/\"}
    t=${t//\\\//\/}
    t=${t//\\n/$'\n'}
    t=${t//\\t/ }
    t=${t//$'\x01'/\\}
    printf '%s' "$t"
}

adivinhar_formato() {
    if [[ $1 == *'"toolCall"'* ]]; then echo antigravity
    elif [[ $1 == *'"tool_name"'* || $1 == *'"hook_event_name"'* ]]; then echo codex
    else echo desconhecido
    fi
}

falha() { # $1 explicação
    local fmt cru aviso
    fmt=$(adivinhar_formato "$ENTRADA")
    cru=$(texto_cru "$ENTRADA")
    if verificar "$cru"; then
        negar "$fmt" "$MOTIVO"
    fi
    aviso="Gancho de senhas falhou: $1 — confira antes de aprovar"
    printf '%s\n' "$aviso" >&2
    if [ "$fmt" = "codex" ]; then
        printf '{"systemMessage":"%s"}\n' "$(json_texto "$aviso")"
    else
        printf '{"decision":"ask","reason":"%s"}\n' "$(json_texto "$aviso")"
    fi
    exit 0
}

# ----------------------------------------------------------------------------
# Leitores de JSON (saída: formato, nome da ferramenta e texto a examinar,
# um por linha; código 3 = JSON inválido)
# ----------------------------------------------------------------------------
JQ_PROG='
if type != "object" then error("nao e objeto")
elif has("toolCall") then
  if (.toolCall | type) != "object" then error("toolCall invalido") else
  "antigravity",
  ((.toolCall.name // "") | tostring | gsub("[\r\n]"; " ")),
  (.toolCall as $t | ($t.args) as $a |
    if ($t.name == "run_command") and ($a | type) == "object" and ($a.CommandLine | type) == "string"
    then $a.CommandLine
    else ([$a | .. | strings] | join("\n")) end)
  end
elif has("tool_name") then
  "codex",
  ((.tool_name // "") | tostring | gsub("[\r\n]"; " ")),
  (.tool_input as $i |
    if ($i | type) == "object" and ($i.command | type) == "string" then $i.command
    elif ($i | type) == "object" and ($i.command | type) == "array" then ($i.command | map(tostring) | join(" "))
    else ([$i | .. | strings] | join("\n")) end)
else "desconhecido", "", "" end'

PY_PROG='
import sys, json
def junta(o, out):
    if isinstance(o, dict):
        for v in o.values():
            junta(v, out)
    elif isinstance(o, list):
        for v in o:
            junta(v, out)
    elif isinstance(o, str):
        out.append(o)
try:
    d = json.loads(sys.stdin.buffer.read().decode("utf-8-sig", "replace"))
except Exception:
    sys.exit(3)
if not isinstance(d, dict):
    sys.exit(3)
fmt, nome, texto = "desconhecido", "", ""
if "toolCall" in d:
    tc = d.get("toolCall")
    if not isinstance(tc, dict):
        sys.exit(3)
    fmt = "antigravity"
    nome = str(tc.get("name") or "")
    a = tc.get("args")
    if nome == "run_command" and isinstance(a, dict) and isinstance(a.get("CommandLine"), str):
        texto = a["CommandLine"]
    else:
        l = []
        junta(a, l)
        texto = "\n".join(l)
elif "tool_name" in d:
    fmt = "codex"
    nome = str(d.get("tool_name") or "")
    i = d.get("tool_input")
    c = i.get("command") if isinstance(i, dict) else None
    if isinstance(c, str):
        texto = c
    elif isinstance(c, list):
        texto = " ".join(str(x) for x in c)
    else:
        l = []
        junta(i, l)
        texto = "\n".join(l)
nome = nome.replace("\n", " ").replace("\r", " ")
sys.stdout.buffer.write(("\n".join([fmt, nome, texto]) + "\n").encode("utf-8"))
'

JS_PROG='
const junta = (o, out) => {
  if (Array.isArray(o)) { o.forEach(v => junta(v, out)); }
  else if (o && typeof o === "object") { Object.values(o).forEach(v => junta(v, out)); }
  else if (typeof o === "string") { out.push(o); }
};
const ch = [];
process.stdin.on("data", c => ch.push(c));
process.stdin.on("end", () => {
  let d;
  try { d = JSON.parse(Buffer.concat(ch).toString("utf8").replace(/^﻿/, "")); }
  catch (e) { process.exit(3); }
  if (!d || typeof d !== "object" || Array.isArray(d)) process.exit(3);
  let fmt = "desconhecido", nome = "", texto = "";
  if ("toolCall" in d) {
    const tc = d.toolCall;
    if (!tc || typeof tc !== "object" || Array.isArray(tc)) process.exit(3);
    fmt = "antigravity";
    nome = String(tc.name || "");
    const a = tc.args;
    if (nome === "run_command" && a && typeof a === "object" && typeof a.CommandLine === "string") texto = a.CommandLine;
    else { const l = []; junta(a, l); texto = l.join("\n"); }
  } else if ("tool_name" in d) {
    fmt = "codex";
    nome = String(d.tool_name || "");
    const i = d.tool_input;
    const c = (i && typeof i === "object" && !Array.isArray(i)) ? i.command : undefined;
    if (typeof c === "string") texto = c;
    else if (Array.isArray(c)) texto = c.map(String).join(" ");
    else { const l = []; junta(i, l); texto = l.join("\n"); }
  }
  nome = nome.replace(/[\r\n]/g, " ");
  process.stdout.write([fmt, nome, texto].join("\n") + "\n");
});
'

# ----------------------------------------------------------------------------
# Principal
# ----------------------------------------------------------------------------
ENTRADA=$(cat) || ENTRADA=""
SAIDA=""
LIDO=0
JSON_RUIM=0

for leitor in $LEITORES; do
    command -v "$leitor" >/dev/null 2>&1 || continue
    case $leitor in
        jq) SAIDA=$(printf '%s' "$ENTRADA" | jq -r "$JQ_PROG" 2>/dev/null) ;;
        python3|python) SAIDA=$(printf '%s' "$ENTRADA" | "$leitor" -I -c "$PY_PROG" 2>/dev/null) ;;
        node) SAIDA=$(printf '%s' "$ENTRADA" | node -e "$JS_PROG" 2>/dev/null) ;;
        *) continue ;;
    esac
    rc=$?
    if [ "$rc" -eq 0 ]; then LIDO=1; break; fi
    if [ "$rc" -eq 3 ]; then JSON_RUIM=1; break; fi
done

if [ "$LIDO" -eq 1 ]; then
    if [[ $SAIDA == *$'\n'* ]]; then
        FMT=${SAIDA%%$'\n'*}
        RESTO=${SAIDA#*$'\n'}
        NOME=${RESTO%%$'\n'*}
        if [[ $RESTO == *$'\n'* ]]; then TEXTO=${RESTO#*$'\n'}; else TEXTO=""; fi
    else
        FMT=$SAIDA; NOME=""; TEXTO=""
    fi
    case $FMT in
        antigravity)
            case $NOME in
                write_to_file|replace_file_content|multi_replace_file_content) permitir antigravity ;;
            esac
            ;;
        codex)
            case $NOME in
                apply_patch|Edit|Write) permitir codex ;;
            esac
            ;;
        *) falha "formato de entrada desconhecido (sem toolCall nem tool_name)" ;;
    esac
    if verificar "$TEXTO"; then negar "$FMT" "$MOTIVO"; fi
    permitir "$FMT"
fi

if [ "$JSON_RUIM" -eq 1 ]; then
    falha "a entrada não é um JSON válido"
fi

# Modo cru: nenhum leitor de JSON disponível.
FMT=$(adivinhar_formato "$ENTRADA")
if [ "$FMT" = "desconhecido" ]; then
    falha "nenhum leitor de JSON (jq, python3, python, node) e formato desconhecido"
fi
# Sem leitor não dá para validar o JSON; duas conferências baratas de formato.
if [[ ! $ENTRADA =~ ^[[:space:]]*\{.*\}[[:space:]]*$ ]]; then
    falha "a entrada não parece um JSON completo"
fi
if [ "$FMT" = "antigravity" ] && [[ ! $ENTRADA =~ \"toolCall\"[[:space:]]*:[[:space:]]*\{ ]]; then
    falha "toolCall não é um objeto"
fi
if [[ $ENTRADA =~ \"(name|tool_name)\"[[:space:]]*:[[:space:]]*\"(write_to_file|replace_file_content|multi_replace_file_content|apply_patch|Edit|Write)\" ]]; then
    permitir "$FMT"
fi
if verificar "$(texto_cru "$ENTRADA")"; then negar "$FMT" "$MOTIVO"; fi
printf '%s\n' "Aviso do gancho de senhas: sem jq, python3, python ou node; conferência feita no texto cru da entrada." >&2
permitir "$FMT"

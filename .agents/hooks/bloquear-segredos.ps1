# =============================================================================
# Gancho de senhas (bloquear-segredos.ps1) - Windows PowerShell 5.1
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
# A versão Mac/Linux é bloquear-segredos.sh, com as mesmas regras.
# Não usa módulos externos. Lê a entrada em UTF-8 (caminhos com acento) e
# escreve a resposta em UTF-8 sem BOM.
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
#     comando (cat, type, Get-Content, gc, Select-String,
#     [IO.File]::ReadAllText, python -c, cp, base64, git add...). Também barra
#     padrões que acertam esses arquivos (.en*, .e?v, *.env*, .env*, .*,
#     *.pem...).
#
# Decisões de nome:
#   - .envrc (direnv) é barrado: costuma guardar senhas exportadas.
#   - .env usado como PASTA (ambiente Python: .env\Scripts\activate) passa.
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
#     "Get-Content *", "Get-Content *.*") pode ler o .env.
#   - Nome montado em tempo de execução escapa: variáveis ($f='.e'; gc "${f}nv"),
#     base64, [char]46, curingas que não acertam os nomes de teste.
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
# Falha do gancho (JSON inválido, formato desconhecido ou erro interno):
#   - Antigravity: responde "ask" (o usuário confere antes de aprovar), a não
#     ser que o texto cru da entrada (menos lastUserInput) já cite um arquivo
#     protegido; aí barra.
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
# =============================================================================

$ErrorActionPreference = 'Stop'
$script:Utf8 = New-Object System.Text.UTF8Encoding($false)
$script:Entrada = ''

# ----------------------------------------------------------------------------
# Regras (iguais às do .sh)
# ----------------------------------------------------------------------------
$Opc = [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
$ReEnv = New-Object regex('(?<![a-z0-9_])\.env(?:rc)?(?:[.-][a-z0-9_.-]*)?(?![a-z0-9_.-])', $Opc)
$ReExt = New-Object regex('(?<![a-z0-9_.-])([a-z0-9_-][a-z0-9_.-]*\.(?:pem|key|p12|pfx|dump|sqlite))(?=$|[\s"''`;|&<>),\]}])', $Opc)
# Nomes de chave e credencial. Aceita * e ? no meio (service-account-*.json).
$ReNome = New-Object regex('(?<![a-z0-9_.-])(id_(?:rsa|ed25519)[a-z0-9_.-]*|[a-z0-9_.*?-]*credentials[a-z0-9_.*?-]*\.json|service-account[a-z0-9_.*?-]*\.json|secrets\.(?:json|yaml|yml|toml|env|ini|txt))\.*(?![a-z0-9_.-])', $Opc)
$ReDc = New-Object regex('(?<![a-z0-9_-])docker(?:\s+|-)compose\s(?:[^;&|]*\s)?down(?:\s[^;&|]*)?\s(?:-v|--volumes|-[a-z]*v[a-z]*)(?=[\s=;|&)"'']|$)', $Opc)
$ReVol = New-Object regex('(?<![a-z0-9_-])docker\s(?:[^;&|]*\s)?volume\s+(?:rm|remove|prune)(?=[\s=;|&)"'']|$)', $Opc)
$ReSys = New-Object regex('(?<![a-z0-9_-])docker\s(?:[^;&|]*\s)?system\s+prune(?=[\s=;|&)"'']|$)', $Opc)
$Candidatos = @('.env', '.env.local', '.env.production', '.envrc', 'id.pem', 'server.key', 'db.dump', 'data.sqlite',
    'cert.p12', 'cert.pfx', 'id_rsa', 'id_ed25519', 'credentials.json', 'service-account.json',
    'secrets.json', 'secrets.yaml', 'secrets.yml', 'secrets.toml', 'secrets.env', 'secrets.ini', 'secrets.txt')
$Permitidos = @('.env.example', '.env.sample', '.env.template')

function Test-Env([string]$texto) {
    foreach ($m in $ReEnv.Matches($texto)) {
        $fim = $m.Index + $m.Length
        # .env como pasta (ambiente Python): .env\Scripts\activate
        if ($fim + 1 -lt $texto.Length -and ($texto[$fim] -eq '/' -or $texto[$fim] -eq '\') -and
            ($texto.Substring($fim + 1, 1) -match '^[a-z0-9_]$')) {
            continue
        }
        $base = $m.Value.TrimEnd('.').ToLowerInvariant()
        if ($Permitidos -contains $base) { continue }
        return "o pedido cita o arquivo de senhas '$($m.Value)'"
    }
    return $null
}

function Test-Ext([string]$texto) {
    $m = $ReExt.Match($texto)
    if ($m.Success) { return "o pedido cita o arquivo protegido '$($m.Groups[1].Value)' (chave, dump ou banco)" }
    return $null
}

function Test-Nome([string]$texto) {
    $m = $ReNome.Match($texto)
    if ($m.Success) { return "o pedido cita o arquivo protegido '$($m.Groups[1].Value)' (chave ou credencial)" }
    return $null
}

function Test-Glob([string]$texto) {
    $t = $texto -replace '["''`+]', ''
    foreach ($tok in ($t -split '[\s;|&<>(),={}]+')) {
        if ($tok -notmatch '[*?\[]') { continue }
        $comp = ($tok -split '[/\\]')[-1]
        if ([string]::IsNullOrEmpty($comp)) { continue }
        if (-not ($comp -match '[a-z0-9]' -or $comp.StartsWith('.'))) { continue }
        foreach ($c in $Candidatos) {
            $acerta = $false
            try { $acerta = $c -like $comp } catch { $acerta = $false }
            if ($acerta) { return "o pedido usa o padrão '$comp', que acerta arquivos de senha ou chaves" }
        }
    }
    return $null
}

function Test-Docker([string]$texto) {
    $t = $texto -replace '[\r\n]', ';'
    if ($ReDc.IsMatch($t) -or $ReVol.IsMatch($t) -or $ReSys.IsMatch($t)) {
        return 'o pedido apaga volumes do Docker (os dados dos bancos somem)'
    }
    return $null
}

# Devolve o motivo do bloqueio, ou $null se o texto pode passar.
function Test-Proibido([string]$texto) {
    if ($null -eq $texto) { return $null }
    # Versão compacta para pegar nomes partidos: .e""nv, '.e' + 'nv', .e`nv, .e\nv
    $compacto = ($texto -replace '\s*\+\s*', '+') -replace '["''`+\\]', ''
    $r = Test-Env $texto;      if ($r) { return $r }
    $r = Test-Env $compacto;   if ($r) { return $r }
    $r = Test-Ext $texto;      if ($r) { return $r }
    $r = Test-Ext $compacto;   if ($r) { return $r }
    $r = Test-Nome $texto;     if ($r) { return $r }
    $r = Test-Nome $compacto;  if ($r) { return $r }
    $r = Test-Glob $texto;                                  if ($r) { return $r }
    $r = Test-Docker $texto;                                if ($r) { return $r }
    return $null
}

# ----------------------------------------------------------------------------
# Saída
# ----------------------------------------------------------------------------
function Write-Saida([string]$s) {
    $b = $script:Utf8.GetBytes($s + "`n")
    $o = [Console]::OpenStandardOutput()
    $o.Write($b, 0, $b.Length)
    $o.Flush()
}

function Write-Aviso([string]$s) {
    $b = $script:Utf8.GetBytes($s + "`n")
    $o = [Console]::OpenStandardError()
    $o.Write($b, 0, $b.Length)
    $o.Flush()
}

function ConvertTo-JsonTexto([string]$s) {
    $sb = New-Object System.Text.StringBuilder
    foreach ($ch in $s.ToCharArray()) {
        $n = [int]$ch
        if ($ch -eq '"') { [void]$sb.Append('\"') }
        elseif ($ch -eq '\') { [void]$sb.Append('\\') }
        elseif ($n -eq 10) { [void]$sb.Append('\n') }
        elseif ($n -eq 13) { [void]$sb.Append('\r') }
        elseif ($n -eq 9) { [void]$sb.Append('\t') }
        elseif ($n -lt 32) { [void]$sb.Append(('\u{0:x4}' -f $n)) }
        else { [void]$sb.Append($ch) }
    }
    return $sb.ToString()
}

$MsgFim = 'Arquivos de senha, chaves e dumps não podem ser lidos pelo agente, e volumes do Docker não podem ser apagados por ele. Se precisar, peça ao usuário para fazer isso fora do agente. Modelos como .env.example são permitidos.'

function Send-Negar([string]$formato, [string]$motivo) {
    $razao = ConvertTo-JsonTexto "Bloqueado pelo gancho de senhas do projeto: $motivo. $MsgFim"
    if ($formato -eq 'codex') {
        Write-Saida ('{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"' + $razao + '"}}')
    } else {
        Write-Saida ('{"decision":"deny","reason":"' + $razao + '"}')
    }
    exit 0
}

function Send-Permitir([string]$formato) {
    if ($formato -ne 'codex') { Write-Saida '{"decision":"allow"}' }
    exit 0
}

# Texto cru da entrada, sem lastUserInput e com os escapes do JSON desfeitos.
function Get-TextoCru([string]$t) {
    $t = [regex]::Replace($t, '"lastUserInput"\s*:\s*"(?:[^"\\]|\\.)*"', '')
    $t = [regex]::Replace($t, '\\(["\\/nrt])', {
            param($m)
            switch -CaseSensitive ($m.Groups[1].Value) {
                'n' { "`n" }
                'r' { "`n" }
                't' { ' ' }
                default { $m.Groups[1].Value }
            }
        })
    return $t
}

function Get-FormatoAdivinhado([string]$t) {
    if ($t -match '"toolCall"') { return 'antigravity' }
    if ($t -match '"tool_name"|"hook_event_name"') { return 'codex' }
    return 'desconhecido'
}

function Send-Falha([string]$explicacao) {
    $fmt = 'desconhecido'
    try {
        $fmt = Get-FormatoAdivinhado $script:Entrada
        $motivo = Test-Proibido (Get-TextoCru $script:Entrada)
        if ($motivo) { Send-Negar $fmt $motivo }
    } catch { }
    $aviso = "Gancho de senhas falhou: $explicacao — confira antes de aprovar"
    try { Write-Aviso $aviso } catch { }
    if ($fmt -eq 'codex') {
        Write-Saida ('{"systemMessage":"' + (ConvertTo-JsonTexto $aviso) + '"}')
    } else {
        Write-Saida ('{"decision":"ask","reason":"' + (ConvertTo-JsonTexto $aviso) + '"}')
    }
    exit 0
}

function Get-Textos($o, [System.Collections.Generic.List[string]]$saida) {
    if ($null -eq $o) { return }
    if ($o -is [string]) { $saida.Add($o); return }
    if ($o -is [System.Management.Automation.PSCustomObject]) {
        foreach ($p in $o.PSObject.Properties) { Get-Textos $p.Value $saida }
        return
    }
    if ($o -is [System.Collections.IEnumerable]) {
        foreach ($i in $o) { Get-Textos $i $saida }
    }
}

function Get-TodosTextos($o) {
    $l = New-Object 'System.Collections.Generic.List[string]'
    Get-Textos $o $l
    return ($l -join "`n")
}

# ----------------------------------------------------------------------------
# Principal
# ----------------------------------------------------------------------------
try {
    $leitor = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $script:Utf8, $true)
    $script:Entrada = $leitor.ReadToEnd()

    $dados = $null
    try { $dados = $script:Entrada | ConvertFrom-Json } catch { Send-Falha 'a entrada não é um JSON válido' }
    if (-not ($dados -is [System.Management.Automation.PSCustomObject])) { Send-Falha 'a entrada não é um JSON válido' }

    $props = $dados.PSObject.Properties
    if ($props['toolCall']) {
        $tc = $dados.toolCall
        if (-not ($tc -is [System.Management.Automation.PSCustomObject])) { Send-Falha 'toolCall não é um objeto' }
        $nome = [string]$tc.name
        if (@('write_to_file', 'replace_file_content', 'multi_replace_file_content') -contains $nome) { Send-Permitir 'antigravity' }
        $a = $tc.args
        if ($nome -eq 'run_command' -and ($a -is [System.Management.Automation.PSCustomObject]) -and ($a.CommandLine -is [string])) {
            $texto = $a.CommandLine
        } else {
            $texto = Get-TodosTextos $a
        }
        $motivo = Test-Proibido $texto
        if ($motivo) { Send-Negar 'antigravity' $motivo }
        Send-Permitir 'antigravity'
    }
    elseif ($props['tool_name']) {
        $nome = [string]$dados.tool_name
        if (@('apply_patch', 'Edit', 'Write') -contains $nome) { Send-Permitir 'codex' }
        $i = $dados.tool_input
        $c = $null
        if ($i -is [System.Management.Automation.PSCustomObject]) { $c = $i.command }
        if ($c -is [string]) { $texto = $c }
        elseif ($c -is [System.Array]) { $texto = ($c | ForEach-Object { [string]$_ }) -join ' ' }
        else { $texto = Get-TodosTextos $i }
        $motivo = Test-Proibido $texto
        if ($motivo) { Send-Negar 'codex' $motivo }
        Send-Permitir 'codex'
    }
    else {
        Send-Falha 'formato de entrada desconhecido (sem toolCall nem tool_name)'
    }
}
catch {
    $msg = [string]$_.Exception.Message
    if ($msg.Length -gt 200) { $msg = $msg.Substring(0, 200) }
    Send-Falha "erro interno ($msg)"
}

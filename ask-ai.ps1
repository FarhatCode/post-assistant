<#
.SYNOPSIS
    Вызов opencode/deepseek-v4.1-flash-free (бесплатная модель OpenCode) из скрипта.

.EXAMPLE
    .\ask-ai.ps1 "Объясни, что делает git rebase"

.EXAMPLE
    .\ask-ai.ps1 -Json "Суммаризируй текст" | ConvertFrom-Json | Select-Object -Expand text

.EXAMPLE
    $r = .\ask-ai.ps1 -Session "ses_abc123" "А теперь покороче"
#>
param(
    [Parameter(Mandatory = $true, Position = 0, ValueFromRemainingArguments = $true)]
    [string[]] $Prompt,

    [string] $Model = "opencode/deepseek-v4.1-flash-free",

    # ID сессии для продолжения диалога (возвращается в -Json -> sessionID)
    [string] $Session,

    # Вернуть объект { text, sessionID, exitCode, errors } вместо текста
    [switch] $Json,

    [int] $TimeoutSec = 300
)

$ErrorActionPreference = "Stop"

function Find-OpenCodeCli {
    $candidates = @(
        (Join-Path $env:APPDATA "ai.opencode.desktop\cli"),
        (Join-Path $env:LOCALAPPDATA "Programs\@opencode-aidesktop")
    )
    foreach ($dir in $candidates) {
        if (-not (Test-Path $dir)) { continue }
        $exe = Get-ChildItem $dir -Recurse -Filter "opencode-cli.exe" -ErrorAction SilentlyContinue |
            Sort-Object FullName -Descending | Select-Object -First 1
        if ($exe) { return $exe.FullName }
    }
    $cmd = Get-Command "opencode-cli", "opencode" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd) { return $cmd.Source }
    throw "opencode-cli.exe не найден. Установи OpenCode или укажи путь вручную."
}

$cli = Find-OpenCodeCli

$cliArgs = @("run", "--model", $Model, "--format", "json", "--auto")
if ($Session) { $cliArgs += @("-s", $Session) } else { $cliArgs += "--archived" }
$cliArgs += ($Prompt -join " ")

$raw = & $cli @cliArgs 2>&1
$exitCode = $LASTEXITCODE

$text   = [System.Text.StringBuilder]::new()
$errors = [System.Collections.Generic.List[string]]::new()
$sid    = $null

foreach ($line in $raw) {
    $s = "$line".Trim()
    if (-not $s) { continue }
    $obj = $null
    try { $obj = $s | ConvertFrom-Json } catch { $errors.Add($s); continue }

    if ($obj.sessionID) { $sid = $obj.sessionID }
    if ($obj.type -eq "text" -and $obj.part -and $obj.part.text) {
        [void] $text.Append($obj.part.text)
    }
    if ($obj.type -eq "error") {
        $errors.Add(($obj | ConvertTo-Json -Compress -Depth 8))
    }
}

$result = [pscustomobject]@{
    text      = $text.ToString()
    sessionID = $sid
    exitCode  = $exitCode
    errors    = @($errors)
}

if ($Json) {
    $result | ConvertTo-Json -Depth 8
    exit $exitCode
}

if ($errors.Count -gt 0) { [Console]::Error.WriteLine(($errors -join "`n")) }
if ($result.text) { Write-Output $result.text }
exit $exitCode

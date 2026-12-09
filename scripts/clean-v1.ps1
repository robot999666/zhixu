param([switch]$Execute)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$prefix = $repo.TrimEnd('\') + '\'
$targets = @(
    '.playwright-cli',
    'tmp',
    'plan.md',
    'apps\server\.env',
    'apps\mobile\.expo',
    'apps\mobile\android',
    'apps\mobile\artifacts',
    'apps\mobile\assets\icon.png',
    'data\dev.sqlite3',
    'data\seed-test.sqlite3',
    'data\preview.sqlite3',
    'data\preview-v3-20261209112011.sqlite3',
    'docs\deployment.md',
    'docs\剧本修订',
    'scripts\render-story-replay.mjs',
    'artifacts\notification-state-v3.json',
    'artifacts\replays-20261209',
    'artifacts\replays-20261209.zip',
    'artifacts\午夜档案室-实测回放展示包.zip',
    'artifacts\午夜档案室-项目源码-脱敏.zip',
    'artifacts\midnight-archive-0.2.0.apk',
    'artifacts\midnight-archive-0.2.0.apk.idsig',
    'artifacts\midnight-archive-0.3.0.apk',
    'artifacts\midnight-archive-0.3.0.apk.idsig',
    'artifacts\midnight-archive-local.apk',
    'artifacts\midnight-archive-local.apk.idsig',
    'artifacts\midnight-archive-release.apk',
    'artifacts\midnight-archive-release.apk.idsig',
    'artifacts\midnight-archive-v0.4.0.apk',
    'artifacts\midnight-archive-v0.4.0.apk.idsig',
    'artifacts\midnight-archive-v0.4.0.apk.sha256',
    'artifacts\preview',
    'artifacts\container',
    'output\pdf\不能写出的姓名.pdf.preview-1.png',
    'output\pdf\第七个名字.pdf.preview-1.png',
    'output\pdf\留给复核的一夜.pdf.preview-1.png'
)

$resolved = foreach ($relative in $targets) {
    $absolute = [System.IO.Path]::GetFullPath((Join-Path $repo $relative))
    if (!$absolute.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Cleanup target escapes repository: $absolute"
    }
    if (Test-Path -LiteralPath $absolute) {
        Get-Item -LiteralPath $absolute -Force
    }
}

$resolved | Select-Object FullName, PSIsContainer
if (!$Execute) {
    Write-Output 'Dry run only. Re-run with -Execute to remove the listed v1 cleanup targets.'
    exit 0
}
foreach ($item in $resolved) {
    Remove-Item -LiteralPath $item.FullName -Recurse -Force
}
Write-Output "Removed $($resolved.Count) v1 cleanup targets."

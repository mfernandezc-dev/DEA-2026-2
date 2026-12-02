# Export the local file into the current PowerShell process.
$lab15EnvFile = Join-Path $PSScriptRoot '.env'
if (!(Test-Path -LiteralPath $lab15EnvFile -PathType Leaf)) {
    throw 'Create backend/.env from backend/.env.example.'
}
foreach ($lab15Line in Get-Content -LiteralPath $lab15EnvFile) {
    if ($lab15Line -match '^\s*(?:#|$)') { continue }
    if ($lab15Line -notmatch '^((?:DJANGO_|LAB15_)[A-Z0-9_]+)=(.*)$') {
        throw 'Invalid entry in backend/.env. Use NAME=value.'
    }
    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
}

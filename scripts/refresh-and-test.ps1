# Refresh P06 Food Standards Agency snapshot into Open Hall UK and verify tests.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

python scripts/sync-p06-fsa.py
npm test
Write-Output "P06 FSA snapshot refreshed and unit tests passed. Review git diff before committing."

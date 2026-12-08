<#
.SYNOPSIS
  Configure git to use the repository-tracked .githooks/ directory.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot

Push-Location $RepoRoot
try {
    git config core.hooksPath .githooks
    Write-Host "Installed okTeam versioned git hooks (core.hooksPath = .githooks)." -ForegroundColor Green
    Write-Host "  - pre-commit: secret file guard, memory cap check, arch AST, ruff, i18n, eslint"
    Write-Host "  - pre-push  : full quality_gate.py --scope all --quiet"
} finally {
    Pop-Location
}

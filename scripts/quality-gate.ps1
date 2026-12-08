<#
.SYNOPSIS
  Zero-Token local quality gate for okTeam (Backend + Frontend).
  Delegates to cross-platform scripts/quality_gate.py.
#>
[CmdletBinding()]
param(
    [ValidateSet("all", "backend", "frontend")]
    [string]$Scope = "all",
    [switch]$Quiet
)

$ErrorActionPreference = "Stop"
$GateScript = Join-Path $PSScriptRoot "quality_gate.py"

function Resolve-Python {
    $venvPy = Join-Path (Split-Path -Parent $PSScriptRoot) "backend\.venv\Scripts\python.exe"
    if (Test-Path $venvPy) { return $venvPy }
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw "Python executable not found (checked backend\.venv and PATH)"
}

$PyExe = Resolve-Python
$PyArgs = @($GateScript, "--scope", $Scope)
if ($Quiet) {
    $PyArgs += "--quiet"
}

& $PyExe @PyArgs
exit $LASTEXITCODE

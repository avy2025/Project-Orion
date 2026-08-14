param(
  [switch]$KillExisting
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

function Test-PortInUse([int]$port) {
  return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

Write-Host "`n=== Project Orion - Dev Launcher ===" -ForegroundColor Yellow

# 1. Guard against ports already in use
foreach ($p in @(5000, 5173)) {
  if (Test-PortInUse $p) {
    if ($KillExisting) {
      Write-Host "[dev] Killing process on port $p ..." -ForegroundColor Yellow
      Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
    } else {
      Write-Host "[dev] WARNING: port $p is already in use." -ForegroundColor Red
      Write-Host "[dev] If a previous instance is running just use it, or re-run with: .\dev.ps1 -KillExisting`n" -ForegroundColor Red
    }
  }
}

# 2. Quick sanity checks
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  Throw "pnpm not found on PATH."
}
if (-not (Test-Path (Join-Path $root "pnpm-lock.yaml"))) {
  Throw "Run this script from the repo root: G:\PROJECT ORION\Project-Orion\REPLIT CODE\Learning-Group-1171276181-1"
}

# 3. Build API server once so errors surface now (cheap)
Write-Host "[dev] Building API server ..." -ForegroundColor Cyan
Set-Location $root
pnpm --filter @workspace/api-server run build
if ($LASTEXITCODE -ne 0) { Throw "API server build failed." }

# 4. Launch both in their own window
$apiScript = Join-Path $root "scripts\dev\api-server.development.ps1"
$feScript  = Join-Path $root "scripts\dev\frontend.development.ps1"

$psArgs = "-NoExit -ExecutionPolicy Bypass -File `"$apiScript`""
Start-Process powershell -ArgumentList $psArgs -WorkingDirectory $root
$psArgs = "-NoExit -ExecutionPolicy Bypass -File `"$feScript`""
Start-Process powershell -ArgumentList $psArgs -WorkingDirectory $root

Start-Sleep -Seconds 2
Write-Host "`n[dev] Both terminals launched. Use them to watch logs." -ForegroundColor Green
Write-Host "[dev] Frontend:  http://localhost:5173/intelligence" -ForegroundColor Green
Write-Host "[dev] API:       http://localhost:5000/api/healthz" -ForegroundColor Green
Write-Host "[dev] Close the two windows (or CLI) to stop the servers.`n"
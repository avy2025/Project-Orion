$ErrorActionPreference = "Stop"
$root = Join-Path $PSScriptRoot "..\.."

$env:DATABASE_URL = if ($env:DATABASE_URL) { $env:DATABASE_URL } else { "postgres://postgres@127.0.0.1:5432/orion" }
$env:PORT = if ($env:PORT) { $env:PORT } else { "5000" }
$env:NODE_ENV = "development"

Set-Location $root
Write-Host "`n[api-server] Building..." -ForegroundColor Cyan
pnpm --filter @workspace/api-server run build
if ($LASTEXITCODE -ne 0) { Write-Host "[api-server] Build failed" -ForegroundColor Red; exit 1 }
Write-Host "[api-server] Starting on http://localhost:$env:PORT ...`n" -ForegroundColor Cyan
pnpm --filter @workspace/api-server run start

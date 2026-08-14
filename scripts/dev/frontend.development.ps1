$ErrorActionPreference = "Stop"
$root = Join-Path $PSScriptRoot "..\.."

$env:DATABASE_URL = if ($env:DATABASE_URL) { $env:DATABASE_URL } else { "postgres://postgres@127.0.0.1:5432/orion" }
$env:NODE_ENV = "development"

Set-Location $root
Write-Host "`n[frontend] Starting Vite on http://localhost:5173 ...`n" -ForegroundColor Cyan
pnpm --filter @workspace/figma-design run dev

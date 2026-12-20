# Livoriyo lifecycle CLI for Windows PowerShell (also works with PowerShell 7 on any OS).
# Only prerequisite: Docker Desktop with Compose v2.
param([Parameter(Position=0)][string]$Cmd = 'help', [Parameter(ValueFromRemainingArguments=$true)][string[]]$Rest)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Rand {
  $b = New-Object byte[] 24
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  ([Convert]::ToBase64String($b)) -replace '[^A-Za-z0-9]', 'x'
}
function Doctor {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host 'Docker not found. Install Docker Desktop: https://docs.docker.com/get-docker/' -ForegroundColor Red; exit 1 }
  docker compose version *> $null; if ($LASTEXITCODE -ne 0) { Write-Host 'Docker Compose v2 missing. Update Docker Desktop.' -ForegroundColor Red; exit 1 }
  docker info *> $null; if ($LASTEXITCODE -ne 0) { Write-Host 'Docker daemon not running. Start Docker Desktop.' -ForegroundColor Red; exit 1 }
  Write-Host 'Docker ready' -ForegroundColor Green
}
function EnsureEnv {
  if (-not (Test-Path .env)) {
    (Get-Content .env.example) -replace '^DB_PASSWORD=.*', "DB_PASSWORD=$(Rand)" -replace '^JWT_SECRET=.*', "JWT_SECRET=$(Rand)$(Rand)" | Set-Content .env -Encoding ascii
    Write-Host 'Created .env with generated secrets (never committed).' -ForegroundColor Cyan
  }
}
function EnvVal($k, $d) {
  $l = Get-Content .env | Where-Object { $_ -match "^$k=" } | Select-Object -First 1
  if ($l) { ($l -split '=', 2)[1] } else { $d }
}

switch ($Cmd) {
  { $_ -in 'up','start' } {
    Doctor; EnsureEnv
    Write-Host 'Building and starting Livoriyo...' -ForegroundColor Cyan
    docker compose up -d --build --wait --wait-timeout 600 @Rest
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'Livoriyo is running:' -ForegroundColor Green
    Write-Host "  App:  http://localhost:$(EnvVal 'WEB_PORT' 8088)"
    Write-Host "  API:  http://localhost:$(EnvVal 'BACKEND_PORT' 8080)/api/v1/system/info"
    Write-Host '  Stop: .\livoriyo.cmd down'
  }
  { $_ -in 'down','stop' } { Doctor; docker compose down @Rest; Write-Host "Livoriyo stopped (data kept). Use 'reset' to delete data." -ForegroundColor Green }
  'restart' { & $PSCommandPath down; & $PSCommandPath up }
  { $_ -in 'status','ps' } { Doctor; docker compose ps }
  'logs' { Doctor; docker compose logs -f --tail=100 @Rest }
  'doctor' { Doctor }
  'test' { Doctor; docker run --rm -v "${PWD}/backend:/src" -w /src maven:3.9-eclipse-temurin-21 mvn -B -q test; Write-Host 'Backend tests passed' -ForegroundColor Green }
  'reset' {
    Doctor
    $a = Read-Host "This DELETES all Livoriyo data (database volume). Type 'delete' to continue"
    if ($a -ne 'delete') { Write-Host 'Aborted.'; exit 1 }
    docker compose down -v; Write-Host 'All containers and data removed.' -ForegroundColor Green
  }
  default {
    Write-Host @'
Usage: .\livoriyo.cmd <command>
  up | down | restart | status | logs [service] | test | doctor | reset
'@
  }
}

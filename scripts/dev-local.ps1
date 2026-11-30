# Backend e frontend locais (hot reload). Scanner fica no container Kali por
# causa das ferramentas (katana, chromium, sqlmap, nuclei etc).
# Use -ComScannerLocal para forçar o worker local (editoração do worker, sem
# ferramentas completas). Use -Parar para voltar tudo ao Docker.
param([switch]$Parar, [switch]$ComScannerLocal)

$root = Split-Path -Parent $PSScriptRoot

if ($Parar) {
  foreach ($nome in @("backend", "frontend", "scanner")) {
    $pidFile = "$env:TEMP\project-scan-$nome.pid"
    if (Test-Path $pidFile) {
      $pid = Get-Content $pidFile
      Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
      Remove-Item $pidFile -ErrorAction SilentlyContinue
    }
  }
  docker compose -f "$root\docker-compose.yml" up -d backend frontend scanner
  Write-Output "Processos locais parados; servicos do Docker retomados."
  exit 0
}

function Start-Local {
  param($Nome, $Diretorio, $Comando)

  $log = "$env:TEMP\project-scan-$Nome.log"
  $err = "$env:TEMP\project-scan-$Nome.err"
  $pidFile = "$env:TEMP\project-scan-$Nome.pid"

  $proc = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", $Comando `
    -WorkingDirectory $Diretorio `
    -RedirectStandardOutput $log `
    -RedirectStandardError $err `
    -WindowStyle Hidden -PassThru

  $proc.Id | Set-Content $pidFile
  Write-Output "$Nome pid=$($proc.Id) log=$log"
}

# Envs de IA do .env da raiz (nao imprimir valores).
$envRoot = @{}
if (Test-Path "$root\.env") {
  foreach ($linha in Get-Content "$root\.env") {
    if ($linha -match '^(AI_[A-Z_]+)=(.*)$') {
      $envRoot[$Matches[1]] = $Matches[2]
    }
  }
}

Write-Output "Parando backend/frontend no Docker..."
docker compose -f "$root\docker-compose.yml" stop backend frontend | Out-Null

# Worker: container Kali com o conjunto completo de ferramentas.
# Um único consumidor da fila: ou o container, ou o worker local, nunca os dois
# (scans caem em worker antigo, sem ferramentas e sem as etapas novas).
Write-Output "Subindo scanner no Docker (Kali, ferramentas completas)..."
docker compose -f "$root\docker-compose.yml" up -d --build scanner | Out-Null

if ($ComScannerLocal) {
  $scannerEnv = @(
    'set "DATABASE_URL=postgresql://scan:scan@localhost:5432/scan?schema=public"',
    'set "REDIS_URL=redis://localhost:6379"',
    'set "SCAN_MODE=real"',
    'set "SCAN_ALLOW_PRIVATE=true"',
    'set "SCAN_LAB_ALLOWLIST=localhost,127.0.0.1,dvwa.local,testphp.vulnweb.com"',
    'set "SCAN_MAX_CONCURRENT=2"',
    'set "SCAN_TOOL_TIMEOUT_MS=300000"',
    'set "SCAN_PROXIES=tor=socks5://127.0.0.1:9050"',
    'set "AI_TRIAGE_DISCARD=false"'
  )
  foreach ($chave in @("AI_BASE_URL", "AI_API_KEY", "AI_MODEL", "AI_TIMEOUT_MS")) {
    if ($envRoot.ContainsKey($chave)) {
      $scannerEnv += "set `"$chave=$($envRoot[$chave])`""
    }
  }
  Write-Output "Parando scanner do Docker (so o worker local vai consumir a fila)..."
  docker compose -f "$root\docker-compose.yml" stop scanner | Out-Null
  Stop-Process -Id (Get-Content "$env:TEMP\project-scan-scanner.pid" -ErrorAction SilentlyContinue) -Force -ErrorAction SilentlyContinue
  Start-Local -Nome "scanner" -Diretorio "$root\scanner" -Comando (($scannerEnv -join "&& ") + "&& npm run dev")
} else {
  # Modo padrao: Kali no container. mata worker local esquecido de execucoes anteriores.
  Stop-Process -Id (Get-Content "$env:TEMP\project-scan-scanner.pid" -ErrorAction SilentlyContinue) -Force -ErrorAction SilentlyContinue
}

Start-Local -Nome "backend" -Diretorio "$root\backend" -Comando "npm run start:dev"
Start-Local -Nome "frontend" -Diretorio "$root\frontend" -Comando 'set "API_URL=http://localhost:3333"&& set "NEXT_PUBLIC_SITE_URL=http://localhost:3000"&& npm run dev'

Write-Output "Aguardando servicos..."
for ($i = 0; $i -lt 45; $i++) {
  Start-Sleep -Seconds 3
  $codigoBackend = curl.exe -s -o NUL -w "%{http_code}" --max-time 4 http://localhost:3333/v1/health
  $codigoFrontend = curl.exe -s -o NUL -w "%{http_code}" --max-time 4 http://localhost:3000/auth
  if ($codigoBackend -eq "200" -and $codigoFrontend -eq "200") { break }
}
Write-Output ("backend=" + $codigoBackend)
Write-Output ("frontend=" + $codigoFrontend)
Write-Output "Logs: `$env:TEMP\project-scan-{backend,frontend,scanner}.log"

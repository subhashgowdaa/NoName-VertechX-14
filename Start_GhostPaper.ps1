
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")

Write-Host "GHOSTPAPER - TEAM NONAME" -ForegroundColor Cyan

foreach ($port in @(3000, 5002)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        Write-Host "Port $port is already in use. Stop existing servers before launching." -ForegroundColor Yellow
        exit 1
    }
}

$python = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
$frontend = Join-Path $PSScriptRoot "frontend"

if (!(Test-Path $python)) {
    throw "Python virtual environment not found."
}

$cloudflared = (Get-Command cloudflared.exe).Source

$log = Join-Path $PSScriptRoot "cloudflare.log"

Remove-Item $log -ErrorAction SilentlyContinue

Write-Host "Starting public tunnel..."

$tunnel = Start-Process -FilePath $cloudflared `
    -ArgumentList "tunnel --url http://localhost:3000 --logfile `"$log`"" `
    -PassThru

$url = $null

for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 1

    if (Test-Path $log) {
        $content = Get-Content $log -Raw

        if ($content -match 'https://[a-z0-9-]+\.trycloudflare\.com') {
            $url = $Matches[0]
            break
        }
    }
}

if (!$url) {
    Stop-Process -Id $tunnel.Id -ErrorAction SilentlyContinue
    throw "Public URL generation failed."
}

$hostname = ([uri]$url).Host
$env:__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = $hostname

Write-Host "Starting backend..."

Start-Process cmd.exe `
    -WorkingDirectory $PSScriptRoot `
    -ArgumentList '/k .venv\Scripts\python.exe -m flask --app app run --port 5002'

Write-Host "Starting frontend..."

Start-Process cmd.exe `
    -WorkingDirectory $frontend `
    -ArgumentList '/k npm.cmd run dev -- --strictPort'

Set-Content -Path "GhostPaper_URL.txt" -Value $url

Write-Host ""
Write-Host "PUBLIC APPLICATION URL:" -ForegroundColor Green
Write-Host $url -ForegroundColor Cyan

Start-Sleep -Seconds 8
Start-Process $url

Write-Host "Keep all server windows running."

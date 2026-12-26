# Menjalankan worker dan web, lalu membuka browser.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Python = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $Python)) { throw "Jalankan SETUP.bat lebih dulu." }

# Aman walau worker sudah berjalan lewat Task Scheduler. Proses kedua berhenti sendiri.
Start-Process -FilePath $Python -ArgumentList "-m", "automation.worker" -WorkingDirectory $Root -WindowStyle Minimized

$port = 5000
$line = Select-String -Path (Join-Path $Root ".env") -Pattern "^APP_PORT=(\d+)" | Select-Object -First 1
if ($line) { $port = $line.Matches[0].Groups[1].Value }
Start-Job -ArgumentList $port -ScriptBlock {
    param($port)
    foreach ($attempt in 1..30) {
        try { Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$port/healthz" | Out-Null; Start-Process "http://127.0.0.1:$port"; break }
        catch { Start-Sleep -Seconds 1 }
    }
} | Out-Null
& $Python run.py

# Mendaftarkan worker ke Windows Task Scheduler untuk pengguna saat ini.
# Tugas dicoba setiap 5 menit. Bila worker sudah aktif, proses baru langsung berhenti.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Python = Join-Path $Root ".venv\Scripts\pythonw.exe"
if (-not (Test-Path $Python)) { throw "Jalankan SETUP.bat lebih dulu." }

$action = New-ScheduledTaskAction -Execute $Python -Argument "-m automation.worker" -WorkingDirectory $Root
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName "SAAS Worker" -Action $action -Trigger $trigger -Settings $settings -Description "Worker Smart Academic Automation System" -Force | Out-Null
Start-ScheduledTask -TaskName "SAAS Worker"
Write-Host "Tugas 'SAAS Worker' terpasang. Periksa statusnya di halaman Otomatisasi."

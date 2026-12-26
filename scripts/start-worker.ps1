# Menjalankan worker di jendela ini. Berguna untuk melihat log secara langsung.
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
& (Join-Path $Root ".venv\Scripts\python.exe") -m automation.worker
exit $LASTEXITCODE

# Memperbarui dependensi dan database setelah berkas aplikasi diganti dengan versi baru.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Python = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $Python)) { throw "Folder .venv tidak ditemukan. Salin berkas versi baru ke folder SAAS yang lama, atau jalankan SETUP.bat." }
if (-not (Test-Path (Join-Path $Root ".env"))) { throw "Berkas .env tidak ditemukan. Salin berkas versi baru ke folder SAAS yang lama." }
& $Python -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw "Dependensi gagal dipasang." }
& $Python scripts\update.py
exit $LASTEXITCODE

# Menyiapkan Python virtual environment, dependensi, database, dan .env.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Find-Python {
    foreach ($version in "3.13", "3.12", "3.11") {
        if (Get-Command py -ErrorAction SilentlyContinue) {
            & py "-$version" -c "import sys" 2>$null
            if ($LASTEXITCODE -eq 0) { return @("py", "-$version") }
        }
    }
    if (Get-Command python -ErrorAction SilentlyContinue) {
        $found = & python -c "import sys; print('%d.%d' % sys.version_info[:2])"
        if ($found -in "3.11", "3.12", "3.13") { return @("python") }
    }
    throw "Python 3.11, 3.12, atau 3.13 tidak ditemukan. Pasang dari python.org, lalu ulangi."
}

$VenvPython = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    $python = @(Find-Python)
    $arguments = @($python | Select-Object -Skip 1) + @("-m", "venv", ".venv")
    & $python[0] $arguments
    if ($LASTEXITCODE -ne 0) { throw "Virtual environment gagal dibuat." }
}
& $VenvPython -m pip install --upgrade pip --quiet
& $VenvPython -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw "Dependensi gagal dipasang." }
& $VenvPython scripts\setup_environment.py
exit $LASTEXITCODE

# Gera dist\OfflineCashflow.exe.
param([string]$Python)

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
if (-not $Python) {
    $Python = Join-Path $raiz '.venv\Scripts\python.exe'
}

Push-Location -LiteralPath $raiz
try {
    & $Python .\scripts\gerar_interface.py
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar a interface.' }

    & $Python -m PyInstaller --noconfirm --distpath .\dist --workpath .\build\pyinstaller .\OfflineCashflow.spec
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o executável.' }
} finally {
    Pop-Location
}

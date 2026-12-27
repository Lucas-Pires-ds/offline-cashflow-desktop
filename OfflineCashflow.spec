# -*- mode: python ; coding: utf-8 -*-
# Use scripts/build.ps1, que gera a interface antes.
from pathlib import Path

from PyInstaller.utils.hooks import collect_data_files

raiz = Path(SPECPATH)

analise = Analysis(
    [str(raiz / 'src' / 'main.py')],
    datas=[
        (str(raiz / 'build' / 'interface.html'), '.'),
    ]
    + collect_data_files('webview'),
    # O pywebview só carrega estes módulos ao abrir, e o PyInstaller não os detecta.
    hiddenimports=['webview.platforms.winforms', 'webview.platforms.edgechromium'],
)
codigo = PYZ(analise.pure)
executavel = EXE(
    codigo,
    analise.scripts,
    analise.binaries,
    analise.datas,
    [],
    name='OfflineCashflow',
    icon=str(raiz / 'src' / 'assets' / 'icone.ico'),
    console=False,
    upx=False,
)

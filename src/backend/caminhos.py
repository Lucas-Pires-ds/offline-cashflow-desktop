import sys
from pathlib import Path

# No executável, o PyInstaller extrai os arquivos com esta mesma organização.
PASTA_DO_CODIGO = Path(__file__).resolve().parent.parent


def localizar_interface():
    """HTML gerado por scripts/gerar_interface.py."""
    empacotado = getattr(sys, 'frozen', False)
    pasta = PASTA_DO_CODIGO if empacotado else PASTA_DO_CODIGO.parent / 'build'
    return (pasta / 'interface.html').resolve(strict=True)

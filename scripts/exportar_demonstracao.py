"""Grava build/demonstracao.json, usado por scripts/gerar_capturas.cjs."""

import json
import sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / 'src'))

from backend.demonstracao import criar_dados  # noqa: E402

DESTINO = RAIZ / 'build' / 'demonstracao.json'

if __name__ == '__main__':
    DESTINO.parent.mkdir(exist_ok=True)
    DESTINO.write_text(json.dumps(criar_dados(date.today()), ensure_ascii=False), encoding='utf-8')
    print(f'Dados gravados em {DESTINO}')

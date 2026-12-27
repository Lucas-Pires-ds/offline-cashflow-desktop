"""Junta HTML, CSS, JavaScript, fontes e imagens em build/interface.html."""

import re
from base64 import b64encode
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FRONTEND = RAIZ / 'src' / 'frontend'
ASSETS = RAIZ / 'src' / 'assets'
DESTINO = RAIZ / 'build' / 'interface.html'

TIPOS_DE_ARQUIVO = {'.png': 'image/png', '.woff2': 'font/woff2'}

LINK_DE_ESTILO = re.compile(r'<link rel="stylesheet" href="([^"]+)">\n')
SCRIPT = re.compile(r'<script src="([^"]+)"></script>\n')
CAMINHO_DE_ASSET = re.compile(r'(?:\.\./)+assets/([\w.-]+)')


def ler(caminho):
    return caminho.read_text(encoding='utf-8')


def embutir_assets(texto):
    def como_base64(encontrado):
        arquivo = ASSETS / encontrado[1]
        conteudo = b64encode(arquivo.read_bytes()).decode('ascii')
        return f'data:{TIPOS_DE_ARQUIVO[arquivo.suffix]};base64,{conteudo}'

    return CAMINHO_DE_ASSET.sub(como_base64, texto)


def montar_interface():
    html = ler(FRONTEND / 'index.html')
    html = LINK_DE_ESTILO.sub(lambda link: f'<style>\n{ler(FRONTEND / link[1])}</style>\n', html)
    html = SCRIPT.sub(lambda script: f'<script>\n{ler(FRONTEND / script[1])}</script>\n', html)
    # As licenças das fontes precisam acompanhar o arquivo distribuído.
    licencas = ''.join(f'<!-- {ler(licenca)} -->\n' for licenca in sorted(ASSETS.glob('*-LICENSE.txt')))
    html = html.replace('</head>', f'{licencas}</head>', 1)
    return embutir_assets(html)


if __name__ == '__main__':
    DESTINO.parent.mkdir(exist_ok=True)
    DESTINO.write_text(montar_interface(), encoding='utf-8')

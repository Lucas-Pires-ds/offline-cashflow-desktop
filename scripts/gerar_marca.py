"""Gera logo.png, simbolo.png e icone.ico em src/assets. Rode de novo só se o desenho mudar."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ASSETS = Path(__file__).resolve().parent.parent / 'src' / 'assets'
FONTE = ASSETS / 'instrument-sans.woff2'

AZUL = (29, 43, 79)  # --marca, em src/frontend/styles/base.css
BRANCO = (255, 255, 255)
AZUL_CLARO = (174, 193, 240)

# Desenha maior e reduz no fim, para suavizar as bordas.
AMPLIACAO = 4
TAMANHOS_DO_ICONE = [16, 24, 32, 48, 64, 128, 256]


def desenhar_simbolo(lado):
    total = lado * AMPLIACAO
    imagem = Image.new('RGBA', (total, total), (*BRANCO, 0))
    desenho = ImageDraw.Draw(imagem)
    traco = round(total * 0.085)
    desenho.ellipse((0, 0, total - 1, total - 1), outline=BRANCO, width=traco)
    largura = total * 0.12
    base = total * 0.72
    for centro, altura in ((0.31, 0.18), (0.50, 0.31), (0.69, 0.44)):
        esquerda = total * centro - largura / 2
        desenho.rounded_rectangle(
            (esquerda, base - total * altura, esquerda + largura, base), radius=largura * 0.3, fill=BRANCO
        )
    return imagem.resize((lado, lado), Image.Resampling.LANCZOS)


def carregar_fonte(tamanho, variacao):
    fonte = ImageFont.truetype(FONTE, tamanho)
    fonte.set_variation_by_name(variacao)
    return fonte


def gerar_logotipo():
    imagem = Image.new('RGB', (1536, 1024), AZUL)
    simbolo = desenhar_simbolo(400)
    imagem.paste(simbolo, (568, 150), simbolo)
    desenho = ImageDraw.Draw(imagem)
    desenho.text((768, 700), 'Offline', font=carregar_fonte(190, 'Bold'), fill=BRANCO, anchor='mm')
    desenho.text((768, 868), 'Cashflow', font=carregar_fonte(130, 'Medium'), fill=AZUL_CLARO, anchor='mm')
    imagem.save(ASSETS / 'logo.png', optimize=True)


def gerar_simbolo_do_menu():
    desenhar_simbolo(192).save(ASSETS / 'simbolo.png', optimize=True)


def gerar_icone():
    lado = 512
    imagem = Image.new('RGBA', (lado, lado), (*AZUL, 0))
    ImageDraw.Draw(imagem).rounded_rectangle((0, 0, lado - 1, lado - 1), radius=96, fill=AZUL)
    simbolo = desenhar_simbolo(340)
    imagem.alpha_composite(simbolo, ((lado - 340) // 2, (lado - 340) // 2))
    imagem.save(ASSETS / 'icone.ico', sizes=[(tamanho, tamanho) for tamanho in TAMANHOS_DO_ICONE])


if __name__ == '__main__':
    gerar_logotipo()
    gerar_simbolo_do_menu()
    gerar_icone()
    print(f'Marca gravada em {ASSETS}')

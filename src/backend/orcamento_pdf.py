"""PDF entregue ao cliente. Custos, margem e observações nunca chegam aqui."""

import re
from datetime import date
from io import BytesIO
from pathlib import Path
from tempfile import NamedTemporaryFile
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A5
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import KeepInFrame, LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle

AZUL = colors.HexColor('#1D2B4F')
TEXTO = colors.HexColor('#1A2238')
TEXTO_SUAVE = colors.HexColor('#566079')
LINHA = colors.HexColor('#DBE0EC')
FUNDO_CLARO = colors.HexColor('#EDF0F8')

APLICATIVO = 'Offline Cashflow'
LARGURA_DA_PAGINA, ALTURA_DA_PAGINA = A5
MARGEM = 22
LARGURA_DA_EMPRESA = 240
ALTURA_DA_EMPRESA = 51  # três linhas
LARGURA_DO_RODAPE = 300
MAIOR_VALOR_EM_CENTAVOS = 10**14

ESTILO_DO_ROTULO = ParagraphStyle(
    'Rotulo', fontName='Helvetica', fontSize=11, leading=15, textColor=TEXTO_SUAVE
)
ESTILO_DO_CLIENTE = ParagraphStyle(
    'Cliente', fontName='Helvetica-Bold', fontSize=17, leading=21, textColor=AZUL
)
ESTILO_DO_ITEM = ParagraphStyle('Item', fontName='Helvetica', fontSize=13, leading=17, textColor=TEXTO)
ESTILO_DA_EMPRESA = ParagraphStyle(
    'Empresa', fontName='Helvetica-Bold', fontSize=14, leading=17, textColor=AZUL
)
ESTILO_DO_VALOR = ParagraphStyle(
    'Valor', parent=ESTILO_DO_ITEM, alignment=TA_RIGHT, fontName='Helvetica-Bold'
)

# Posições (coluna, linha). Linha 0: títulos; 1 a -2: itens; -1: total.
ESTILO_DA_TABELA = TableStyle(
    [
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 11),
        ('BACKGROUND', (0, 0), (-1, 0), FUNDO_CLARO),
        ('TEXTCOLOR', (0, 0), (-1, 0), AZUL),
        ('TEXTCOLOR', (1, 1), (1, -2), TEXTO_SUAVE),
        ('FONTSIZE', (1, 1), (1, -2), 12),
        ('ALIGN', (1, 0), (1, -2), 'CENTER'),
        ('ALIGN', (2, 0), (2, -1), 'RIGHT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('RIGHTPADDING', (0, 0), (-1, -1), 8),
        ('TOPPADDING', (0, 0), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 9),
        ('LINEBELOW', (0, 1), (-1, -2), 0.6, LINHA),
        # O total nunca fica sozinho em outra página
        ('NOSPLIT', (0, -2), (-1, -1)),
        ('SPAN', (0, -1), (1, -1)),
        ('BACKGROUND', (0, -1), (-1, -1), AZUL),
        ('TEXTCOLOR', (0, -1), (-1, -1), colors.white),
        ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, -1), (-1, -1), 14),
        ('FONTSIZE', (2, -1), (2, -1), 15),
        ('TOPPADDING', (0, -1), (-1, -1), 13),
        ('BOTTOMPADDING', (0, -1), (-1, -1), 13),
    ]
)


def formatar_dinheiro(centavos):
    """38500 vira 'R$ 385,00'."""
    reais, resto = divmod(centavos, 100)
    return f'R$ {reais:,}'.replace(',', '.') + f',{resto:02d}'


def sugerir_nome_do_arquivo(orcamento):
    nome = re.sub(r'[<>:"/\\|?*\x00-\x1f]', ' ', orcamento['cliente'])
    nome = ' '.join(nome.split())[:80].strip(' .')
    return f'Orçamento - {nome} - {orcamento["data"]}.pdf'


def _tem_texto(valor):
    return isinstance(valor, str) and bool(valor.strip())


def _conferir_orcamento(orcamento):
    """Devolve a data do orçamento."""
    if not isinstance(orcamento, dict) or not _tem_texto(orcamento.get('cliente')):
        raise ValueError('Informe o nome do cliente para gerar o PDF.')
    try:
        dia = date.fromisoformat(orcamento['data'])
    except (KeyError, ValueError, TypeError):
        raise ValueError('Confira a data do orçamento.') from None
    if not isinstance(orcamento.get('empresa', ''), str):
        raise ValueError('Confira o nome da empresa em Configurações.')
    itens = orcamento.get('itens')
    if not isinstance(itens, list) or not itens:
        raise ValueError('Adicione pelo menos um item ao orçamento.')
    for item in itens:
        _conferir_item(item)
    total = orcamento.get('valor')
    if type(total) is not int or total != sum(item['centavos'] for item in itens):
        raise ValueError('Confira a soma dos itens e o valor orçado antes de gerar o PDF.')
    return dia


def _conferir_item(item):
    if not isinstance(item, dict) or not _tem_texto(item.get('nome')):
        raise ValueError('Informe a peça ou o serviço de cada item.')
    if not isinstance(item.get('medidas'), str):
        raise ValueError('Confira as medidas dos itens.')
    centavos = item.get('centavos')
    if type(centavos) is not int or not 0 <= centavos <= MAIOR_VALOR_EM_CENTAVOS:
        raise ValueError('Preencha os valores de todos os itens para gerar o PDF.')


def _caber_na_linha(texto, largura):
    if stringWidth(texto, 'Helvetica', 10) <= largura:
        return texto
    while texto and stringWidth(f'{texto}...', 'Helvetica', 10) > largura:
        texto = texto[:-1]
    return f'{texto.rstrip()}...'


def _criar_desenho_da_pagina(empresa, dia):
    margem_direita = LARGURA_DA_PAGINA - MARGEM

    def desenhar(folha, documento):
        folha.saveState()
        nome = KeepInFrame(
            LARGURA_DA_EMPRESA, ALTURA_DA_EMPRESA, [Paragraph(escape(empresa), ESTILO_DA_EMPRESA)]
        )
        _, altura = nome.wrapOn(folha, LARGURA_DA_EMPRESA, ALTURA_DA_EMPRESA)
        nome.drawOn(folha, MARGEM, ALTURA_DA_PAGINA - 29 - altura)
        folha.setFillColor(AZUL)
        folha.setFont('Helvetica-Bold', 21)
        folha.drawRightString(margem_direita, ALTURA_DA_PAGINA - 46, 'Orçamento')
        folha.setFont('Helvetica', 12)
        folha.setFillColor(TEXTO_SUAVE)
        folha.drawRightString(margem_direita, ALTURA_DA_PAGINA - 66, dia.strftime('%d/%m/%Y'))
        folha.setStrokeColor(LINHA)
        folha.line(MARGEM, 34, margem_direita, 34)
        folha.setFont('Helvetica', 10)
        folha.drawString(MARGEM, 17, _caber_na_linha(empresa, LARGURA_DO_RODAPE))
        folha.drawRightString(margem_direita, 17, f'Página {documento.page}')
        folha.restoreState()

    return desenhar


def _montar_tabela(orcamento, largura):
    linhas = [['Peça ou serviço', 'Medidas (m)', 'Valor']]
    for item in orcamento['itens']:
        linhas.append(
            [
                Paragraph(escape(item['nome']), ESTILO_DO_ITEM),
                item['medidas'] or '-',
                Paragraph(formatar_dinheiro(item['centavos']), ESTILO_DO_VALOR),
            ]
        )
    linhas.append(['Total do orçamento', '', formatar_dinheiro(orcamento['valor'])])
    tabela = LongTable(
        linhas,
        colWidths=[largura * 0.40, largura * 0.28, largura * 0.32],
        repeatRows=1,
        splitInRow=1,
        hAlign='LEFT',
    )
    tabela.setStyle(ESTILO_DA_TABELA)
    return tabela


def gerar_pdf(orcamento):
    dia = _conferir_orcamento(orcamento)
    empresa = (orcamento.get('empresa') or '').strip()
    desenhar_pagina = _criar_desenho_da_pagina(empresa, dia)
    conteudo = BytesIO()
    documento = SimpleDocTemplate(
        conteudo,
        pagesize=A5,
        leftMargin=MARGEM,
        rightMargin=MARGEM,
        topMargin=95,
        bottomMargin=43,
        title='Orçamento',
        author=empresa or APLICATIVO,
    )
    partes = [
        Paragraph('Cliente', ESTILO_DO_ROTULO),
        Paragraph(escape(orcamento['cliente']), ESTILO_DO_CLIENTE),
        Spacer(1, 16),
        _montar_tabela(orcamento, documento.width - 12),
    ]
    documento.build(partes, onFirstPage=desenhar_pagina, onLaterPages=desenhar_pagina)
    return conteudo.getvalue()


def salvar_pdf(caminho, conteudo):
    """Grava em um temporário antes, para não deixar um PDF pela metade."""
    if caminho.suffix.lower() != '.pdf':
        raise ValueError('Escolha um nome de arquivo com a extensão .pdf.')
    with NamedTemporaryFile(dir=caminho.parent, suffix='.tmp', delete=False) as arquivo:
        temporario = Path(arquivo.name)
    try:
        temporario.write_bytes(conteudo)
        temporario.replace(caminho)
    finally:
        temporario.unlink(missing_ok=True)

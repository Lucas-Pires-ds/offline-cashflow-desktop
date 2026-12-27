import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main

from reportlab.pdfbase.pdfmetrics import stringWidth

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / 'src'))

from backend.orcamento_pdf import (  # noqa: E402
    _caber_na_linha,
    formatar_dinheiro,
    gerar_pdf,
    salvar_pdf,
    sugerir_nome_do_arquivo,
)


def criar_orcamento(**mudancas):
    """Orçamento no formato que a tela envia, em pages/orcamento-pdf.js."""
    orcamento = {
        'empresa': 'Ateliê Exemplo',
        'cliente': 'Cliente Fictício',
        'data': '2026-12-15',
        'itens': [
            {'nome': 'Painel', 'medidas': '0,80 × 1,50', 'centavos': 38500},
            {'nome': 'Prateleira <dupla> & cia', 'medidas': '', 'centavos': 160000},
        ],
        'valor': 198500,
    }
    return {**orcamento, **mudancas}


class TesteDoPdf(TestCase):
    def test_gera_um_pdf(self):
        self.assertTrue(gerar_pdf(criar_orcamento()).startswith(b'%PDF'))

    def test_nome_da_empresa_vazio_longo_ou_com_simbolos(self):
        for empresa in ('', 'Móveis & Cia <Ltda>', 'Nome muito comprido ' * 4):
            with self.subTest(empresa):
                self.assertTrue(gerar_pdf(criar_orcamento(empresa=empresa)).startswith(b'%PDF'))

    def test_nome_da_empresa_nao_invade_o_numero_da_pagina(self):
        self.assertEqual(_caber_na_linha('Ateliê Exemplo', 300), 'Ateliê Exemplo')
        cortado = _caber_na_linha('EMPRESA MUITO COMPRIDA ' * 4, 300)
        self.assertTrue(cortado.endswith('...'))
        self.assertLessEqual(stringWidth(cortado, 'Helvetica', 10), 300)

    def test_nome_do_arquivo_aceito_pelo_windows(self):
        orcamento = criar_orcamento(cliente='A/B: "Móveis" <ME>')
        self.assertEqual(sugerir_nome_do_arquivo(orcamento), 'Orçamento - A B Móveis ME - 2026-12-15.pdf')

    def test_dinheiro_no_padrao_brasileiro(self):
        self.assertEqual(formatar_dinheiro(123456789), 'R$ 1.234.567,89')
        self.assertEqual(formatar_dinheiro(5), 'R$ 0,05')

    def test_recusa_orcamento_incompleto(self):
        problemas = {
            'nome do cliente': {'cliente': ' '},
            'data do orçamento': {'data': '31/12/2026'},
            'pelo menos um item': {'itens': []},
            'soma dos itens': {'valor': 1},
        }
        for mensagem, mudanca in problemas.items():
            with self.subTest(mensagem), self.assertRaisesRegex(ValueError, mensagem):
                gerar_pdf(criar_orcamento(**mudanca))

    def test_salvar_exige_extensao_pdf(self):
        with TemporaryDirectory(dir=RAIZ) as pasta:
            destino = Path(pasta) / 'orcamento.pdf'
            salvar_pdf(destino, b'conteudo')
            self.assertEqual(destino.read_bytes(), b'conteudo')
            self.assertEqual(len(list(Path(pasta).iterdir())), 1)  # sem arquivo temporário
            self.assertRaises(ValueError, salvar_pdf, destino.with_suffix('.txt'), b'conteudo')


if __name__ == '__main__':
    main()

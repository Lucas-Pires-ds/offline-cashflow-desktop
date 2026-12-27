import ctypes
import logging
import msvcrt
import os
import threading
import winreg
from contextlib import contextmanager
from pathlib import Path

import webview

from backend.api_desktop import ApiDesktop
from backend.armazenamento import Armazenamento
from backend.caminhos import localizar_interface

TITULO = 'Offline Cashflow'
ICONE_DE_ERRO = 0x10
SEGUNDOS_ENTRE_VERIFICACOES = 60


# Mesmas cores de --fundo, em src/frontend/styles/base.css.
FUNDO_CLARO = '#F4F5FA'
FUNDO_ESCURO = '#0F1522'
CHAVE_DO_TEMA_DO_WINDOWS = r'Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'


class AplicativoJaAberto(Exception):
    pass


def mostrar_erro(texto):
    ctypes.windll.user32.MessageBoxW(0, texto, TITULO, ICONE_DE_ERRO)


def preparar_pasta_de_dados():
    """OFFLINE_CASHFLOW_DATA_DIR separa os testes dos dados reais."""
    pasta_de_teste = os.environ.get('OFFLINE_CASHFLOW_DATA_DIR')
    if pasta_de_teste:
        pasta = Path(pasta_de_teste)
    else:
        pasta = Path(os.environ['LOCALAPPDATA']) / 'OfflineCashflow'
    pasta.mkdir(parents=True, exist_ok=True)
    return pasta


@contextmanager
def permitir_uma_so_janela(pasta):
    """Trava um arquivo: duas janelas gravariam uma sobre a outra."""
    with (pasta / 'instancia.lock').open('a+b') as arquivo:
        arquivo.seek(0)
        try:
            msvcrt.locking(arquivo.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            raise AplicativoJaAberto from None
        yield


def windows_usa_tema_escuro():
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, CHAVE_DO_TEMA_DO_WINDOWS) as chave:
            return winreg.QueryValueEx(chave, 'AppsUseLightTheme')[0] == 0
    except OSError:
        return False


def cor_de_abertura(tema):
    """Evita um clarão branco no tema escuro enquanto a página carrega."""
    escuro = tema == 'escuro' or (tema == 'sistema' and windows_usa_tema_escuro())
    return FUNDO_ESCURO if escuro else FUNDO_CLARO


def copiar_periodicamente(armazenamento, encerrar):
    """Procura outros computadores já na abertura. O intervalo entre cópias é do Armazenamento."""
    while True:
        try:
            armazenamento.procurar_outros_computadores()
        except Exception:
            logging.exception('Falha ao procurar backups de outros computadores')
        if encerrar.wait(SEGUNDOS_ENTRE_VERIFICACOES):
            return
        try:
            armazenamento.fazer_copia()
        except Exception:
            logging.exception('Falha no backup automático')


def abrir_aplicativo(pasta):
    armazenamento = Armazenamento(pasta)
    api = ApiDesktop(armazenamento)
    tema = armazenamento.obter_tema()
    endereco = localizar_interface().as_uri()
    janela = webview.create_window(
        TITULO,
        # Como arquivo, porque o WebView2 não aceita textos com mais de 2 MB.
        # O tema vai no endereço para a página já nascer com a cor certa.
        url=endereco if tema == 'sistema' else f'{endereco}#tema={tema}',
        background_color=cor_de_abertura(tema),
        js_api=api,
        # Largura e altura valem quando o usuário restaura a janela.
        maximized=True,
        width=1280,
        height=720,
        min_size=(740, 540),
        text_select=True,
    )
    api._usar_janela(janela)
    encerrar = threading.Event()

    def copiar_ao_fechar():
        encerrar.set()
        try:
            armazenamento.fazer_copia(ao_fechar=True)
        except Exception:
            logging.exception('Falha no backup ao fechar')

    janela.events.closing += copiar_ao_fechar
    threading.Thread(target=copiar_periodicamente, args=(armazenamento, encerrar), daemon=True).start()
    try:
        webview.start(gui='edgechromium')
    finally:
        encerrar.set()


def main():
    pasta = preparar_pasta_de_dados()
    logging.basicConfig(filename=pasta / 'app.log', level=logging.INFO, encoding='utf-8')
    try:
        with permitir_uma_so_janela(pasta):
            abrir_aplicativo(pasta)
    except AplicativoJaAberto:
        mostrar_erro('O aplicativo já está aberto neste computador.')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        logging.exception('Não foi possível abrir o aplicativo')
        mostrar_erro(
            'Não foi possível abrir o aplicativo. Tente de novo ou peça ajuda a quem instalou o app.'
        )

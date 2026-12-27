"""Fecha a janela do aplicativo nos testes, como o clique no X.

A janela testada fica escondida, e o Windows não informa qual é a principal: a busca é pelo título.
"""

import ctypes
import sys
from ctypes import wintypes

TITULO = 'Offline Cashflow'
MENSAGEM_DE_FECHAR = 0x0010

user32 = ctypes.WinDLL('user32', use_last_error=True)
processos = {int(valor) for valor in sys.argv[1:]}
janelas = []


@ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
def conferir_janela(janela, _):
    processo = wintypes.DWORD()
    user32.GetWindowThreadProcessId(janela, ctypes.byref(processo))
    if processo.value in processos:
        titulo = ctypes.create_unicode_buffer(256)
        user32.GetWindowTextW(janela, titulo, len(titulo))
        if titulo.value == TITULO:
            janelas.append(janela)
    return True


user32.EnumWindows(conferir_janela, 0)
if len(janelas) != 1:
    raise RuntimeError('Janela de teste não identificada.')
if not user32.PostMessageW(janelas[0], MENSAGEM_DE_FECHAR, 0, 0):
    raise ctypes.WinError(ctypes.get_last_error())

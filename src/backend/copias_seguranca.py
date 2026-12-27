"""Nomes e limpeza das cópias. A pasta pode ser compartilhada: cada computador só apaga as suas."""

import re
from datetime import UTC, datetime, timedelta

from backend.banco_dados import ler_banco, ler_identificacao
from backend.erros import ErroDeArmazenamento

FORMATO_DA_DATA = '%Y-%m-%d %Hh%Mm%Ss'

# OfflineCashflow - NOTEBOOK-3f9a1c - 2026-12-24 18h22m52s.sqlite3
# Cópias do mesmo segundo recebem (2), (3)... no fim.
# As da versão 1 não têm o computador: podem ser restauradas, mas nunca são apagadas.
NOME_DA_COPIA = re.compile(
    r'OfflineCashflow - (?:(?P<computador>[\w-]+-[0-9a-f]{6}) - )?'
    r'(?P<data>\d{4}-\d{2}-\d{2} \d{2}h\d{2}m\d{2}s)'
    r'(?: \((?P<numero>[2-9]|[1-9]\d+)\))?\.sqlite3\Z'
)

MINIMO_DE_COPIAS = 3
COPIAS_DO_DIA_ATUAL = 3
DIAS_GUARDADOS = timedelta(days=30)


def ler_data_da_copia(nome):
    """Devolve (data, número), ou (None, 0) se o nome não for de uma cópia."""
    partes = NOME_DA_COPIA.fullmatch(nome)
    if not partes:
        return None, 0
    try:
        data = datetime.strptime(partes['data'], FORMATO_DA_DATA).astimezone(UTC)
    except (ValueError, OSError, OverflowError):
        # Data que não existe ou é antiga demais para o Windows.
        return None, 0
    return data, int(partes['numero'] or 1)


def ler_computador_da_copia(nome):
    """None nas cópias da versão 1."""
    partes = NOME_DA_COPIA.fullmatch(nome)
    return partes and partes['computador']


def dar_nome_definitivo(temporario, pasta, computador, agora):
    """Nunca substitui uma cópia existente."""
    titulo = f'OfflineCashflow - {computador} - {agora.astimezone().strftime(FORMATO_DA_DATA)}'
    numero = 1
    while True:
        sufixo = f' ({numero})' if numero > 1 else ''
        destino = pasta / f'{titulo}{sufixo}.sqlite3'
        if not destino.exists():
            try:
                temporario.rename(destino)
                return destino
            except FileExistsError:
                pass  # outro programa criou o arquivo neste instante
        numero += 1


def apagar_copias_antigas(pasta, linhagem, computador, agora):
    """Mantém as 3 mais novas, até 3 de hoje e a última de cada dia dos últimos 30 dias."""
    hoje = agora.astimezone().date()
    dias_guardados = set()
    copias_validas = 0
    guardadas_hoje = 0
    for data, _, caminho in _listar_copias(pasta):
        if data > agora or ler_computador_da_copia(caminho.name) != computador:
            continue
        # As mais novas só contam se estiverem inteiras.
        conferir_tudo = copias_validas < MINIMO_DE_COPIAS
        if not _pertence_a_esta_base(caminho, linhagem, conferir_tudo):
            continue
        copias_validas += 1
        dia = data.astimezone().date()
        entre_as_mais_novas = copias_validas <= MINIMO_DE_COPIAS
        cabe_no_dia_atual = dia == hoje and guardadas_hoje < COPIAS_DO_DIA_ATUAL
        ultima_do_dia = hoje - dia < DIAS_GUARDADOS and dia not in dias_guardados
        if entre_as_mais_novas or cabe_no_dia_atual or ultima_do_dia:
            dias_guardados.add(dia)
            guardadas_hoje += dia == hoje
        else:
            caminho.unlink()


def listar_ultima_de_cada_computador(pasta, computador):
    """(etiqueta, data, caminho) de cada um dos outros computadores."""
    ultimas = {}
    for data, _, caminho in _listar_copias(pasta):
        etiqueta = ler_computador_da_copia(caminho.name)
        if etiqueta and etiqueta != computador:
            ultimas.setdefault(etiqueta, (etiqueta, data, caminho))
    return list(ultimas.values())


def _listar_copias(pasta):
    """Da mais nova para a mais antiga."""
    copias = []
    for caminho in pasta.iterdir():
        if caminho.is_symlink() or not caminho.is_file():
            continue
        data, numero = ler_data_da_copia(caminho.name)
        if data is not None:
            copias.append((data, numero, caminho))
    return sorted(copias, reverse=True)


def _pertence_a_esta_base(caminho, linhagem, conferir_tudo):
    """False se o arquivo não puder ser lido, para nunca apagar um que não foi conferido."""
    if not conferir_tudo:
        identificacao = ler_identificacao(caminho)
        return identificacao is not None and identificacao['linhagem'] == linhagem
    try:
        return ler_banco(caminho, verificar_integridade=True)['linhagem'] == linhagem
    except (OSError, ErroDeArmazenamento):
        return False

"""Vetor de versões, para comparar cópias feitas em computadores diferentes.

Cada computador tem um número, que só cresce quando ele grava:

    {'notebook': 1766788000000, 'escritorio': 1766790000000}

Uma cópia contém a outra se todos os seus números são iguais ou maiores. Se cada uma tem algum
número maior, elas divergiram.
"""

IGUAL = 'igual'
MAIS_NOVO = 'mais_novo'
MAIS_ANTIGO = 'mais_antigo'
DIVERGENTE = 'divergente'
OUTRA_BASE = 'outra_base'


def avancar(versoes, computador, agora):
    """Usa o relógio (ms) para o número não se repetir depois de restaurar uma cópia antiga."""
    relogio = int(agora.timestamp() * 1000)
    return versoes | {computador: max(versoes.get(computador, 0) + 1, relogio)}


def juntar(versoes, outras):
    return {nome: max(versoes.get(nome, 0), outras.get(nome, 0)) for nome in versoes | outras}


def comparar(outras, versoes):
    """Situação de `outras` em relação a `versoes`."""
    tem_a_mais = any(numero > versoes.get(nome, 0) for nome, numero in outras.items())
    tem_a_menos = any(numero > outras.get(nome, 0) for nome, numero in versoes.items())
    if tem_a_mais and tem_a_menos:
        return DIVERGENTE
    if tem_a_mais:
        return MAIS_NOVO
    return MAIS_ANTIGO if tem_a_menos else IGUAL

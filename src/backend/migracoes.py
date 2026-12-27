"""Migrações do formato do arquivo, uma por versão.

Para mudar o formato: aumente VERSAO_DOS_DADOS, escreva a migração da versão anterior e teste com
um arquivo antigo. Aplique sempre em uma cópia, nunca no original.
"""

import json


def _da_1_para_a_2(banco):
    """Acrescenta o vetor de versões (versoes.py)."""
    banco.execute("ALTER TABLE estado_app ADD COLUMN versoes TEXT NOT NULL DEFAULT '{}'")
    revisao, texto = banco.execute('SELECT revisao, dados FROM estado_app').fetchone()
    dados = json.loads(texto) | {'versao': 2}
    # A versão 1 não registrava o computador de cada gravação.
    versoes = {'versao-1': revisao}
    banco.execute(
        'UPDATE estado_app SET versoes=?, dados=?',
        (json.dumps(versoes), json.dumps(dados, ensure_ascii=False, separators=(',', ':'))),
    )


MIGRACOES = {1: _da_1_para_a_2}


def atualizar(banco, versao_final):
    banco.isolation_level = None  # a transação é aberta e fechada aqui
    banco.execute('BEGIN IMMEDIATE')
    try:
        versao = banco.execute('PRAGMA user_version').fetchone()[0]
        while versao < versao_final:
            MIGRACOES[versao](banco)
            versao += 1
            banco.execute(f'PRAGMA user_version={versao}')
        banco.execute('COMMIT')
    except BaseException:
        banco.execute('ROLLBACK')
        raise

"""SQLite com uma só linha: a base inteira é um JSON, trocado de uma vez a cada gravação."""

import json
import os
import re
import sqlite3
import uuid
from contextlib import closing, contextmanager, suppress
from datetime import UTC, datetime

from backend.erros import ErroDeArmazenamento
from backend.migracoes import atualizar
from backend.validacao import VERSAO_DOS_DADOS, validar_dados

IDENTIFICACAO_DO_APP = 0x4F434644  # "OCFD"
VERSAO_DO_BANCO = VERSAO_DOS_DADOS

TAMANHO_MAXIMO_DO_BANCO = 100 * 1024 * 1024
TAMANHO_MAXIMO_DOS_DADOS = TAMANHO_MAXIMO_DO_BANCO // 2

CRIAR_TABELA = """
    CREATE TABLE estado_app (
        registro_unico INTEGER PRIMARY KEY CHECK(registro_unico=1),
        linhagem TEXT NOT NULL,
        revisao INTEGER NOT NULL,
        atualizado_em TEXT NOT NULL,
        dados TEXT NOT NULL,
        versoes TEXT NOT NULL
    )
"""


def agora_em_utc():
    return datetime.now(UTC)


def codificar_dados(dados):
    validar_dados(dados)
    try:
        texto = json.dumps(dados, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    except (ValueError, TypeError) as erro:
        raise ErroDeArmazenamento('Os dados não puderam ser convertidos para o formato da base.') from erro
    if len(texto.encode('utf-8')) > TAMANHO_MAXIMO_DOS_DADOS:
        raise ErroDeArmazenamento('A base excede o tamanho suportado por esta versão.')
    return texto


def conectar(caminho, *, somente_leitura=False):
    destino = caminho.resolve().as_uri() + '?mode=ro' if somente_leitura else str(caminho)
    banco = sqlite3.connect(destino, timeout=5, uri=somente_leitura)
    # O arquivo pode vir de outro computador: impede que o esquema dele execute funções.
    banco.execute('PRAGMA trusted_schema=OFF')
    return banco


def criar_banco(caminho, dados):
    """A linhagem identifica a base e acompanha todas as suas cópias."""
    texto = codificar_dados(dados)
    linhagem = uuid.uuid4().hex
    with closing(conectar(caminho)) as banco, banco:
        banco.execute(f'PRAGMA application_id={IDENTIFICACAO_DO_APP}')
        banco.execute(f'PRAGMA user_version={VERSAO_DO_BANCO}')
        banco.execute(CRIAR_TABELA)
        banco.execute(
            'INSERT INTO estado_app VALUES (1, ?, 0, ?, ?, ?)',
            (linhagem, agora_em_utc().isoformat(), texto, '{}'),
        )


def ler_banco(caminho, *, verificar_integridade=False):
    if not caminho.is_file() or caminho.stat().st_size > TAMANHO_MAXIMO_DO_BANCO:
        raise ErroDeArmazenamento('O arquivo não foi encontrado ou é grande demais para abrir.')
    try:
        with closing(conectar(caminho, somente_leitura=True)) as banco:
            _conferir_arquivo(banco, verificar_integridade)
            linha = banco.execute(
                'SELECT linhagem, revisao, atualizado_em, dados, versoes '
                'FROM estado_app WHERE registro_unico=1'
            ).fetchone()
        if not linha:
            raise ErroDeArmazenamento('Este arquivo não contém dados de trabalho.')
        linhagem, revisao, atualizado, texto, versoes = linha
        linhagem_valida = re.fullmatch(r'[0-9a-f]{32}', linhagem)
        if not linhagem_valida or type(revisao) is not int or revisao < 0:
            raise ErroDeArmazenamento('A identificação da base é inválida.')
        datetime.fromisoformat(atualizado)
        dados = json.loads(texto)
        validar_dados(dados)
        return {
            'linhagem': linhagem,
            'revisao': revisao,
            'atualizado_em': atualizado,
            'dados': dados,
            'versoes': _ler_versoes(versoes),
        }
    except (sqlite3.Error, ValueError, TypeError) as erro:
        raise ErroDeArmazenamento('Não foi possível ler estes dados. Tente abrir outro backup.') from erro


def _ler_versoes(texto):
    versoes = json.loads(texto)
    if not isinstance(versoes, dict) or not all(type(numero) is int for numero in versoes.values()):
        raise ErroDeArmazenamento('A identificação da base é inválida.')
    return versoes


def ler_identificacao(caminho):
    """Não carrega os dados. Devolve None se o arquivo não puder ser lido."""
    try:
        with closing(conectar(caminho, somente_leitura=True)) as banco:
            _conferir_arquivo(banco, verificar_integridade=False)
            linhagem, versoes = banco.execute('SELECT linhagem, versoes FROM estado_app').fetchone()
        return {'linhagem': linhagem, 'versoes': _ler_versoes(versoes)}
    except (OSError, sqlite3.Error, ValueError, TypeError, ErroDeArmazenamento):
        return None


def ler_versao(caminho):
    """Versão do formato do arquivo, não o vetor de versões."""
    try:
        with closing(conectar(caminho, somente_leitura=True)) as banco:
            _conferir_aplicativo(banco)
            return banco.execute('PRAGMA user_version').fetchone()[0]
    except sqlite3.Error as erro:
        raise ErroDeArmazenamento('Não foi possível ler estes dados. Tente abrir outro backup.') from erro


def _conferir_aplicativo(banco):
    if banco.execute('PRAGMA application_id').fetchone()[0] != IDENTIFICACAO_DO_APP:
        raise ErroDeArmazenamento('Este arquivo não é um backup do Offline Cashflow.')


def _conferir_arquivo(banco, verificar_integridade):
    _conferir_aplicativo(banco)
    versao = banco.execute('PRAGMA user_version').fetchone()[0]
    if versao > VERSAO_DO_BANCO:
        raise ErroDeArmazenamento(
            'Este arquivo foi criado em uma versão mais nova do aplicativo. '
            'Atualize o aplicativo para abri-lo.'
        )
    if versao != VERSAO_DO_BANCO:
        raise ErroDeArmazenamento('Este arquivo é de uma versão anterior e precisa ser atualizado.')
    if verificar_integridade and banco.execute('PRAGMA quick_check').fetchall() != [('ok',)]:
        raise ErroDeArmazenamento('Este backup está danificado. Escolha outro backup.')


def gravar_no_disco(caminho):
    """fsync, para o arquivo resistir a uma queda de energia."""
    with caminho.open('r+b') as arquivo:
        os.fsync(arquivo.fileno())


def copiar_banco(origem, destino, *, atualizar_formato=False):
    """Usa o backup do SQLite, que funciona com o banco em uso. A origem não é alterada."""
    with (
        closing(conectar(origem, somente_leitura=True)) as banco_de_origem,
        closing(conectar(destino)) as banco_de_destino,
    ):
        banco_de_origem.backup(banco_de_destino)
        if atualizar_formato:
            atualizar(banco_de_destino, VERSAO_DO_BANCO)
    gravar_no_disco(destino)
    return ler_banco(destino, verificar_integridade=True)


def atualizar_versoes(caminho, versoes):
    """Só para arquivos que ainda não estão em uso."""
    with closing(conectar(caminho)) as banco, banco:
        banco.execute('UPDATE estado_app SET versoes=?', (json.dumps(versoes),))


@contextmanager
def arquivo_temporario(pasta, nome):
    """Caminho para gravar antes da troca. Se algo falhar, o arquivo definitivo fica intacto."""
    caminho = pasta / f'{nome}-{uuid.uuid4().hex}.partial'
    try:
        yield caminho
    finally:
        with suppress(OSError):
            caminho.unlink(missing_ok=True)


def contar_registros(dados):
    parcelas = [parcela for servico in dados['servicos'] for parcela in servico['parcelas']]
    return {
        'orcamentos': len(dados['orcamentos']),
        'servicos': len(dados['servicos']),
        'parcelas': len(parcelas),
        'recebimentos': sum(len(parcela['recebimentos']) for parcela in parcelas),
        'retiradas': len(dados['retiradas']),
        'contas': len(dados['contas']),
    }

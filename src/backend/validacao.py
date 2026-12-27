"""Estrutura da base. A ordem das conferências define qual mensagem o usuário vê."""

import re

from backend.erros import ErroDeArmazenamento
from backend.regras import eh_data

VERSAO_DOS_DADOS = 2
COLECOES = ('clientes', 'contas', 'orcamentos', 'servicos', 'retiradas', 'contasAPagar', 'movimentacoes')

# Letra dos códigos, como em Q-0001.
PREFIXOS = {
    'c': 'clientes',
    'a': 'contas',
    'q': 'orcamentos',
    's': 'servicos',
    'w': 'retiradas',
    'p': 'contasAPagar',
    'm': 'movimentacoes',
}

QUANTIDADE_DE_CUSTOS = 4
QUANTIDADE_DE_SOCIOS = 2
MAIOR_VALOR_EM_CENTAVOS = 10**14
MAIOR_MEDIDA_EM_METROS = 9999


def criar_dados_vazios():
    return {
        'versao': VERSAO_DOS_DADOS,
        'proximosCodigos': {prefixo: 1 for prefixo in PREFIXOS},
        **{colecao: [] for colecao in COLECOES},
    }


def validar_dados(dados):
    _validar_versao(dados)
    codigos = {colecao: _validar_codigos(dados, colecao) for colecao in COLECOES}
    _validar_contadores(dados, codigos)

    for conta in dados['contas']:
        _validar_valor(conta.get('saldoInicial'), aceita_negativo=True)
        _validar_valor(conta.get('saldoExtrato'), opcional=True, aceita_negativo=True)
    for registro in [*dados['orcamentos'], *dados['servicos']]:
        _validar_proposta(registro, codigos)
    orcamentos_com_servico = set()
    for servico in dados['servicos']:
        _validar_servico(servico, codigos, orcamentos_com_servico)
    for retirada in dados['retiradas']:
        _validar_valor(retirada.get('valor'))
        _validar_ligacao(retirada.get('conta'), codigos['contas'])
    for despesa in dados['contasAPagar']:
        _validar_despesa(despesa, codigos)
    for movimentacao in dados['movimentacoes']:
        _validar_movimentacao(movimentacao, codigos)
    _validar_tipos_de_item(dados.get('tiposDeItem'))
    _validar_empresa(dados)


def _validar_versao(dados):
    if not isinstance(dados, dict) or dados.get('versao') != VERSAO_DOS_DADOS:
        raise ErroDeArmazenamento('Escolha uma base compatível com esta versão do aplicativo.')


def _validar_codigos(dados, colecao):
    registros = dados.get(colecao)
    if not isinstance(registros, list):
        raise ErroDeArmazenamento('Os dados têm uma lista de registros incompleta ou inválida.')
    codigos = set()
    for registro in registros:
        codigo = registro.get('id') if isinstance(registro, dict) else None
        if not isinstance(codigo, str) or not codigo or codigo in codigos:
            raise ErroDeArmazenamento('Há cadastros duplicados ou incompletos nesses dados.')
        codigos.add(codigo)
    return codigos


def _validar_contadores(dados, codigos):
    contadores = dados.get('proximosCodigos')
    if not isinstance(contadores, dict):
        raise ErroDeArmazenamento('Os dados estão incompletos. Escolha outro arquivo.')
    for prefixo, colecao in PREFIXOS.items():
        proximo = contadores.get(prefixo)
        formato = f'{prefixo.upper()}-[0-9]+'
        numeros = [int(codigo[2:]) for codigo in codigos[colecao] if re.fullmatch(formato, codigo)]
        if type(proximo) is not int or proximo <= max(numeros, default=0):
            raise ErroDeArmazenamento('Alguns registros estão inconsistentes. Escolha outro arquivo.')


def _validar_valor(valor, *, opcional=False, aceita_negativo=False):
    """Dinheiro é sempre um inteiro, em centavos."""
    if opcional and valor is None:
        return
    # isinstance aceitaria True.
    if type(valor) is not int or abs(valor) > MAIOR_VALOR_EM_CENTAVOS or (valor < 0 and not aceita_negativo):
        raise ErroDeArmazenamento('A base contém um valor monetário inválido.')


def _validar_ligacao(codigo, codigos_existentes, *, opcional=False):
    if opcional and not codigo:
        return
    if not isinstance(codigo, str) or codigo not in codigos_existentes:
        raise ErroDeArmazenamento('A base contém um vínculo para um registro inexistente.')


def _validar_despesa(despesa, codigos):
    _validar_valor(despesa.get('valor'), opcional=True)
    pagamentos = despesa.get('pagamentos', [])
    if not isinstance(pagamentos, list) or not all(isinstance(item, dict) for item in pagamentos):
        raise ErroDeArmazenamento('Há uma despesa com pagamentos em formato incompatível.')
    for pagamento in pagamentos:
        _validar_valor(pagamento.get('valor'))
        _validar_ligacao(pagamento.get('conta'), codigos['contas'])


def _validar_movimentacao(movimentacao, codigos):
    """`origem` vazia é dinheiro que veio de fora."""
    _validar_valor(movimentacao.get('valor'))
    _validar_ligacao(movimentacao.get('destino'), codigos['contas'])
    _validar_ligacao(movimentacao.get('origem'), codigos['contas'], opcional=True)
    if movimentacao.get('origem') == movimentacao.get('destino'):
        raise ErroDeArmazenamento('Há uma movimentação com a mesma conta na saída e na entrada.')


def _validar_proposta(registro, codigos):
    """Parte comum a orçamentos e serviços."""
    eh_servico = 'parcelas' in registro
    _validar_ligacao(registro.get('cliente'), codigos['clientes'], opcional=True)
    if not registro.get('cliente') and not registro.get('nomeCliente'):
        raise ErroDeArmazenamento('Há um orçamento ou serviço sem cliente identificado.')
    _validar_valor(registro.get('valor'), opcional=not eh_servico)
    if registro.get('itens') is not None:
        _validar_itens(registro, eh_servico)
    custos = registro.get('custos')
    if not isinstance(custos, list) or len(custos) != QUANTIDADE_DE_CUSTOS:
        raise ErroDeArmazenamento('Há um orçamento ou serviço com custos em formato incompatível.')
    for custo in custos:
        _validar_valor(custo, opcional=True)


def _validar_itens(registro, eh_servico):
    itens = registro['itens']
    if not isinstance(itens, list):
        raise ErroDeArmazenamento('A lista de itens do orçamento está incompleta.')
    for item in itens:
        _validar_item(item)
    precos = [item['centavos'] for item in itens if item.get('centavos') is not None]
    if registro.get('valor') != (sum(precos) if precos else None):
        raise ErroDeArmazenamento('O valor do orçamento precisa corresponder à soma dos itens.')
    falta_preco = not itens or len(precos) != len(itens)
    if eh_servico and falta_preco:
        raise ErroDeArmazenamento('Preencha os valores de todos os itens antes de criar o serviço.')


def _validar_tipos_de_item(tipos):
    if tipos is None:
        return
    validos = isinstance(tipos, list) and all(isinstance(tipo, str) and tipo.strip() for tipo in tipos)
    if not validos or len(set(tipos)) != len(tipos):
        raise ErroDeArmazenamento('A lista de tipos de peça ou serviço está em formato incompatível.')


def _validar_empresa(dados):
    if not isinstance(dados.get('empresa', ''), str):
        raise ErroDeArmazenamento('O nome da empresa está em formato incompatível.')
    socios = dados.get('socios')
    if socios is None:
        return
    validos = isinstance(socios, list) and all(isinstance(nome, str) and nome.strip() for nome in socios)
    if not validos or len(socios) != QUANTIDADE_DE_SOCIOS or len(set(socios)) != len(socios):
        raise ErroDeArmazenamento('Informe dois sócios com nomes diferentes.')


def _validar_item(item):
    if not isinstance(item, dict) or not isinstance(item.get('nome'), str) or not item['nome'].strip():
        raise ErroDeArmazenamento('Informe o nome de cada peça ou serviço.')
    if not isinstance(item.get('tipo', ''), str):
        raise ErroDeArmazenamento('Confira o tipo dos itens do orçamento.')
    for medida in (item.get('largura'), item.get('altura')):
        if medida is None:
            continue
        if type(medida) not in (float, int) or not 0 < medida <= MAIOR_MEDIDA_EM_METROS:
            raise ErroDeArmazenamento('Confira as medidas dos itens do orçamento.')
    _validar_valor(item.get('centavos'), opcional=True)


def _validar_servico(servico, codigos, orcamentos_com_servico):
    _validar_valor(servico.get('valorFixoEmpresa'), opcional=True)
    _validar_valor(servico.get('valorFixoPrimeiroSocio'), opcional=True)
    orcamento = servico.get('orcamento')
    _validar_ligacao(orcamento, codigos['orcamentos'], opcional=True)
    if orcamento:
        if orcamento in orcamentos_com_servico:
            raise ErroDeArmazenamento('Há mais de um serviço vinculado ao mesmo orçamento.')
        orcamentos_com_servico.add(orcamento)
    _validar_ligacao(servico.get('conta'), codigos['contas'], opcional=True)
    _validar_outras_contas_do_custo(servico, codigos)
    parcelas = servico.get('parcelas')
    if not isinstance(parcelas, list):
        raise ErroDeArmazenamento('Há um serviço com parcelas em formato incompatível.')
    for parcela in parcelas:
        _validar_parcela(parcela, codigos)
    _validar_cancelamento(servico, codigos)


def _validar_outras_contas_do_custo(servico, codigos):
    """A conta do serviço paga o restante do custo."""
    partes = servico.get('outrasContasDoCusto')
    if partes is None:
        return
    if not isinstance(partes, list) or not all(isinstance(parte, dict) for parte in partes):
        raise ErroDeArmazenamento('Há um serviço com a divisão do custo em formato incompatível.')
    for parte in partes:
        _validar_valor(parte.get('valor'))
        _validar_ligacao(parte.get('conta'), codigos['contas'])
    contas = [servico.get('conta'), *(parte['conta'] for parte in partes)]
    if partes and (not servico.get('conta') or len(set(contas)) != len(contas)):
        raise ErroDeArmazenamento('Há um serviço com a mesma conta repetida na divisão do custo.')
    custo = sum(valor or 0 for valor in servico['custos'])
    if sum(parte['valor'] for parte in partes) > custo:
        raise ErroDeArmazenamento('Há um serviço em que as outras contas pagaram mais do que o custo.')


def _validar_cancelamento(servico, codigos):
    cancelamento = servico.get('cancelamento')
    if cancelamento is None:
        return
    if not isinstance(cancelamento, dict) or servico.get('situacao') != 'Cancelado':
        raise ErroDeArmazenamento('Há um serviço com o cancelamento em formato incompatível.')
    _validar_data(cancelamento.get('data'))
    _validar_valor(cancelamento.get('custoGasto'))
    if cancelamento['custoGasto'] > sum(valor or 0 for valor in servico['custos']):
        raise ErroDeArmazenamento('Há um serviço cancelado com gasto maior do que o custo.')
    devolucao = cancelamento.get('devolucao')
    if devolucao is None:
        return
    if not isinstance(devolucao, dict):
        raise ErroDeArmazenamento('Há uma devolução em formato incompatível.')
    _validar_data(devolucao.get('data'))
    _validar_valor(devolucao.get('valor'))
    _validar_ligacao(devolucao.get('conta'), codigos['contas'])
    recebido = sum(item['valor'] for parcela in servico['parcelas'] for item in parcela['recebimentos'])
    if devolucao['valor'] > recebido:
        raise ErroDeArmazenamento('Há uma devolução maior do que o valor recebido do cliente.')


def _validar_data(texto):
    if not eh_data(texto):
        raise ErroDeArmazenamento('A base contém uma data inválida.')


def _validar_parcela(parcela, codigos):
    if not isinstance(parcela, dict) or not isinstance(parcela.get('recebimentos'), list):
        raise ErroDeArmazenamento('Há uma parcela com histórico incompatível.')
    _validar_valor(parcela.get('valor'))
    for recebimento in parcela['recebimentos']:
        if not isinstance(recebimento, dict):
            raise ErroDeArmazenamento('Há um recebimento em formato incompatível.')
        _validar_valor(recebimento.get('valor'))
        _validar_ligacao(recebimento.get('conta'), codigos['contas'])

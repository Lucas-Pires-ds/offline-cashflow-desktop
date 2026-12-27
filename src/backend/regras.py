"""Regras de cada registro: datas, situações e valores.

validacao.py confere a estrutura, sem a qual a base nem abre. Estas valem para o que mudou e para
backups restaurados: um registro antigo com problema não impede novos lançamentos.
"""

import re
from datetime import date

from backend.erros import ErroDeArmazenamento

# Iguais às de src/frontend/scripts/core/constantes.js. Um teste confere.
SITUACOES_DO_ORCAMENTO = ('Em orçamento', 'Enviado', 'Fechado', 'Cancelado', 'Perdido')
SITUACOES_DO_SERVICO = ('A iniciar', 'Material comprado', 'Execução agendada', 'Concluído', 'Cancelado')
SOCIOS_INICIAIS = ('Sócio 1', 'Sócio 2')
CONDICAO_DE_RECEBIMENTO = re.compile(r'À vista|Sinal \+ 50%|[2-9]x|1[0-2]x')
MES = re.compile(r'\d{4}-(0[1-9]|1[0-2])')


def validar_regras(dados, anteriores=None):
    """Com `anteriores`, pula os registros que não mudaram."""
    for colecao, conferir in CONFERENCIAS.items():
        antes = {registro['id']: registro for registro in (anteriores or {}).get(colecao, [])}
        for registro in dados[colecao]:
            if antes.get(registro['id']) == registro:
                continue
            problema = conferir(registro, dados)
            if problema:
                raise ErroDeArmazenamento(f'{_descrever(colecao, registro, dados)}: {problema}.')


def _descrever(colecao, registro, dados):
    if colecao in ('orcamentos', 'servicos'):
        nomes = {cliente['id']: cliente.get('nome') for cliente in dados['clientes']}
        cliente = nomes.get(registro.get('cliente')) or registro.get('nomeCliente') or 'cliente não informado'
        return f'{"Orçamento" if colecao == "orcamentos" else "Serviço"} de {cliente}'
    rotulo, campo = {
        'clientes': ('Cliente', 'nome'),
        'contas': ('Conta', 'nome'),
        'contasAPagar': ('Despesa', 'descricao'),
        'retiradas': ('Retirada de', 'socio'),
        'movimentacoes': ('Movimentação', 'descricao'),
    }[colecao]
    return f'{rotulo} {registro.get(campo) or "sem nome"}'


def eh_data(texto):
    try:
        return date.fromisoformat(texto).isoformat() == texto
    except (TypeError, ValueError):
        return False


def _problema_na_data(registro, campo, nome, *, opcional=False):
    valor = registro.get(campo)
    if (opcional and valor in (None, '')) or eh_data(valor):
        return None
    return f'{nome} não foi informada' if valor in (None, '') else f'{nome} não existe no calendário'


def _tem_texto(valor):
    return isinstance(valor, str) and bool(valor.strip())


def _eh_percentual(valor):
    return valor is None or (type(valor) in (int, float) and 0 <= valor <= 100)


def _conferir_cliente(cliente, _):
    return None if _tem_texto(cliente.get('nome')) else 'o nome está vazio'


def _conferir_conta(conta, _):
    if not _tem_texto(conta.get('nome')):
        return 'o nome está vazio'
    return _problema_na_data(conta, 'dataSaldoInicial', 'a data do saldo inicial')


def _conferir_orcamento(orcamento, _):
    if orcamento.get('situacao') not in SITUACOES_DO_ORCAMENTO:
        return 'a situação não é uma das opções'
    if not _eh_percentual(orcamento.get('margem')):
        return 'a margem precisa ficar entre 0% e 100%'
    return _problema_na_data(orcamento, 'data', 'a data', opcional=True)


def _conferir_servico(servico, _):
    if servico.get('situacao') not in SITUACOES_DO_SERVICO:
        return 'a situação não é uma das opções'
    for campo in ('percentualEmpresa', 'percentualPrimeiroSocio'):
        if not _eh_percentual(servico.get(campo)):
            return 'a divisão do lucro precisa ficar entre 0% e 100%'
    ativo = servico['situacao'] != 'Cancelado' and not servico.get('cadastroPendente')
    problema = _problema_na_data(servico, 'data', 'a data do serviço', opcional=not ativo)
    if problema:
        return problema
    if ativo:
        falta = _o_que_falta_no_servico(servico)
        if falta:
            return f'falta informar {falta}'
    for numero, parcela in enumerate(servico['parcelas'], 1):
        problema = _problema_na_parcela(parcela)
        if problema:
            return f'na parcela {numero}, {problema}'
    return None


def _o_que_falta_no_servico(servico):
    """Só um serviço completo entra no caixa. Os incompletos têm `cadastroPendente`."""
    if not servico.get('conta'):
        return 'a conta de saída do custo'
    if not CONDICAO_DE_RECEBIMENTO.fullmatch(str(servico.get('condicaoRecebimento'))):
        return 'a condição de recebimento'
    partes = (
        ('percentualEmpresa', 'valorFixoEmpresa'),
        ('percentualPrimeiroSocio', 'valorFixoPrimeiroSocio'),
    )
    if any(servico.get(percentual) is None and servico.get(fixo) is None for percentual, fixo in partes):
        return 'a divisão do lucro'
    return 'os custos' if None in servico['custos'] else None


def _problema_na_parcela(parcela):
    problema = _problema_na_data(parcela, 'vencimento', 'a data de vencimento') or _problema_na_data(
        parcela, 'vencimentoRevisado', 'a nova data de vencimento', opcional=True
    )
    if problema:
        return problema
    for recebimento in parcela['recebimentos']:
        problema = _problema_na_data(recebimento, 'data', 'a data do recebimento')
        if problema:
            return problema
    if sum(recebimento['valor'] for recebimento in parcela['recebimentos']) > parcela['valor']:
        return 'o total recebido é maior do que o valor'
    return None


def _conferir_retirada(retirada, dados):
    if retirada.get('socio') not in (dados.get('socios') or SOCIOS_INICIAIS):
        return 'o sócio não está cadastrado'
    if not isinstance(retirada.get('mesReferencia'), str) or not MES.fullmatch(retirada['mesReferencia']):
        return 'o mês de referência não existe'
    return _problema_na_data(retirada, 'data', 'a data')


def _conferir_despesa(despesa, _):
    if not _tem_texto(despesa.get('descricao')):
        return 'a descrição está vazia'
    problema = _problema_na_data(despesa, 'vencimento', 'a data de vencimento', opcional=True)
    if problema:
        return problema
    pagamentos = despesa.get('pagamentos', [])
    for pagamento in pagamentos:
        problema = _problema_na_data(pagamento, 'data', 'a data do pagamento')
        if problema:
            return problema
    if sum(pagamento['valor'] for pagamento in pagamentos) > (despesa.get('valor') or 0):
        return 'o total pago é maior do que o valor'
    return None


def _conferir_movimentacao(movimentacao, _):
    return _problema_na_data(movimentacao, 'data', 'a data')


CONFERENCIAS = {
    'clientes': _conferir_cliente,
    'contas': _conferir_conta,
    'orcamentos': _conferir_orcamento,
    'servicos': _conferir_servico,
    'retiradas': _conferir_retirada,
    'contasAPagar': _conferir_despesa,
    'movimentacoes': _conferir_movimentacao,
}

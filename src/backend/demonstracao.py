"""Empresa fictícia com dois anos de história e um exemplo de cada situação.

As datas são relativas a hoje, para o painel sempre ter atrasos, vencimentos e previsão.
"""

from datetime import date, timedelta

from backend.armazenamento import ARQUIVO_DE_CONFIGURACAO, NOME_DO_BANCO, SUFIXOS_AUXILIARES, Armazenamento
from backend.validacao import PREFIXOS, criar_dados_vazios

PASTA_DA_DEMONSTRACAO = 'demonstracao'

BANCO, DIGITAL, CAIXA = 'A-0001', 'A-0002', 'A-0003'
SOCIOS = ['Marina', 'Rafael']
# Sem contar o mês atual.
MESES_DE_HISTORIA = 23
DIAS_DA_PREVISAO = 30

# Os telefones usam o DDD 00, que não existe.
CLIENTES = [
    ('Café Aurora', 'Vila Aurora'),
    ('Clínica Bem Viver', 'Monte Claro'),
    ('Escola Pequeno Mundo', 'Porto Sereno'),
    ('Escritório Monte Azul', 'Monte Claro'),
    ('Livraria Entrelinhas', 'Vila Aurora'),
    ('Padaria Estrela', 'Porto Sereno'),
    ('Pousada das Dunas', 'Porto Sereno'),
    ('Studio Compasso', 'Monte Claro'),
    ('Academia Movimento', 'Vila Aurora'),
    ('Floricultura Jasmim', 'Porto Sereno'),
    ('Mercado do Bairro', 'Monte Claro'),
    ('Restaurante Varanda', 'Vila Aurora'),
    ('Hotel Mirante', 'Porto Sereno'),
    ('Espaço Coworking 42', 'Monte Claro'),
    ('Pet Shop Patinhas', 'Vila Aurora'),
    ('Ótica Clara Visão', 'Monte Claro'),
    ('Sorveteria Polar', 'Porto Sereno'),
    ('Barbearia Navalha', 'Vila Aurora'),
    ('Galeria Traço Livre', 'Monte Claro'),
    ('Farmácia Boa Hora', 'Porto Sereno'),
    ('Escola de Música Acorde', 'Vila Aurora'),
    ('Cervejaria do Porto', 'Porto Sereno'),
    ('Consultório Raiz', 'Monte Claro'),
    ('Papelaria Origami', 'Vila Aurora'),
]

# Itens: (nome, tipo, largura, altura, valor), em reais.
# Custos: materiais, mão de obra, deslocamento e outros.
TRABALHOS = [
    ([('Balcão de atendimento', 'Fabricação', 2.4, 1.1, 4200)], (1500, 700, 80, 0)),
    (
        [('Divisória para sala', 'Fabricação', 3.2, 2.6, 4700), ('Montagem', 'Instalação', None, None, 900)],
        (1950, 850, 120, 90),
    ),
    ([('Projeto da recepção', 'Projeto', None, None, 3800)], (300, 1450, 140, 0)),
    ([('Painel de sinalização', 'Fabricação', 1.8, 0.9, 2350)], (820, 380, 60, 0)),
    ([('Estantes sob medida', 'Fabricação', 2.0, 2.2, 6400)], (2450, 1100, 90, 0)),
    ([('Manutenção preventiva', 'Manutenção', None, None, 1800)], (260, 540, 70, 0)),
    ([('Reparo do mobiliário', 'Reparo', None, None, 1250)], (310, 280, 40, 0)),
    (
        [
            ('Instalação de prateleiras', 'Instalação', 1.5, 0.3, 1650),
            ('Visita técnica', None, None, None, 200),
        ],
        (520, 410, 60, 0),
    ),
    (
        [
            ('Reforma completa', 'Projeto', None, None, 5200),
            ('Móveis da reforma', 'Fabricação', None, None, 4600),
        ],
        (3600, 1900, 240, 150),
    ),
]
# Só em RECENTES, que os numera depois dos de cima.
TRABALHOS_GRANDES = [
    ([('Mobiliário completo da loja', 'Fabricação', None, None, 36000)], (13000, 5800, 720, 640)),
    ([('Móveis do auditório', 'Fabricação', None, None, 16000)], (5800, 2600, 320, 240)),
]
CONDICOES = ['À vista', '2x', 'Sinal + 50%', '3x', '2x']

# MOVIMENTO_DO_MES é um percentual, aplicado à quantidade de serviços e aos preços.
SERVICOS_POR_MES = 20
MOVIMENTO_DO_MES = [82, 90, 104, 97, 110, 101, 88, 106, 115, 109, 124, 132]

# Parcelas: (vencimento, recebido, novo vencimento), em dias a partir de hoje.
# `recebido` é em reais, TUDO ou zero.
TUDO = -1
RECENTES = [
    # cliente, dias, situação, trabalho, parcelas
    (7, -17, 'Concluído', 5, [(-17, TUDO, None), (13, 0, None)]),
    (19, -18, 'Concluído', 9, [(-18, TUDO, None), (12, 0, None)]),  # paga 3 dias depois da compra da serra
    (20, -10, 'Concluído', 10, [(-10, TUDO, None), (20, 0, None)]),
    (5, -12, 'Concluído', 6, [(-12, 0, None), (18, 0, None)]),  # primeira parcela em atraso
    (2, -9, 'Concluído', 4, [(-9, TUDO, None), (-2, 1200, None), (28, 0, None)]),  # parcial em atraso
    (11, -6, 'Concluído', 7, [(-6, TUDO, None)]),
    (8, 0, 'Concluído', 3, [(0, TUDO, None), (30, 0, None)]),
    (0, 3, 'Execução agendada', 1, [(2, 1000, None), (33, 0, None)]),  # parcial a vencer
    (9, 7, 'Execução agendada', 0, [(5, 0, None), (35, 0, None), (65, 0, None)]),
    (3, 11, 'Material comprado', 8, [(-4, 0, 9), (22, 0, None), (52, 0, None), (82, 0, None)]),  # reagendada
    (12, 16, 'Material comprado', 2, [(16, 0, None), (46, 0, None)]),
    (6, 21, 'A iniciar', 4, [(20, 0, None), (50, 0, None)]),
    (13, 26, 'A iniciar', 3, []),  # parcelas ainda não geradas
    (4, 14, 'Cancelado', 6, [(-3, TUDO, None), (27, 0, None)]),  # parte do sinal foi devolvida
]

# cliente, dias, situação, itens, custos, margem
ORCAMENTOS = [
    (
        10,
        0,
        'Em orçamento',
        [
            ('Bancada de caixa', 'Fabricação', 2.2, 0.9, 2900),
            ('Letreiro interno', 'Fabricação', None, None, None),
        ],
        (None, None, None, None),
        None,
    ),
    (6, -1, 'Em orçamento', [('Portal de entrada', 'Projeto', 2.8, 2.4, 3900)], (1400, 700, 90, 0), None),
    (1, -2, 'Enviado', [('Armário para prontuários', 'Fabricação', 1.6, 2.1, 3280)], (1250, 560, 60, 0), 35),
    (12, -4, 'Enviado', [('Mobiliário do saguão', 'Fabricação', None, None, 8700)], (3300, 1500, 180, 0), 35),
    (4, -5, 'Fechado', [('Expositor de vitrine', 'Fabricação', 1.2, 1.8, 2150)], (780, 390, 45, 0), 35),
    (7, -15, 'Perdido', [('Reforma do estúdio', 'Projeto', None, None, 11200)], (4800, 2300, 260, 200), 30),
    (13, -20, 'Cancelado', [('Cabine acústica', 'Fabricação', 1.4, 2.2, 7400)], (3100, 1200, 90, 0), 35),
]

# descrição, categoria, fornecedor, dia do vencimento, valor
DESPESAS_DO_MES = [
    ('Salários', 'Equipe', '', 5, 9300),
    ('Aluguel do galpão', 'Aluguel', 'Imobiliária Central', 8, 4800),
    ('Conta de energia', 'Energia', 'Distribuidora Modelo', 12, 1150),
    ('Combustível', 'Veículo', 'Posto Avenida', 20, 1900),
    ('Adiantamento de salários', 'Equipe', '', 20, 6200),
]

# descrição, categoria, fornecedor, dias, valor, total já pago
DESPESAS_RECENTES = [
    ('Conta de água', 'Água', 'Companhia Modelo', -3, 190, 0),
    ('Material de limpeza', 'Outros', 'Mercado do Bairro', 0, 120, 120),
    ('Contador', 'Serviços', 'Escritório Exemplo', 4, 450, 0),
    ('Serra esquadrejadeira', 'Equipamento', 'Casa das Ferramentas', 9, 16000, 0),
    ('Manutenção do veículo', 'Veículo', 'Oficina Avenida', 12, 900, 400),
    ('Assinatura de software', 'Outros', '', 19, 150, 0),
    ('Seguro do veículo', 'Veículo', 'Seguradora Modelo', 24, 780, 0),
    ('Compra de ferramentas', 'Equipamento', 'Casa das Ferramentas', 40, 1300, 0),
]

# Em reais. A serra vence antes de um cliente pagar, e a previsão fica negativa nesse intervalo.
MENOR_SALDO_PREVISTO = -2400


def em_centavos(reais):
    return None if reais is None else reais * 100


class Demonstracao:
    """A mesma data gera sempre os mesmos dados."""

    def __init__(self, hoje):
        self.hoje = hoje
        inicio = self.no_mes(MESES_DE_HISTORIA, 1)
        self.dados = criar_dados_vazios() | {
            'empresa': 'Oficina Modelo',
            'socios': SOCIOS,
            'inicioDistribuicao': inicio,
            'saldoInicialSocios': [em_centavos(600), em_centavos(400)],
        }
        for nome, cidade in CLIENTES:
            numero = len(self.dados['clientes']) + 1
            self.incluir(
                'clientes',
                nome=nome,
                telefone=f'(00) 90000-{numero:04}',
                cidade=cidade,
                endereco='',
                observacoes='',
            )
        for nome, saldo in (('Conta principal', 52000), ('Conta digital', 6000), ('Caixa do balcão', 600)):
            self.incluir(
                'contas',
                nome=nome,
                saldoInicial=em_centavos(saldo),
                dataSaldoInicial=inicio,
                saldoExtrato=None,
            )

    # ---------- Datas ----------

    def dia(self, distancia):
        """`distancia` em dias a partir de hoje."""
        return (self.hoje + timedelta(days=distancia)).isoformat()

    def no_mes(self, meses_atras, dia):
        """`dia` vai até 28."""
        ano, mes = divmod(self.hoje.year * 12 + self.hoje.month - 1 - meses_atras, 12)
        return date(ano, mes + 1, dia).isoformat()

    def distancia(self, data):
        return (date.fromisoformat(data) - self.hoje).days

    # ---------- Registros ----------

    def incluir(self, colecao, **campos):
        letra = next(letra for letra, nome in PREFIXOS.items() if nome == colecao)
        numero = self.dados['proximosCodigos'][letra]
        self.dados['proximosCodigos'][letra] = numero + 1
        registro = {'id': f'{letra.upper()}-{numero:04}', **campos}
        self.dados[colecao].append(registro)
        return registro

    def incluir_orcamento(self, cliente, data, situacao, itens, custos, margem):
        precos = [valor for *_, valor in itens if valor is not None]
        registro = self.dados['clientes'][cliente]
        return self.incluir(
            'orcamentos',
            cliente=registro['id'],
            nomeCliente=registro['nome'],
            data=data,
            situacao=situacao,
            itens=[_criar_item(*item) for item in itens],
            descricao='\n'.join(nome for nome, *_ in itens),
            valor=em_centavos(sum(precos)) if precos else None,
            custos=[em_centavos(custo) for custo in custos],
            margem=margem,
            observacoes='',
        )

    def incluir_servico(self, orcamento, data, situacao, condicao, parcelas, **mudancas):
        copiados = (
            'cliente',
            'nomeCliente',
            'descricao',
            'itens',
            'valor',
            'custos',
            'margem',
            'observacoes',
        )
        campos = {
            'orcamento': orcamento['id'],
            **{campo: orcamento[campo] for campo in copiados},
            'data': data,
            'situacao': situacao,
            'conta': BANCO,
            'condicaoRecebimento': condicao,
            'percentualEmpresa': 60,
            'percentualPrimeiroSocio': 50,
            'cadastroPendente': False,
            'parcelas': parcelas,
        }
        return self.incluir('servicos', **campos | mudancas)

    def criar_parcelas(self, valor, condicao, prazos):
        """A última parcela fica com os centavos que sobram."""
        parte, resto = divmod(valor, max(1, len(prazos)))
        parcelas = []
        for posicao, (vencimento, recebido, novo_vencimento) in enumerate(prazos):
            valor_da_parcela = parte + (resto if posicao == len(prazos) - 1 else 0)
            parcela = {
                'valor': valor_da_parcela,
                'vencimento': self.dia(vencimento),
                'origem': 'Manual' if novo_vencimento or recebido else 'Automático',
                'condicao': condicao,
                'recebimentos': [],
            }
            if novo_vencimento is not None:
                parcela['vencimentoRevisado'] = self.dia(novo_vencimento)
            if recebido:
                parcela['recebimentos'].append(
                    {
                        'valor': valor_da_parcela if recebido == TUDO else em_centavos(recebido),
                        # Recebimento não pode ter data futura: o adiantado entrou ontem.
                        'data': self.dia(vencimento if vencimento <= 0 else -1),
                        'conta': (BANCO, DIGITAL)[posicao % 2],
                        'forma': ('Pix', 'Transferência', 'Cartão')[posicao % 3],
                    }
                )
            parcelas.append(parcela)
        return parcelas

    def incluir_despesa(self, descricao, categoria, fornecedor, vencimento, valor, pago):
        distancia = min(self.distancia(vencimento), 0)
        pagamento = {'data': self.dia(distancia), 'conta': BANCO, 'valor': em_centavos(pago)}
        self.incluir(
            'contasAPagar',
            descricao=descricao,
            categoria=categoria,
            fornecedor=fornecedor,
            vencimento=vencimento,
            valor=em_centavos(valor),
            pagamentos=[pagamento] if pago else [],
            observacoes='',
        )

    def incluir_retirada(self, socio, data, valor):
        self.incluir(
            'retiradas',
            socio=socio,
            data=data,
            conta=BANCO,
            valor=em_centavos(valor),
            mesReferencia=data[:7],
            observacoes='',
        )

    def movimentar(self, origem, destino, data, valor, descricao):
        self.incluir(
            'movimentacoes',
            origem=origem,
            destino=destino,
            data=data,
            valor=em_centavos(valor),
            descricao=descricao,
        )

    # ---------- História ----------

    def criar_mes(self, meses_atras):
        ordem = MESES_DE_HISTORIA - meses_atras
        self.criar_servicos_do_mes(meses_atras, self.dia(-1))
        for posicao in range(2 + ordem % 2):
            itens, custos = TRABALHOS[(ordem + posicao * 2) % len(TRABALHOS)]
            self.incluir_orcamento(
                (ordem + posicao * 7) % len(CLIENTES),
                self.no_mes(meses_atras, 7 + posicao * 9),
                'Perdido',
                itens,
                custos,
                40,
            )
        self.criar_despesas_e_retiradas(meses_atras)
        # Deixa uns R$ 4.000 na conta digital.
        data = self.no_mes(meses_atras, 28)
        sobra = self.calcular_saldo(self.dados['contas'][1], data) // 100 - 4000
        self.movimentar(DIGITAL, BANCO, data, sobra // 100 * 100, 'Transferência entre contas')

    def criar_servicos_do_mes(self, meses_atras, ate):
        ritmo = MOVIMENTO_DO_MES[int(self.no_mes(meses_atras, 1)[5:7]) - 1]
        media = sum(MOVIMENTO_DO_MES) / len(MOVIMENTO_DO_MES)
        quantidade = round(SERVICOS_POR_MES * ritmo / media)
        for posicao in range(quantidade):
            data = self.no_mes(meses_atras, 2 + posicao * 26 // quantidade)
            if data > ate:
                break
            numero = len(self.dados['servicos'])
            itens, custos = TRABALHOS[numero * 4 % len(TRABALHOS)]
            itens = [(*item, valor * ritmo // 100) for *item, valor in itens]
            orcamento = self.incluir_orcamento(
                numero * 5 % len(CLIENTES), self.dia(self.distancia(data) - 9), 'Fechado', itens, custos, 35
            )
            # Alguns serviços dão prejuízo.
            if numero % 41 == 13:
                orcamento['custos'][1] = orcamento['valor']
            condicao = CONDICOES[numero % len(CONDICOES)]
            prazos = [
                (vencimento, TUDO if vencimento < 0 else 0, None)
                for vencimento in self.prazos(data, condicao)
            ]
            self.incluir_servico(
                orcamento,
                data,
                'Concluído',
                condicao,
                self.criar_parcelas(orcamento['valor'], condicao, prazos),
            )

    def prazos(self, data, condicao):
        """Em dias a partir de hoje. No sinal, o restante vence uma semana depois."""
        inicio = self.distancia(data)
        if condicao == 'Sinal + 50%':
            return [inicio, inicio + 7]
        return [inicio + 30 * parcela for parcela in range(1 if condicao == 'À vista' else int(condicao[0]))]

    def criar_despesas_e_retiradas(self, meses_atras):
        """O que ainda não venceu fica em aberto."""
        hoje = self.hoje.isoformat()
        ordem = MESES_DE_HISTORIA - meses_atras
        for descricao, categoria, fornecedor, dia, valor in DESPESAS_DO_MES:
            valor = valor * (100 + ordem // 6 * 3) // 100
            vencimento = self.no_mes(meses_atras, dia)
            pago = valor if vencimento < hoje else 0
            self.incluir_despesa(descricao, categoria, fornecedor, vencimento, valor, pago)
        for posicao, socio in enumerate(SOCIOS):
            data = self.no_mes(meses_atras, 25 + posicao)
            if data < hoje:
                self.incluir_retirada(socio, data, 6200 + ordem * 40)

    def criar_periodo_atual(self):
        self.criar_servicos_do_mes(0, self.dia(-1))
        for cliente, distancia, situacao, trabalho, prazos in RECENTES:
            itens, custos = [*TRABALHOS, *TRABALHOS_GRANDES][trabalho]
            orcamento = self.incluir_orcamento(
                cliente, self.dia(min(distancia - 14, -2)), 'Fechado', itens, custos, 35
            )
            condicao = 'À vista' if len(prazos) == 1 else f'{len(prazos) or 2}x'
            parcelas = self.criar_parcelas(orcamento['valor'], condicao, prazos)
            self.incluir_servico(orcamento, self.dia(distancia), situacao, condicao, parcelas)
        # Parte do custo paga em dinheiro.
        self.dados['servicos'][-len(RECENTES)]['outrasContasDoCusto'] = [
            {'conta': CAIXA, 'valor': em_centavos(150)}
        ]
        # Cancelado com material já comprado e devolução de parte do sinal.
        self.dados['servicos'][-1]['cancelamento'] = {
            'data': self.dia(-1),
            'custoGasto': em_centavos(180),
            'devolucao': {'valor': em_centavos(300), 'data': self.dia(-1), 'conta': BANCO},
        }
        itens, custos = TRABALHOS[7]
        incompleto = self.incluir_orcamento(10, self.dia(-3), 'Fechado', itens, custos, 35)
        self.incluir_servico(
            incompleto,
            '',
            'A iniciar',
            '',
            [],
            conta='',
            percentualEmpresa=None,
            percentualPrimeiroSocio=None,
            cadastroPendente=True,
        )
        for cliente, distancia, situacao, itens, custos, margem in ORCAMENTOS:
            self.incluir_orcamento(cliente, self.dia(distancia), situacao, itens, custos, margem)
        self.criar_despesas_e_retiradas(0)
        self.criar_despesas_e_retiradas(-1)  # mês que vem
        for descricao, categoria, fornecedor, distancia, valor, pago in DESPESAS_RECENTES:
            self.incluir_despesa(descricao, categoria, fornecedor, self.dia(distancia), valor, pago)
        self.incluir_retirada('Marina', self.dia(0), 600)
        self.movimentar('', BANCO, self.dia(0), 5000, 'Aporte dos sócios')
        self.movimentar(BANCO, CAIXA, self.dia(-8), 300, 'Saque para o troco')

    def calibrar_saldo(self):
        """Ajusta o saldo inicial para o alerta de saldo negativo aparecer em qualquer data."""
        diferenca = em_centavos(MENOR_SALDO_PREVISTO) - self.prever_menor_saldo()
        self.dados['contas'][0]['saldoInicial'] += diferenca // 10000 * 10000

    def prever_menor_saldo(self):
        """Mesma previsão de preverSaldo, em domain/fluxo-de-caixa.js. Um teste compara as duas."""
        hoje = self.hoje.isoformat()
        reserva = sum(self.dados['saldoInicialSocios']) - sum(r['valor'] for r in self.dados['retiradas'])
        movimentos = []  # (data, valor), só da parte da empresa
        for servico in self.dados['servicos']:
            if servico['cadastroPendente'] or servico['situacao'] == 'Cancelado':
                continue
            custo = sum(servico['custos'])
            lucro_dos_socios = max(0, servico['valor'] - custo) * (100 - servico['percentualEmpresa']) / 100
            parte_dos_socios = lucro_dos_socios / servico['valor']
            for parcela in servico['parcelas']:
                recebido = sum(recebimento['valor'] for recebimento in parcela['recebimentos'])
                reserva += recebido * parte_dos_socios
                vencimento = parcela.get('vencimentoRevisado') or parcela['vencimento']
                movimentos.append((vencimento, (parcela['valor'] - recebido) * (1 - parte_dos_socios)))
            if servico['data'] > hoje:
                movimentos.append((servico['data'], -custo))
        for despesa in self.dados['contasAPagar']:
            pago = sum(pagamento['valor'] for pagamento in despesa['pagamentos'])
            movimentos.append((despesa['vencimento'], pago - despesa['valor']))

        menor = saldo = sum(self.calcular_saldo(conta) for conta in self.dados['contas']) - reserva
        for distancia in range(DIAS_DA_PREVISAO + 1):
            data = self.dia(distancia)
            # O que está vencido entra em hoje.
            saldo += sum(valor for dia, valor in movimentos if dia == data or (distancia == 0 and dia < data))
            menor = min(menor, saldo)
        return round(menor)

    def informar_extratos(self):
        """A conta digital fica com R$ 35 de diferença, de uma tarifa não lançada."""
        principal, digital, _ = self.dados['contas']
        principal['saldoExtrato'] = self.calcular_saldo(principal)
        digital['saldoExtrato'] = self.calcular_saldo(digital) - em_centavos(35)

    def calcular_saldo(self, conta, ate=None):
        """Mesma conta de calcularConta, em domain/fluxo-de-caixa.js."""
        ate = ate or self.hoje.isoformat()
        lancamentos = []  # (conta, data, valor)
        for servico in self.dados['servicos']:
            for parcela in servico['parcelas']:
                lancamentos += [(r['conta'], r['data'], r['valor']) for r in parcela['recebimentos']]
            if cancelamento := servico.get('cancelamento'):
                devolucao = cancelamento['devolucao']
                lancamentos.append((devolucao['conta'], devolucao['data'], -devolucao['valor']))
                lancamentos.append((servico['conta'], cancelamento['data'], -cancelamento['custoGasto']))
            if servico['cadastroPendente'] or servico['situacao'] == 'Cancelado':
                continue
            outras = servico.get('outrasContasDoCusto', [])
            restante = sum(servico['custos']) - sum(parte['valor'] for parte in outras)
            partes = [{'conta': servico['conta'], 'valor': restante}, *outras]
            lancamentos += [(parte['conta'], servico['data'], -parte['valor']) for parte in partes]
        for despesa in self.dados['contasAPagar']:
            lancamentos += [(p['conta'], p['data'], -p['valor']) for p in despesa['pagamentos']]
        lancamentos += [(r['conta'], r['data'], -r['valor']) for r in self.dados['retiradas']]
        for movimento in self.dados['movimentacoes']:
            lancamentos.append((movimento['origem'], movimento['data'], -movimento['valor']))
            lancamentos.append((movimento['destino'], movimento['data'], movimento['valor']))
        total = sum(valor for codigo, data, valor in lancamentos if codigo == conta['id'] and data <= ate)
        return conta['saldoInicial'] + total


def _criar_item(nome, tipo, largura, altura, valor):
    item = {'nome': nome, 'largura': largura, 'altura': altura, 'centavos': em_centavos(valor)}
    return item | {'tipo': tipo} if tipo else item


def criar_dados(hoje):
    demonstracao = Demonstracao(hoje)
    for meses_atras in range(MESES_DE_HISTORIA, 0, -1):
        demonstracao.criar_mes(meses_atras)
    demonstracao.criar_periodo_atual()
    demonstracao.calibrar_saldo()
    demonstracao.informar_extratos()
    return demonstracao.dados


def abrir_demonstracao(pasta_do_usuario, hoje):
    """Recria a demonstração do zero. A base do usuário, na pasta de cima, não é lida nem alterada."""
    pasta = pasta_do_usuario / PASTA_DA_DEMONSTRACAO
    pasta.mkdir(parents=True, exist_ok=True)
    nomes = [
        ARQUIVO_DE_CONFIGURACAO,
        NOME_DO_BANCO,
        *(NOME_DO_BANCO + sufixo for sufixo in SUFIXOS_AUXILIARES),
    ]
    for nome in nomes:
        (pasta / nome).unlink(missing_ok=True)
    armazenamento = Armazenamento(pasta)
    armazenamento.salvar(criar_dados(hoje), armazenamento.obter_estado()['revisao'])
    return armazenamento

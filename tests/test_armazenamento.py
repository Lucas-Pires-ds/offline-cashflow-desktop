import shutil
import sys
from contextlib import closing
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / 'src'))

from backend.api_desktop import ApiDesktop  # noqa: E402
from backend.armazenamento import Armazenamento  # noqa: E402
from backend.banco_dados import conectar, ler_banco  # noqa: E402
from backend.copias_seguranca import ler_data_da_copia  # noqa: E402
from backend.demonstracao import abrir_demonstracao, criar_dados  # noqa: E402
from backend.erros import ErroDeArmazenamento  # noqa: E402
from backend.validacao import validar_dados  # noqa: E402


def incluir_orcamento(dados, nome='Cliente fictício'):
    dados['orcamentos'].append(
        {
            'id': 'Q-0001',
            'cliente': '',
            'nomeCliente': nome,
            'descricao': 'Reparo',
            'data': '2026-12-23',
            'valor': None,
            'custos': [None] * 4,
            'margem': None,
            'situacao': 'Em orçamento',
        }
    )
    dados['proximosCodigos']['q'] = 2
    return dados


def no_momento(momento):
    return patch('backend.armazenamento.agora_em_utc', return_value=momento)


class TesteDeArmazenamento(TestCase):
    def setUp(self):
        temporaria = TemporaryDirectory(dir=RAIZ)
        self.addCleanup(temporaria.cleanup)
        self.pasta = Path(temporaria.name)
        self.base = Armazenamento(self.pasta / 'primeira')
        self.nuvem = self.pasta / 'pasta-sincronizada'
        self.nuvem.mkdir()

    def dados(self, base=None):
        return (base or self.base).obter_estado()['dados']

    def reabrir(self, base=None):
        return Armazenamento((base or self.base).pasta)

    def copiar(self):
        return Path(self.base.fazer_copia(forcar=True)['caminho'])

    # ---------- Gravação ----------

    def test_valor_do_orcamento_precisa_bater_com_os_itens(self):
        dados = incluir_orcamento(self.dados())
        orcamento = dados['orcamentos'][0]
        orcamento['itens'] = [
            {'nome': 'Projeto', 'largura': 0.80, 'altura': 1.50, 'centavos': 38500},
            {'nome': 'Reparo', 'largura': None, 'altura': None, 'centavos': None},
        ]
        orcamento['valor'] = 38500
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir()), dados)

        orcamento['valor'] = 38600
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)
        orcamento['valor'] = 38500
        orcamento['itens'][0]['largura'] = -1
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)
        self.assertEqual(self.base.obter_estado()['revisao'], 1)

    def test_gravacao_com_revisao_antiga_e_recusada(self):
        dados = incluir_orcamento(self.dados())
        self.assertEqual(self.base.salvar(dados, 0), 1)
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 0)
        self.assertEqual(self.dados(self.reabrir()), dados)

    def test_divisao_em_reais_mantem_os_centavos(self):
        dados = self.dados()
        servico = {
            'id': 'S-0001',
            'nomeCliente': 'Cliente fictício',
            'valor': 357000,
            'custos': [0] * 4,
            'situacao': 'A iniciar',
            'cadastroPendente': True,
            'percentualEmpresa': None,
            'valorFixoEmpresa': 350055,
            'percentualPrimeiroSocio': None,
            'valorFixoPrimeiroSocio': 2001,
            'parcelas': [],
        }
        dados['servicos'].append(servico)
        dados['proximosCodigos']['s'] = 2
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir())['servicos'], [servico])

    def test_cancelamento_precisa_caber_no_custo_e_no_recebido(self):
        dados = self.dados()
        dados['contas'].append(
            {
                'id': 'A-0001',
                'nome': 'Conta',
                'saldoInicial': 0,
                'saldoExtrato': None,
                'dataSaldoInicial': '2026-01-01',
            }
        )
        dados['proximosCodigos'] |= {'a': 2, 's': 2}
        recebimento = {'valor': 60000, 'data': '2026-12-20', 'conta': 'A-0001', 'forma': 'Pix'}
        servico = {
            'id': 'S-0001',
            'nomeCliente': 'Cliente fictício',
            'situacao': 'Cancelado',
            'valor': 120000,
            'custos': [50000, 0, 0, 0],
            'conta': 'A-0001',
            'parcelas': [{'valor': 120000, 'vencimento': '2026-12-20', 'recebimentos': [recebimento]}],
        }
        devolucao = {'valor': 60000, 'data': '2026-12-26', 'conta': 'A-0001'}
        valido = {'data': '2026-12-26', 'custoGasto': 50000, 'devolucao': devolucao}
        servico['cancelamento'] = valido
        dados['servicos'].append(servico)
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir())['servicos'], [servico])

        for invalido in (
            valido | {'custoGasto': 50001},
            valido | {'data': '31/12/2026'},
            valido | {'devolucao': devolucao | {'valor': 60001}},
            valido | {'devolucao': devolucao | {'conta': 'A-0099'}},
            valido | {'devolucao': devolucao | {'data': ''}},
        ):
            with self.subTest(invalido):
                servico['cancelamento'] = invalido
                self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)
        servico |= {'cancelamento': valido, 'situacao': 'Concluído'}
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)

    def test_custo_dividido_entre_contas_precisa_caber_no_custo(self):
        dados = self.dados()
        for codigo in ('A-0001', 'A-0002'):
            dados['contas'].append(
                {
                    'id': codigo,
                    'nome': codigo,
                    'saldoInicial': 0,
                    'saldoExtrato': None,
                    'dataSaldoInicial': '2026-01-01',
                }
            )
        dados['proximosCodigos']['a'] = 3
        servico = {
            'id': 'S-0001',
            'nomeCliente': 'Cliente fictício',
            'situacao': 'A iniciar',
            'cadastroPendente': True,
            'valor': 150000,
            'custos': [73100, 0, 0, 0],
            'conta': 'A-0001',
            'outrasContasDoCusto': [{'conta': 'A-0002', 'valor': 26700}],
            'parcelas': [],
        }
        dados['servicos'].append(servico)
        dados['proximosCodigos']['s'] = 2
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir())['servicos'], [servico])

        # Mais do que o custo, conta inexistente, conta repetida e valor quebrado.
        for parte in (
            {'conta': 'A-0002', 'valor': 73101},
            {'conta': 'A-0099', 'valor': 26700},
            {'conta': 'A-0001', 'valor': 26700},
            {'conta': 'A-0002', 'valor': 267.5},
        ):
            servico['outrasContasDoCusto'] = [parte]
            self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)
        self.assertEqual(self.base.obter_estado()['revisao'], 1)

    def test_movimentacao_precisa_de_contas_validas_e_diferentes(self):
        dados = self.dados()
        for codigo in ('A-0001', 'A-0002'):
            dados['contas'].append(
                {
                    'id': codigo,
                    'nome': codigo,
                    'saldoInicial': 0,
                    'saldoExtrato': None,
                    'dataSaldoInicial': '2026-01-01',
                }
            )
        dados['proximosCodigos']['a'] = 3
        saque = {'id': 'M-0001', 'origem': 'A-0001', 'destino': 'A-0002', 'data': '2026-12-26'}
        saque['valor'] = 50000
        # Sem conta de saída, o dinheiro veio de fora da empresa.
        aporte = saque | {'id': 'M-0002', 'origem': '', 'valor': 100000}
        dados['movimentacoes'] = [saque, aporte]
        dados['proximosCodigos']['m'] = 3
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir())['movimentacoes'], [saque, aporte])

        for campo, valor in (('destino', 'A-0001'), ('destino', ''), ('origem', 'A-0099'), ('valor', -1)):
            original = saque[campo]
            saque[campo] = valor
            self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)
            saque[campo] = original
        dados['proximosCodigos']['m'] = 2
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)

    def test_o_proximo_codigo_da_despesa_nao_pode_repetir(self):
        dados = self.dados()
        dados['contas'].append(
            {
                'id': 'A-0001',
                'nome': 'Conta',
                'saldoInicial': 0,
                'saldoExtrato': None,
                'dataSaldoInicial': '2026-01-01',
            }
        )
        dados['proximosCodigos']['a'] = 2
        despesa = {'id': 'P-0001', 'descricao': 'Aluguel', 'valor': 150000}
        dados['contasAPagar'].append(despesa)
        dados['proximosCodigos']['p'] = 2
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir())['contasAPagar'], [despesa])

        dados['proximosCodigos']['p'] = 1
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)

    def test_despesa_paga_aos_poucos_guarda_uma_lista_de_pagamentos(self):
        dados = self.dados()
        dados['contas'].append(
            {
                'id': 'A-0001',
                'nome': 'Conta',
                'saldoInicial': 0,
                'saldoExtrato': None,
                'dataSaldoInicial': '2026-01-01',
            }
        )
        dados['proximosCodigos']['a'] = 2
        pagamento = {'data': '2026-12-26', 'conta': 'A-0001', 'valor': 50000}
        despesa = {'id': 'P-0001', 'descricao': 'Aluguel', 'valor': 150000, 'pagamentos': [pagamento]}
        dados['contasAPagar'].append(despesa)
        dados['proximosCodigos']['p'] = 2
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir())['contasAPagar'], [despesa])

        for campo, invalido in (('valor', 500.5), ('valor', -1), ('conta', 'A-0099'), ('conta', '')):
            despesa['pagamentos'] = [pagamento | {campo: invalido}]
            self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)
        despesa['pagamentos'] = 'pago'
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)

    def test_tipo_do_item_e_lista_de_tipos_sao_opcionais(self):
        dados = incluir_orcamento(self.dados())
        orcamento = dados['orcamentos'][0]
        orcamento['itens'] = [
            {'nome': 'Reparo', 'tipo': 'Reparo', 'largura': None, 'altura': None, 'centavos': 95000},
            {'nome': 'Prateleira', 'largura': None, 'altura': None, 'centavos': 30000},
        ]
        orcamento['valor'] = 125000
        dados['tiposDeItem'] = ['Reparo', 'Projeto']
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir()), dados)

        dados['tiposDeItem'] = ['Reparo', 'Reparo']
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)
        dados['tiposDeItem'] = ['Reparo', '']
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)
        dados['tiposDeItem'] = ['Reparo']
        orcamento['itens'][0]['tipo'] = 7
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)

    def test_base_incompleta_e_recusada(self):
        dados = self.dados()
        del dados['proximosCodigos']['p']
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 0)
        dados = self.dados()
        del dados['movimentacoes']
        self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 0)

    # ---------- Tema ----------

    def test_tema_fica_na_configuracao_e_nao_nos_dados(self):
        self.assertEqual(self.base.obter_tema(), 'sistema')
        self.base.escolher_pasta(self.nuvem)
        self.base.salvar_tema('escuro')
        reaberta = self.reabrir()
        self.assertEqual(reaberta.obter_tema(), 'escuro')
        self.assertTrue(reaberta.situacao_das_copias()['pasta'])  # o resto da configuração continua
        self.assertEqual(reaberta.obter_estado()['revisao'], 0)
        self.assertRaises(ErroDeArmazenamento, self.base.salvar_tema, 'roxo')

    # ---------- Cópias de segurança ----------

    def test_quando_a_copia_automatica_e_feita(self):
        self.base.escolher_pasta(self.nuvem)
        inicio = datetime(2026, 12, 23, 16, 0, tzinfo=UTC)
        with no_momento(inicio):
            primeira = self.base.fazer_copia(forcar=True)
            self.assertIsNone(self.base.fazer_copia(ao_fechar=True))  # nada mudou
            self.base.salvar(incluir_orcamento(self.dados()), 0)
        with no_momento(inicio + timedelta(minutes=20)):
            self.assertIsNone(self.base.fazer_copia())  # ainda não passou uma hora
            ao_fechar = self.base.fazer_copia(ao_fechar=True)
            self.assertNotEqual(ao_fechar['caminho'], primeira['caminho'])
            dados = self.dados()
            dados['orcamentos'][0]['descricao'] = 'Outro serviço'
            self.base.salvar(dados, 1)
        with no_momento(inicio + timedelta(minutes=82)):
            automatica = self.base.fazer_copia()
        caminho = Path(automatica['caminho'])
        self.assertEqual(ler_banco(caminho, verificar_integridade=True)['revisao'], 2)

        # A nuvem fica fora do ar.
        fora_do_ar = self.nuvem / 'fora-do-ar'
        (self.nuvem / 'Backups-OfflineCashflow').rename(fora_do_ar)
        self.assertRaises(ErroDeArmazenamento, self.base.fazer_copia, forcar=True)
        self.assertIn('indisponível', self.base.situacao_das_copias()['erro'])
        self.assertTrue((fora_do_ar / caminho.name).exists())

    def test_limpeza_guarda_versoes_e_nao_toca_em_outros_arquivos(self):
        self.base.escolher_pasta(self.nuvem)
        pasta = Path(self.base.situacao_das_copias()['pasta'])
        agora = datetime(2026, 12, 23, 18, 0, tzinfo=UTC)
        with no_momento(agora - timedelta(days=1)):
            modelo = self.copiar()
        idades = [
            timedelta(days=45),
            timedelta(days=29),
            timedelta(days=2),
            timedelta(days=2, hours=1),
            timedelta(hours=4),
            timedelta(hours=3),
            timedelta(hours=2),
            timedelta(hours=1),
        ]
        for idade in idades:
            momento = (agora - idade).astimezone().strftime('%Y-%m-%d %Hh%Mm%Ss')
            shutil.copy2(modelo, pasta / f'OfflineCashflow - {self.base.etiqueta} - {momento}.sqlite3')
        alheio = pasta / 'extrato.pdf'
        alheio.write_text('arquivo alheio', encoding='utf-8')
        outra_base = Armazenamento(self.pasta / 'outra')
        dia_antigo = (agora - timedelta(days=46)).astimezone().strftime('%Y-%m-%d %Hh%Mm%Ss')
        de_outra_base = pasta / f'OfflineCashflow - {self.base.etiqueta} - {dia_antigo}.sqlite3'
        shutil.copy2(outra_base.banco, de_outra_base)

        with no_momento(agora):
            nova = self.copiar()

        nomes = [arquivo.name for arquivo in pasta.iterdir()]
        self.assertTrue(nova.is_file())
        self.assertTrue(alheio.is_file())
        self.assertTrue(de_outra_base.is_file())
        self.assertFalse(any('- 2026-11-08 ' in nome for nome in nomes))  # 45 dias atrás
        self.assertEqual(sum('- 2026-12-21 ' in nome for nome in nomes), 1)  # só a última do dia
        datas = [ler_data_da_copia(nome)[0] for nome in nomes]
        hoje = agora.astimezone().date()
        de_hoje = [data for data in datas if data is not None and data.astimezone().date() == hoje]
        self.assertEqual(len(de_hoje), 3)

    def test_copia_com_data_impossivel_no_nome_e_ignorada(self):
        for dia in ('1960-01-01', '0001-01-01', '2026-02-31'):
            nome = f'OfflineCashflow - {dia} 10h00m00s.sqlite3'
            self.assertEqual(ler_data_da_copia(nome), (None, 0))

    def test_nome_da_copia_tem_data_e_numero_no_mesmo_segundo(self):
        self.base.escolher_pasta(self.nuvem)
        agora = datetime(2026, 12, 23, 19, 42, 5, tzinfo=UTC)
        with no_momento(agora):
            primeira = self.copiar()
            segunda = self.copiar()
        data = agora.astimezone().strftime('%Y-%m-%d %Hh%Mm%Ss')
        nome = f'OfflineCashflow - {self.base.etiqueta} - {data}.sqlite3'
        self.assertEqual(primeira.name, nome)
        self.assertEqual(segunda.name, primeira.stem + ' (2).sqlite3')
        resumo = self.base.preparar_restauracao(primeira)
        self.assertEqual(resumo['salva_em'], agora.isoformat())
        self.assertEqual(ler_banco(primeira)['linhagem'], ler_banco(segunda)['linhagem'])

    def test_copia_inclui_gravacoes_ainda_no_arquivo_auxiliar(self):
        self.base.escolher_pasta(self.nuvem)
        with closing(conectar(self.base.banco)) as banco:
            banco.execute('PRAGMA journal_mode=WAL')
            with banco:
                banco.execute('UPDATE estado_app SET revisao = 9')
            auxiliar = self.base.banco.with_name(self.base.banco.name + '-wal')
            self.assertTrue(auxiliar.exists())
            copia = self.copiar()
        self.assertEqual(ler_banco(copia, verificar_integridade=True)['revisao'], 9)

    # ---------- Restauração ----------

    def test_restaurar_em_outro_computador_preserva_a_base_atual(self):
        self.base.escolher_pasta(self.nuvem)
        dados = incluir_orcamento(self.dados(), 'Origem fictícia')
        self.base.salvar(dados, 0)
        copia = self.copiar()
        destino = Armazenamento(self.pasta / 'segunda')
        destino.salvar(incluir_orcamento(self.dados(destino), 'Destino fictício'), 0)

        resumo = destino.preparar_restauracao(copia)
        self.assertEqual(resumo['contagens']['orcamentos'], 1)
        self.assertEqual(self.dados(destino)['orcamentos'][0]['nomeCliente'], 'Destino fictício')

        resposta = destino.restaurar(resumo['identificador'])
        self.assertEqual(resposta['dados'], dados)
        preservada = ler_banco(Path(resposta['preservada']))
        self.assertEqual(preservada['dados']['orcamentos'][0]['nomeCliente'], 'Destino fictício')
        self.assertEqual(self.dados(self.reabrir(destino)), dados)

    def test_base_danificada_abre_em_recuperacao_e_e_preservada(self):
        self.base.escolher_pasta(self.nuvem)
        copia = self.copiar()
        invalido = self.pasta / 'inválido.sqlite3'
        invalido.write_bytes('dados de teste ilegíveis'.encode())
        self.assertRaises(ErroDeArmazenamento, self.base.preparar_restauracao, invalido)

        dados = incluir_orcamento(self.dados())
        self.base.banco.write_bytes(invalido.read_bytes())
        reaberta = self.reabrir()
        self.assertTrue(reaberta.obter_estado()['recuperacao'])
        self.assertRaises(ErroDeArmazenamento, reaberta.salvar, dados, 0)
        self.assertEqual(reaberta.banco.read_bytes(), invalido.read_bytes())

        resumo = reaberta.preparar_restauracao(copia)
        resposta = reaberta.restaurar(resumo['identificador'])
        self.assertEqual(Path(resposta['preservada']).read_bytes(), invalido.read_bytes())
        self.assertEqual(resposta['recuperacao'], '')

    def test_base_que_sumiu_nao_e_trocada_por_uma_vazia(self):
        self.base.banco.unlink()
        reaberta = self.reabrir()
        self.assertTrue(reaberta.obter_estado()['recuperacao'])
        self.assertFalse(reaberta.banco.exists())

    # ---------- Empresa e demonstração ----------

    def test_empresa_e_socios_sao_opcionais_e_conferidos(self):
        dados = self.dados()
        dados['empresa'] = 'Ateliê Exemplo'
        dados['socios'] = ['Marina', 'Rafael']
        self.base.salvar(dados, 0)
        self.assertEqual(self.dados(self.reabrir()), dados)

        for invalidos in (['Marina'], ['Marina', 'Marina'], ['Marina', ' '], 'Marina', ['Marina', 7]):
            with self.subTest(invalidos):
                dados['socios'] = invalidos
                self.assertRaises(ErroDeArmazenamento, self.base.salvar, dados, 1)

    def test_demonstracao_fica_separada_e_recomeca_do_zero(self):
        dados = incluir_orcamento(self.dados())
        self.base.salvar(dados, 0)
        antes = self.base.banco.read_bytes()
        hoje = date(2026, 12, 26)
        demonstracao = abrir_demonstracao(self.base.pasta, hoje)
        self.assertEqual(demonstracao.pasta.parent, self.base.pasta)
        self.assertEqual(self.dados(demonstracao), criar_dados(hoje))

        # O que foi feito na demonstração some na próxima vez, e um arquivo alheio fica.
        alheio = demonstracao.pasta / 'anotacoes.txt'
        alheio.write_text('arquivo alheio', encoding='utf-8')
        mudada = self.dados(demonstracao)
        mudada['empresa'] = 'Outro nome'
        demonstracao.salvar(mudada, demonstracao.obter_estado()['revisao'])
        outro_dia = date(2027, 1, 10)
        self.assertEqual(self.dados(abrir_demonstracao(self.base.pasta, outro_dia)), criar_dados(outro_dia))
        self.assertTrue(alheio.is_file())
        self.assertEqual(self.base.banco.read_bytes(), antes)

    def test_api_troca_de_base_sem_misturar_os_dados(self):
        self.base.escolher_pasta(self.nuvem)
        api = ApiDesktop(self.base)
        self.assertFalse(api.obter_estado()['valor']['demonstracao'])
        estado = api.abrir_demonstracao()['valor']
        self.assertTrue(estado['demonstracao'])
        estado['dados']['empresa'] = 'Alterada na demonstração'
        self.assertTrue(api.salvar(estado['dados'], estado['revisao'])['ok'])
        self.assertNotIn('empresa', self.dados())

        # O tema continua sendo o do usuário, mesmo mudado na demonstração.
        for resposta in (api.fazer_copia(), api.escolher_pasta(), api.escolher_arquivo(), api.restaurar('x')):
            self.assertIn('desligado na demonstração', resposta['erro'])
        api.salvar_tema('escuro')
        self.assertEqual(self.reabrir().obter_tema(), 'escuro')

        volta = api.fechar_demonstracao()['valor']
        self.assertFalse(volta['demonstracao'])
        self.assertEqual(volta['dados'], self.dados())
        self.assertTrue(api.fazer_copia()['ok'])

    def test_demonstracao_preenche_todas_as_telas_em_qualquer_dia(self):
        # Virada do ano, 29 de fevereiro e fim de mês.
        for hoje in (date(2027, 1, 1), date(2028, 2, 29), date(2026, 3, 31), date(2026, 12, 31)):
            with self.subTest(hoje):
                dados = criar_dados(hoje)
                validar_dados(dados)
                meses = {servico['data'][:7] for servico in dados['servicos']}
                self.assertLessEqual({f'{hoje.year - 1}-{mes:02}' for mes in range(1, 13)}, meses)
                do_ano = [s for s in dados['servicos'] if s['data'].startswith(str(hoje.year - 1))]
                self.assertAlmostEqual(len(do_ano) / 12, 20, delta=1)
                self.assertEqual(
                    {orcamento['situacao'] for orcamento in dados['orcamentos']},
                    {'Em orçamento', 'Enviado', 'Fechado', 'Perdido', 'Cancelado'},
                )
                self.assertEqual(
                    {servico['situacao'] for servico in dados['servicos']},
                    {'A iniciar', 'Material comprado', 'Execução agendada', 'Concluído', 'Cancelado'},
                )
                # Mesmo no primeiro dia do ano, o ano e o mês atuais têm movimento.
                recebimentos = [
                    recebimento['data']
                    for servico in dados['servicos']
                    for parcela in servico['parcelas']
                    for recebimento in parcela['recebimentos']
                ]
                self.assertEqual(max(recebimentos), hoje.isoformat())

    def arquivos_temporarios(self):
        return list(self.base.pasta.glob('*.partial'))

    def test_cancelar_a_restauracao_apaga_o_arquivo_preparado(self):
        self.base.escolher_pasta(self.nuvem)
        copia = self.copiar()
        primeira = self.base.preparar_restauracao(copia)['identificador']
        segunda = self.base.preparar_restauracao(copia)['identificador']
        # Um cancelamento atrasado não pode apagar o arquivo que está sendo conferido.
        self.base.cancelar_restauracao(primeira)
        self.assertEqual(len(self.arquivos_temporarios()), 1)
        self.base.cancelar_restauracao(segunda)
        self.assertEqual(self.arquivos_temporarios(), [])
        self.assertRaises(ErroDeArmazenamento, self.base.restaurar, segunda)

    def test_abrir_o_aplicativo_apaga_temporarios_esquecidos(self):
        self.base.escolher_pasta(self.nuvem)
        self.base.preparar_restauracao(self.copiar())
        self.assertEqual(len(self.arquivos_temporarios()), 1)
        dados = self.dados()
        self.assertEqual(self.dados(self.reabrir()), dados)
        self.assertEqual(self.arquivos_temporarios(), [])

    def test_base_de_outra_versao_e_recusada_sem_ser_alterada(self):
        with closing(conectar(self.base.banco)) as banco:
            banco.execute('PRAGMA user_version=99')
        conteudo = self.base.banco.read_bytes()
        reaberta = self.reabrir()
        self.assertIn('versão mais nova', reaberta.obter_estado()['recuperacao'])
        self.assertEqual(reaberta.banco.read_bytes(), conteudo)


if __name__ == '__main__':
    main()

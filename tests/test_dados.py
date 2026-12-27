"""Dois computadores, bases de versões antigas e regras dos registros."""

import json
import re
import shutil
import sqlite3
import sys
from contextlib import closing
from copy import deepcopy
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import patch

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / 'src'))

from backend import regras, versoes  # noqa: E402
from backend.armazenamento import Armazenamento  # noqa: E402
from backend.banco_dados import ler_banco, ler_versao  # noqa: E402
from backend.demonstracao import criar_dados  # noqa: E402
from backend.erros import ErroDeArmazenamento  # noqa: E402
from backend.validacao import criar_dados_vazios  # noqa: E402

INICIO = datetime(2026, 12, 23, 12, 0, tzinfo=UTC)

# Escrito por extenso: não pode mudar junto com o código.
TABELA_DA_VERSAO_1 = """
    CREATE TABLE estado_app (
        registro_unico INTEGER PRIMARY KEY CHECK(registro_unico=1),
        linhagem TEXT NOT NULL,
        revisao INTEGER NOT NULL,
        atualizado_em TEXT NOT NULL,
        dados TEXT NOT NULL
    )
"""


def criar_base_da_versao_1(caminho, dados, revisao=7):
    with closing(sqlite3.connect(caminho)) as banco, banco:
        banco.execute('PRAGMA application_id=0x4F434644')
        banco.execute('PRAGMA user_version=1')
        banco.execute(TABELA_DA_VERSAO_1)
        banco.execute(
            'INSERT INTO estado_app VALUES (1, ?, ?, ?, ?)',
            ('a' * 32, revisao, '2026-12-20T10:00:00+00:00', json.dumps(dados | {'versao': 1})),
        )


class TesteDoVetorDeVersoes(TestCase):
    def test_compara_copias_de_computadores_diferentes(self):
        comum = {'a': 5, 'b': 3}
        casos = {
            versoes.IGUAL: comum,
            versoes.MAIS_NOVO: {'a': 5, 'b': 4},
            versoes.MAIS_ANTIGO: {'a': 5},
            versoes.DIVERGENTE: {'a': 4, 'b': 4},
        }
        for relacao, outra in casos.items():
            with self.subTest(relacao):
                self.assertEqual(versoes.comparar(outra, comum), relacao)

    def test_o_numero_nunca_volta_nem_com_o_relogio_atrasado(self):
        primeira = versoes.avancar({}, 'a', INICIO)
        segunda = versoes.avancar(primeira, 'a', INICIO - timedelta(days=30))
        self.assertGreater(segunda['a'], primeira['a'])


class ComPastas(TestCase):
    def setUp(self):
        temporaria = TemporaryDirectory(dir=RAIZ)
        self.addCleanup(temporaria.cleanup)
        self.pasta = Path(temporaria.name)
        self.nuvem = self.pasta / 'nuvem'
        self.nuvem.mkdir()
        self.agora = INICIO
        relogio = patch('backend.armazenamento.agora_em_utc', side_effect=lambda: self.agora)
        relogio.start()
        self.addCleanup(relogio.stop)

    def computador(self, nome):
        with patch('backend.armazenamento.platform.node', return_value=nome):
            return Armazenamento(self.pasta / nome)

    def lancar(self, base, nome):
        self.agora += timedelta(minutes=1)
        estado = base.obter_estado()
        dados = estado['dados']
        numero = dados['proximosCodigos']['c']
        dados['clientes'].append({'id': f'C-{numero:04}', 'nome': nome})
        dados['proximosCodigos']['c'] = numero + 1
        base.salvar(dados, estado['revisao'])

    def copiar(self, base):
        self.agora += timedelta(minutes=1)
        return Path(base.fazer_copia(forcar=True)['caminho'])

    def clientes(self, base):
        return [cliente['nome'] for cliente in base.obter_estado()['dados']['clientes']]


class TesteDeDoisComputadores(ComPastas):
    def setUp(self):
        super().setUp()
        self.casa = self.computador('CASA')
        self.loja = self.computador('LOJA')
        self.casa.escolher_pasta(self.nuvem)
        self.loja.escolher_pasta(self.nuvem)
        self.lancar(self.casa, 'Primeiro')
        self.restaurar(self.loja, self.copiar(self.casa))

    def restaurar(self, base, copia):
        resumo = base.preparar_restauracao(copia)
        base.restaurar(resumo['identificador'])
        return resumo

    def aviso(self, base):
        base.procurar_outros_computadores()
        outro = base.situacao_das_copias()['outro']
        return outro and (outro['computador'], outro['relacao'])

    def test_um_computador_nao_apaga_as_copias_do_outro(self):
        self.lancar(self.casa, 'Só na casa')
        da_casa = self.copiar(self.casa)
        for numero in range(6):
            self.lancar(self.loja, f'Da loja {numero}')
            self.copiar(self.loja)
        self.assertTrue(da_casa.is_file())
        self.assertIn('Só na casa', [c['nome'] for c in ler_banco(da_casa)['dados']['clientes']])
        # A loja continua limpando as próprias cópias.
        self.assertEqual(len(list(da_casa.parent.glob('*LOJA-*'))), 3)

    def test_avisa_quando_o_outro_esta_na_frente_e_restaura_a_copia_dele(self):
        self.assertIsNone(self.aviso(self.loja))  # acabou de restaurar
        self.lancar(self.loja, 'Da loja')
        self.copiar(self.loja)
        self.assertEqual(self.aviso(self.casa), ('LOJA', 'mais_novo'))

        resumo = self.casa.preparar_backup_do_outro()
        self.assertEqual((resumo['relacao'], resumo['atuais']['orcamentos']), ('mais_novo', 0))
        self.casa.restaurar(resumo['identificador'])
        self.assertEqual(self.clientes(self.casa), ['Primeiro', 'Da loja'])
        self.assertIsNone(self.aviso(self.casa))
        self.copiar(self.casa)
        self.assertIsNone(self.aviso(self.loja))

    def test_divergencia_e_avisada_e_pode_ser_resolvida_dos_dois_jeitos(self):
        self.lancar(self.casa, 'Só na casa')
        self.lancar(self.loja, 'Só na loja')
        self.copiar(self.casa)
        self.copiar(self.loja)
        self.assertEqual(self.aviso(self.casa), ('LOJA', 'divergente'))
        self.assertEqual(self.aviso(self.loja), ('CASA', 'divergente'))

        # Para a loja, a cópia da casa passa a ser a mais nova.
        revisao = self.casa.manter_este_computador()
        self.assertEqual(revisao, self.casa.obter_estado()['revisao'])
        self.assertEqual(self.clientes(self.casa), ['Primeiro', 'Só na casa'])
        self.copiar(self.casa)
        self.assertIsNone(self.aviso(self.casa))
        self.assertEqual(self.aviso(self.loja), ('CASA', 'mais_novo'))
        self.restaurar(self.loja, Path(self.loja.situacao_das_copias()['outro']['caminho']))
        self.assertEqual(self.clientes(self.loja), ['Primeiro', 'Só na casa'])
        self.copiar(self.loja)
        self.assertEqual((self.aviso(self.casa), self.aviso(self.loja)), (None, None))

    def test_voltar_a_uma_copia_antiga_nao_parece_uma_copia_velha(self):
        antiga = self.copiar(self.casa)
        self.lancar(self.casa, 'Engano')
        self.restaurar(self.loja, self.copiar(self.casa))
        resumo = self.restaurar(self.casa, antiga)
        self.assertEqual(resumo['relacao'], 'mais_antigo')
        self.copiar(self.casa)
        # A volta foi uma decisão: quem está atrás é a loja, que ainda tem o engano.
        self.assertEqual(self.aviso(self.loja), ('CASA', 'mais_novo'))
        self.assertIsNone(self.aviso(self.casa))

    def test_pasta_copiada_para_outro_computador_ganha_outro_codigo(self):
        shutil.copytree(self.pasta / 'CASA', self.pasta / 'COPIA')
        with patch('backend.armazenamento.platform.node', return_value='NOVO'):
            copiada = Armazenamento(self.pasta / 'COPIA')
        self.assertNotEqual(copiada.computador, self.casa.computador)
        self.assertEqual(self.computador('CASA').computador, self.casa.computador)

    def test_arquivos_estranhos_e_de_outra_empresa_nao_geram_aviso(self):
        pasta = Path(self.casa.situacao_das_copias()['pasta'])
        (pasta / 'OfflineCashflow - OUTRO-abc123 - 2026-12-24 10h00m00s.sqlite3').write_bytes(b'incompleto')
        outra_empresa = self.computador('VIZINHO')
        outra_empresa.escolher_pasta(self.nuvem)
        self.lancar(outra_empresa, 'De outra empresa')
        self.copiar(outra_empresa)
        self.assertIsNone(self.aviso(self.casa))

    def test_relogio_adiantado_nao_para_o_backup_automatico(self):
        self.agora = INICIO + timedelta(days=1000)
        self.lancar(self.casa, 'Com o relógio errado')
        self.copiar(self.casa)
        self.agora = INICIO + timedelta(days=2)
        self.lancar(self.casa, 'Com o relógio certo')
        self.assertIsNotNone(self.casa.fazer_copia())


class TesteDeVersoesAntigas(ComPastas):
    def test_base_da_versao_1_e_atualizada_e_a_original_fica_guardada(self):
        dados = criar_dados(date(2026, 12, 20))
        (self.pasta / 'CASA').mkdir()
        criar_base_da_versao_1(self.pasta / 'CASA' / 'cashflow.sqlite3', dados)
        base = self.computador('CASA')
        estado = base.obter_estado()
        self.assertEqual((estado['recuperacao'], estado['revisao']), ('', 7))
        self.assertEqual(estado['dados'], dados)
        self.assertEqual(ler_versao(base.banco), 2)
        [guardada] = (self.pasta / 'CASA' / 'bases-anteriores').glob('versao-1-*.sqlite3')
        self.assertEqual(ler_versao(guardada), 1)
        self.lancar(base, 'Depois da atualização')
        self.assertIn('Depois da atualização', self.clientes(self.computador('CASA')))

    def test_backup_da_versao_1_pode_ser_restaurado_sem_ser_alterado(self):
        dados = criar_dados(date(2026, 12, 20))
        antigo = self.nuvem / 'OfflineCashflow - 2026-12-20 10h00m00s.sqlite3'
        criar_base_da_versao_1(antigo, dados)
        conteudo = antigo.read_bytes()
        base = self.computador('CASA')
        resumo = base.preparar_restauracao(antigo)
        self.assertTrue(resumo['salva_em'])
        self.assertEqual(base.restaurar(resumo['identificador'])['dados'], dados)
        self.assertEqual(antigo.read_bytes(), conteudo)

    def test_falha_na_atualizacao_deixa_a_base_como_estava(self):
        (self.pasta / 'CASA').mkdir()
        caminho = self.pasta / 'CASA' / 'cashflow.sqlite3'
        criar_base_da_versao_1(caminho, criar_dados_vazios())
        conteudo = caminho.read_bytes()
        com_defeito = {1: lambda banco: banco.execute('SELECT nada')}
        with patch.dict('backend.migracoes.MIGRACOES', com_defeito), self.assertLogs(level='ERROR'):
            base = self.computador('CASA')
        self.assertIn('Eles continuam guardados', base.obter_estado()['recuperacao'])
        self.assertEqual(caminho.read_bytes(), conteudo)
        self.assertEqual(list(caminho.parent.glob('*.partial')), [])
        # Com o problema resolvido, a próxima abertura atualiza a base.
        self.assertEqual(self.computador('CASA').obter_estado()['recuperacao'], '')


class TesteDasRegras(ComPastas):
    def setUp(self):
        super().setUp()
        self.base = self.computador('CASA')
        self.base.salvar(criar_dados(date(2026, 12, 23)), 0)

    def ativo(self, dados):
        return next(
            servico
            for servico in dados['servicos']
            if servico['situacao'] == 'Concluído' and servico['parcelas'][0]['recebimentos']
        )

    def test_cada_problema_e_recusado_com_o_nome_do_registro(self):
        problemas = {
            'a data não existe no calendário': lambda d: d['retiradas'][0].update(data='2026-02-31'),
            'o sócio não está cadastrado': lambda d: d['retiradas'][0].update(socio='Desconhecido'),
            'o mês de referência não existe': lambda d: d['retiradas'][0].update(mesReferencia='2026-13'),
            'o nome está vazio': lambda d: d['clientes'][0].update(nome=' '),
            'a situação não é uma das opções': lambda d: self.ativo(d).update(situacao='Inventada'),
            'entre 0% e 100%': lambda d: self.ativo(d).update(percentualEmpresa=500),
            'a data do serviço não foi informada': lambda d: self.ativo(d).update(data=''),
            'falta informar a conta': lambda d: self.ativo(d).update(conta=''),
            'na parcela 1, a data de vencimento': lambda d: self.ativo(d)['parcelas'][0].pop('vencimento'),
            'o total recebido é maior': lambda d: self.ativo(d)['parcelas'][0]['recebimentos'].append(
                {'valor': 1, 'data': '2026-12-01', 'conta': 'A-0001'}
            ),
            'o total pago é maior': lambda d: d['contasAPagar'][0].update(valor=1),
            'a data do saldo inicial': lambda d: d['contas'][0].update(dataSaldoInicial='01/01/2026'),
        }
        for mensagem, estragar in problemas.items():
            with self.subTest(mensagem):
                dados = self.base.obter_estado()['dados']
                estragar(dados)
                self.assertRaisesRegex(ErroDeArmazenamento, mensagem, self.base.salvar, dados, 1)
        dados = self.base.obter_estado()['dados']
        self.ativo(dados)['data'] = ''
        self.assertRaisesRegex(ErroDeArmazenamento, r'^Serviço de \w+', self.base.salvar, dados, 1)

    def estragar_no_arquivo(self, caminho, estragar):
        """Muda os dados por fora do aplicativo, como uma versão com defeito."""
        with closing(sqlite3.connect(caminho)) as banco, banco:
            dados = json.loads(banco.execute('SELECT dados FROM estado_app').fetchone()[0])
            estragar(dados)
            banco.execute('UPDATE estado_app SET dados=?', (json.dumps(dados),))

    def test_registro_antigo_com_problema_nao_impede_outros_lancamentos(self):
        self.estragar_no_arquivo(self.base.banco, lambda d: d['retiradas'][0].update(data='2026-02-31'))
        reaberta = self.computador('CASA')
        self.assertEqual(reaberta.obter_estado()['recuperacao'], '')
        self.lancar(reaberta, 'Cliente novo')
        dados = reaberta.obter_estado()['dados']
        dados['retiradas'][0]['valor'] += 100  # ao mexer nele, a regra passa a valer
        self.assertRaisesRegex(
            ErroDeArmazenamento, 'não existe', reaberta.salvar, dados, reaberta.obter_estado()['revisao']
        )

    def test_backup_com_problema_e_recusado_sem_tocar_na_base(self):
        self.base.escolher_pasta(self.nuvem)
        copia = self.copiar(self.base)
        self.estragar_no_arquivo(copia, lambda d: self.ativo(d)['parcelas'][0].pop('vencimento'))
        antes = deepcopy(self.base.obter_estado())
        self.assertRaisesRegex(
            ErroDeArmazenamento, 'tem um registro com problema', self.base.preparar_restauracao, copia
        )
        self.assertEqual(self.base.obter_estado(), antes)
        self.assertEqual(list(self.base.pasta.glob('*.partial')), [])

    def test_listas_iguais_as_da_tela(self):
        constantes = (RAIZ / 'src/frontend/scripts/core/constantes.js').read_text(encoding='utf-8')
        for nome in ('SITUACOES_DO_ORCAMENTO', 'SITUACOES_DO_SERVICO', 'SOCIOS_INICIAIS'):
            with self.subTest(nome):
                lista = re.search(rf'const {nome} = \[(.*?)\]', constantes, re.S)[1]
                self.assertEqual(tuple(re.findall(r"'([^']+)'", lista)), getattr(regras, nome))


if __name__ == '__main__':
    main()

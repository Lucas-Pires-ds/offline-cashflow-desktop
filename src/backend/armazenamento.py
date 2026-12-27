import json
import logging
import platform
import re
import shutil
import sqlite3
import threading
import uuid
from contextlib import closing, suppress
from copy import deepcopy
from datetime import datetime, timedelta
from pathlib import Path

from backend import versoes
from backend.banco_dados import (
    VERSAO_DO_BANCO,
    agora_em_utc,
    arquivo_temporario,
    atualizar_versoes,
    codificar_dados,
    conectar,
    contar_registros,
    copiar_banco,
    criar_banco,
    gravar_no_disco,
    ler_banco,
    ler_identificacao,
    ler_versao,
)
from backend.copias_seguranca import (
    apagar_copias_antigas,
    dar_nome_definitivo,
    ler_data_da_copia,
    listar_ultima_de_cada_computador,
)
from backend.erros import ErroDeArmazenamento
from backend.regras import validar_regras
from backend.validacao import criar_dados_vazios

INTERVALO_ENTRE_COPIAS = timedelta(hours=1)
TEMAS = ('sistema', 'claro', 'escuro')
PASTA_DAS_COPIAS = 'Backups-OfflineCashflow'
NOME_DO_BANCO = 'cashflow.sqlite3'
ARQUIVO_DE_CONFIGURACAO = 'backup-config.json'

SUFIXOS_AUXILIARES = ('-wal', '-journal', '-shm')
CODIGOS_DE_BANCO_DANIFICADO = (sqlite3.SQLITE_CORRUPT, sqlite3.SQLITE_NOTADB)


class Armazenamento:
    """`atual` é None em recuperação, quando nada pode ser gravado até restaurar uma cópia.

    A trava existe porque o backup automático roda em outra thread.
    """

    def __init__(self, pasta):
        self.pasta = pasta.resolve()
        self.pasta.mkdir(parents=True, exist_ok=True)
        self.banco = self.pasta / NOME_DO_BANCO
        self.arquivo_de_configuracao = self.pasta / ARQUIVO_DE_CONFIGURACAO
        self.trava = threading.RLock()
        self.configuracao = {}
        self.erro_de_configuracao = ''
        self.ultima_tentativa = None
        self.restauracao_preparada = None
        self.erro_de_abertura = ''
        self.atual = None
        self.outro_computador = None
        self._apagar_temporarios_esquecidos()
        self._ler_configuracao()
        self._identificar_computador()
        self._abrir_base()

    # ---------- Abertura e configuração ----------

    def _apagar_temporarios_esquecidos(self):
        """Seguro porque só uma janela abre por vez."""
        for caminho in self.pasta.glob('*.partial'):
            with suppress(OSError):
                caminho.unlink()

    def _ler_configuracao(self):
        if not self.arquivo_de_configuracao.exists():
            return
        try:
            configuracao = json.loads(self.arquivo_de_configuracao.read_text(encoding='utf-8'))
            if not isinstance(configuracao, dict):
                raise ValueError('Configuração inválida')
            self.configuracao = configuracao
        except (OSError, ValueError):
            self.erro_de_configuracao = (
                'Não foi possível abrir a configuração dos backups. Escolha novamente a pasta de destino.'
            )

    def _identificar_computador(self):
        """Código único do computador, guardado fora da base e dos backups.

        Se o nome do Windows mudou, a pasta pode ter sido copiada de outra máquina: gera outro código.
        """
        nome = platform.node() or 'computador'
        guardado = self.configuracao.get('computador')
        if isinstance(guardado, dict) and guardado.get('nome') == nome and guardado.get('codigo'):
            self.computador = guardado['codigo']
        else:
            self.computador = uuid.uuid4().hex[:12]
            if not self.erro_de_configuracao:
                try:
                    self._salvar_configuracao(computador={'nome': nome, 'codigo': self.computador})
                except OSError:
                    logging.exception('Não foi possível guardar a identificação do computador')
        nome_curto = re.sub(r'[^A-Za-z0-9]+', '-', nome).strip('-')[:20] or 'computador'
        self.etiqueta = f'{nome_curto}-{self.computador[:6]}'

    def _abrir_base(self):
        try:
            if not self.banco.exists():
                self._criar_primeira_base()
            elif ler_versao(self.banco) < VERSAO_DO_BANCO:
                self._atualizar_base_antiga()
            self.atual = ler_banco(self.banco, verificar_integridade=True)
            if not self.configuracao.get('inicializado') and not self.erro_de_configuracao:
                self._salvar_configuracao(inicializado=True)
        except ErroDeArmazenamento as erro:
            self._entrar_em_recuperacao(str(erro))
        except (OSError, sqlite3.Error):
            self._entrar_em_recuperacao('Não foi possível abrir a base local.')

    def _criar_primeira_base(self):
        """Recusa se já existiu uma base aqui: criar outra vazia esconderia a perda."""
        ja_teve_base = (
            self.configuracao.get('inicializado')
            or self.erro_de_configuracao
            or any(caminho.exists() for caminho in self._arquivos_auxiliares())
        )
        if ja_teve_base:
            raise ErroDeArmazenamento(
                'Seus dados não foram encontrados neste computador. Restaure um backup para continuar.'
            )
        with arquivo_temporario(self.pasta, 'nova-base') as nova:
            criar_banco(nova, criar_dados_vazios())
            ler_banco(nova, verificar_integridade=True)
            gravar_no_disco(nova)
            nova.replace(self.banco)

    def _atualizar_base_antiga(self):
        """Atualiza uma cópia e troca só depois de conferir. A original vai para bases-anteriores."""
        versao = ler_versao(self.banco)
        momento = agora_em_utc().strftime('%Y%m%dT%H%M%S%fZ')
        try:
            with arquivo_temporario(self.pasta, 'atualizacao') as nova:
                copiar_banco(self.banco, nova, atualizar_formato=True)
                guardada = self._pasta_das_bases_anteriores() / f'versao-{versao}-{momento}.sqlite3'
                with closing(conectar(self.banco)) as origem, closing(conectar(guardada)) as destino:
                    origem.backup(destino)
                gravar_no_disco(guardada)
                self._trocar_banco(nova, f'versao-{versao}-{momento}')
        except (OSError, sqlite3.Error, ValueError, KeyError, TypeError) as erro:
            logging.exception('Falha ao atualizar a base da versão %s', versao)
            raise ErroDeArmazenamento(
                'Não foi possível atualizar seus dados para esta versão. '
                'Eles continuam guardados, sem alteração.'
            ) from erro
        logging.info('Base atualizada da versão %s para a %s', versao, VERSAO_DO_BANCO)

    def _entrar_em_recuperacao(self, mensagem):
        self.atual = None
        self.erro_de_abertura = mensagem

    def _arquivos_auxiliares(self):
        return [self.banco.with_name(self.banco.name + sufixo) for sufixo in SUFIXOS_AUXILIARES]

    def _salvar_configuracao(self, **mudancas):
        nova = {**self.configuracao, **mudancas}
        with arquivo_temporario(self.pasta, 'configuracao') as temporario:
            temporario.write_text(json.dumps(nova, ensure_ascii=False), encoding='utf-8')
            gravar_no_disco(temporario)
            temporario.replace(self.arquivo_de_configuracao)
        self.configuracao = nova
        self.erro_de_configuracao = ''

    # ---------- Tema ----------

    def obter_tema(self):
        tema = self.configuracao.get('tema')
        return tema if tema in TEMAS else 'sistema'

    def salvar_tema(self, tema):
        if tema not in TEMAS:
            raise ErroDeArmazenamento('Escolha um tema da lista.')
        with self.trava:
            self._salvar_configuracao(tema=tema)

    # ---------- Leitura e gravação ----------

    def obter_estado(self):
        with self.trava:
            if self.atual is None:
                return {'dados': None, 'revisao': None, 'recuperacao': self.erro_de_abertura}
            dados = deepcopy(self.atual['dados'])
            return {'dados': dados, 'revisao': self.atual['revisao'], 'recuperacao': ''}

    def _exigir_base_aberta(self):
        if self.atual is None:
            raise ErroDeArmazenamento(
                'A base está em recuperação. Restaure um backup antes de gravar lançamentos.'
            )

    def salvar(self, dados, revisao_esperada):
        """Recusa a gravação se `revisao_esperada` não for a atual (controle otimista)."""
        with self.trava:
            self._exigir_base_aberta()
            texto = codificar_dados(dados)
            validar_regras(dados, self.atual['dados'])
            momento = agora_em_utc()
            agora = momento.isoformat()
            novas_versoes = versoes.avancar(self.atual['versoes'], self.computador, momento)
            try:
                with closing(conectar(self.banco)) as banco, banco:
                    linhas_alteradas = banco.execute(
                        'UPDATE estado_app SET dados=?, atualizado_em=?, versoes=?, revisao=revisao+1 '
                        'WHERE registro_unico=1 AND revisao=? AND linhagem=?',
                        (texto, agora, json.dumps(novas_versoes), revisao_esperada, self.atual['linhagem']),
                    ).rowcount
                    if linhas_alteradas != 1:
                        raise ErroDeArmazenamento(
                            'A base mudou. Reabra o aplicativo para carregar os dados atuais.'
                        )
            except sqlite3.Error as erro:
                if getattr(erro, 'sqlite_errorcode', None) in CODIGOS_DE_BANCO_DANIFICADO:
                    self._entrar_em_recuperacao(
                        'Não foi possível ler seus dados. Abra a página Backup para restaurar um backup.'
                    )
                raise ErroDeArmazenamento(
                    'Não foi possível salvar. Confira o espaço disponível no computador.'
                ) from erro
            self.atual = {
                **self.atual,
                'revisao': revisao_esperada + 1,
                'atualizado_em': agora,
                'dados': deepcopy(dados),
                'versoes': novas_versoes,
            }
            return self.atual['revisao']

    def _identificacao_atual(self):
        """Muda a cada gravação."""
        return self.atual and (self.atual['linhagem'], self.atual['revisao'])

    # ---------- Cópias de segurança ----------

    def situacao_das_copias(self):
        with self.trava:
            ultima = self.configuracao.get('ultima_copia') or {}
            identificacao_da_copia = (ultima.get('linhagem'), ultima.get('revisao'))
            return {
                'pasta': self.configuracao.get('pasta', ''),
                'ultima': ultima,
                'erro': self.erro_de_configuracao or self.configuracao.get('erro_copia', ''),
                'ha_alteracoes': self.atual is not None
                and identificacao_da_copia != self._identificacao_atual(),
                'recuperacao': self.erro_de_abertura,
                'local': str(self.banco),
                'outro': self.outro_computador,
            }

    def escolher_pasta(self, pasta):
        with self.trava:
            escolhida = pasta.resolve(strict=True)
            if not escolhida.is_dir():
                self._recusar_pasta()
            self._exigir_pasta_externa(escolhida)
            ja_e_a_pasta_das_copias = escolhida.name.casefold() == PASTA_DAS_COPIAS.casefold()
            destino = escolhida if ja_e_a_pasta_das_copias else escolhida / PASTA_DAS_COPIAS
            destino.mkdir(exist_ok=True)
            destino = destino.resolve(strict=True)
            self._exigir_pasta_externa(destino)
            self._testar_gravacao(destino)

            mudancas = {'pasta': str(destino), 'erro_copia': ''}
            if str(destino) != self.configuracao.get('pasta'):
                mudancas['ultima_copia'] = None
            self._salvar_configuracao(**mudancas)
            return self.situacao_das_copias()

    def _exigir_pasta_externa(self, pasta):
        """Uma cópia junto da base original se perderia com ela."""
        if pasta == self.pasta or self.pasta in pasta.parents:
            self._recusar_pasta()

    @staticmethod
    def _recusar_pasta():
        raise ErroDeArmazenamento('Escolha uma pasta de backup fora da pasta de dados do aplicativo.')

    @staticmethod
    def _testar_gravacao(pasta):
        # A falha ao apagar também importa: a limpeza das cópias precisa dessa permissão.
        teste = pasta / f'teste-{uuid.uuid4().hex}.partial'
        try:
            with teste.open('xb') as arquivo:
                arquivo.write(b'offline-cashflow')
        finally:
            teste.unlink(missing_ok=True)

    def _anotar_erro_de_copia(self, mensagem):
        try:
            self._salvar_configuracao(erro_copia=mensagem)
        except OSError:
            self.erro_de_configuracao = mensagem

    def fazer_copia(self, *, forcar=False, ao_fechar=False):
        """Sem `forcar`, só copia se houver alterações e, exceto `ao_fechar`, uma vez por hora."""
        with self.trava:
            situacao = self.situacao_das_copias()
            if self.atual is None or not situacao['pasta']:
                if not forcar:
                    return None
                self._exigir_base_aberta()
                raise ErroDeArmazenamento('Escolha a pasta de backup primeiro.')
            if not forcar and not situacao['ha_alteracoes']:
                return None
            agora = agora_em_utc()
            if not forcar and not ao_fechar:
                if self._copiou_ha_pouco(situacao['ultima'], agora):
                    return None
                self.ultima_tentativa = agora
            try:
                return self._gravar_copia(Path(situacao['pasta']), agora)
            except (OSError, sqlite3.Error, ErroDeArmazenamento) as erro:
                mensagem = 'Falha ao gravar o backup. Confira o espaço e o acesso à pasta.'
                if isinstance(erro, ErroDeArmazenamento):
                    mensagem = str(erro)
                self._anotar_erro_de_copia(mensagem)
                if forcar:
                    raise ErroDeArmazenamento(mensagem) from erro
                return None

    def _copiou_ha_pouco(self, ultima_copia, agora):
        """Conta também as tentativas que falharam, para não repetir a cada minuto."""
        # Data no futuro veio de um relógio errado e não pode parar o backup.
        momentos = []
        if ultima_copia.get('salva_em'):
            momentos.append(datetime.fromisoformat(ultima_copia['salva_em']))
        if self.ultima_tentativa:
            momentos.append(self.ultima_tentativa)
        return any(timedelta(0) <= agora - momento < INTERVALO_ENTRE_COPIAS for momento in momentos)

    def _gravar_copia(self, pasta, agora):
        if not pasta.is_dir():
            raise ErroDeArmazenamento('A pasta de backup está indisponível. Confira a pasta sincronizada.')
        with arquivo_temporario(pasta, 'copia') as temporario:
            conteudo = copiar_banco(self.banco, temporario)
            destino = dar_nome_definitivo(temporario, pasta, self.etiqueta, agora)
        copia = {
            'caminho': str(destino),
            'salva_em': agora.isoformat(),
            'revisao': conteudo['revisao'],
            'linhagem': conteudo['linhagem'],
        }
        self._salvar_configuracao(ultima_copia=copia, erro_copia='')
        try:
            apagar_copias_antigas(pasta, conteudo['linhagem'], self.etiqueta, agora)
        except (OSError, ErroDeArmazenamento):
            self._anotar_erro_de_copia(
                'O backup foi gravado. A limpeza dos backups antigos poderá ser repetida no próximo.'
            )
        return copia

    # ---------- Outros computadores ----------

    def procurar_outros_computadores(self):
        """Preenche `outro_computador` se houver na pasta gravações que faltam aqui."""
        with self.trava:
            pasta = self.configuracao.get('pasta')
            atual = self.atual
        encontrados = []
        if pasta and atual:
            for etiqueta, data, caminho in listar_ultima_de_cada_computador(Path(pasta), self.etiqueta):
                relacao = self._comparar_com_a_base(caminho, atual)
                if relacao in (versoes.MAIS_NOVO, versoes.DIVERGENTE):
                    encontrados.append(
                        {
                            'computador': etiqueta.rsplit('-', 1)[0],
                            'caminho': str(caminho),
                            'salva_em': data.isoformat(),
                            'relacao': relacao,
                        }
                    )
        # Usa o último da lista: divergência tem prioridade, depois o mais recente.
        encontrados.sort(key=lambda item: (item['relacao'] == versoes.DIVERGENTE, item['salva_em']))
        with self.trava:
            if self.atual is atual:  # nada foi gravado enquanto os arquivos eram lidos
                self.outro_computador = encontrados[-1] if encontrados else None

    @staticmethod
    def _comparar_com_a_base(caminho, atual):
        outra = ler_identificacao(caminho)
        if outra is None or outra['linhagem'] != atual['linhagem']:
            return versoes.OUTRA_BASE
        relacao = versoes.comparar(outra['versoes'], atual['versoes'])
        if relacao in (versoes.MAIS_NOVO, versoes.DIVERGENTE):
            # Os dados podem ser os mesmos, por exemplo depois de um restaurar o outro.
            with suppress(ErroDeArmazenamento):
                if ler_banco(caminho)['dados'] == atual['dados']:
                    return versoes.IGUAL
        return relacao

    def preparar_backup_do_outro(self):
        with self.trava:
            if not self.outro_computador:
                raise ErroDeArmazenamento('Não há um backup mais novo de outro computador.')
            return self.preparar_restauracao(Path(self.outro_computador['caminho']))

    def manter_este_computador(self):
        """Junta as versões da outra cópia às daqui, e esta base passa a ser a mais nova."""
        with self.trava:
            self._exigir_base_aberta()
            outro = self.outro_computador
            identificacao = outro and ler_identificacao(Path(outro['caminho']))
            if not identificacao:
                raise ErroDeArmazenamento('O backup do outro computador não está mais disponível.')
            anterior = self.atual
            juntas = versoes.juntar(anterior['versoes'], identificacao['versoes'])
            self.atual = {**anterior, 'versoes': juntas}
            try:
                revisao = self.salvar(anterior['dados'], anterior['revisao'])
            except ErroDeArmazenamento:
                self.atual = anterior
                raise
            self.outro_computador = None
            return revisao

    # ---------- Restauração ----------

    def preparar_restauracao(self, escolhido):
        """Confere uma cópia do arquivo e devolve o resumo. A base em uso não é tocada."""
        with self.trava:
            self._descartar_restauracao_preparada()
            identificador = uuid.uuid4().hex
            caminho = self.pasta / f'restauracao-{identificador}.partial'
            try:
                conteudo = self._ler_arquivo_escolhido(escolhido, caminho)
            except Exception:
                caminho.unlink(missing_ok=True)
                raise
            self.restauracao_preparada = {
                'caminho': caminho,
                'identificador': identificador,
                'base_esperada': self._identificacao_atual(),
            }
            data_da_copia, _ = ler_data_da_copia(escolhido.name)
            return {
                'identificador': identificador,
                'nome': escolhido.name,
                'atualizado_em': conteudo['atualizado_em'],
                'salva_em': data_da_copia.isoformat() if data_da_copia else '',
                'contagens': contar_registros(conteudo['dados']),
                'atuais': contar_registros(self.atual['dados']) if self.atual else None,
                'atuais_atualizados_em': self.atual['atualizado_em'] if self.atual else '',
                'relacao': self._relacao_com_a_base(conteudo),
            }

    def _relacao_com_a_base(self, conteudo):
        if self.atual is None or conteudo['linhagem'] != self.atual['linhagem']:
            return versoes.OUTRA_BASE
        if conteudo['dados'] == self.atual['dados']:
            return versoes.IGUAL
        return versoes.comparar(conteudo['versoes'], self.atual['versoes'])

    def cancelar_restauracao(self, identificador):
        """O identificador evita que um cancelamento atrasado apague um arquivo escolhido depois."""
        with self.trava:
            preparada = self.restauracao_preparada
            if preparada and preparada['identificador'] == identificador:
                self._descartar_restauracao_preparada()

    def _descartar_restauracao_preparada(self):
        if self.restauracao_preparada:
            self.restauracao_preparada['caminho'].unlink(missing_ok=True)
            self.restauracao_preparada = None

    def _ler_arquivo_escolhido(self, escolhido, destino):
        if escolhido.resolve() == self.banco:
            raise ErroDeArmazenamento('Escolha um backup salvo anteriormente.')
        ler_versao(escolhido)  # recusa arquivos de outros programas
        try:
            conteudo = copiar_banco(escolhido, destino, atualizar_formato=True)
        except (sqlite3.Error, ValueError, KeyError, TypeError) as erro:
            raise ErroDeArmazenamento('Não foi possível ler estes dados. Tente abrir outro backup.') from erro
        try:
            validar_regras(conteudo['dados'])
        except ErroDeArmazenamento as erro:
            raise ErroDeArmazenamento(f'Este backup tem um registro com problema. {erro}') from erro
        return conteudo

    def restaurar(self, identificador):
        """O identificador garante que o arquivo restaurado é o que o usuário conferiu."""
        with self.trava:
            preparada = self.restauracao_preparada
            if not preparada or preparada['identificador'] != identificador:
                raise ErroDeArmazenamento('Selecione e confira o arquivo novamente.')
            if self._identificacao_atual() != preparada['base_esperada']:
                raise ErroDeArmazenamento('A base atual foi alterada. Selecione o arquivo novamente.')
            conteudo = ler_banco(preparada['caminho'], verificar_integridade=True)
            conteudo['versoes'] = self._versoes_depois_de_restaurar(conteudo)
            atualizar_versoes(preparada['caminho'], conteudo['versoes'])
            gravar_no_disco(preparada['caminho'])
            preservada = self._preservar_base_em_uso()
            self._trocar_banco(preparada['caminho'], identificador)
            self.atual = conteudo
            self.erro_de_abertura = ''
            self.restauracao_preparada = None
            self.outro_computador = None
            try:
                self._salvar_configuracao(inicializado=True, ultima_copia=None, erro_copia='')
            except OSError:
                self.erro_de_configuracao = 'Os dados foram recuperados. Confira novamente a pasta de backup.'
            return {**self.obter_estado(), 'preservada': str(preservada) if preservada else ''}

    def _versoes_depois_de_restaurar(self, conteudo):
        """Uma cópia mais antiga ou divergente passa a ser mais nova que a base substituída."""
        if self.atual is None or conteudo['linhagem'] != self.atual['linhagem']:
            return conteudo['versoes']
        if versoes.comparar(conteudo['versoes'], self.atual['versoes']) in (versoes.IGUAL, versoes.MAIS_NOVO):
            return conteudo['versoes']
        juntas = versoes.juntar(conteudo['versoes'], self.atual['versoes'])
        return versoes.avancar(juntas, self.computador, agora_em_utc())

    def _pasta_das_bases_anteriores(self):
        pasta = self.pasta / 'bases-anteriores'
        pasta.mkdir(exist_ok=True)
        return pasta

    def _preservar_base_em_uso(self):
        if not self.banco.exists():
            return None
        pasta = self._pasta_das_bases_anteriores()
        momento = agora_em_utc().strftime('%Y%m%dT%H%M%S%fZ')
        if self.atual is None:
            preservada = pasta / f'anterior-ilegivel-{momento}.bin'
            shutil.copy2(self.banco, preservada)
            gravar_no_disco(preservada)
            return preservada
        preservada = pasta / f'anterior-{momento}.sqlite3'
        with arquivo_temporario(pasta, 'anterior') as temporario:
            copiar_banco(self.banco, temporario)
            temporario.rename(preservada)
        return preservada

    def _trocar_banco(self, novo, identificador):
        """Tira antes os auxiliares do banco antigo, que o SQLite poderia aplicar ao novo."""
        movidos = []
        try:
            for auxiliar in self._arquivos_auxiliares():
                if not auxiliar.exists():
                    continue
                sufixo = auxiliar.name.removeprefix(self.banco.name)
                guardado = self._pasta_das_bases_anteriores() / f'{identificador}{sufixo}.bin'
                auxiliar.rename(guardado)
                movidos.append((auxiliar, guardado))
            novo.replace(self.banco)
        except OSError:
            for auxiliar, guardado in reversed(movidos):
                guardado.rename(auxiliar)
            raise

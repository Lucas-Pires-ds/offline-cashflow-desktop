"""API exposta ao JavaScript. O pywebview publica todo nome que não começa com `_`."""

import logging
from datetime import date
from functools import wraps
from pathlib import Path

import webview

from backend import demonstracao, orcamento_pdf
from backend.erros import ErroDeArmazenamento

ARQUIVOS_DE_BACKUP = 'Backups (*.sqlite3)'


def resposta_para_a_tela(funcao):
    @wraps(funcao)
    def chamar(*args, **kwargs):
        try:
            return {'ok': True, 'valor': funcao(*args, **kwargs)}
        except ErroDeArmazenamento as erro:
            return {'ok': False, 'erro': str(erro)}
        except Exception:
            logging.exception('Falha na ação do aplicativo: %s', funcao.__name__)
            return {
                'ok': False,
                'erro': 'Não foi possível concluir a operação. '
                'Confira o acesso ao arquivo e tente novamente.',
            }

    return chamar


class ApiDesktop:
    """`_do_usuario` é a base real. `_armazenamento` é a que está aberta: ela ou a demonstração."""

    def __init__(self, armazenamento):
        self._do_usuario = armazenamento
        self._armazenamento = armazenamento
        self._janela = None

    def _usar_janela(self, janela):
        """A janela é criada depois, porque recebe esta classe como js_api."""
        self._janela = janela

    def _abrir_dialogo(self, tipo_de_dialogo, **opcoes):
        """Devolve None se o usuário cancelar."""
        escolha = self._janela.create_file_dialog(tipo_de_dialogo, **opcoes)
        return Path(escolha[0]) if escolha else None

    def _estado_da_tela(self):
        em_demonstracao = self._armazenamento is not self._do_usuario
        return self._armazenamento.obter_estado() | {'demonstracao': em_demonstracao}

    def _exigir_base_do_usuario(self):
        """Um backup restaurado na demonstração se perderia ao sair dela."""
        if self._armazenamento is not self._do_usuario:
            raise ErroDeArmazenamento('O backup fica desligado na demonstração. Volte para os seus dados.')

    @resposta_para_a_tela
    def obter_estado(self):
        return self._estado_da_tela()

    @resposta_para_a_tela
    def abrir_demonstracao(self):
        self._armazenamento = demonstracao.abrir_demonstracao(self._do_usuario.pasta, date.today())
        return self._estado_da_tela()

    @resposta_para_a_tela
    def fechar_demonstracao(self):
        self._armazenamento = self._do_usuario
        return self._estado_da_tela()

    @resposta_para_a_tela
    def salvar(self, dados, revisao):
        return self._armazenamento.salvar(dados, revisao)

    @resposta_para_a_tela
    def salvar_tema(self, tema):
        self._do_usuario.salvar_tema(tema)

    @resposta_para_a_tela
    def situacao_das_copias(self):
        return self._armazenamento.situacao_das_copias()

    @resposta_para_a_tela
    def escolher_pasta(self):
        self._exigir_base_do_usuario()
        pasta = self._abrir_dialogo(webview.FileDialog.FOLDER, allow_multiple=False)
        return self._armazenamento.escolher_pasta(pasta) if pasta else None

    @resposta_para_a_tela
    def fazer_copia(self):
        self._exigir_base_do_usuario()
        return self._armazenamento.fazer_copia(forcar=True)

    @resposta_para_a_tela
    def preparar_backup_do_outro(self):
        self._exigir_base_do_usuario()
        return self._armazenamento.preparar_backup_do_outro()

    @resposta_para_a_tela
    def manter_este_computador(self):
        """O backup em seguida avisa o outro computador."""
        self._exigir_base_do_usuario()
        revisao = self._armazenamento.manter_este_computador()
        self._armazenamento.fazer_copia(forcar=True)
        return revisao

    @resposta_para_a_tela
    def gerar_pdf(self, orcamento):
        try:
            conteudo = orcamento_pdf.gerar_pdf(orcamento)
            caminho = self._abrir_dialogo(
                webview.FileDialog.SAVE,
                save_filename=orcamento_pdf.sugerir_nome_do_arquivo(orcamento),
                file_types=('Documento PDF (*.pdf)',),
            )
            if not caminho:
                return None
            orcamento_pdf.salvar_pdf(caminho, conteudo)
            return caminho.name
        except ValueError as erro:
            raise ErroDeArmazenamento(str(erro)) from erro
        except OSError as erro:
            raise ErroDeArmazenamento(
                'Não foi possível salvar o PDF. Escolha outra pasta ou feche o arquivo se ele estiver aberto.'
            ) from erro

    @resposta_para_a_tela
    def escolher_arquivo(self):
        self._exigir_base_do_usuario()
        arquivo = self._abrir_dialogo(
            webview.FileDialog.OPEN,
            allow_multiple=False,
            file_types=(ARQUIVOS_DE_BACKUP,),
        )
        return self._armazenamento.preparar_restauracao(arquivo) if arquivo else None

    @resposta_para_a_tela
    def restaurar(self, identificador):
        self._exigir_base_do_usuario()
        return self._armazenamento.restaurar(identificador)

    @resposta_para_a_tela
    def cancelar_restauracao(self, identificador):
        self._armazenamento.cancelar_restauracao(identificador)

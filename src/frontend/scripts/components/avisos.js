'use strict';

const DURACAO_DO_AVISO = 4200; // milissegundos

let temporizadorDoAviso;

function avisar(mensagem) {
  const caixa = $('#aviso');
  caixa.textContent = mensagem;
  clearTimeout(temporizadorDoAviso);
  temporizadorDoAviso = setTimeout(() => {
    caixa.textContent = '';
  }, DURACAO_DO_AVISO);
}

function faixaDeDesfazer() {
  if (!ultimaAlteracao || motivoDaRecuperacao) return '';
  return (
    `<div class="faixa-de-desfazer"><span>Última alteração: <strong>${escaparHtml(ultimaAlteracao.descricao)}</strong></span>` +
    `${criarBotao('Desfazer', 'desfazer', { estilo: 'pequeno discreto' })}</div>`
  );
}

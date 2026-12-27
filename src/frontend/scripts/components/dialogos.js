'use strict';

function confirmarAcao(titulo, descricao, acao, { perigo = false } = {}) {
  const janela = $('#janela-de-confirmacao');
  const botaoDeConfirmar = $('#confirmacao-confirmar');
  $('#confirmacao-titulo').textContent = titulo;
  $('#confirmacao-descricao').textContent = descricao;
  botaoDeConfirmar.textContent = acao;
  botaoDeConfirmar.classList.toggle('perigo', perigo);
  janela.returnValue = ''; // resposta da pergunta anterior
  return new Promise(responder => {
    janela.addEventListener('close', () => responder(janela.returnValue === 'confirmar'), { once: true });
    janela.showModal();
    $('#confirmacao-voltar').focus();
  });
}

/** null nas janelas que só mostram informações. */
let aoSalvarFormulario;

/** Recebe o foco de volta depois de salvar. */
let botaoDeOrigem;

let formularioAlterado = false;

async function pedirParaFecharJanela() {
  if (aoSalvarFormulario && formularioAlterado) {
    const confirmado = await confirmarAcao(
      'Descartar as alterações?',
      'As alterações serão perdidas.',
      'Descartar',
      { perigo: true },
    );
    if (!confirmado) return;
  }
  $('#janela').close();
}

$('#formulario').addEventListener('input', () => {
  formularioAlterado = true;
});
$('#formulario').addEventListener('change', () => {
  formularioAlterado = true;
});

// Esc faz a mesma pergunta do botão Cancelar.
$('#janela').addEventListener('cancel', evento => {
  evento.preventDefault();
  pedirParaFecharJanela();
});

/** `aoSalvar` devolve { mensagem, pagina }. Sem retorno, a janela continua aberta. */
function abrirJanela({ titulo, campos, aoSalvar = null, botao = 'Salvar', descricao = '' }) {
  aoSalvarFormulario = aoSalvar;
  formularioAlterado = false;
  const textoDaDescricao = descricao ? `<p class="texto-de-apoio">${escaparHtml(descricao)}</p>` : '';
  const botaoDeSalvar = aoSalvar
    ? `<button class="botao principal" type="submit">${escaparHtml(botao)}</button>`
    : '';
  $('#formulario').innerHTML =
    `<div class="janela-topo"><h2 id="formulario-titulo">${escaparHtml(titulo)}</h2>${textoDaDescricao}</div>` +
    `<div class="janela-campos">${campos}</div>` +
    '<p class="mensagem erro" id="formulario-erro" role="alert"></p>' +
    '<div class="janela-acoes">' +
    `<button class="botao" type="button" data-acao="fechar">${aoSalvar ? 'Cancelar' : 'Fechar'}</button>` +
    `${botaoDeSalvar}</div>`;

  const janela = $('#janela');
  janela.setAttribute('aria-labelledby', 'formulario-titulo');
  if (janela.open) return;
  const botaoClicado = document.activeElement?.closest('[data-acao]');
  botaoDeOrigem = botaoClicado ? { ...botaoClicado.dataset } : null;
  janela.showModal();
}

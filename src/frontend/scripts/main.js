'use strict';

const INTERVALO_DE_ATUALIZACAO = 45000; // milissegundos
const PRIMEIRA_CONFERENCIA = 3000;

async function iniciar() {
  try {
    const carregado = await chamarPython('obter_estado');
    estado = carregado.dados ?? criarDadosVazios();
    revisao = carregado.revisao;
    emDemonstracao = Boolean(carregado.demonstracao);
    motivoDaRecuperacao = carregado.recuperacao;
    situacaoDasCopias = await chamarPython('situacao_das_copias');
    if (motivoDaRecuperacao) paginaAtual = 'backup';
    desenharTela();
  } catch (erro) {
    $('#pagina').innerHTML = faixaDeAviso(escaparHtml(erro.message), { papel: 'alert' });
  }
}

function conferirBackup() {
  const ocupado = executandoAcaoDemorada || enviandoFormulario || $('#janela').open;
  if (!ocupado) atualizarSituacaoDasCopias().catch(() => {});
}

/** Com a data velha, os atrasos ficam parados e a data de hoje é recusada como futura. */
function conferirViradaDoDia() {
  if (dataLocal() === hoje) return;
  hoje = dataLocal();
  const ocupado = executandoAcaoDemorada || enviandoFormulario || $('#janela').open;
  if (!ocupado) desenharTela();
}

function manterTelaEmDia() {
  conferirViradaDoDia();
  conferirBackup();
}

$('#pagina').innerHTML = '<p class="vazio">Abrindo seus dados…</p>';

// pywebviewready pode já ter disparado.
if (window.pywebview?.api?.obter_estado) iniciar();
else window.addEventListener('pywebviewready', iniciar, { once: true });

// O Python leva um instante para olhar os backups de outros computadores.
setTimeout(conferirBackup, PRIMEIRA_CONFERENCIA);
setInterval(manterTelaEmDia, INTERVALO_DE_ATUALIZACAO);

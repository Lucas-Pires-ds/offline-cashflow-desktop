'use strict';

async function desfazerUltimaAlteracao() {
  if (!ultimaAlteracao || ultimaAlteracao.revisao !== revisao) return;
  await gravarEstado(ultimaAlteracao.dados);
  ultimaAlteracao = null;
  // O filtro pode apontar para um registro que deixou de existir.
  if (servicoFiltrado && !buscarPorId(estado.servicos, servicoFiltrado)) servicoFiltrado = '';
  if (clienteFiltrado && !buscarPorId(estado.clientes, clienteFiltrado)) clienteFiltrado = '';
  desenharTela();
  if (paginaAtual === 'backup') await atualizarSituacaoDasCopias();
  $('#pagina h1').focus({ preventScroll: true });
  avisar('Alteração desfeita.');
}

/** data-acao="orcamento" com data-chave="Q-0001" chama ACOES.orcamento('Q-0001'). */
const ACOES = {
  // Navegação e janelas
  'ir-para': abrirPagina,
  menu: () => alternarExpandido($('#abrir-menu')),
  'recolher-menu': recolherOuExpandirMenu,
  fechar: pedirParaFecharJanela,
  desfazer: desfazerUltimaAlteracao,
  'ver-detalhes': mostrarDetalhes,

  // Cadastros
  cliente: abrirCliente,
  'excluir-cliente': excluirCliente,
  'ver-orcamentos-do-cliente': mostrarOrcamentosDoCliente,
  'ver-todos-os-orcamentos': () => mostrarOrcamentosDoCliente(''),
  conta: abrirConta,
  'excluir-conta': excluirConta,
  retirada: abrirRetirada,
  'excluir-retirada': excluirRetirada,
  movimentacao: abrirMovimentacao,
  'excluir-movimentacao': excluirMovimentacao,

  // Peças e serviços, e Configurações
  empresa: abrirEmpresa,
  'abrir-demonstracao': abrirDemonstracao,
  'fechar-demonstracao': fecharDemonstracao,
  'tipo-de-item': abrirTipoDeItem,
  'excluir-tipo-de-item': excluirTipoDeItem,

  // Atalhos do Fluxo de caixa
  'ver-despesas-em-atraso': () => abrirListaComFiltro('contasAPagar', 'Em atraso'),
  'ver-servicos-com-pendencias': () => abrirListaComFiltro('servicos', 'Com pendências'),
  'ver-orcamentos-fechados': () => abrirListaComFiltro('orcamentos', 'Fechado'),

  // Despesas
  despesa: abrirDespesa,
  'excluir-despesa': excluirDespesa,
  'pagar-despesa': abrirPagamento,
  'desfazer-pagamento': desfazerPagamento,

  // Orçamentos
  orcamento: abrirOrcamento,
  'excluir-orcamento': excluirOrcamento,
  'gerar-pdf': gerarPdf,
  'gerar-pdf-do-servico': gerarPdfDoServico,
  'criar-servico': transformarOrcamentoEmServico,

  // Serviços e parcelas
  servico: abrirServico,
  'gerar-parcelas': gerarParcelas,
  'ver-parcelas': mostrarParcelasDoServico,
  'ver-recebimentos': mostrarParcelasEmAberto,
  'ver-todos-os-servicos': () => mostrarParcelasEmAberto(''),
  receber: abrirRecebimento,
  reagendar: abrirReagendamento,
  historico: abrirHistorico,
  estornar: estornarRecebimento,

  // Backup
  'escolher-pasta': escolherPastaDeCopias,
  'fazer-backup': fazerCopiaAgora,
  'restaurar-backup': escolherArquivoParaRestaurar,
  'restaurar-do-outro': restaurarDoOutroComputador,
  'manter-este-computador': manterEsteComputador,
};

const ACOES_DE_BACKUP = new Set(['escolher-pasta', 'fazer-backup', 'restaurar-backup']);

/** Liberadas enquanto a base espera uma restauração. */
const ACOES_EM_RECUPERACAO = new Set(['ir-para', 'menu', 'recolher-menu', 'fechar', ...ACOES_DE_BACKUP]);

/** Abrem janelas do Windows ou gravam arquivos. O botão fica desativado até terminarem. */
const ACOES_DEMORADAS = new Set([
  ...ACOES_DE_BACKUP,
  'restaurar-do-outro',
  'manter-este-computador',
  'gerar-pdf',
  'gerar-pdf-do-servico',
  'abrir-demonstracao',
  'fechar-demonstracao',
]);

// Atende também os botões criados depois.
document.addEventListener('click', async evento => {
  const botao = evento.target.closest('[data-acao]');
  if (!botao || enviandoFormulario || gravando || executandoAcaoDemorada) return;

  const { acao, chave } = botao.dataset;
  if (motivoDaRecuperacao && !ACOES_EM_RECUPERACAO.has(acao)) {
    avisar('Restaure um backup para continuar.');
    return;
  }

  const demorada = ACOES_DEMORADAS.has(acao);
  if (demorada) {
    executandoAcaoDemorada = true;
    botao.disabled = true;
  }
  try {
    await ACOES[acao]?.(chave);
  } catch (erro) {
    avisar(erro.message);
  } finally {
    if (demorada) {
      executandoAcaoDemorada = false;
      botao.disabled = false;
    }
  }
});

/** A tela foi redesenhada, então procura o botão de origem pela ação e pela chave. */
function devolverFoco(mudouDePagina) {
  if (!botaoDeOrigem || mudouDePagina) {
    $('#pagina h1').focus();
    window.scrollTo(0, 0);
    return;
  }
  const { acao, chave } = botaoDeOrigem;
  const novoBotao = [...document.querySelectorAll('#pagina [data-acao]')].find(
    elemento => elemento.dataset.acao === acao && elemento.dataset.chave === chave,
  );
  (novoBotao || $('#busca') || $('#pagina h1')).focus({ preventScroll: true });
}

$('#formulario').addEventListener('submit', async evento => {
  evento.preventDefault();
  if (!aoSalvarFormulario || enviandoFormulario) return;
  enviandoFormulario = true;
  const botaoDeSalvar = evento.submitter;
  if (botaoDeSalvar) botaoDeSalvar.disabled = true;
  const paginaAnterior = paginaAtual;
  try {
    const resultado = await aoSalvarFormulario(lerFormulario(evento.currentTarget));
    if (!resultado) return; // o usuário desistiu em uma pergunta
    $('#janela').close();
    if (resultado.pagina) paginaAtual = resultado.pagina;
    desenharTela();
    avisar(resultado.mensagem);
    devolverFoco(paginaAtual !== paginaAnterior);
  } catch (erro) {
    $('#formulario-erro').textContent = erro.message;
  } finally {
    enviandoFormulario = false;
    if (botaoDeSalvar) botaoDeSalvar.disabled = false;
  }
});

$('#formulario').addEventListener('input', evento => {
  const campo = evento.target;
  if (campo.dataset.periodo) formatarDataDigitada(campo);
  if (campo.type === 'tel') formatarTelefoneDigitado(campo);
  campo.removeAttribute('aria-invalid');
  $('#formulario-erro').textContent = '';
  $('#formulario-erro').classList.add('erro');
  // Cada função confere se o formulário aberto é o dela.
  atualizarPreviaDoOrcamento();
  atualizarPrecoMinimo();
  atualizarPreviaDoRecebimento();
  atualizarPreviaDaDivisao();
  atualizarCustoPorConta();
  atualizarPreviaDaParcela();
});

/** Enter vai para o campo seguinte em vez de salvar. No textarea, continua quebrando a linha. */
$('#formulario').addEventListener('keydown', evento => {
  const campo = evento.target;
  if (evento.key !== 'Enter' || evento.isComposing || !campo.matches('input, select')) return;
  // No select aberto, Enter confirma a opção.
  if (campo.matches('input')) evento.preventDefault();
  const campos = [...$('#formulario').querySelectorAll('input, select, textarea')].filter(
    item => !item.disabled && item.type !== 'hidden' && item.offsetParent !== null,
  );
  const seguinte = campos[campos.indexOf(campo) + 1] ?? $('#formulario [type="submit"]');
  seguinte?.focus();
});

$('#formulario').addEventListener('change', evento => {
  if (!evento.target.dataset.periodo) return;
  completarDataDigitada(evento.target);
  atualizarPreviaDoOrcamento();
});

document.addEventListener('input', evento => {
  if (evento.target.id !== 'busca') return;
  buscas[paginaAtual] = evento.target.value;
  atualizarListaDoComeco();
});

document.addEventListener('change', evento => {
  const { id, value: valor } = evento.target;
  if (id === 'tema-do-aplicativo') {
    escolherTema(valor).catch(erro => {
      evento.target.value = temaEscolhido();
      avisar(erro.message);
    });
  }
  if (id === 'ano-das-analises') {
    anoDasAnalises = valor;
    voltarParaAPrimeiraPagina();
    desenharTela();
    $('#ano-das-analises').focus();
  }
  if (id === 'filtro-de-parcelas') {
    filtroDeParcelas = valor;
    atualizarListaDoComeco();
  }
  if (id === 'filtro-de-orcamentos') {
    filtroDeOrcamentos = valor;
    atualizarListaDoComeco();
  }
  if (id === 'filtro-de-servicos') {
    filtroDeServicos = valor;
    atualizarListaDoComeco();
  }
  if (id === 'filtro-de-despesas') {
    filtroDeDespesas = valor;
    atualizarListaDoComeco();
  }
});

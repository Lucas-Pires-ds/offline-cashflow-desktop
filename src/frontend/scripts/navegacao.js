'use strict';

const NOVO_ORCAMENTO = { texto: 'Novo orçamento', acao: 'orcamento', icone: 'mais' };

/** `resultados` refaz só a lista, sem tirar o foco da busca. */
const PAGINAS = {
  painel: { montar: paginaDoPainel, botao: NOVO_ORCAMENTO },
  analises: { montar: paginaDeAnalises },
  orcamentos: { montar: paginaDeOrcamentos, resultados: listaDeOrcamentos, botao: NOVO_ORCAMENTO },
  servicos: { montar: paginaDeServicos, resultados: listaDeServicos },
  aReceber: { montar: paginaDeParcelas, resultados: listaDeParcelas },
  contasAPagar: {
    montar: paginaDeDespesas,
    resultados: listaDeDespesas,
    botao: { texto: 'Nova despesa', acao: 'despesa', icone: 'mais' },
  },
  contas: { montar: paginaDeContas, botao: { texto: 'Nova conta', acao: 'conta', icone: 'mais' } },
  retiradas: {
    montar: paginaDeRetiradas,
    botao: { texto: 'Registrar retirada', acao: 'retirada', icone: 'mais' },
  },
  clientes: {
    montar: paginaDeClientes,
    resultados: listaDeClientes,
    botao: { texto: 'Novo cliente', acao: 'cliente', icone: 'mais' },
  },
  pecasEServicos: {
    montar: paginaDePecasEServicos,
    botao: { texto: 'Novo tipo', acao: 'tipo-de-item', icone: 'mais' },
  },
  configuracoes: { montar: paginaDeConfiguracoes },
  backup: { montar: paginaDeBackup },
};

const botaoParaBackup = texto => criarBotao(texto, 'ir-para', { chave: 'backup', estilo: 'pequeno' });

function cabecalho() {
  const { titulo, descricao } = SECOES[paginaAtual];
  const { botao } = PAGINAS[paginaAtual];
  const noPainel = paginaAtual === 'painel';

  const formatoDaData = { day: 'numeric', month: 'long', year: 'numeric' };
  const dataDeHoje = new Intl.DateTimeFormat('pt-BR', formatoDaData).format(new Date());
  const subtitulo = noPainel
    ? `<p class="data-de-hoje">${desenharIcone('calendario')}<time datetime="${hoje}">${dataDeHoje}</time></p>`
    : `<p class="texto-de-apoio">${descricao}</p>`;

  const botaoPrincipal = botao
    ? criarBotao(botao.texto, botao.acao, { estilo: 'principal', icone: botao.icone })
    : '';
  return (
    `<header class="cabecalho"><div><h1 tabindex="-1">${titulo}</h1>${subtitulo}</div>` +
    `<div class="acoes">${botaoPrincipal}</div></header>`
  );
}

function avisosDoPainel() {
  const semDados = !estado.orcamentos.length && !estado.servicos.length && !estado.contas.length;
  const falhaNoBackup = situacaoDasCopias?.erro
    ? faixaDeAviso(escaparHtml(situacaoDasCopias.erro), {
        botao: botaoParaBackup('Conferir backup'),
        papel: 'status',
      })
    : '';
  const convite = semDados
    ? faixaDeAviso('Já tem um backup? Restaure para continuar.', {
        botao: botaoParaBackup('Restaurar backup'),
      })
    : '';
  return (
    falhaNoBackup +
    avisoDeOutroComputador() +
    (semDados && !emDemonstracao ? conviteDaDemonstracao() : '') +
    convite
  );
}

function desenharTela() {
  const noPainel = paginaAtual === 'painel';
  $('nav').innerHTML = montarMenu();
  atualizarBotaoDoMenu();
  $('#aviso-de-base').textContent = motivoDaRecuperacao ? 'Recuperação de dados' : '';
  $('#pagina').innerHTML =
    faixaDaDemonstracao() +
    cabecalho() +
    faixaDeDesfazer() +
    (noPainel ? avisosDoPainel() : '') +
    PAGINAS[paginaAtual].montar();
}

function atualizarLista() {
  const { resultados } = PAGINAS[paginaAtual];
  if (resultados) $('#resultados').innerHTML = resultados();
}

function atualizarListaDoComeco() {
  voltarParaAPrimeiraPagina();
  atualizarLista();
}

function irParaPagina(chave) {
  if (!Object.hasOwn(SECOES, chave)) return;
  if (motivoDaRecuperacao && chave !== 'backup') {
    avisar('Restaure um backup para continuar.');
    return;
  }
  paginaAtual = chave;
  voltarParaAPrimeiraPagina();
  desenharTela();
  if (chave === 'backup') atualizarSituacaoDasCopias().catch(erro => avisar(erro.message));
  $('#abrir-menu').setAttribute('aria-expanded', 'false');
  $('#pagina h1').focus();
  window.scrollTo(0, 0);
}

function abrirListaComFiltro(chave, filtro) {
  if (chave === 'contasAPagar') filtroDeDespesas = filtro;
  if (chave === 'servicos') filtroDeServicos = filtro;
  if (chave === 'orcamentos') {
    filtroDeOrcamentos = filtro;
    clienteFiltrado = '';
  }
  buscas[chave] = '';
  irParaPagina(chave);
}

/** Navegação do menu: limpa os filtros de serviço e de cliente. */
function abrirPagina(chave) {
  if (chave === 'aReceber') servicoFiltrado = '';
  if (chave === 'orcamentos') clienteFiltrado = '';
  irParaPagina(chave);
}

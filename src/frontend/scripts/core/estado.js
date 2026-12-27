'use strict';

function criarDadosVazios() {
  return {
    versao: 2,
    proximosCodigos: { q: 1, s: 1, c: 1, a: 1, w: 1, p: 1, m: 1 },
    clientes: [],
    orcamentos: [],
    servicos: [],
    contas: [],
    retiradas: [],
    contasAPagar: [],
    movimentacoes: [],
  };
}

/** Alterar só por alterarDados, em gravacao.js. */
let estado = criarDadosVazios();

/** Com a demonstração aberta, `estado` tem os dados de exemplo. */
let emDemonstracao = false;

let paginaAtual = 'painel';
let anoDasAnalises = hoje.slice(0, 4);
let filtroDeParcelas = 'Em aberto';
let servicoFiltrado = ''; // código do serviço, em A receber
let clienteFiltrado = ''; // código do cliente, em Orçamentos
let filtroDeOrcamentos = 'Todos';
let filtroDeServicos = 'Todos';
let filtroDeDespesas = 'Em aberto';
let buscas = {}; // texto buscado em cada página

function limparEscolhasDaTela() {
  anoDasAnalises = hoje.slice(0, 4);
  filtroDeParcelas = 'Em aberto';
  filtroDeOrcamentos = 'Todos';
  filtroDeServicos = 'Todos';
  filtroDeDespesas = 'Em aberto';
  servicoFiltrado = '';
  clienteFiltrado = '';
  buscas = {};
}

let situacaoDasCopias = null;
let motivoDaRecuperacao = ''; // vazio no uso normal
let revisao = null; // da última gravação, para perceber se a base mudou por fora

// Travas contra clique duplo
let gravando = false;
let enviandoFormulario = false;
let executandoAcaoDemorada = false;

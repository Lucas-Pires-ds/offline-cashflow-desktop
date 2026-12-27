'use strict';

// Dica do botão Criar serviço. Devolve '' quando o serviço já pode ser criado.
function motivoParaNaoCriarServico(orcamento, servico) {
  if (servico) return 'Este orçamento já virou serviço';
  if (ORCAMENTO_ENCERRADO.has(orcamento.situacao)) {
    return `Um orçamento ${orcamento.situacao.toLowerCase()} não vira serviço`;
  }
  return pendenciasParaVirarServico(orcamento).motivo;
}

// Orçamento que já virou serviço só pode ser visto. As alterações são feitas no serviço.
function acoesDoOrcamento(orcamento, servico) {
  const chave = orcamento.id;
  const pdf = botaoDeIcone('Gerar PDF', 'gerar-pdf', 'pdf', { chave });
  const abrir = servico
    ? botaoDeIcone('Ver orçamento', 'orcamento', 'ver', { chave })
    : botaoDeIcone('Editar', 'orcamento', 'editar', { chave });
  const excluir = botaoDeIcone('Excluir', 'excluir-orcamento', 'excluir', {
    chave,
    estilo: 'perigo',
    indisponivel: servico ? 'Um orçamento que já virou serviço não pode ser excluído' : '',
  });
  const criar = criarBotao('Criar serviço', 'criar-servico', {
    chave,
    estilo: 'pequeno principal',
    indisponivel: motivoParaNaoCriarServico(orcamento, servico),
  });
  return `<div class="acoes-da-linha">${pdf}${abrir}${excluir}${criar}</div>`;
}

function valorDoOrcamento(orcamento) {
  const parcial = orcamento.itens?.some(item => item.centavos == null) && orcamento.valor != null;
  return formatarDinheiroOpcional(orcamento.valor) + (parcial ? textoMenor('Parcial') : '');
}

function linhaDoOrcamento(orcamento) {
  const servico = servicoDoOrcamento(orcamento.id);
  const pendencias = servico ? { texto: '' } : pendenciasParaVirarServico(orcamento);
  return [
    escaparHtml(nomeFormatadoDoCliente(orcamento)),
    celulaDoServico(orcamento),
    formatarData(orcamento.data),
    temPrecoMinimo(orcamento) ? formatarDinheiro(calcularPrecoMinimo(orcamento)) : '—',
    valorDoOrcamento(orcamento),
    etiquetaDeSituacao(situacaoDoOrcamento(orcamento)),
    celulaDePendencias(pendencias.texto, pendencias.detalhe),
    acoesDoOrcamento(orcamento, servico),
  ];
}

function orcamentoApareceNaLista(orcamento) {
  const cliente = clienteFiltrado && buscarPorId(estado.clientes, clienteFiltrado);
  if (cliente && !pertenceAoCliente(orcamento, cliente)) return false;
  if (!combinaComBusca(nomeDoCliente(orcamento), orcamento.id, orcamento.descricao)) return false;
  const servico = servicoDoOrcamento(orcamento.id);
  if (filtroDeOrcamentos === 'Todos') return true;
  if (filtroDeOrcamentos === 'A completar') {
    return !servico && orcamento.situacao === 'Fechado' && dadosQueFaltamNoOrcamento(orcamento).length > 0;
  }
  return situacaoDoOrcamento(orcamento) === filtroDeOrcamentos;
}

function listaDeOrcamentos() {
  const titulos = [
    'Cliente',
    'Serviço',
    'Data',
    'Preço mínimo',
    'Valor orçado',
    'Situação',
    'Pendências',
    'Ações',
  ];
  const orcamentos = estado.orcamentos
    .filter(orcamentoApareceNaLista)
    .sort((a, b) => b.data.localeCompare(a.data) || ordemAlfabetica(nomeDoCliente(a), nomeDoCliente(b)));
  const mensagemVazia = estado.orcamentos.length
    ? 'Nenhum orçamento encontrado.'
    : 'Nenhum orçamento cadastrado.';
  const lista = tabela(titulos, orcamentos.map(linhaDoOrcamento), mensagemVazia, {
    porPagina: LINHAS_POR_PAGINA,
  });
  return listaComContagem(orcamentos.length, 'orçamento', 'orçamentos', lista);
}

function paginaDeOrcamentos() {
  // Situações do orçamento e, para os que já viraram serviço, as fases do serviço.
  const situacoes = [['Todos', 'Todas as situações'], ...SITUACOES_DO_ORCAMENTO, ...FASES_DO_SERVICO];
  const comPendencias = [['A completar', 'Fechados com pendências']];
  const filtro =
    '<select id="filtro-de-orcamentos" aria-label="Filtrar por situação">' +
    `${opcoesDeEscolha(situacoes, filtroDeOrcamentos)}<hr>` +
    `${opcoesDeEscolha(comPendencias, filtroDeOrcamentos)}</select>`;
  const quadroDaLista = quadroDeBusca(
    'Lista de orçamentos',
    listaDeOrcamentos(),
    'Buscar cliente ou serviço',
    filtro,
  );
  return faixaDoClienteEscolhido() + quadroDaLista;
}

function faixaDoClienteEscolhido() {
  const cliente = clienteFiltrado && buscarPorId(estado.clientes, clienteFiltrado);
  if (!cliente) return '';
  return (
    `<div class="servico-filtrado"><p>Orçamentos de <strong>${escaparHtml(formatarNome(cliente.nome))}</strong></p>` +
    `${criarBotao('Ver todos os orçamentos', 'ver-todos-os-orcamentos', { estilo: 'pequeno discreto' })}</div>`
  );
}

// Sem `chave`, mostra todos.
function mostrarOrcamentosDoCliente(chave) {
  clienteFiltrado = chave;
  buscas.orcamentos = '';
  filtroDeOrcamentos = 'Todos';
  irParaPagina('orcamentos');
}

// O restante é preenchido na página Serviços.
function criarServicoDoOrcamento(orcamento, codigo) {
  return {
    id: codigo,
    orcamento: orcamento.id,
    cliente: orcamento.cliente,
    nomeCliente: nomeDoCliente(orcamento),
    descricao: orcamento.descricao,
    itens: orcamento.itens,
    situacao: 'A iniciar',
    data: '',
    valor: orcamento.valor,
    custos: [...orcamento.custos],
    margem: orcamento.margem,
    observacoes: orcamento.observacoes,
    condicaoRecebimento: '',
    conta: '',
    percentualEmpresa: null,
    percentualPrimeiroSocio: null,
    cadastroPendente: true,
    parcelas: [],
  };
}

async function transformarOrcamentoEmServico(chave) {
  const orcamento = buscarPorId(estado.orcamentos, chave);
  if (!orcamento || orcamento.situacao !== 'Fechado' || servicoDoOrcamento(chave)) return;
  const faltando = dadosQueFaltamNoOrcamento(orcamento);
  if (faltando.length) throw Error(`${textoDasPendencias(faltando)}.`);

  await alterarDados(dados => {
    const jaTemServico = dados.servicos.some(servico => servico.orcamento === chave);
    if (!jaTemServico) dados.servicos.push(criarServicoDoOrcamento(orcamento, criarId(dados, 's')));
  }, 'Criação do serviço');

  // Para o serviço novo aparecer na lista.
  buscas.servicos = '';
  filtroDeServicos = 'Todos';
  irParaPagina('servicos');
  avisar('Serviço criado.');
}

async function excluirOrcamento(chave) {
  const orcamento = buscarPorId(estado.orcamentos, chave);
  if (!orcamento || servicoDoOrcamento(chave)) return;

  const editando = $('#janela').open;
  const aviso = editando ? ' As alterações ainda não salvas serão descartadas.' : '';
  const confirmado = await confirmarAcao(
    'Excluir orçamento?',
    `O orçamento de ${nomeFormatadoDoCliente(orcamento)}, registrado em ${formatarData(orcamento.data)},` +
      ` será removido da lista.${aviso}`,
    'Excluir orçamento',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    if (dados.servicos.some(servico => servico.orcamento === chave)) {
      throw Error('Este orçamento já tem um serviço vinculado.');
    }
    dados.orcamentos = dados.orcamentos.filter(registro => registro.id !== chave);
  }, 'Exclusão do orçamento');

  if (editando) $('#janela').close();
  desenharTela();
  $('#pagina [data-acao=\"desfazer\"]').focus({ preventScroll: true });
  avisar('Orçamento excluído.');
}

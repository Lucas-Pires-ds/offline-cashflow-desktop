'use strict';

// Quando faltam muitos dados, a célula mostra só a quantidade, e a lista vai no `detalhe`.
function pendenciaDoServico(servico) {
  if (precisaCompletar(servico)) {
    const faltando = dadosQueFaltamNoServico(servico);
    if (faltando.length) return resumirPendencias(faltando);
    return { texto: 'Conferir os dados do serviço' };
  }
  if (!estaAtivo(servico)) return { texto: '' };
  if (!servico.parcelas.length) return { texto: 'Parcelas a gerar' };
  if (!somaDasParcelasConfere(servico)) {
    const soma = formatarDinheiro(somar(servico.parcelas, parcela => parcela.valor));
    return {
      texto: 'Conferir parcelas',
      detalhe: `As parcelas somam ${soma}, e o valor do serviço é ${formatarDinheiro(servico.valor)}`,
    };
  }
  // Ao salvar o serviço elas são refeitas, a não ser que já tenham recebimentos.
  const deOutraCondicao = servico.parcelas.find(
    parcela => parcela.condicao && parcela.condicao !== servico.condicaoRecebimento,
  );
  if (deOutraCondicao) {
    return {
      texto: 'Conferir parcelas',
      detalhe:
        `As parcelas foram geradas como ${deOutraCondicao.condicao},` +
        ` e a condição do serviço agora é ${servico.condicaoRecebimento}`,
    };
  }
  return { texto: '' };
}

function acoesDoServico(servico) {
  const chave = servico.id;
  const editar = botaoDeIcone(precisaCompletar(servico) ? 'Completar' : 'Editar', 'servico', 'editar', {
    chave,
  });
  if (servico.parcelas.length) {
    const ver = botaoDeIcone('Ver parcelas', 'ver-parcelas', 'aReceber', { chave });
    return `<div class="acoes-da-linha">${editar}${ver}</div>`;
  }
  const cancelado = servico.situacao === 'Cancelado';
  let motivo = '';
  if (cancelado) motivo = 'Um serviço cancelado não tem parcelas a gerar';
  else if (!estaAtivo(servico)) motivo = 'Complete os dados do serviço para gerar as parcelas';
  const gerar = botaoDeIcone('Gerar parcelas', 'gerar-parcelas', 'aReceber', {
    chave,
    indisponivel: motivo,
  });
  return `<div class="acoes-da-linha">${editar}${gerar}</div>`;
}

function servicoApareceNaLista(servico) {
  if (!combinaComBusca(nomeDoCliente(servico), servico.id, servico.descricao)) return false;
  if (filtroDeServicos === 'Todos') return true;
  if (filtroDeServicos === 'Com pendências') return !!pendenciaDoServico(servico).texto;
  return servico.situacao === filtroDeServicos;
}

function celulaDoQueFalta(servico) {
  const { texto, detalhe } = pendenciaDoServico(servico);
  return celulaDePendencias(texto, detalhe);
}

const linhaDoServico = servico => {
  const { venda, custo } = vendaECusto(servico);
  return [
    escaparHtml(nomeFormatadoDoCliente(servico)),
    celulaDoServico(servico),
    formatarData(servico.data),
    formatarDinheiro(venda),
    formatarDinheiro(custo),
    valorColorido(venda - custo),
    etiquetaDeSituacao(servico.situacao),
    celulaDoQueFalta(servico),
    acoesDoServico(servico),
  ];
};

// Primeiro os serviços a completar.
const ordemDosServicos = (a, b) =>
  Number(!!b.cadastroPendente) - Number(!!a.cadastroPendente) ||
  ordemAlfabetica(nomeDoCliente(a), nomeDoCliente(b)) ||
  ordemAlfabetica(a.descricao, b.descricao);

function listaDeServicos() {
  const titulos = [
    'Cliente',
    'Serviço',
    'Data',
    'Venda',
    'Custo',
    'Lucro',
    'Situação',
    'Pendências',
    'Ações',
  ];
  const servicos = estado.servicos.filter(servicoApareceNaLista).sort(ordemDosServicos);
  const mensagemVazia = estado.servicos.length
    ? 'Nenhum serviço encontrado.'
    : 'Os serviços são criados a partir de orçamentos fechados.';
  const lista = tabela(titulos, servicos.map(linhaDoServico), mensagemVazia, {
    porPagina: LINHAS_POR_PAGINA,
  });
  return listaComContagem(servicos.length, 'serviço', 'serviços', lista);
}

function paginaDeServicos() {
  const situacoes = [['Todos', 'Todas as situações'], ...SITUACOES_DO_SERVICO];
  const filtro =
    '<select id="filtro-de-servicos" aria-label="Filtrar por situação">' +
    `${opcoesDeEscolha(situacoes, filtroDeServicos)}<hr>` +
    `${opcoesDeEscolha(['Com pendências'], filtroDeServicos)}</select>`;
  return quadroDeBusca('Lista de serviços', listaDeServicos(), 'Buscar cliente ou serviço', filtro);
}

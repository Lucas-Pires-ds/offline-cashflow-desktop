'use strict';

const FORMATO_DO_NOME_DO_MES = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

// '2026-09' vira 'Setembro'.
function nomeDoMes(mes) {
  const [ano, numero] = mes.split('-').map(Number);
  return formatarDescricao(FORMATO_DO_NOME_DO_MES.format(new Date(ano, numero - 1, 1)));
}

function formatarPercentual(valor) {
  if (valor === null || !Number.isFinite(valor)) return '—';
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

const margemDeLucro = ({ vendas, lucro }) => (vendas ? (100 * lucro) / vendas : null);

function escolhaDoAno() {
  return (
    '<label class="escolha-do-ano">Ano analisado' +
    `<select id="ano-das-analises">${opcoesDeEscolha(anosComDados(estado), anoDasAnalises)}</select></label>`
  );
}

function quadroDoResultado() {
  const meses = resultadoPorMes(estado, anoDasAnalises);
  const linha = (nome, resultado) => [
    nome,
    String(resultado.quantidade),
    formatarDinheiro(resultado.vendas),
    formatarDinheiro(resultado.custos),
    valorColorido(resultado.lucro),
    formatarPercentual(margemDeLucro(resultado)),
    formatarDinheiro(resultado.empresa),
    ...resultado.socios.map(formatarDinheiro),
  ];
  const titulos = [
    'Mês',
    'Serviços',
    'Vendas',
    'Custos',
    'Lucro',
    'Margem',
    'Empresa',
    ...listarSocios(estado),
  ];
  const total = somarResultado(servicosDoAno(estado, anoDasAnalises));
  const lista = tabela(
    titulos,
    meses.map(mes => linha(nomeDoMes(mes.mes), mes)),
    'Nenhum serviço neste ano.',
    { ordenavel: false, rodape: linha('Total', total) },
  );
  return quadro('Resultado dos serviços', lista, {
    nota: 'Pela data do serviço.',
  });
}

function quadroDoCaixaPorMes() {
  const meses = movimentoPorMes(estado, anoDasAnalises);
  const total = resumirMovimentos(listarMovimentos(estado, hoje), anoDasAnalises);
  const comOutrasEntradas = total.outrasEntradas > 0;
  const comDevolucoes = total.devolucoes > 0;
  const linha = (nome, { entradas, outrasEntradas, custos, despesas, devolucoes, retiradas, saldo }) => [
    nome,
    formatarDinheiro(entradas),
    ...(comOutrasEntradas ? [formatarDinheiro(outrasEntradas)] : []),
    formatarDinheiro(custos),
    formatarDinheiro(despesas),
    ...(comDevolucoes ? [formatarDinheiro(devolucoes)] : []),
    formatarDinheiro(retiradas),
    valorColorido(saldo),
  ];
  const titulos = [
    'Mês',
    'Recebimentos',
    ...(comOutrasEntradas ? ['Outras entradas'] : []),
    'Custos dos serviços',
    'Despesas',
    ...(comDevolucoes ? ['Devoluções'] : []),
    'Retiradas',
    'Saldo do mês',
  ];
  const lista = tabela(
    titulos,
    meses.map(mes => linha(nomeDoMes(mes.mes), mes)),
    'Nenhuma entrada ou saída neste ano.',
    { ordenavel: false, rodape: linha('Total', total) },
  );
  return quadro('Entradas e saídas do caixa', lista, {
    nota: 'Pela data do lançamento.',
  });
}

const CLIENTES_POR_PAGINA = 10;

function quadroPorCliente() {
  const linhas = resultadoPorCliente(estado, anoDasAnalises).map(cliente => [
    escaparHtml(cliente.cliente),
    String(cliente.quantidade),
    formatarDinheiro(cliente.vendas),
    valorColorido(cliente.lucro),
    formatarPercentual(margemDeLucro(cliente)),
    cliente.emAberto ? formatarDinheiro(cliente.emAberto) : '—',
  ]);
  const titulos = ['Cliente', 'Serviços', 'Vendas', 'Lucro', 'Margem', 'Em aberto'];
  const lista = tabela(titulos, linhas, 'Nenhum serviço neste ano.', { porPagina: CLIENTES_POR_PAGINA });
  return quadro('Por cliente', lista, {
    nota: 'Por valor vendido.',
  });
}

function quadroPorTipo() {
  const tipos = vendasPorTipo(estado, anoDasAnalises);
  const total = somar(tipos, tipo => tipo.vendas);
  const linhas = tipos.map(tipo => [
    escaparHtml(tipo.tipo),
    String(tipo.itens),
    formatarDinheiro(tipo.vendas),
    formatarPercentual(total ? (100 * tipo.vendas) / total : null),
  ]);
  const semTipo = tipos.some(tipo => tipo.tipo === SEM_TIPO);
  const nota = semTipo ? 'Pelo tipo de cada item.' : 'Pelo tipo de cada item.';
  const titulos = ['Tipo', 'Itens', 'Vendas', 'Participação'];
  return quadro('Por tipo de peça ou serviço', tabela(titulos, linhas, 'Nenhum serviço neste ano.'), {
    nota,
  });
}

const linhaDoResumo = (rotulo, valor) => `<div><dt>${rotulo}</dt><dd>${valor}</dd></div>`;

function quadroDosOrcamentos() {
  const resumo = resumoDosOrcamentos(estado, anoDasAnalises);
  if (!resumo.feitos) return quadro('Orçamentos', '<p class="vazio">Nenhum orçamento neste ano.</p>');
  const comValor = (quantidade, centavos) => `${quantidade} · ${formatarDinheiro(centavos)}`;
  const linhas =
    linhaDoResumo('Orçamentos feitos', comValor(resumo.feitos, resumo.valorFeito)) +
    linhaDoResumo('Fechados', comValor(resumo.fechados, resumo.valorFechado)) +
    linhaDoResumo('Em andamento', resumo.emAndamento) +
    linhaDoResumo('Perdidos ou cancelados', resumo.perdidos) +
    linhaDoResumo('Taxa de fechamento', formatarPercentual(resumo.taxaDeFechamento)) +
    linhaDoResumo('Fechados abaixo do preço mínimo', resumo.abaixoDoMinimo);
  return quadro('Orçamentos', `<dl class="linhas-de-valor">${linhas}</dl>`, {
    nota: 'A taxa considera só os orçamentos encerrados.',
  });
}

function paginaDeAnalises() {
  return (
    escolhaDoAno() +
    quadroDoResultado() +
    quadroDoCaixaPorMes() +
    quadroPorCliente() +
    `<div class="area-do-caixa">${quadroPorTipo()}${quadroDosOrcamentos()}</div>`
  );
}

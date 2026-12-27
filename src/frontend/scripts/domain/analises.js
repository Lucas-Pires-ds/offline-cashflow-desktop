'use strict';

// Um serviço conta no mês da data dele, e só se estiver ativo.

const servicosDoAno = (dados, ano) =>
  dados.servicos.filter(servico => estaAtivo(servico) && servico.data.startsWith(ano));

/** Do mais novo para o mais antigo. O ano atual sempre aparece. */
function anosComDados(dados) {
  const datas = [
    ...dados.orcamentos.map(orcamento => orcamento.data),
    ...dados.servicos.map(servico => servico.data),
    ...listarMovimentos(dados, hoje).map(movimento => movimento.data),
  ];
  const anos = new Set(datas.filter(Boolean).map(data => data.slice(0, 4)));
  anos.add(hoje.slice(0, 4));
  return [...anos].sort().reverse();
}

function somarResultado(servicos) {
  const vendas = somar(servicos, servico => servico.valor);
  const custos = somar(servicos, calcularCusto);
  const divisoes = servicos.map(dividirLucro);
  return {
    quantidade: servicos.length,
    vendas,
    custos,
    lucro: vendas - custos,
    empresa: somar(divisoes, divisao => divisao[0]),
    socios: [1, 2].map(posicao => somar(divisoes, divisao => divisao[posicao])),
  };
}

function resultadoPorMes(dados, ano) {
  const porMes = agrupar(servicosDoAno(dados, ano), servico => servico.data.slice(0, 7));
  return [...porMes]
    .sort(([mesA], [mesB]) => mesA.localeCompare(mesB))
    .map(([mes, servicos]) => ({ mes, ...somarResultado(servicos) }));
}

function movimentoPorMes(dados, ano) {
  const movimentos = listarMovimentos(dados, hoje).filter(movimento => movimento.data.startsWith(ano));
  const meses = [...new Set(movimentos.map(movimento => movimento.data.slice(0, 7)))].sort();
  return meses.map(mes => ({ mes, ...resumirMovimentos(movimentos, mes) }));
}

function resultadoPorCliente(dados, ano) {
  const porCliente = agrupar(servicosDoAno(dados, ano), nomeFormatadoDoCliente);
  const emAberto = servicos =>
    somar(
      servicos.flatMap(servico => servico.parcelas),
      calcularSaldo,
    );
  return [...porCliente]
    .map(([cliente, servicos]) => ({
      cliente,
      ...somarResultado(servicos),
      emAberto: emAberto(servicos),
    }))
    .sort((a, b) => b.vendas - a.vendas || ordemAlfabetica(a.cliente, b.cliente));
}

const SEM_TIPO = 'Sem tipo';

/** Sem lucro por tipo: o custo é do serviço inteiro, não de cada item. */
function vendasPorTipo(dados, ano) {
  const itens = servicosDoAno(dados, ano).flatMap(servico =>
    servico.itens
      ? servico.itens.map(item => ({ tipo: item.tipo || SEM_TIPO, centavos: item.centavos ?? 0 }))
      : [{ tipo: SEM_TIPO, centavos: servico.valor }],
  );
  return [...agrupar(itens, item => item.tipo)]
    .map(([tipo, doTipo]) => ({ tipo, itens: doTipo.length, vendas: somar(doTipo, item => item.centavos) }))
    .sort((a, b) => b.vendas - a.vendas || ordemAlfabetica(a.tipo, b.tipo));
}

/** A taxa de fechamento não conta os orçamentos em andamento. */
function resumoDosOrcamentos(dados, ano) {
  const doAno = dados.orcamentos.filter(orcamento => orcamento.data?.startsWith(ano));
  const fechados = doAno.filter(orcamento => orcamento.situacao === 'Fechado');
  const perdidos = doAno.filter(orcamento => ['Cancelado', 'Perdido'].includes(orcamento.situacao));
  const decididos = fechados.length + perdidos.length;
  return {
    feitos: doAno.length,
    valorFeito: somar(doAno, orcamento => orcamento.valor ?? 0),
    fechados: fechados.length,
    valorFechado: somar(fechados, orcamento => orcamento.valor ?? 0),
    perdidos: perdidos.length,
    emAndamento: doAno.length - decididos,
    taxaDeFechamento: decididos ? (100 * fechados.length) / decididos : null,
    abaixoDoMinimo: fechados.filter(
      orcamento =>
        temPrecoMinimo(orcamento) &&
        orcamento.valor != null &&
        orcamento.valor < calcularPrecoMinimo(orcamento),
    ).length,
  };
}

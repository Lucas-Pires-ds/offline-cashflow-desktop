'use strict';

/** Hoje é o dia 0. */
const DIAS_DA_PREVISAO = 30;

function calcularConta(
  conta,
  { recebimentos, custos, retiradas, pagamentos, devolucoes, outrasEntradas, outrasSaidas, dataFinal },
) {
  const noPeriodo = lancamento =>
    lancamento.conta === conta.id &&
    lancamento.data >= conta.dataSaldoInicial &&
    lancamento.data <= dataFinal;
  const saldoInicial = conta.dataSaldoInicial <= dataFinal ? conta.saldoInicial : 0;
  const total = lancamentos => somar(lancamentos.filter(noPeriodo), lancamento => lancamento.valor);
  const entradas = total(recebimentos) + total(outrasEntradas);
  const saidas =
    total(custos) + total(retiradas) + total(pagamentos) + total(devolucoes) + total(outrasSaidas);
  return { ...conta, entradas, saidas, saldo: saldoInicial + entradas - saidas };
}

/** Só a partir da data em que a divisão do lucro começou. */
const servicosComDivisao = (dados, servicos) =>
  servicos.filter(servico => servico.data >= (dados.inicioDistribuicao ?? ''));

/**
 * O lucro é destinado conforme o cliente paga. `previsto` é o que ainda depende de receber.
 * `apurado` fica negativo quando o sócio retira mais do que o destinado.
 */
function calcularReservaDoSocio(socio, posicao, { dados, servicos, dataFinal }) {
  const dataInicial = dados.inicioDistribuicao ?? '';
  const saldoInicial = dados.saldoInicialSocios?.[posicao] ?? 0;
  const comDivisao = servicosComDivisao(dados, servicos);
  const recebidoAte = servico =>
    somar(
      servico.parcelas.flatMap(parcela => parcela.recebimentos).filter(({ data }) => data <= dataFinal),
      recebimento => recebimento.valor,
    );
  const destinado = somar(comDivisao, servico => parteDosSocios(servico, recebidoAte(servico))[posicao]);
  const total = somar(comDivisao, servico => dividirLucro(servico)[posicao + 1]);
  const retirado = somar(
    dados.retiradas.filter(
      retirada => retirada.socio === socio && retirada.data >= dataInicial && retirada.data <= dataFinal,
    ),
    retirada => retirada.valor,
  );
  const apurado = saldoInicial + destinado - retirado;
  return {
    socio,
    saldoInicial,
    destinado,
    retirado,
    apurado,
    reservado: Math.max(0, apurado),
    previsto: total - destinado,
  };
}

function calcularCaixa(dados, dataFinal) {
  const parcelas = listarParcelas(dados);
  const servicos = dados.servicos.filter(estaAtivo);
  const emAberto = parcelas.filter(estaEmAberto);
  const recebimentos = parcelas.flatMap(linha => linha.parcela.recebimentos);
  const despesasEmAberto = listarDespesasEmAberto(dados);
  const custos = listarSaidasDeCusto(dados.servicos.filter(mexeNoCaixa));

  const contas = dados.contas.map(conta =>
    calcularConta(conta, {
      recebimentos,
      custos,
      retiradas: dados.retiradas,
      pagamentos: listarPagamentosDeDespesas(dados),
      devolucoes: listarDevolucoes(dados),
      outrasEntradas: entradasDeMovimentacoes(dados),
      outrasSaidas: saidasDeMovimentacoes(dados),
      dataFinal,
    }),
  );
  const reservas = listarSocios(dados).map((socio, posicao) =>
    calcularReservaDoSocio(socio, posicao, { dados, servicos, dataFinal }),
  );

  const saldoDaParcela = linha => calcularSaldo(linha.parcela);
  const saldo = somar(contas, conta => conta.saldo);
  const disponivel = saldo - somar(reservas, reserva => reserva.reservado);
  const aReceber = somar(emAberto, saldoDaParcela);
  const vencido = somar(
    emAberto.filter(linha => vencimentoAtual(linha.parcela) < dataFinal),
    saldoDaParcela,
  );
  return {
    contas,
    reservas,
    servicos,
    comDivisao: servicosComDivisao(dados, servicos),
    emAberto,
    despesasEmAberto,
    saldo,
    disponivel,
    aReceber,
    vencido,
  };
}

/**
 * Só os dias com movimento. Vencidos entram em hoje, e o custo dos serviços de hoje já saiu do
 * saldo. Parte do que o cliente paga é dos sócios: `saldo` é o caixa menos a reserva deles.
 */
function preverSaldo(resultado) {
  const previsao = [];
  const comDivisao = new Set(resultado.comDivisao);
  const apurados = resultado.reservas.map(reserva => reserva.apurado);
  const recebidos = new Map(); // o que cada serviço já terá recebido
  const somarReservas = () => somar(apurados, apurado => Math.max(0, apurado));
  let emCaixa = resultado.saldo;
  for (let dia = 0; dia <= DIAS_DA_PREVISAO; dia++) {
    const data = somarDias(dia, hoje);
    const ehHoje = dia === 0;
    const recebeNoDia = linha =>
      ehHoje ? vencimentoAtual(linha.parcela) <= hoje : vencimentoAtual(linha.parcela) === data;
    const linhasDoDia = resultado.emAberto.filter(recebeNoDia);
    const entradas = somar(linhasDoDia, linha => calcularSaldo(linha.parcela));
    // Despesa sem vencimento conta como se vencesse hoje.
    const venceNoDia = despesa => (ehHoje ? !(despesa.vencimento > hoje) : despesa.vencimento === data);
    const custos = ehHoje
      ? 0
      : somar(
          resultado.servicos.filter(servico => servico.data === data),
          calcularCusto,
        );
    const saidas = custos + somar(resultado.despesasEmAberto.filter(venceNoDia), faltaPagar);
    if (!entradas && !saidas) continue;
    const reservaAnterior = somarReservas();
    for (const { servico, parcela } of linhasDoDia) {
      if (!comDivisao.has(servico)) continue;
      const antes = recebidos.get(servico) ?? recebidoNoServico(servico);
      const depois = antes + calcularSaldo(parcela);
      const partesAntes = parteDosSocios(servico, antes);
      parteDosSocios(servico, depois).forEach((parte, posicao) => {
        apurados[posicao] += parte - partesAntes[posicao];
      });
      recebidos.set(servico, depois);
    }
    emCaixa += entradas - saidas;
    const reserva = somarReservas();
    previsao.push({
      dia,
      data,
      entradas,
      saidas,
      socios: reserva - reservaAnterior,
      saldo: emCaixa - reserva,
    });
  }
  return previsao;
}

/** Inclui o saldo de hoje. */
function menorSaldoPrevisto(resultado, previsao) {
  const pontos = [{ data: hoje, saldo: resultado.disponivel }, ...previsao];
  return pontos.reduce((menor, ponto) => (ponto.saldo < menor.saldo ? ponto : menor));
}

const saldoNoFimDaPrevisao = (resultado, previsao) => previsao.at(-1)?.saldo ?? resultado.disponivel;

/** `ate` é o último dia da faixa, contado de hoje. */
const FAIXAS_DE_PRAZO = [
  { nome: 'Atrasado', ate: -1 },
  { nome: 'Até 7 dias', ate: 7 },
  { nome: '8 a 30 dias', ate: 30 },
  { nome: 'Depois de 30 dias', ate: Infinity },
];

/** Despesa sem vencimento conta como hoje, igual à previsão. */
function agruparPorPrazo(resultado) {
  const faixas = FAIXAS_DE_PRAZO.map(faixa => ({ ...faixa, aReceber: 0, aPagar: 0 }));
  const faixaDaData = data => faixas.find(faixa => diasAte(data) <= faixa.ate);

  for (const linha of resultado.emAberto) {
    faixaDaData(vencimentoAtual(linha.parcela)).aReceber += calcularSaldo(linha.parcela);
  }
  for (const servico of resultado.servicos) {
    if (servico.data > hoje) faixaDaData(servico.data).aPagar += calcularCusto(servico);
  }
  for (const despesa of resultado.despesasEmAberto) {
    faixaDaData(despesa.vencimento || hoje).aPagar += faltaPagar(despesa);
  }
  return faixas;
}

/**
 * Movimentos { tipo, data, conta, valor }, com valor negativo nas saídas. Só conta o que foi
 * lançado a partir da data do saldo inicial da conta, como em calcularConta. Transferências
 * entre contas não aparecem.
 */
function listarMovimentos(dados, dataFinal) {
  const contas = new Map(dados.contas.map(conta => [conta.id, conta]));
  const movimento = (tipo, { data, conta }, valor) => ({ tipo, data, conta, valor });
  const todos = [
    ...listarParcelas(dados)
      .flatMap(linha => linha.parcela.recebimentos)
      .map(recebimento => movimento('recebimento', recebimento, recebimento.valor)),
    ...listarSaidasDeCusto(dados.servicos.filter(mexeNoCaixa)).map(custo =>
      movimento('custo', custo, -custo.valor),
    ),
    ...dados.retiradas.map(retirada => movimento('retirada', retirada, -retirada.valor)),
    ...listarPagamentosDeDespesas(dados).map(pagamento => movimento('despesa', pagamento, -pagamento.valor)),
    ...listarDevolucoes(dados).map(devolucao => movimento('devolucao', devolucao, -devolucao.valor)),
    ...listarMovimentacoes(dados)
      .filter(veioDeFora)
      .map(({ destino, data, valor }) => movimento('entrada-de-fora', { data, conta: destino }, valor)),
  ];
  return todos.filter(({ data, conta }) => {
    const inicio = contas.get(conta)?.dataSaldoInicial;
    return inicio && data >= inicio && data <= dataFinal;
  });
}

/** `periodo` é um mês ('2026-12') ou um ano ('2026'). */
function resumirMovimentos(movimentos, periodo) {
  const doPeriodo = movimentos.filter(movimento => movimento.data.startsWith(periodo));
  const total = tipo =>
    Math.abs(
      somar(
        doPeriodo.filter(movimento => movimento.tipo === tipo),
        movimento => movimento.valor,
      ),
    );
  return {
    entradas: total('recebimento'),
    outrasEntradas: total('entrada-de-fora'),
    custos: total('custo'),
    despesas: total('despesa'),
    devolucoes: total('devolucao'),
    retiradas: total('retirada'),
    saldo: somar(doPeriodo, movimento => movimento.valor),
  };
}

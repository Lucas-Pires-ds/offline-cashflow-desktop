'use strict';

// Despesas que não são custo de serviço (combustível, aluguel). O custo já sai do caixa pelo serviço.

const listarDespesas = dados => dados.contasAPagar;

const pagamentosDaDespesa = despesa => despesa.pagamentos ?? [];

const calcularPago = despesa => somar(pagamentosDaDespesa(despesa), pagamento => pagamento.valor);

const faltaPagar = despesa => Math.max(0, (despesa.valor ?? 0) - calcularPago(despesa));

const despesaEstaPaga = despesa => calcularPago(despesa) > 0 && faltaPagar(despesa) === 0;

function situacaoDaDespesa(despesa) {
  if (despesaEstaPaga(despesa)) return 'Pago';
  if (despesa.vencimento && despesa.vencimento < hoje) return 'Em atraso';
  return calcularPago(despesa) > 0 ? 'Parcial' : 'Em aberto';
}

const listarDespesasEmAberto = dados => listarDespesas(dados).filter(despesa => !despesaEstaPaga(despesa));

const listarPagamentosDeDespesas = dados => listarDespesas(dados).flatMap(pagamentosDaDespesa);

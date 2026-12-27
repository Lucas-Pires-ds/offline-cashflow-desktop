'use strict';

// Saques, depósitos e transferências entre contas. Sem `origem`, o dinheiro veio de fora da
// empresa (aporte, empréstimo). O que sai da empresa é despesa ou retirada.

const listarMovimentacoes = dados => dados.movimentacoes;

const veioDeFora = movimentacao => !movimentacao.origem;

const entradasDeMovimentacoes = dados =>
  listarMovimentacoes(dados).map(({ destino, data, valor }) => ({ conta: destino, data, valor }));

const saidasDeMovimentacoes = dados =>
  listarMovimentacoes(dados)
    .filter(movimentacao => !veioDeFora(movimentacao))
    .map(({ origem, data, valor }) => ({ conta: origem, data, valor }));

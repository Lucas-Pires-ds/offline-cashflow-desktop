'use strict';

const nomeDaConta = chave => formatarNome(buscarPorId(estado.contas, chave)?.nome) || '—';

function conferirConta(dados, codigoDaConta, data) {
  const conta = buscarPorId(dados.contas, codigoDaConta);
  if (!conta) throw Error('Selecione uma conta cadastrada.');
  if (data < conta.dataSaldoInicial) throw Error('A data é anterior ao saldo inicial da conta.');
}

'use strict';

// O saldo inicial e o do extrato podem ser negativos.
const MENOR_SALDO = -999999999;

function lancamentosDaConta(dados, codigoDaConta) {
  const recebimentos = listarParcelas(dados).flatMap(linha => linha.parcela.recebimentos);
  const lancamentos = [
    ...listarSaidasDeCusto(dados.servicos),
    ...dados.retiradas,
    ...recebimentos,
    ...listarPagamentosDeDespesas(dados),
    ...listarDevolucoes(dados),
    ...entradasDeMovimentacoes(dados),
    ...saidasDeMovimentacoes(dados),
  ];
  return lancamentos.filter(item => item.conta === codigoDaConta);
}

function acoesDaConta(conta) {
  const chave = conta.id;
  const editar = botaoDeIcone('Editar', 'conta', 'editar', { chave });
  const excluir = botaoDeIcone('Excluir', 'excluir-conta', 'excluir', {
    chave,
    estilo: 'perigo',
    indisponivel: lancamentosDaConta(estado, chave).length
      ? 'Uma conta com lançamentos não pode ser excluída'
      : '',
  });
  return `<div class="acoes-da-linha">${editar}${excluir}</div>`;
}

function linhaDaConta(conta) {
  const semExtrato = conta.saldoExtrato === null;
  return [
    escaparHtml(formatarNome(conta.nome)),
    formatarData(conta.dataSaldoInicial),
    valorColorido(conta.saldoInicial),
    formatarDinheiro(conta.entradas),
    formatarDinheiro(conta.saidas),
    valorColorido(conta.saldo),
    semExtrato ? '—' : valorColorido(conta.saldoExtrato),
    semExtrato ? '—' : valorColorido(conta.saldo - conta.saldoExtrato),
    acoesDaConta(conta),
  ];
}

function paginaDeContas() {
  const titulos = [
    'Conta',
    'Desde',
    'Saldo inicial',
    'Entradas',
    'Saídas',
    'Saldo calculado',
    'Extrato',
    'Diferença',
    'Ações',
  ];
  const linhas = calcularCaixa(estado, hoje)
    .contas.sort((a, b) => ordemAlfabetica(a.nome, b.nome))
    .map(linhaDaConta);
  const saldos = quadro('Saldos por conta', tabela(titulos, linhas, 'Nenhuma conta cadastrada.'));
  return saldos + quadroDasMovimentacoes();
}

function conferirDataDoSaldoInicial(dados, codigoDaConta, dataSaldoInicial) {
  const temLancamentoAnterior = lancamentosDaConta(dados, codigoDaConta).some(
    item => item.data && item.data < dataSaldoInicial,
  );
  if (temLancamentoAnterior) {
    throw Error('A conta tem lançamentos anteriores a essa data.');
  }
}

async function salvarConta(formulario, conta, chave) {
  const dataSaldoInicial = formulario.get('dataSaldoInicial');
  await alterarDados(dados => {
    if (chave) conferirDataDoSaldoInicial(dados, chave, dataSaldoInicial);
    const nome = exigirTexto(formulario, 'nome', 'o nome da conta');
    const repetida = dados.contas.some(
      outra => outra.id !== chave && normalizarNome(outra.nome) === normalizarNome(nome),
    );
    if (repetida) throw Error('Já existe uma conta com esse nome.');
    gravarRegistro(dados.contas, {
      ...conta,
      id: chave || criarId(dados, 'a'),
      nome: manterOriginal(conta.nome, nome),
      dataSaldoInicial,
      saldoInicial: lerDinheiro(formulario, 'saldoInicial'),
      saldoExtrato: lerDinheiro(formulario, 'saldoExtrato', true),
    });
  });
  return { mensagem: 'Conta salva.' };
}

function abrirConta(chave) {
  const novaConta = { nome: '', saldoInicial: 0, dataSaldoInicial: hoje, saldoExtrato: null };
  const conta = buscarPorId(estado.contas, chave) ?? novaConta;
  const dadosDaConta = secaoDoFormulario(
    'Conta e saldo inicial',
    campoDeTexto('nome', 'Nome da conta', formatarNome(conta.nome), { largo: true }) +
      campoDeData('dataSaldoInicial', 'Data do saldo inicial', conta.dataSaldoInicial, { maximo: hoje }) +
      campoDeDinheiro('saldoInicial', 'Saldo inicial (R$)', conta.saldoInicial, { minimo: MENOR_SALDO }),
    true,
  );
  const extrato = secaoDoFormulario(
    'Saldo do extrato',
    campoDeDinheiro('saldoExtrato', 'Saldo do extrato (R$)', conta.saldoExtrato, {
      obrigatorio: false,
      minimo: MENOR_SALDO,
      largo: true,
    }),
    true,
  );
  abrirJanela({
    titulo: chave ? 'Editar conta' : 'Nova conta',
    campos: dadosDaConta + extrato,
    aoSalvar: formulario => salvarConta(formulario, conta, chave),
    botao: 'Salvar conta',
  });
  if (!chave) $('#formulario [name="nome"]').focus();
}

async function excluirConta(chave) {
  const conta = buscarPorId(estado.contas, chave);
  if (!conta || lancamentosDaConta(estado, chave).length) return;

  const confirmado = await confirmarAcao(
    'Excluir conta?',
    `A conta ${formatarNome(conta.nome)} será removida da lista.`,
    'Excluir conta',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    if (lancamentosDaConta(dados, chave).length) throw Error('Esta conta já tem lançamentos.');
    dados.contas = dados.contas.filter(registro => registro.id !== chave);
  }, 'Exclusão da conta');
  desenharTela();
  $('#pagina [data-acao="desfazer"]').focus({ preventScroll: true });
  avisar('Conta excluída.');
}

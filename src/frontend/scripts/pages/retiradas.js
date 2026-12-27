'use strict';

function quadroDaDistribuicao() {
  const titulos = [
    'Sócio',
    'Saldo inicial',
    'Destinado',
    'Retirado',
    'A retirar',
    'Previsto',
    'Acima do destinado',
  ];
  const linhas = calcularCaixa(estado, hoje)
    .reservas.sort((a, b) => ordemAlfabetica(a.socio, b.socio))
    .map(item => [
      escaparHtml(item.socio),
      formatarDinheiro(item.saldoInicial),
      formatarDinheiro(item.destinado),
      formatarDinheiro(item.retirado),
      formatarDinheiro(item.reservado),
      formatarDinheiro(item.previsto),
      formatarDinheiro(Math.max(0, item.retirado - item.destinado - item.saldoInicial)),
    ]);
  return quadro('Distribuição acumulada', tabela(titulos, linhas), {
    nota: 'Destinado conforme o recebimento. Previsto é a parte ainda a receber.',
  });
}

function quadroDasRetiradas() {
  // Na mesma data, as últimas registradas ficam em cima.
  const linhas = [...estado.retiradas]
    .reverse()
    .sort((a, b) => b.data.localeCompare(a.data) || ordemAlfabetica(a.socio, b.socio))
    .map(item => [
      escaparHtml(item.socio),
      formatarData(item.data),
      escaparHtml(formatarData(item.mesReferencia)),
      escaparHtml(nomeDaConta(item.conta)),
      formatarDinheiro(item.valor),
      '<div class="acoes-da-linha">' +
        botaoDeIcone('Editar', 'retirada', 'editar', { chave: item.id }) +
        botaoDeIcone('Excluir', 'excluir-retirada', 'excluir', { chave: item.id, estilo: 'perigo' }) +
        '</div>',
    ]);
  const titulos = ['Sócio', 'Data', 'Referência', 'Conta', 'Valor', 'Ações'];
  return quadro('Retiradas registradas', tabela(titulos, linhas, 'Nenhuma retirada registrada.'));
}

const paginaDeRetiradas = () => quadroDaDistribuicao() + quadroDasRetiradas();

async function salvarRetirada(formulario, chave) {
  const descricao = chave ? 'Retirada alterada' : 'Retirada registrada';
  await alterarDados(dados => {
    const conta = formulario.get('conta');
    const data = formulario.get('data');
    conferirConta(dados, conta, data);
    gravarRegistro(dados.retiradas, {
      id: chave || criarId(dados, 'w'),
      socio: formulario.get('socio'),
      conta,
      data,
      mesReferencia: formulario.get('mesReferencia'),
      valor: lerDinheiro(formulario, 'valor'),
      observacoes: formulario.get('observacoes'),
    });
  }, descricao);
  return { mensagem: `${descricao}.` };
}

function abrirRetirada(chave) {
  if (!estado.contas.length) {
    avisar('Cadastre uma conta antes de registrar uma retirada.');
    irParaPagina('contas');
    return;
  }
  const novaRetirada = {
    socio: '',
    conta: '',
    data: hoje,
    mesReferencia: hoje.slice(0, 7),
    valor: null,
    observacoes: '',
  };
  const retirada = buscarPorId(estado.retiradas, chave) ?? novaRetirada;
  const dados = secaoDoFormulario(
    'Dados da retirada',
    campoDeEscolha('socio', 'Sócio', listarSocios(estado).sort(ordemAlfabetica), retirada.socio) +
      campoDeEscolha('conta', 'Conta de saída', opcoesDeContas(), retirada.conta) +
      campoDeData('data', 'Data da retirada', retirada.data, { maximo: hoje }) +
      campoDeMes('mesReferencia', 'Mês de referência', retirada.mesReferencia) +
      campoDeDinheiro('valor', 'Valor pago (R$)', retirada.valor, { minimo: 0.01 }),
    true,
  );
  abrirJanela({
    titulo: chave ? 'Editar retirada' : 'Registrar retirada',
    campos: dados + secaoDoFormulario('Observações', campoDeObservacoes(retirada.observacoes ?? ''), true),
    aoSalvar: formulario => salvarRetirada(formulario, chave),
    botao: chave ? 'Salvar retirada' : 'Registrar retirada',
  });
}

async function excluirRetirada(chave) {
  const retirada = buscarPorId(estado.retiradas, chave);
  if (!retirada) return;

  const confirmado = await confirmarAcao(
    'Excluir retirada?',
    `A retirada de ${formatarDinheiro(retirada.valor)} de ${retirada.socio}, em ${formatarData(retirada.data)},` +
      ` será removida. O valor volta para o saldo de ${nomeDaConta(retirada.conta)}.`,
    'Excluir retirada',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    dados.retiradas = dados.retiradas.filter(registro => registro.id !== chave);
  }, 'Exclusão da retirada');
  desenharTela();
  $('#pagina [data-acao="desfazer"]').focus({ preventScroll: true });
  avisar('Retirada excluída.');
}

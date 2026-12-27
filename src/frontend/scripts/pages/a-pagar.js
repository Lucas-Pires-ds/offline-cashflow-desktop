'use strict';

// Despesa sem vencimento vai para o fim da lista.
const SEM_VENCIMENTO = '9999-12-31';

function acoesDaDespesa(despesa) {
  const chave = despesa.id;
  const temPagamento = pagamentosDaDespesa(despesa).length > 0;
  const editar = botaoDeIcone('Editar', 'despesa', 'editar', { chave });
  const excluir = botaoDeIcone('Excluir', 'excluir-despesa', 'excluir', { chave, estilo: 'perigo' });
  const desfazer = botaoDeIcone('Desfazer pagamento', 'desfazer-pagamento', 'desfazer', {
    chave,
    indisponivel: temPagamento ? '' : 'Esta despesa ainda não teve pagamento',
  });
  const pagar = criarBotao('Pagar', 'pagar-despesa', {
    chave,
    estilo: 'pequeno principal',
    indisponivel: despesaEstaPaga(despesa) ? 'Esta despesa já foi paga' : '',
  });
  return `<div class="acoes-da-linha">${editar}${excluir}${desfazer}${pagar}</div>`;
}

const linhaDaDespesa = despesa => [
  escaparHtml(formatarDescricao(despesa.descricao)),
  escaparHtml(formatarDescricao(despesa.categoria)) || '—',
  escaparHtml(formatarNome(despesa.fornecedor)) || '—',
  formatarData(despesa.vencimento),
  formatarDinheiroOpcional(despesa.valor ?? null),
  formatarDinheiro(faltaPagar(despesa)),
  etiquetaDeSituacao(situacaoDaDespesa(despesa)),
  acoesDaDespesa(despesa),
];

const ordemDasDespesas = (a, b) =>
  (a.vencimento || SEM_VENCIMENTO).localeCompare(b.vencimento || SEM_VENCIMENTO) ||
  ordemAlfabetica(a.fornecedor ?? '', b.fornecedor ?? '');

function despesaApareceNaLista(despesa) {
  if (!combinaComBusca(despesa.descricao, despesa.categoria, despesa.fornecedor)) return false;
  if (filtroDeDespesas === 'Todas') return true;
  if (filtroDeDespesas === 'Em aberto') return !despesaEstaPaga(despesa);
  return situacaoDaDespesa(despesa) === filtroDeDespesas;
}

function listaDeDespesas() {
  const titulos = [
    'Despesa',
    'Categoria',
    'Fornecedor',
    'Vencimento',
    'Valor',
    'Falta pagar',
    'Situação',
    'Ações',
  ];
  const todas = listarDespesas(estado);
  const despesas = todas.filter(despesaApareceNaLista).sort(ordemDasDespesas);
  const emAberto = somar(despesas, faltaPagar);
  const mensagemVazia = todas.length ? 'Nenhuma despesa encontrada.' : 'Nenhuma despesa lançada.';
  return (
    `<p class="contagem" role="status">${textoDaContagem(despesas.length, 'despesa', 'despesas')}` +
    ` · ${formatarDinheiro(emAberto)} em aberto</p>` +
    tabela(titulos, despesas.map(linhaDaDespesa), mensagemVazia, { porPagina: LINHAS_POR_PAGINA })
  );
}

function paginaDeDespesas() {
  const situacoes = [['Todas', 'Todas as situações'], 'Em aberto', 'Em atraso', 'Pago'];
  const filtro =
    '<select id="filtro-de-despesas" aria-label="Filtrar por situação">' +
    `${opcoesDeEscolha(situacoes, filtroDeDespesas)}</select>`;
  return quadroDeBusca('Lista de despesas', listaDeDespesas(), 'Buscar despesa ou fornecedor', filtro);
}

const identificarDespesa = despesa =>
  [
    formatarDescricao(despesa.descricao),
    formatarNome(despesa.fornecedor),
    formatarDinheiro(despesa.valor ?? 0),
  ]
    .filter(Boolean)
    .join(' · ');

// ---------- Lançar e editar ----------

async function salvarDespesa(formulario, despesa, chave) {
  await alterarDados(dados => {
    const pago = calcularPago(despesa);
    if (lerDinheiro(formulario, 'valor') < pago) {
      throw Error(`Valor (R$): já foram pagos ${formatarDinheiro(pago)}.`);
    }
    gravarRegistro(dados.contasAPagar, {
      ...despesa,
      id: chave || criarId(dados, 'p'),
      descricao: manterOriginal(
        despesa.descricao,
        exigirTexto(formulario, 'descricao', 'a descrição da despesa'),
        formatarDescricao,
      ),
      categoria: manterOriginal(despesa.categoria, formulario.get('categoria').trim(), formatarDescricao),
      fornecedor: manterOriginal(despesa.fornecedor, formulario.get('fornecedor').trim()),
      vencimento: formulario.get('vencimento'),
      valor: lerDinheiro(formulario, 'valor'),
      observacoes: formulario.get('observacoes'),
    });
  }, 'Despesa salva');
  if (!chave) {
    // Para a despesa nova aparecer na lista.
    buscas.contasAPagar = '';
    filtroDeDespesas = 'Em aberto';
    voltarParaAPrimeiraPagina();
  }
  return { mensagem: 'Despesa salva.' };
}

function abrirDespesa(chave) {
  const novaDespesa = {
    descricao: '',
    categoria: '',
    fornecedor: '',
    vencimento: '',
    valor: null,
    pagamentos: [],
    observacoes: '',
  };
  const despesa = buscarPorId(listarDespesas(estado), chave) ?? novaDespesa;
  const categorias = [...new Set(listarDespesas(estado).map(item => formatarDescricao(item.categoria)))]
    .filter(Boolean)
    .sort(ordemAlfabetica)
    .map(categoria => `<option value="${escaparHtml(categoria)}"></option>`)
    .join('');
  const dados = secaoDoFormulario(
    'Dados da despesa',
    `<datalist id="categorias-de-despesa">${categorias}</datalist>` +
      campoDeTexto('descricao', 'Descrição', formatarDescricao(despesa.descricao), { largo: true }) +
      campoDeTexto('categoria', 'Categoria', formatarDescricao(despesa.categoria), {
        obrigatorio: false,
        lista: 'categorias-de-despesa',
        exemplo: 'Combustível, aluguel…',
      }) +
      campoDeTexto('fornecedor', 'Fornecedor', formatarNome(despesa.fornecedor), { obrigatorio: false }) +
      campoDeData('vencimento', 'Vencimento', despesa.vencimento, { obrigatorio: false }) +
      campoDeDinheiro('valor', 'Valor (R$)', despesa.valor ?? null, { minimo: 0.01 }),
    true,
  );
  abrirJanela({
    titulo: chave ? 'Editar despesa' : 'Nova despesa',
    descricao: 'Não inclui custos de serviço.',
    campos: dados + secaoDoFormulario('Observações', campoDeObservacoes(despesa.observacoes ?? ''), true),
    aoSalvar: formulario => salvarDespesa(formulario, despesa, chave),
    botao: 'Salvar despesa',
  });
  if (!chave) $('#formulario [name="descricao"]').focus();
}

// ---------- Pagar e desfazer o pagamento ----------

// O que faltar continua na previsão do caixa.
async function salvarPagamento(formulario, chave) {
  await alterarDados(dados => {
    const despesa = buscarPorId(listarDespesas(dados), chave);
    if (!despesa || despesaEstaPaga(despesa)) throw Error('Esta despesa já foi paga.');
    const conta = formulario.get('conta');
    const data = formulario.get('dataPagamento');
    const valor = lerDinheiro(formulario, 'valorPago');
    const falta = faltaPagar(despesa);
    if (valor > falta) {
      throw Error(`Valor pago (R$): só faltam ${formatarDinheiro(falta)}.`);
    }
    conferirConta(dados, conta, data);
    despesa.pagamentos = [...pagamentosDaDespesa(despesa), { data, conta, valor }];
  }, 'Pagamento registrado');
  const falta = faltaPagar(buscarPorId(listarDespesas(estado), chave));
  const resto = falta ? ` Ainda faltam ${formatarDinheiro(falta)}.` : '';
  return { mensagem: `Pagamento registrado.${resto}` };
}

function abrirPagamento(chave) {
  const despesa = buscarPorId(listarDespesas(estado), chave);
  if (!despesa || despesaEstaPaga(despesa)) return;
  if (!estado.contas.length) {
    avisar('Cadastre uma conta antes de registrar um pagamento.');
    irParaPagina('contas');
    return;
  }
  const contaUnica = estado.contas.length === 1 ? estado.contas[0].id : '';
  const falta = faltaPagar(despesa);
  const jaPago = calcularPago(despesa) ? ` · falta pagar ${formatarDinheiro(falta)}` : '';
  abrirJanela({
    titulo: 'Registrar pagamento',
    descricao: identificarDespesa(despesa) + jaPago,
    campos:
      campoDeDinheiro('valorPago', 'Valor pago (R$)', falta || null, { minimo: 0.01 }) +
      campoDeData('dataPagamento', 'Data do pagamento', hoje, { maximo: hoje }) +
      campoDeEscolha('conta', 'Conta de saída', opcoesDeContas(), contaUnica),
    aoSalvar: formulario => salvarPagamento(formulario, chave),
    botao: 'Registrar pagamento',
  });
}

function mostrarListaDepoisDaAlteracao(mensagem) {
  desenharTela();
  $('#pagina [data-acao="desfazer"]').focus({ preventScroll: true });
  avisar(mensagem);
}

async function desfazerPagamento(chave) {
  const despesa = buscarPorId(listarDespesas(estado), chave);
  const ultimo = despesa && pagamentosDaDespesa(despesa).at(-1);
  if (!ultimo) return;
  const quando = ultimo.data ? `, de ${formatarData(ultimo.data)},` : '';
  const volta = ultimo.conta ? ` O valor volta para o saldo de ${nomeDaConta(ultimo.conta)}.` : '';
  const confirmado = await confirmarAcao(
    'Desfazer pagamento?',
    `O pagamento de ${formatarDinheiro(ultimo.valor)}${quando} será desfeito, e esse valor` +
      ` volta a ficar em aberto em ${formatarDescricao(despesa.descricao)}.${volta}`,
    'Desfazer pagamento',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    const gravada = buscarPorId(listarDespesas(dados), chave);
    gravada.pagamentos = pagamentosDaDespesa(gravada).slice(0, -1);
  }, 'Pagamento desfeito');
  mostrarListaDepoisDaAlteracao('Pagamento desfeito.');
}

// ---------- Excluir ----------

async function excluirDespesa(chave) {
  const despesa = buscarPorId(listarDespesas(estado), chave);
  if (!despesa) return;
  const contas = [...new Set(pagamentosDaDespesa(despesa).map(pagamento => pagamento.conta))].filter(Boolean);
  const volta = contas.length
    ? ` O que foi pago, ${formatarDinheiro(calcularPago(despesa))}, volta para o saldo de ${juntarComE(contas.map(nomeDaConta))}.`
    : '';
  const confirmado = await confirmarAcao(
    'Excluir despesa?',
    `${identificarDespesa(despesa)} será removida da lista.${volta}`,
    'Excluir despesa',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    dados.contasAPagar = listarDespesas(dados).filter(registro => registro.id !== chave);
  }, 'Exclusão da despesa');
  mostrarListaDepoisDaAlteracao('Despesa excluída.');
}

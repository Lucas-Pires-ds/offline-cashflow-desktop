'use strict';

// A chave de uma parcela é 'código do serviço:posição', como 'S-0001:0'.

async function salvarRecebimento(formulario, chave) {
  await alterarDados(dados => {
    const linha = buscarParcela(dados, chave);
    const { servico, parcela } = linha;
    const valor = lerDinheiro(formulario, 'valor');
    if (!estaAtivo(servico) || valor <= 0 || valor > calcularSaldo(parcela)) {
      throw Error('O valor excede o saldo em aberto ou a parcela foi cancelada.');
    }
    const conta = formulario.get('conta');
    const data = formulario.get('data');
    conferirConta(dados, conta, data);
    parcela.recebimentos.push({ valor, data, conta, forma: formulario.get('forma') });
    marcarComoManual(parcela);
  }, 'Recebimento registrado');
  return { mensagem: 'Recebimento registrado.' };
}

function abrirRecebimento(chave) {
  const { servico, parcela, posicao } = buscarParcela(estado, chave);
  const saldo = calcularSaldo(parcela);
  const contaUnica = estado.contas.length === 1 ? estado.contas[0].id : '';
  abrirJanela({
    titulo: 'Registrar recebimento',
    descricao:
      `${nomeFormatadoDoCliente(servico)} · Parcela ${posicao + 1}/${servico.parcelas.length}` +
      ` · Em aberto ${formatarDinheiro(saldo)}`,
    campos:
      campoDeDinheiro('valor', 'Valor recebido (R$)', saldo, { minimo: 0.01, maximo: saldo / 100 }) +
      campoDeData('data', 'Data do recebimento', hoje, { maximo: hoje }) +
      `<output class="calculo largura-total" id="recebimento-previa" data-saldo="${saldo}"></output>` +
      campoDeEscolha('conta', 'Conta de entrada', opcoesDeContas(), contaUnica) +
      campoDeEscolha('forma', 'Forma de pagamento', [...FORMAS_DE_PAGAMENTO].sort(ordemAlfabetica)),
    aoSalvar: formulario => salvarRecebimento(formulario, chave),
    botao: 'Registrar recebimento',
  });
  atualizarPreviaDoRecebimento();
}

function atualizarPreviaDoRecebimento() {
  const previa = $('#recebimento-previa');
  if (!previa) return;
  const digitado = lerNumero($('#formulario input[name="valor"]').value);
  const saldo = Number(previa.dataset.saldo) - paraCentavos(digitado);
  if (digitado === null || digitado < 0.01 || saldo < 0) {
    previa.textContent = 'Informe um valor entre R$ 0,01 e o saldo da parcela.';
  } else if (saldo === 0) {
    previa.textContent = 'A parcela ficará quitada.';
  } else {
    previa.textContent = `Saldo após este recebimento: ${formatarDinheiro(saldo)}.`;
  }
}

function descreverDiferencaDaParcela(diferenca, outras) {
  const valor = formatarDinheiro(Math.abs(diferenca));
  return diferenca > 0
    ? `Os ${valor} que saem desta parcela vão para ${nomearParcelas(outras)}.`
    : `Os ${valor} a mais saem d${nomearParcelas(outras)}.`;
}

async function salvarReagendamento(formulario, chave) {
  const valor = lerDinheiro(formulario, 'valor');
  const diferenca = buscarParcela(estado, chave).parcela.valor - valor;
  let outras = [];
  await alterarDados(
    dados => {
      const linha = buscarParcela(dados, chave);
      if (!estaEmAberto(linha)) throw Error('A parcela não está em aberto.');
      linha.parcela.vencimentoRevisado = formulario.get('data');
      marcarComoManual(linha.parcela);
      outras = mudarValorDaParcela(linha.servico, linha.posicao, valor);
    },
    diferenca ? 'Parcela alterada' : 'Vencimento alterado',
  );
  if (!outras.length) return { mensagem: 'Vencimento atualizado.' };
  return { mensagem: `Parcela atualizada. ${descreverDiferencaDaParcela(diferenca, outras)}` };
}

function atualizarPreviaDaParcela() {
  const previa = $('#parcela-previa');
  if (!previa) return;
  const { servico, posicao } = buscarParcela(structuredClone(estado), previa.dataset.chave);
  const valor = paraCentavos(lerNumero($('#formulario input[name="valor"]').value));
  let texto = '';
  try {
    const diferenca = servico.parcelas[posicao].valor - valor;
    const outras = valor > 0 ? mudarValorDaParcela(servico, posicao, valor) : [];
    if (outras.length) texto = descreverDiferencaDaParcela(diferenca, outras);
  } catch (erro) {
    texto = erro.message;
  }
  previa.textContent = texto;
  previa.hidden = !texto;
}

function abrirReagendamento(chave) {
  const { servico, parcela, posicao } = buscarParcela(estado, chave);
  abrirJanela({
    titulo: 'Reagendar parcela',
    descricao: `${nomeFormatadoDoCliente(servico)} · Parcela ${posicao + 1} · Original ${formatarData(parcela.vencimento)}`,
    campos:
      campoDeData('data', 'Novo vencimento', vencimentoAtual(parcela)) +
      campoDeDinheiro('valor', 'Valor da parcela (R$)', parcela.valor, { minimo: 0.01 }) +
      `<output class="calculo largura-total" id="parcela-previa" data-chave="${escaparHtml(chave)}" hidden></output>`,
    aoSalvar: formulario => salvarReagendamento(formulario, chave),
    botao: 'Salvar parcela',
  });
}

function abrirHistorico(chave) {
  const { servico, parcela, posicao } = buscarParcela(estado, chave);
  const linhas = parcela.recebimentos.map((recebimento, i) => [
    formatarData(recebimento.data),
    escaparHtml(nomeDaConta(recebimento.conta)) + textoMenor(recebimento.forma),
    formatarDinheiro(recebimento.valor),
    criarBotao('Estornar', 'estornar', { chave: `${chave}:${i}`, estilo: 'pequeno' }),
  ]);
  const lista = tabela(['Data', 'Conta', 'Valor', 'Ações'], linhas, 'Nenhum recebimento registrado.');
  abrirJanela({
    titulo: 'Recebimentos da parcela',
    descricao: `${nomeFormatadoDoCliente(servico)} · Parcela ${posicao + 1}`,
    campos: `<div class="largura-total">${lista}</div>`,
  });
}

// A chave tem também a posição do recebimento: 'S-0001:0:2'.
async function estornarRecebimento(chave) {
  const [codigoDoServico, posicaoDaParcela, posicaoDoRecebimento] = chave.split(':');
  const chaveDaParcela = `${codigoDoServico}:${posicaoDaParcela}`;
  const posicao = Number(posicaoDoRecebimento);
  const recebimento = buscarParcela(estado, chaveDaParcela).parcela.recebimentos[posicao];
  if (!recebimento) return;

  const confirmado = await confirmarAcao(
    'Estornar recebimento?',
    `O recebimento de ${formatarDinheiro(recebimento.valor)} feito em ${formatarData(recebimento.data)}` +
      ' será retirado do caixa e o saldo da parcela será recalculado. Devoluções são feitas no cancelamento do serviço.',
    'Estornar recebimento',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    const { servico, parcela } = buscarParcela(dados, chaveDaParcela);
    parcela.recebimentos.splice(posicao, 1);
    if (servico.cancelamento?.devolucao?.valor > recebidoNoServico(servico)) {
      throw Error('A devolução ficaria maior que o recebido.');
    }
  }, 'Recebimento estornado');
  $('#janela').close();
  desenharTela();
  avisar('Recebimento estornado.');
}

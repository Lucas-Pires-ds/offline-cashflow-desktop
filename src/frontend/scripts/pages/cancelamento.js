'use strict';

// O gasto e o recebido continuam no caixa, a devolução vira saída e o resultado fica todo com a empresa.

function secaoDoCancelamento(servico) {
  const { custoGasto, devolucao } = servico.cancelamento ?? {};
  const jaComecou = servico.data && servico.data <= hoje;
  const custoSugerido = jaComecou && !servico.cadastroPendente ? calcularCusto(servico) : 0;
  const daDevolucao = recebidoNoServico(servico)
    ? campoDeDinheiro('valorDevolvido', 'Valor devolvido ao cliente (R$)', devolucao?.valor ?? 0) +
      campoDeData('dataDaDevolucao', 'Data da devolução', devolucao?.data ?? hoje, {
        obrigatorio: false,
        maximo: hoje,
      }) +
      campoDeEscolhaOpcional(
        'contaDaDevolucao',
        'Conta de saída da devolução',
        opcoesDeContas(),
        devolucao?.conta ?? '',
      )
    : '';
  const campos =
    campoDeDinheiro('custoGasto', 'Custo já gasto (R$)', custoGasto ?? custoSugerido) +
    daDevolucao +
    '<output class="calculo largura-total" id="cancelamento-previa"></output>';
  return `<div class="largura-total" id="cancelamento" hidden>${secaoDoFormulario('Cancelamento', campos, true)}</div>`;
}

function descreverCancelamento(formulario, servico) {
  const recebido = recebidoNoServico(servico);
  const gasto = paraCentavos(lerNumero(formulario.get('custoGasto'))) ?? 0;
  const devolvido = paraCentavos(lerNumero(formulario.get('valorDevolvido'))) ?? 0;
  const partes = [`Recebido: ${formatarDinheiro(recebido)}`, `Gasto: ${formatarDinheiro(gasto)}`];
  if (recebido) partes.push(`Devolvido: ${formatarDinheiro(devolvido)}`);
  return `${partes.join(' · ')}. Resultado para a empresa: ${formatarDinheiro(recebido - gasto - devolvido)}.`;
}

// Campo desativado não é lido nem conferido ao salvar.
function ligarCancelamento(servico) {
  const bloco = $('#cancelamento');
  const situacao = $('#formulario [name="situacao"]');
  const atualizar = () => {
    const cancelado = situacao.value === 'Cancelado';
    bloco.hidden = !cancelado;
    for (const campo of bloco.querySelectorAll('input, select')) campo.disabled = !cancelado;
    if (cancelado) {
      const formulario = new FormData($('#formulario'));
      $('#cancelamento-previa').textContent = descreverCancelamento(formulario, servico);
    }
  };
  situacao.addEventListener('change', atualizar);
  bloco.addEventListener('input', atualizar);
  atualizar();
}

// Devolve undefined quando nada foi devolvido.
function lerDevolucao(dados, servico, formulario) {
  const valor = formulario.has('valorDevolvido') ? lerDinheiro(formulario, 'valorDevolvido') : 0;
  if (!valor) return undefined;
  const recebido = recebidoNoServico(servico);
  if (valor > recebido) {
    throw Error(`Valor devolvido ao cliente (R$): informe até ${formatarDinheiro(recebido)}.`);
  }
  const data = formulario.get('dataDaDevolucao');
  const conta = formulario.get('contaDaDevolucao');
  if (!data || !conta) throw Error('Informe a data e a conta de saída da devolução.');
  conferirConta(dados, conta, data);
  return { valor, data, conta };
}

// Chamada depois de atualizar os outros dados do serviço.
function gravarCancelamento(dados, servico, formulario) {
  if (servico.situacao !== 'Cancelado') {
    if (servico.cancelamento?.devolucao) {
      throw Error('Este serviço teve uma devolução. Zere o valor devolvido antes de reativar.');
    }
    delete servico.cancelamento;
    return;
  }
  const custoGasto = lerDinheiro(formulario, 'custoGasto');
  const custo = calcularCusto(servico);
  if (custoGasto > custo) {
    throw Error(`Custo já gasto (R$): informe até ${formatarDinheiro(custo)}, o custo do serviço.`);
  }
  if (custoGasto && !servico.conta) throw Error('Escolha a conta de onde saiu o custo já gasto.');
  servico.cancelamento = { data: servico.cancelamento?.data ?? hoje, custoGasto };
  const devolucao = lerDevolucao(dados, servico, formulario);
  if (devolucao) servico.cancelamento.devolucao = devolucao;
  for (const { conta, valor } of saidasDoCusto(servico)) {
    if (valor) conferirConta(dados, conta, dataDoCusto(servico));
  }
}

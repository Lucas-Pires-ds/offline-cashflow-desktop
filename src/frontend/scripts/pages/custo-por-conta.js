'use strict';

// O usuário informa só o que saiu das outras contas. O restante sai da conta do serviço.

const camposDaOutraConta = posicao => ({ conta: `outraConta${posicao}`, valor: `outroValor${posicao}` });

function linhaDeOutraConta(parte, posicao) {
  const nomes = camposDaOutraConta(posicao);
  return (
    `<div class="outra-conta"${parte ? '' : ' hidden'}>` +
    campoDeEscolhaOpcional(nomes.conta, 'Outra conta', opcoesDeContas(), parte?.conta ?? '', 'Selecione') +
    campoDeDinheiro(nomes.valor, 'Valor que saiu dela (R$)', parte?.valor ?? null, {
      obrigatorio: false,
      minimo: 0.01,
    }) +
    '<button type="button" class="botao so-icone perigo remover-outra-conta"' +
    ` aria-label="Remover outra conta" data-dica="Remover outra conta">${desenharIcone('excluir')}</button>` +
    '</div>'
  );
}

// Uma linha para cada conta além da principal.
function camposDeOutrasContas(servico) {
  const quantidade = estado.contas.length - 1;
  if (quantidade < 1) return '';
  const partes = servico.outrasContasDoCusto ?? [];
  const linhas = Array.from({ length: quantidade }, (_, posicao) =>
    linhaDeOutraConta(partes[posicao], posicao),
  );
  return (
    `<div class="largura-total" id="outras-contas">${linhas.join('')}` +
    '<div><button type="button" id="adicionar-outra-conta" class="botao pequeno">' +
    `${desenharIcone('mais')}Dividir o custo com outra conta</button></div>` +
    '<output class="calculo" id="custo-por-conta" hidden></output></div>'
  );
}

// Devolve [{ conta, valor }], em centavos, ou [] quando o custo não foi dividido.
function lerOutrasContasDoCusto(formulario, contaPrincipal, custosDigitados) {
  const partes = [];
  for (let posicao = 0; formulario.has(camposDaOutraConta(posicao).conta); posicao++) {
    const nomes = camposDaOutraConta(posicao);
    const conta = formulario.get(nomes.conta);
    const digitado = formulario.get(nomes.valor).trim();
    if (!conta && !digitado) continue;
    if (!conta) throw Error('Escolha a outra conta que pagou parte do custo.');
    const valor = paraCentavos(lerNumero(digitado));
    if (!(valor > 0)) throw Error(`Informe quanto do custo saiu de ${nomeDaConta(conta)}.`);
    partes.push({ conta, valor });
  }
  if (!partes.length) return partes;

  if (!contaPrincipal)
    throw Error('Escolha a conta de saída do custo antes de dividir o custo com outra conta.');
  const contas = [contaPrincipal, ...partes.map(parte => parte.conta)];
  if (new Set(contas).size !== contas.length) {
    throw Error('Cada conta só pode aparecer uma vez na divisão do custo.');
  }
  if (custosDigitados.some(valor => valor === null)) {
    throw Error('Preencha os custos do serviço antes de dividir o custo com outra conta.');
  }
  const custo = somar(custosDigitados, valor => valor);
  const emOutrasContas = somar(partes, parte => parte.valor);
  if (emOutrasContas > custo) {
    throw Error(
      `As outras contas somam ${formatarDinheiro(emOutrasContas)}, mais do que o custo do serviço, ${formatarDinheiro(custo)}.`,
    );
  }
  return partes;
}

// 'Custo de R$ 731,00. Banco: R$ 464,00 · Caixa: R$ 267,00'
function descreverCustoPorConta(formulario) {
  const custosDigitados = NOMES_DOS_CUSTOS.map((_, i) =>
    paraCentavos(lerNumero(formulario.get(`custo${i}`))),
  );
  const contaPrincipal = formulario.get('conta');
  const partes = lerOutrasContasDoCusto(formulario, contaPrincipal, custosDigitados);
  if (!partes.length) return '';
  const saidas = saidasDoCusto({
    conta: contaPrincipal,
    custos: custosDigitados,
    outrasContasDoCusto: partes,
  });
  const porConta = saidas.map(saida => `${nomeDaConta(saida.conta)}: ${formatarDinheiro(saida.valor)}`);
  return `Custo de ${formatarDinheiro(somar(custosDigitados, valor => valor))}. ${porConta.join(' · ')}`;
}

function atualizarCustoPorConta() {
  const caixa = $('#custo-por-conta');
  if (!caixa) return;
  let texto;
  try {
    texto = descreverCustoPorConta(new FormData($('#formulario')));
  } catch (erro) {
    texto = erro.message;
  }
  caixa.textContent = texto;
  caixa.hidden = !texto;
}

function ligarOutrasContas() {
  const bloco = $('#outras-contas');
  if (!bloco) return;
  const adicionar = $('#adicionar-outra-conta');
  const linhaEscondida = () => bloco.querySelector('.outra-conta[hidden]');
  const atualizar = () => {
    adicionar.hidden = !linhaEscondida();
    atualizarCustoPorConta();
  };

  adicionar.onclick = () => {
    const linha = linhaEscondida();
    linha.hidden = false;
    linha.querySelector('select').focus();
    atualizar();
  };
  bloco.addEventListener('click', evento => {
    const linha = evento.target.closest('.remover-outra-conta')?.closest('.outra-conta');
    if (!linha) return;
    for (const campo of linha.querySelectorAll('select, input')) campo.value = '';
    linha.hidden = true;
    formularioAlterado = true;
    atualizar();
    adicionar.focus();
  });
  atualizar();
}

'use strict';

// O segundo sócio fica com o que sobra. `percentual` e `valorFixo` são também os campos gravados.
const partesDoLucro = () => [
  {
    rotulo: 'Parte da empresa no lucro',
    descricao: 'da empresa',
    percentuais: PERCENTUAIS_DA_EMPRESA,
    modo: 'modoEmpresa',
    percentual: 'percentualEmpresa',
    valorFixo: 'valorFixoEmpresa',
  },
  {
    rotulo: `Parte de ${listarSocios(estado)[0]} no valor dos sócios`,
    descricao: `de ${listarSocios(estado)[0]}`,
    percentuais: PERCENTUAIS_DO_SOCIO,
    modo: 'modoPrimeiroSocio',
    percentual: 'percentualPrimeiroSocio',
    valorFixo: 'valorFixoPrimeiroSocio',
  },
];

// Inclui o percentual gravado, mesmo que ele não seja uma das opções padrão.
function escolhaDePercentual(nome, rotulo, percentuais, valor) {
  const escolhas = [...percentuais];
  if (valor != null && !escolhas.includes(valor)) escolhas.push(valor);
  escolhas.sort((a, b) => a - b);
  const opcoes = escolhas.map(opcao => [String(opcao), `${opcao.toLocaleString('pt-BR')}%`]);
  return campoDeEscolhaOpcional(nome, rotulo, opcoes, valor == null ? '' : String(valor));
}

function campoDeDivisao(parte, servico) {
  const { rotulo, percentuais } = parte;
  const valorFixo = servico[parte.valorFixo] ?? null;
  const modo = campoDeEscolha(
    parte.modo,
    `Calcular ${rotulo.replace(/^Parte/, 'parte')}`,
    [
      ['percentual', 'Em percentual (%)'],
      ['reais', 'Em reais (R$)'],
    ],
    valorFixo === null ? 'percentual' : 'reais',
  );
  const percentual = escolhaDePercentual(
    parte.percentual,
    `${rotulo} (%)`,
    percentuais,
    servico[parte.percentual],
  );
  const emReais = campoDeDinheiro(parte.valorFixo, `${rotulo} (R$)`, valorFixo, { obrigatorio: false });
  return (
    `<div class="divisao-campo largura-total" data-parte="${parte.percentual}">` +
    `<div class="divisao-campos">${modo}` +
    `<div data-modo="percentual">${percentual}</div>` +
    `<div data-modo="reais">${emReais}</div></div></div>`
  );
}

const camposDaDivisao = servico =>
  partesDoLucro()
    .map(parte => campoDeDivisao(parte, servico))
    .join('');

const escolheuReais = (formulario, parte) => formulario.get(parte.modo) === 'reais';

function lerDivisao(formulario, servico, custosDigitados) {
  const valores = {};
  for (const parte of partesDoLucro()) {
    const percentual = formulario.get(parte.percentual);
    const valorFixo = paraCentavos(lerNumero(formulario.get(parte.valorFixo)));
    const emReais = escolheuReais(formulario, parte);
    valores[parte.percentual] = emReais || !percentual ? null : Number(percentual);
    valores[parte.valorFixo] = emReais ? valorFixo : null;
  }
  if (custosDigitados.some(valor => valor === null)) return valores; // ainda não há lucro para conferir

  const lucro = Math.max(0, servico.valor - somar(custosDigitados, valor => valor));
  if (valores.valorFixoEmpresa > lucro) {
    throw Error(`Parte da empresa: informe até ${formatarDinheiro(lucro)}, o lucro disponível.`);
  }
  const parteDaEmpresa = valores.valorFixoEmpresa ?? Math.round((lucro * valores.percentualEmpresa) / 100);
  const depoisDaEmpresa = lucro - parteDaEmpresa;
  if (valores.valorFixoPrimeiroSocio > depoisDaEmpresa) {
    const limite = formatarDinheiro(depoisDaEmpresa);
    throw Error(
      `Parte de ${listarSocios(estado)[0]}: informe até ${limite}, o valor disponível para os sócios.`,
    );
  }
  return valores;
}

// Campo desativado não é lido ao salvar.
function alternarCamposDaDivisao() {
  for (const campo of $('#formulario').querySelectorAll('[data-parte]')) {
    const modo = campo.querySelector('select').value;
    for (const opcao of campo.querySelectorAll('[data-modo]')) {
      const ativo = opcao.dataset.modo === modo;
      opcao.hidden = !ativo;
      opcao.querySelector('input,select').disabled = !ativo;
    }
  }
}

function descreverDivisao(formulario, servico) {
  const custosDigitados = NOMES_DOS_CUSTOS.map((_, i) =>
    paraCentavos(lerNumero(formulario.get(`custo${i}`))),
  );
  if (custosDigitados.some(valor => valor === null)) {
    return 'Preencha os custos para ver a divisão do lucro em reais.';
  }
  for (const parte of partesDoLucro()) {
    const campo = escolheuReais(formulario, parte) ? parte.valorFixo : parte.percentual;
    const digitado = lerNumero(formulario.get(campo));
    if (valorPendente(digitado)) {
      return `Informe a parte ${parte.descricao} para conferir a divisão do lucro.`;
    }
  }
  const divisao = lerDivisao(formulario, servico, custosDigitados);
  const [empresa, primeiroSocio, segundoSocio] = dividirLucro({
    ...servico,
    ...divisao,
    custos: custosDigitados,
  });
  const [nomeDoPrimeiro, nomeDoSegundo] = listarSocios(estado);
  return (
    `Empresa: ${formatarDinheiro(empresa)} · ${nomeDoPrimeiro}: ${formatarDinheiro(primeiroSocio)}` +
    ` · ${nomeDoSegundo}: ${formatarDinheiro(segundoSocio)}`
  );
}

function atualizarPreviaDaDivisao() {
  const caixa = $('#divisao-previa');
  if (!caixa) return;
  alternarCamposDaDivisao();
  const formulario = new FormData($('#formulario'));
  const gravado = buscarPorId(estado.servicos, caixa.dataset.servico);
  // Os itens da janela podem estar diferentes dos gravados.
  const { valor, semValor } = somarItens(lerItens(formulario));
  atualizarTotal(valor, semValor, 'Valor do serviço');
  const servico = { ...gravado, valor: valor ?? gravado.valor };
  try {
    caixa.textContent = descreverDivisao(formulario, servico);
  } catch (erro) {
    caixa.textContent = erro.message;
  }
}

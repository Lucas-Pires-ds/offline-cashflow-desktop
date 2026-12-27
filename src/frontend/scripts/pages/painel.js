'use strict';

// Página Fluxo de caixa.

// '23/12/2026' vira '23/12'.
const diaEMes = data => formatarData(data).slice(0, 5);

// ---------- Saldos ----------

function indicador(titulo, icone, centavos, apoio, estilo = '') {
  return (
    `<div class="indicador ${estilo}"><h2>${desenharIcone(icone)}${titulo}</h2>` +
    `<p class="indicador-valor">${valorColorido(centavos)}</p>${apoio}</div>`
  );
}

const apoioDoIndicador = (rotulo, valor, dica = '') =>
  `<p class="indicador-apoio"${dica && ` title="${dica}"`}>${rotulo} <strong>${valor}</strong></p>`;

// Caixa e bancos, menos a reserva dos sócios, é o disponível da empresa.
function quadroDeSaldos(resultado, previsao) {
  const reservado = resultado.saldo - resultado.disponivel;
  const menor = menorSaldoPrevisto(resultado, previsao);
  const quando = menor.data === hoje ? 'hoje' : `em ${diaEMes(menor.data)}`;
  const verContas =
    '<button class="atalho-contas" type="button" data-acao="ir-para" data-chave="contas"' +
    ` title="Caixa e bancos menos a reserva dos sócios">Ver contas ${desenharIcone('seta')}</button>`;
  return (
    '<section class="indicadores" aria-label="Saldos de hoje">' +
    indicador('Disponível da empresa', 'retiradas', resultado.disponivel, verContas, 'destaque') +
    indicador(
      'Caixa e bancos',
      'contas',
      resultado.saldo,
      apoioDoIndicador(
        'Reserva dos sócios',
        formatarDinheiro(reservado),
        'Lucro já recebido, ainda a retirar',
      ),
    ) +
    indicador(
      `Previsto em ${DIAS_DA_PREVISAO} dias`,
      'painel',
      saldoNoFimDaPrevisao(resultado, previsao),
      apoioDoIndicador(`Mínimo ${quando}`, valorColorido(menor.saldo)),
    ) +
    '</section>'
  );
}

// ---------- Precisa de atenção ----------

function pendenciaDoDia(texto, { icone, estilo = '', valor = null, botao = '' }) {
  const quanto = valor === null ? '' : `<strong class="atencao-valor">${formatarDinheiro(valor)}</strong>`;
  return (
    `<li class="${estilo}"><span class="sinal-da-pendencia">${desenharIcone(icone)}</span>` +
    `<div><span class="atencao-texto">${texto}</span>${quanto}</div>${botao}</li>`
  );
}

const botaoDaPendencia = (rotulo, acao, chave = '') =>
  `<button class="ver-pendencia" type="button" data-acao="${acao}" data-chave="${chave}"` +
  ` aria-label="${rotulo}" title="${rotulo}">${desenharIcone('seta')}</button>`;

function pendenciasDoDia(resultado, previsao) {
  const pendencias = [];
  const menor = menorSaldoPrevisto(resultado, previsao);
  if (menor.saldo < 0) {
    const quando = menor.data === hoje ? 'hoje' : `em ${diaEMes(menor.data)}`;
    pendencias.push(
      pendenciaDoDia(`O saldo da empresa fica negativo ${quando}`, {
        icone: 'painel',
        estilo: 'risco',
        valor: menor.saldo,
      }),
    );
  }

  const atrasadas = resultado.emAberto.filter(linha => vencimentoAtual(linha.parcela) < hoje);
  if (atrasadas.length) {
    pendencias.push(
      pendenciaDoDia(textoDaContagem(atrasadas.length, 'parcela em atraso', 'parcelas em atraso'), {
        icone: 'aReceber',
        estilo: 'vencida',
        valor: resultado.vencido,
        botao: botaoDaPendencia('Ver parcelas', 'ver-recebimentos', 'em-atraso'),
      }),
    );
  }

  const vencidas = resultado.despesasEmAberto.filter(despesa => situacaoDaDespesa(despesa) === 'Em atraso');
  if (vencidas.length) {
    pendencias.push(
      pendenciaDoDia(textoDaContagem(vencidas.length, 'despesa vencida', 'despesas vencidas'), {
        icone: 'contasAPagar',
        estilo: 'vencida',
        valor: somar(vencidas, faltaPagar),
        botao: botaoDaPendencia('Ver despesas', 'ver-despesas-em-atraso'),
      }),
    );
  }

  const incompletos = estado.servicos.filter(precisaCompletar).length;
  if (incompletos) {
    const texto = textoDaContagem(incompletos, 'serviço com dados faltando', 'serviços com dados faltando');
    pendencias.push(
      pendenciaDoDia(`${texto}, fora do caixa`, {
        icone: 'servicos',
        botao: botaoDaPendencia('Ver serviços', 'ver-servicos-com-pendencias'),
      }),
    );
  }

  const semParcelas = resultado.servicos.filter(servico => !servico.parcelas.length).length;
  if (semParcelas) {
    pendencias.push(
      pendenciaDoDia(textoDaContagem(semParcelas, 'serviço sem parcelas', 'serviços sem parcelas'), {
        icone: 'servicos',
        botao: botaoDaPendencia('Ver serviços', 'ver-servicos-com-pendencias'),
      }),
    );
  }

  const semServico = estado.orcamentos.filter(
    orcamento => orcamento.situacao === 'Fechado' && !servicoDoOrcamento(orcamento.id),
  ).length;
  if (semServico) {
    const texto = textoDaContagem(
      semServico,
      'orçamento fechado ainda sem serviço',
      'orçamentos fechados ainda sem serviço',
    );
    pendencias.push(
      pendenciaDoDia(texto, {
        icone: 'orcamentos',
        botao: botaoDaPendencia('Ver orçamentos', 'ver-orcamentos-fechados'),
      }),
    );
  }
  return pendencias;
}

function quadroDeAtencao(resultado, previsao) {
  const pendencias = pendenciasDoDia(resultado, previsao);
  const lista = pendencias.length
    ? `<ul class="atencao-lista">${pendencias.join('')}</ul>`
    : '<p class="vazio">Nada pendente.</p>';
  const quantidade = pendencias.length
    ? `<span class="quantidade-de-pendencias">${pendencias.length}</span>`
    : '';
  return (
    '<section class="quadro pendencias-do-dia" aria-labelledby="atencao-titulo">' +
    `<div class="quadro-topo"><h2 id="atencao-titulo">Precisa de atenção</h2>${quantidade}</div>` +
    `${lista}</section>`
  );
}

// ---------- Prazos e movimento do mês ----------

function quadroDePrazos(resultado) {
  const faixas = agruparPorPrazo(resultado);
  const linha = ({ nome, aReceber, aPagar }) => [
    nome,
    formatarDinheiro(aReceber),
    formatarDinheiro(aPagar),
    valorColorido(aReceber - aPagar),
  ];
  const total = {
    nome: 'Total',
    aReceber: somar(faixas, faixa => faixa.aReceber),
    aPagar: somar(faixas, faixa => faixa.aPagar),
  };
  const titulos = ['Prazo', 'A receber', 'A pagar', 'Líquido'];
  const lista = tabela(titulos, faixas.map(linha), '', { ordenavel: false, rodape: linha(total) });
  return (
    '<section class="quadro" aria-labelledby="prazos-titulo">' +
    '<div class="quadro-topo quadro-titulo"><h2 id="prazos-titulo">Entradas e saídas por prazo</h2>' +
    '<p class="texto-de-apoio">Parcelas, custos e despesas.</p></div>' +
    `${lista}</section>`
  );
}

// O `|| 0` evita mostrar '-R$ 0,00'.
const linhaDoMovimento = (rotulo, centavos) =>
  `<div><dt>${rotulo}</dt><dd>${valorColorido(centavos || 0)}</dd></div>`;

function quadroDoMovimento() {
  const mes = hoje.slice(0, 7);
  const nomeDoMes = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date());
  const { entradas, outrasEntradas, custos, despesas, devolucoes, retiradas, saldo } = resumirMovimentos(
    listarMovimentos(estado, hoje),
    mes,
  );
  return (
    '<section class="quadro" aria-labelledby="movimento-titulo">' +
    `<div class="quadro-topo quadro-titulo"><h2 id="movimento-titulo">Movimento de ${nomeDoMes}</h2>` +
    '<p class="texto-de-apoio">Lançamentos do mês.</p></div>' +
    '<dl class="linhas-de-valor">' +
    linhaDoMovimento('Recebimentos', entradas) +
    // Dinheiro de fora da empresa, como um aporte.
    (outrasEntradas ? linhaDoMovimento('Outras entradas', outrasEntradas) : '') +
    linhaDoMovimento('Custos dos serviços', -custos) +
    linhaDoMovimento('Despesas pagas', -despesas) +
    (devolucoes ? linhaDoMovimento('Devoluções a clientes', -devolucoes) : '') +
    linhaDoMovimento('Retiradas dos sócios', -retiradas) +
    `<div class="linha-de-total"><dt>Saldo do mês</dt><dd>${valorColorido(saldo)}</dd></div>` +
    '</dl></section>'
  );
}

// ---------- Previsão dos próximos 30 dias ----------

// Em pixels. Na horizontal, as posições são em porcentagem, para acompanhar a largura da tela.
const ALTURA_DO_SALDO = 190;
const LINHA_DAS_BARRAS = 236; // as barras de entrada sobem daqui, e as de saída descem
const ALTURA_DA_MAIOR_BARRA = 30;

const DIAS_COM_DATA = [0, 10, 20, DIAS_DA_PREVISAO];

const FORMATO_DO_DIA_DA_SEMANA = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });

const duasCasas = numero => Math.round(numero * 100) / 100;

// 1, 2, 2,5 ou 5 vezes uma potência de dez: 3.480 vira 5.000.
function passoRedondo(intervalo) {
  const potencia = 10 ** Math.floor(Math.log10(intervalo));
  const multiplo = [1, 2, 2.5, 5, 10].find(candidato => candidato * potencia >= intervalo);
  return multiplo * potencia;
}

// O zero sempre faz parte da escala.
function marcasDaEscala(saldos) {
  const menor = Math.min(0, ...saldos);
  const maior = Math.max(0, ...saldos);
  const passo = passoRedondo(Math.max(maior - menor, 400) / 4);
  let marca = Math.floor(menor / passo) * passo;
  const marcas = [marca];
  while (marca < maior || marcas.length < 2) {
    marca += passo;
    marcas.push(marca);
  }
  return marcas;
}

// `x` vai de 0 a 100, e `y` é a distância em pixels a partir do alto.
function medidasDoGrafico(marcas) {
  const base = marcas[0];
  const topo = marcas.at(-1);
  return {
    x: dia => duasCasas((dia * 100) / DIAS_DA_PREVISAO),
    y: saldo => duasCasas(((topo - saldo) * ALTURA_DO_SALDO) / (topo - base)),
  };
}

function desenhoDoSaldo(inicio, pontos, marcas, { x, y }) {
  const zero = y(0);
  const degraus = pontos.map(ponto => ` H${x(ponto.dia)} V${y(ponto.saldo)}`).join('');
  const linha = `M0,${y(inicio)}${degraus} H100`;
  const saldo =
    `<path class="grafico-preenchimento" d="${linha} V${zero} H0 Z"/>` +
    `<path class="grafico-linha" d="${linha}"/>`;
  const grade = marcas
    .map(marca => `<path class="${marca ? 'grafico-grade' : 'grafico-zero'}" d="M0 ${y(marca)} H100"/>`)
    .join('');
  // O desenho entra duas vezes, recortado no zero, para a parte negativa ter outra cor.
  return (
    `<svg viewBox="0 0 100 ${ALTURA_DO_SALDO}" preserveAspectRatio="none">` +
    '<linearGradient id="area-do-saldo" x2="0" y2="1"><stop stop-opacity=".25"/>' +
    '<stop offset="1" stop-opacity=".015"/></linearGradient>' +
    `<clipPath id="acima-do-zero"><rect x="-1" y="-4" width="102" height="${zero + 4}"/></clipPath>` +
    `<clipPath id="abaixo-do-zero"><rect x="-1" y="${zero}" width="102" height="${ALTURA_DO_SALDO - zero + 4}"/></clipPath>` +
    `${grade}<g clip-path="url(#acima-do-zero)">${saldo}</g>` +
    `<g class="negativo" clip-path="url(#abaixo-do-zero)">${saldo}</g></svg>`
  );
}

function detalheDoDia(ponto) {
  const [ano, mes, dia] = ponto.data.split('-').map(Number);
  const diaDaSemana = FORMATO_DO_DIA_DA_SEMANA.format(new Date(ano, mes - 1, dia));
  const titulo = ponto.data === hoje ? 'Hoje' : formatarDescricao(diaDaSemana);
  const linha = (rotulo, centavos) => `<span>${rotulo}</span><span>${valorColorido(centavos)}</span>`;
  return (
    `<div class="grafico-detalhe"><strong>${titulo}, ${diaEMes(ponto.data)}</strong>` +
    linha('Entra', ponto.entradas) +
    linha('Sai', ponto.saidas) +
    (ponto.socios ? linha('Dos sócios', ponto.socios) : '') +
    linha('Saldo', ponto.saldo) +
    '</div>'
  );
}

// A faixa de cada dia vai até a metade do caminho para os vizinhos: o mouse mostra o dia mais próximo.
function diasDoGrafico(pontos, { x, y }) {
  const maiorMovimento = Math.max(...pontos.flatMap(ponto => [ponto.entradas, ponto.saidas]));
  const barra = (estilo, valor) => {
    if (!valor) return '';
    const altura = Math.max(2, Math.round((valor * ALTURA_DA_MAIOR_BARRA) / maiorMovimento));
    const alto = estilo === 'entra' ? LINHA_DAS_BARRAS - altura : LINHA_DAS_BARRAS;
    return `<i class="grafico-barra ${estilo}" style="top:${alto}px;height:${altura}px"></i>`;
  };

  return pontos
    .map((ponto, posicao) => {
      const centro = x(ponto.dia);
      const anterior = pontos[posicao - 1];
      const seguinte = pontos[posicao + 1];
      const inicioDaFaixa = anterior ? (x(anterior.dia) + centro) / 2 : 0;
      const fimDaFaixa = seguinte ? (centro + x(seguinte.dia)) / 2 : 100;
      const largura = fimDaFaixa - inicioDaFaixa;
      // Posição do dia dentro da faixa, em %.
      const marca = duasCasas(((centro - inicioDaFaixa) * 100) / largura);
      const lado = centro > 55 ? ' detalhe-a-esquerda' : '';
      const cor = ponto.saldo < 0 ? ' negativo' : '';
      return (
        `<div class="grafico-dia${lado}" style="left:${duasCasas(inicioDaFaixa)}%;width:${duasCasas(largura)}%;--marca:${marca}%">` +
        '<i class="grafico-mira"></i>' +
        `<i class="grafico-ponto${cor}" style="top:${y(ponto.saldo)}px"></i>` +
        barra('entra', ponto.entradas) +
        barra('sai', ponto.saidas) +
        `${detalheDoDia(ponto)}</div>`
      );
    })
    .join('');
}

const ALTURA_DO_ROTULO = 20;
const FOLGA_DO_ROTULO = 9;
const ESPACO_ATE_A_LEGENDA = 20;
const DIAS_SOB_O_ROTULO = 8;

// `alturas` são as da linha no trecho da etiqueta, que fica acima ou abaixo de todas elas.
function rotuloDoGrafico(texto, altura, ponta, alturas) {
  const acima = Math.min(...alturas) - FOLGA_DO_ROTULO - ALTURA_DO_ROTULO;
  const abaixo = Math.max(...alturas) + FOLGA_DO_ROTULO;
  const cabeAcima = acima >= -ESPACO_ATE_A_LEGENDA;
  const cabeAbaixo = abaixo + ALTURA_DO_ROTULO <= ALTURA_DO_SALDO;
  const acimaEhMaisPerto = altura - acima - ALTURA_DO_ROTULO <= abaixo - altura;
  let alto = altura - FOLGA_DO_ROTULO - ALTURA_DO_ROTULO; // sem espaço livre, junto do ponto
  if (cabeAcima && (acimaEhMaisPerto || !cabeAbaixo)) alto = acima;
  else if (cabeAbaixo) alto = abaixo;
  return `<span class="grafico-rotulo ${ponta}" style="top:${alto}px">${texto}</span>`;
}

function graficoDaPrevisao(inicio, pontos) {
  if (!pontos.length) {
    return '<p class="previsao-vazia">Sem movimentações previstas para os próximos 30 dias.</p>';
  }
  const marcas = marcasDaEscala([inicio, ...pontos.map(ponto => ponto.saldo)]);
  const medidas = medidasDoGrafico(marcas);
  const { x, y } = medidas;
  const ultimaData = somarDias(DIAS_DA_PREVISAO, hoje);
  const saldoFinal = pontos.at(-1).saldo;
  const linha = [{ dia: 0, saldo: inicio }, ...pontos];
  const alturasNoInicio = linha.filter(ponto => ponto.dia <= DIAS_SOB_O_ROTULO).map(ponto => y(ponto.saldo));
  const antesDoFim = linha.findLastIndex(ponto => ponto.dia <= DIAS_DA_PREVISAO - DIAS_SOB_O_ROTULO);
  const alturasNoFim = linha.slice(antesDoFim).map(ponto => y(ponto.saldo));

  const escala =
    marcas.map(marca => `<span style="top:${y(marca)}px">${formatarDinheiroCurto(marca)}</span>`).join('') +
    `<span style="top:${LINHA_DAS_BARRAS - 14}px">Entra</span>` +
    `<span style="top:${LINHA_DAS_BARRAS + 14}px">Sai</span>`;
  const datas = DIAS_COM_DATA.map(
    dia => `<span style="left:${x(dia)}%">${dia ? diaEMes(somarDias(dia, hoje)) : 'Hoje'}</span>`,
  ).join('');
  const resumo =
    `Saldo previsto da empresa: de ${formatarDinheiro(inicio)} hoje a ${formatarDinheiro(saldoFinal)}` +
    ` em ${diaEMes(ultimaData)}. Os valores de cada dia estão na previsão dia a dia, logo abaixo.`;

  return (
    `<figure class="grafico" role="img" aria-label="${resumo}">` +
    `<div class="grafico-escala">${escala}</div>` +
    '<div class="grafico-area">' +
    desenhoDoSaldo(inicio, pontos, marcas, medidas) +
    `<i class="grafico-ponto no-inicio${inicio < 0 ? ' negativo' : ''}" style="top:${y(inicio)}px"></i>` +
    rotuloDoGrafico(`Hoje · ${formatarDinheiro(inicio)}`, y(inicio), 'no-inicio', alturasNoInicio) +
    rotuloDoGrafico(
      `${diaEMes(ultimaData)} · ${formatarDinheiro(saldoFinal)}`,
      y(saldoFinal),
      'no-fim',
      alturasNoFim,
    ) +
    diasDoGrafico(pontos, medidas) +
    '</div>' +
    `<div class="grafico-datas">${datas}</div></figure>`
  );
}

const LEGENDA_DO_GRAFICO =
  '<ul class="grafico-legenda" aria-hidden="true"><li class="do-saldo">Saldo da empresa</li>' +
  '<li class="da-entrada">Entra no dia</li><li class="da-saida">Sai no dia</li></ul>';

function quadroDaPrevisao(disponivel, previsao) {
  const titulos = ['Data', 'Entradas previstas', 'Saídas previstas', 'Parte dos sócios', 'Saldo previsto'];
  const linhas = previsao.map(ponto => [
    formatarData(ponto.data),
    valorColorido(ponto.entradas),
    valorColorido(ponto.saidas),
    valorColorido(ponto.socios),
    valorColorido(ponto.saldo),
  ]);
  const dias = textoDaContagem(previsao.length, 'dia com movimento', 'dias com movimento');
  return (
    '<section class="quadro quadro-da-previsao" aria-labelledby="previsao-titulo">' +
    '<div class="quadro-topo"><div><h2 id="previsao-titulo">Previsão dos próximos 30 dias</h2>' +
    '<p class="texto-de-apoio">Já descontada a parte dos sócios.</p></div>' +
    `${previsao.length ? LEGENDA_DO_GRAFICO : ''}</div>` +
    graficoDaPrevisao(disponivel, previsao) +
    '<details class="previsao"><summary><span>Ver a previsão dia a dia</span>' +
    `${previsao.length ? `<small>${dias}</small>` : ''}</summary>` +
    '<p class="quadro-nota">Os atrasados entram em hoje.</p>' +
    tabela(titulos, linhas, 'Sem movimentações previstas para os próximos 30 dias.', {
      ordenavel: false,
      limitada: true,
    }) +
    '</details></section>'
  );
}

function paginaDoPainel() {
  const resultado = calcularCaixa(estado, hoje);
  const previsao = preverSaldo(resultado);
  return (
    quadroDeSaldos(resultado, previsao) +
    '<div class="visao-financeira">' +
    quadroDaPrevisao(resultado.disponivel, previsao) +
    `${quadroDeAtencao(resultado, previsao)}</div>` +
    `<div class="area-do-caixa">${quadroDePrazos(resultado)}${quadroDoMovimento()}</div>`
  );
}

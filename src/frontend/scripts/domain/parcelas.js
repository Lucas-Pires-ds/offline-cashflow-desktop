'use strict';

const calcularRecebido = parcela => somar(parcela.recebimentos, recebimento => recebimento.valor);

const calcularSaldo = parcela => parcela.valor - calcularRecebido(parcela);

const vencimentoAtual = parcela => parcela.vencimentoRevisado || parcela.vencimento;

const listarParcelas = dados =>
  dados.servicos.flatMap(servico =>
    servico.parcelas.map((parcela, posicao) => ({
      servico,
      parcela,
      posicao,
    })),
  );

const porVencimento = (a, b) =>
  vencimentoAtual(a.parcela).localeCompare(vencimentoAtual(b.parcela)) ||
  ordemAlfabetica(nomeDoCliente(a.servico), nomeDoCliente(b.servico));

/** `chave` é 'código do serviço:posição', como 'S-0001:0'. */
function buscarParcela(dados, chave) {
  const [codigoDoServico, textoDaPosicao] = chave.split(':');
  const servico = buscarPorId(dados.servicos, codigoDoServico);
  const posicao = Number(textoDaPosicao);
  const parcela = servico?.parcelas[posicao];
  if (!parcela) throw Error('Parcela indisponível.');
  return { servico, parcela, posicao };
}

function situacaoDaParcela({ servico, parcela }) {
  if (calcularSaldo(parcela) === 0) return 'Recebido';
  if (servico.situacao === 'Cancelado') return 'Cancelado';
  if (!estaAtivo(servico)) return 'Serviço incompleto';
  if (vencimentoAtual(parcela) < hoje) return 'Em atraso';
  if (calcularRecebido(parcela) > 0) return 'Parcial';
  return 'A vencer';
}

const estaEmAberto = ({ servico, parcela }) => estaAtivo(servico) && calcularSaldo(parcela) > 0;

function quantidadeDeParcelas(condicao) {
  if (condicao === 'À vista') return 1;
  if (condicao === 'Sinal + 50%') return 2;
  return Number.parseInt(condicao, 10); // '3x' vira 3
}

function servicosParaParcelar() {
  const podeGerar = servico =>
    servico.parcelas.length || CONDICOES_DE_RECEBIMENTO.includes(servico.condicaoRecebimento);
  return estado.servicos.filter(servico => estaAtivo(servico) && servico.data && podeGerar(servico));
}

/** De 2x a 12x, uma por mês a partir da data do serviço. Sinal e restante vencem na data dele. */
const vencimentoPlanejado = (condicao, dataDoServico, posicao) =>
  /^\d+x$/.test(condicao) ? avancarMeses(posicao, dataDoServico) : dataDoServico;

/** A última parcela fica com a diferença de centavos. null se o valor for pequeno demais. */
function planejarParcelas(servico) {
  const quantidade = quantidadeDeParcelas(servico.condicaoRecebimento);
  const valorDaParcela = Math.round(servico.valor / quantidade);
  const valorDaUltima = servico.valor - valorDaParcela * (quantidade - 1);
  if (!Number.isInteger(quantidade) || quantidade < 1 || valorDaParcela < 1 || valorDaUltima < 1) return null;

  return Array.from({ length: quantidade }, (_, posicao) => ({
    valor: posicao === quantidade - 1 ? valorDaUltima : valorDaParcela,
    vencimento: vencimentoPlanejado(servico.condicaoRecebimento, servico.data, posicao),
    vencimentoRevisado: '',
    origem: 'Automático',
    condicao: servico.condicaoRecebimento,
    recebimentos: [],
  }));
}

/** Aceita um centavo de diferença. */
function somaDasParcelasConfere(servico) {
  const soma = somar(servico.parcelas, parcela => parcela.valor);
  return Math.abs(soma - servico.valor) <= 1;
}

function marcarComoManual(parcela) {
  if (parcela.origem === 'Automático') parcela.origem = 'Manual';
}

/** Move as parcelas em aberto que seguiam a data antiga. As reagendadas não mudam. */
function levarParcelasParaANovaData(servico, dataAnterior) {
  if (!dataAnterior || !servico.data || dataAnterior === servico.data) return [];
  const novos = [];
  servico.parcelas.forEach((parcela, posicao) => {
    if (!calcularSaldo(parcela) || parcela.vencimentoRevisado) return;
    const planejar = data => vencimentoPlanejado(servico.condicaoRecebimento, data, posicao);
    if (parcela.vencimento === dataAnterior) parcela.vencimento = servico.data;
    else if (parcela.vencimento === planejar(dataAnterior)) parcela.vencimento = planejar(servico.data);
    else return;
    novos.push(parcela.vencimento);
  });
  return novos;
}

/**
 * Para serviços sem recebimentos. Parcelas iguais continuam iguais. Se os valores foram
 * combinados à parte, só a diferença é ajustada.
 */
function repartirValorNovo(servico, valorAnterior) {
  const antigas = planejarParcelas({ ...servico, valor: valorAnterior });
  const novas = planejarParcelas(servico);
  const eramIguais =
    antigas?.length === servico.parcelas.length &&
    servico.parcelas.every((parcela, posicao) => parcela.valor === antigas[posicao].valor);
  if (!eramIguais || !novas) {
    ajustarParcelasAoValor(servico);
    return;
  }
  servico.parcelas.forEach((parcela, posicao) => {
    parcela.valor = novas[posicao].valor;
  });
}

/** 'a parcela 2' ou 'as parcelas 2, 3 e 4'. */
function nomearParcelas(posicoes) {
  const numeros = posicoes.map(posicao => String(posicao + 1));
  return numeros.length === 1 ? `a parcela ${numeros[0]}` : `as parcelas ${juntarComE(numeros)}`;
}

/**
 * Mantém o total do serviço: a diferença é dividida entre as parcelas em aberto seguintes ou,
 * se não houver, entre as anteriores. Devolve as posições das que mudaram.
 */
function mudarValorDaParcela(servico, posicao, valorNovo) {
  const parcela = servico.parcelas[posicao];
  const diferenca = parcela.valor - valorNovo;
  if (!diferenca) return [];
  const recebido = calcularRecebido(parcela);
  if (valorNovo < recebido) {
    throw Error(`Valor da parcela (R$): o mínimo é ${formatarDinheiro(recebido)}, já recebido.`);
  }
  const emAberto = servico.parcelas
    .map((_, outraPosicao) => outraPosicao)
    .filter(outraPosicao => outraPosicao !== posicao && calcularSaldo(servico.parcelas[outraPosicao]) > 0);
  const depois = emAberto.filter(outraPosicao => outraPosicao > posicao);
  const destino = depois.length ? depois : emAberto;
  if (!destino.length) {
    throw Error('Valor da parcela (R$): não há outra parcela em aberto para compensar.');
  }
  const parteDeCada = Math.trunc(diferenca / destino.length);
  destino.forEach((outraPosicao, ordem) => {
    const outra = servico.parcelas[outraPosicao];
    // A última fica com os centavos que sobram.
    const ehAUltima = ordem === destino.length - 1;
    const valor = outra.valor + (ehAUltima ? diferenca - parteDeCada * ordem : parteDeCada);
    if (valor < Math.max(1, calcularRecebido(outra))) {
      throw Error(
        `Valor da parcela (R$): a parcela ${outraPosicao + 1} ficaria com ${formatarDinheiro(valor)}.`,
      );
    }
    outra.valor = valor;
    marcarComoManual(outra);
  });
  parcela.valor = valorNovo;
  marcarComoManual(parcela);
  return destino;
}

/**
 * Diferença a mais vai para a última parcela em aberto ou para uma nova. A menos sai das
 * parcelas em aberto, da última para a primeira. false se o valor for menor que o já recebido.
 */
function ajustarParcelasAoValor(servico) {
  let diferenca = servico.valor - somar(servico.parcelas, parcela => parcela.valor);
  if (diferenca > 0) {
    const emAberto = servico.parcelas.findLast(parcela => calcularSaldo(parcela) > 0);
    if (emAberto) {
      emAberto.valor += diferenca;
      marcarComoManual(emAberto);
      return true;
    }
    servico.parcelas.push({
      valor: diferenca,
      vencimento: servico.data > hoje ? servico.data : hoje,
      vencimentoRevisado: '',
      origem: 'Manual',
      condicao: servico.condicaoRecebimento,
      recebimentos: [],
    });
    return true;
  }
  for (const parcela of servico.parcelas.toReversed()) {
    const reducao = Math.min(-diferenca, calcularSaldo(parcela));
    if (!reducao) continue;
    parcela.valor -= reducao;
    diferenca += reducao;
    marcarComoManual(parcela);
  }
  servico.parcelas = servico.parcelas.filter(parcela => parcela.valor > 0);
  return diferenca === 0;
}

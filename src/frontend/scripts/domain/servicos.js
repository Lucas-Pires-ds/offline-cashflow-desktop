'use strict';

/** Cancelados e incompletos não têm parcelas previstas nem lucro a dividir. */
const estaAtivo = registro => registro.situacao !== 'Cancelado' && !registro.cadastroPendente;

/** O cancelado continua no caixa com o que foi gasto, recebido e devolvido. */
const mexeNoCaixa = servico => estaAtivo(servico) || servico.situacao === 'Cancelado';

const precisaCompletar = servico => servico.cadastroPendente && servico.situacao !== 'Cancelado';

const identificarServico = servico =>
  [nomeFormatadoDoCliente(servico), resumirServico(servico)].filter(Boolean).join(' · ');

function dadosQueFaltamNoServico(servico) {
  const faltando = [];
  const semParteDaEmpresa = servico.percentualEmpresa == null && servico.valorFixoEmpresa == null;
  const semParteDoSocio = servico.percentualPrimeiroSocio == null && servico.valorFixoPrimeiroSocio == null;

  if (!servico.data) faltando.push('data do serviço');
  if (!CONDICOES_DE_RECEBIMENTO.includes(servico.condicaoRecebimento)) {
    faltando.push('condição de recebimento');
  }
  if (!servico.conta) faltando.push('conta de saída do custo');
  if (semParteDaEmpresa || semParteDoSocio) faltando.push('divisão do lucro');
  if (servico.custos.some(valorPendente)) faltando.push('custos do serviço');
  return faltando;
}

/** Do cancelado, só sai o que já tinha sido gasto. */
const custoQueSaiDoCaixa = servico =>
  servico.situacao === 'Cancelado' ? (servico.cancelamento?.custoGasto ?? 0) : calcularCusto(servico);

/** No cancelado, vale a data do cancelamento se ele veio antes do serviço. */
function dataDoCusto({ data, situacao, cancelamento }) {
  if (situacao !== 'Cancelado' || !cancelamento) return data;
  return data && data < cancelamento.data ? data : cancelamento.data;
}

const listarDevolucoes = dados =>
  dados.servicos.flatMap(servico =>
    servico.situacao === 'Cancelado' ? (servico.cancelamento?.devolucao ?? []) : [],
  );

const recebidoNoServico = servico => somar(servico.parcelas, calcularRecebido);

/** No cancelado, a venda é o que ficou com a empresa, e o custo, o que foi gasto. */
function vendaECusto(servico) {
  if (servico.situacao !== 'Cancelado') return { venda: servico.valor, custo: calcularCusto(servico) };
  const devolvido = servico.cancelamento?.devolucao?.valor ?? 0;
  return { venda: recebidoNoServico(servico) - devolvido, custo: custoQueSaiDoCaixa(servico) };
}

/**
 * `outrasContasDoCusto` são partes pagas por outras contas; a do serviço fica com o restante.
 * No cancelado, o gasto sai primeiro das outras contas.
 */
function saidasDoCusto(servico) {
  let restante = custoQueSaiDoCaixa(servico);
  const outras = (servico.outrasContasDoCusto ?? []).map(parte => {
    const valor = Math.min(parte.valor, restante);
    restante -= valor;
    return { ...parte, valor };
  });
  return [{ conta: servico.conta, valor: restante }, ...outras];
}

const listarSaidasDeCusto = servicos =>
  servicos.flatMap(servico =>
    saidasDoCusto(servico).map(saida => ({ ...saida, data: dataDoCusto(servico) })),
  );

/**
 * [empresa, primeiro sócio, segundo sócio], em centavos. O segundo fica com o restante, para a
 * soma bater com o lucro. O prejuízo fica todo com a empresa.
 */
function dividirLucro(servico) {
  const lucro = servico.valor - calcularCusto(servico);
  if (lucro < 0) return [lucro, 0, 0];
  const empresa = servico.valorFixoEmpresa ?? Math.round((lucro * servico.percentualEmpresa) / 100);
  const restante = lucro - empresa;
  const primeiroSocio =
    servico.valorFixoPrimeiroSocio ?? Math.round((restante * servico.percentualPrimeiroSocio) / 100);
  return [empresa, primeiroSocio, restante - primeiroSocio];
}

/** Parte de cada sócio no lucro, na proporção do que o cliente já pagou. */
function parteDosSocios(servico, recebido) {
  const [, ...partes] = dividirLucro(servico);
  return partes.map(parte => Math.round(parte * (recebido / servico.valor)) || 0);
}

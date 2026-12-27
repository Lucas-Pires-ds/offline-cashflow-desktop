'use strict';

const calcularCusto = registro => somar(registro.custos, valor => valor);

/** custo ÷ (1 − margem): a margem é sobre o preço, não sobre o custo. */
const calcularPrecoMinimo = registro => Math.round(calcularCusto(registro) / (1 - registro.margem / 100));

const temPrecoMinimo = registro => registro.custos.every(valor => valor !== null) && registro.margem !== null;

const servicoDoOrcamento = chave => estado.servicos.find(servico => servico.orcamento === chave);

/** Aparece no lugar da situação do orçamento depois que ele vira serviço. */
function faseDoServico(servico) {
  if (servico.situacao === 'Cancelado') return 'Cancelado';
  if (servico.situacao !== 'Concluído') return 'Em execução';
  const faltaReceber =
    !servico.parcelas.length || servico.parcelas.some(parcela => calcularSaldo(parcela) > 0);
  return faltaReceber ? 'A receber' : 'Finalizado';
}

function situacaoDoOrcamento(orcamento) {
  const servico = servicoDoOrcamento(orcamento.id);
  return servico ? faseDoServico(servico) : orcamento.situacao;
}

const valorPendente = valor => valor === null || valor < 0;

function dadosQueFaltamNoOrcamento(orcamento) {
  const faltando = [];
  const itemSemValor = orcamento.itens?.some(item => item.centavos == null);
  const margemInvalida =
    orcamento.margem === null || orcamento.margem === '' || orcamento.margem < 0 || orcamento.margem >= 100;

  if (!orcamento.descricao?.trim()) faltando.push('descrição do serviço');
  if (!orcamento.data) faltando.push('data do orçamento');
  if (itemSemValor) faltando.push('valor dos itens');
  else if (!(orcamento.valor > 0)) faltando.push('valor orçado');
  if (orcamento.custos.some(valorPendente)) faltando.push('custos');
  if (margemInvalida) faltando.push('margem');
  return faltando;
}

/** 'Faltam custos e margem'. */
function textoDasPendencias(faltando) {
  if (!faltando.length) return '';
  const noPlural = faltando.length > 1 || faltando[0].startsWith('custos');
  return `${noPlural ? 'Faltam' : 'Falta'} ${juntarComE(faltando)}`;
}

/** Em letras. Acima disso, a coluna Pendências mostra só a quantidade. */
const MAIOR_LISTA_NA_CELULA = 24;

/** 'Faltam custos e margem' ou, se não couber na célula, 'Faltam 4 dados' com a lista em `detalhe`. */
function resumirPendencias(dados) {
  if (!dados.length) return { texto: '' };
  const completo = textoDasPendencias(dados);
  if (juntarComE(dados).length <= MAIOR_LISTA_NA_CELULA) return { texto: completo };
  const curto = dados.length === 1 ? 'Falta 1 dado' : `Faltam ${dados.length} dados`;
  return { texto: curto, detalhe: completo };
}

const ORCAMENTO_ENCERRADO = new Set(['Cancelado', 'Perdido']);

/**
 * `texto` e `detalhe` vão para a coluna Pendências, e `motivo`, para a dica do botão Criar
 * serviço. Só `motivo` cita o orçamento não fechado, que a coluna Situação já mostra.
 */
function pendenciasParaVirarServico(orcamento) {
  if (ORCAMENTO_ENCERRADO.has(orcamento.situacao)) return { texto: '', detalhe: '', motivo: '' };
  const naoFechado = orcamento.situacao === 'Fechado' ? '' : 'Orçamento não fechado';
  const { texto, detalhe = '' } = resumirPendencias(dadosQueFaltamNoOrcamento(orcamento));
  return { texto, detalhe, motivo: [naoFechado, detalhe || texto].filter(Boolean).join('. ') };
}

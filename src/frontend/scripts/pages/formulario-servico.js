'use strict';

// Depois que o orçamento vira serviço, itens e valor mudam só aqui. O orçamento guarda a proposta.

// Sem condição gravada, usa a que corresponde à quantidade de parcelas.
function condicaoDoServico(servico) {
  if (servico.condicaoRecebimento) return servico.condicaoRecebimento;
  const quantidade = servico.parcelas.length;
  if (quantidade === 0) return '';
  return quantidade === 1 ? 'À vista' : `${quantidade}x`;
}

// Sem itens, ou com itens sem preço, vira um item só com a descrição e o valor do serviço.
function itensParaEditarOServico(servico) {
  const itens = sugerirItens(servico);
  const completos = itens.length > 0 && itens.every(item => item.nome && item.centavos != null);
  if (completos && somarItens(itens).valor === servico.valor) return itens;
  const nome = formatarDescricao(servico.descricao).replace(/\s*\n\s*/g, '; ');
  return [{ nome, centavos: servico.valor }];
}

function camposDoServico(servico) {
  const faltando = servico.cadastroPendente ? dadosQueFaltamNoServico(servico) : [];
  const aviso = faltando.length
    ? `<p class="alerta largura-total">Para entrar no caixa, este serviço precisa de ${escaparHtml(juntarComE(faltando))}.</p>`
    : '';

  const dados = secaoDoFormulario(
    'Dados do serviço',
    `<div class="calculo largura-total">${escaparHtml(contatoDoServico(servico))}</div>` +
      campoDeEscolha('situacao', 'Situação', SITUACOES_DO_SERVICO, servico.situacao) +
      campoDeData('data', 'Data do serviço', servico.data, { obrigatorio: false }) +
      campoDeEscolhaOpcional(
        'condicaoRecebimento',
        'Condição de recebimento',
        CONDICOES_DE_RECEBIMENTO,
        condicaoDoServico(servico),
      ) +
      campoDeEscolhaOpcional('conta', 'Conta de saída do custo', opcoesDeContas(), servico.conta) +
      camposDeOutrasContas(servico),
    true,
  );
  // Fechada: só é usada quando o combinado muda depois do orçamento.
  const itens = secaoDeItens(itensParaEditarOServico(servico), 'Itens e valor do serviço', false);
  const divisao = secaoDoFormulario(
    'Divisão do lucro',
    camposDaDivisao(servico) +
      `<output class="calculo largura-total" id="divisao-previa" data-servico="${escaparHtml(servico.id)}"></output>`,
    true,
  );
  const custos = secaoDoFormulario(
    'Custos e observações',
    camposDeCusto(servico) + campoDeObservacoes(servico.observacoes),
    servico.custos.some(valorPendente), // aberta quando falta algum custo
  );
  return aviso + dados + secaoDoCancelamento(servico) + itens + divisao + custos;
}

const MENSAGENS_DAS_PARCELAS = {
  refeitas: ' As parcelas foram refeitas.',
  mantidas: ' Os vencimentos foram mantidos.',
  ajustadas: ' A diferença foi para as parcelas em aberto.',
};

function mensagemDeServicoSalvo(servico, parcelas, levadas) {
  if (servico.cadastroPendente) return 'Serviço salvo com dados pendentes.';
  if (parcelas) return `Serviço atualizado.${MENSAGENS_DAS_PARCELAS[parcelas]}`;
  if (new Set(levadas).size > 1) {
    return 'Serviço atualizado. As parcelas acompanharam a data nova.';
  }
  if (levadas.length) {
    const quais = levadas.length === 1 ? 'A parcela que vencia' : 'As parcelas que venciam';
    const vencem = levadas.length === 1 ? 'vence' : 'vencem';
    return `Serviço atualizado. ${quais} na data antiga agora ${vencem} em ${formatarData(levadas[0])}.`;
  }
  if (servico.parcelas.length) return 'Serviço atualizado.';
  return 'Serviço completo.';
}

let itensAoAbrirOServico = '';

// Devolve null quando os itens não mudaram.
function lerItensAlterados(formulario) {
  const itens = lerItens(formulario, true);
  if (JSON.stringify(itens) === itensAoAbrirOServico) return null;
  const { valor, semValor } = somarItens(itens);
  if (!itens.length) throw Error('Adicione pelo menos um item ao serviço.');
  if (semValor || !(valor > 0)) throw Error('Preencha o valor de cada item do serviço.');
  return { itens, descricao: descreverItens(itens), valor };
}

// Condição nova refaz as parcelas, se nada foi recebido. Valor novo mantém os vencimentos: sem
// recebimento, é repartido entre todas; com recebimento, a diferença vai para as em aberto.
// Devolve 'refeitas', 'mantidas', 'ajustadas' ou '', quando não há o que mudar.
function acertarParcelas(servico, { condicaoAnterior, valorAnterior }) {
  if (!servico.parcelas.length || servico.situacao === 'Cancelado') return '';
  // Parcela sem a condição gravada: vale a troca de uma condição por outra, não o primeiro preenchimento.
  const trocouACondicao =
    CONDICOES_DE_RECEBIMENTO.includes(condicaoAnterior) && condicaoAnterior !== servico.condicaoRecebimento;
  const condicaoDasParcelas = servico.parcelas[0].condicao;
  const deOutraCondicao = condicaoDasParcelas
    ? condicaoDasParcelas !== servico.condicaoRecebimento
    : trocouACondicao;
  const mudouOValor = servico.valor !== valorAnterior;
  // A condição só refaz as parcelas de um serviço completo.
  if (!mudouOValor && (!deOutraCondicao || servico.cadastroPendente)) return '';

  const temRecebimentos = servico.parcelas.some(parcela => parcela.recebimentos.length);
  if (!temRecebimentos && !deOutraCondicao) {
    repartirValorNovo(servico, valorAnterior);
    return 'mantidas';
  }
  if (!temRecebimentos) {
    const parcelas = planejarParcelas(servico);
    if (!parcelas && !servico.cadastroPendente) throw Error('Escolha menos parcelas para este valor.');
    servico.parcelas = parcelas ?? [];
    return 'refeitas';
  }
  if (trocouACondicao) {
    throw Error('Estorne os recebimentos antes de trocar a condição.');
  }
  if (!mudouOValor) return '';
  if (!ajustarParcelasAoValor(servico)) {
    const recebido = somar(servico.parcelas, calcularRecebido);
    throw Error(
      `O valor do serviço não pode ficar menor do que o já recebido, ${formatarDinheiro(recebido)}.`,
    );
  }
  return 'ajustadas';
}

async function salvarServico(formulario, servico) {
  const situacao = formulario.get('situacao');
  const data = formulario.get('data');
  const conta = formulario.get('conta');
  const itensAlterados = lerItensAlterados(formulario);

  if (servico.situacao !== 'Cancelado' && situacao === 'Cancelado') {
    const confirmado = await confirmarAcao(
      'Cancelar serviço?',
      `${identificarServico(servico)} sairá da previsão do caixa, e as parcelas em aberto deixam de ser` +
        ` previstas. ${descreverCancelamento(formulario, servico)}`,
      'Cancelar serviço',
      { perigo: true },
    );
    if (!confirmado) return null;
  }

  let parcelas = '';
  let levadas = [];
  await alterarDados(
    dados => {
      const custosDigitados = lerCustos(formulario);
      const outrasContas = lerOutrasContasDoCusto(formulario, conta, custosDigitados);
      if (data) {
        for (const codigo of [conta, ...outrasContas.map(parte => parte.conta)]) {
          if (codigo) conferirConta(dados, codigo, data);
        }
      }
      const gravado = buscarPorId(dados.servicos, servico.id);
      const temRecebimentos = gravado.parcelas.some(item => item.recebimentos.length);
      const estavaCompleto = !gravado.cadastroPendente;
      const anterior = { condicaoAnterior: gravado.condicaoRecebimento, valorAnterior: gravado.valor };
      const dataAnterior = gravado.data;
      // Antes da divisão do lucro, que é conferida com o valor novo.
      if (itensAlterados) Object.assign(gravado, itensAlterados);
      Object.assign(gravado, {
        situacao,
        data,
        conta,
        condicaoRecebimento: formulario.get('condicaoRecebimento'),
        ...lerDivisao(formulario, gravado, custosDigitados),
        custos: custosDigitados,
        observacoes: formulario.get('observacoes'),
      });
      if (outrasContas.length) gravado.outrasContasDoCusto = outrasContas;
      else delete gravado.outrasContasDoCusto;
      gravarCancelamento(dados, gravado, formulario);
      const faltando = dadosQueFaltamNoServico(gravado);
      // Serviço incompleto sai do caixa, e o recebimento ficaria na conta sem o serviço.
      if (estavaCompleto && faltando.length && temRecebimentos && situacao !== 'Cancelado') {
        throw Error(`Este serviço já tem recebimentos. Para salvar, informe ${juntarComE(faltando)}.`);
      }
      gravado.cadastroPendente = faltando.length > 0;
      parcelas = acertarParcelas(gravado, anterior);
      // As parcelas refeitas já usam a data nova.
      if (parcelas !== 'refeitas') levadas = levarParcelasParaANovaData(gravado, dataAnterior);
    },
    situacao === 'Cancelado' ? 'Cancelamento do serviço' : 'Serviço salvo',
  );
  return { mensagem: mensagemDeServicoSalvo(buscarPorId(estado.servicos, servico.id), parcelas, levadas) };
}

function ligarItensDoServico() {
  $('#formulario .janela-topo').insertAdjacentHTML(
    'beforeend',
    '<output id="itens-total" aria-live="polite"></output>',
  );
  const pdf = criarBotao('Gerar PDF', 'gerar-pdf-do-servico', { estilo: 'gerar-pdf' });
  $('#formulario .janela-acoes').insertAdjacentHTML('afterbegin', pdf);
  ligarListaDeItens(atualizarPreviaDaDivisao);
  itensAoAbrirOServico = JSON.stringify(lerItens(new FormData($('#formulario'))));
}

function abrirServico(chave) {
  const servico = buscarPorId(estado.servicos, chave);
  abrirJanela({
    titulo: servico.cadastroPendente ? 'Completar serviço' : 'Editar serviço',
    descricao: identificarServico(servico),
    campos: camposDoServico(servico),
    aoSalvar: formulario => salvarServico(formulario, servico),
    botao: 'Salvar serviço',
  });
  ligarItensDoServico();
  ligarOutrasContas();
  ligarCancelamento(servico);
  atualizarPreviaDaDivisao();
}

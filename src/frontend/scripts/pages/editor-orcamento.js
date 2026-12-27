'use strict';

const MAIOR_MEDIDA = 9999;

// Um tipo que saiu do cadastro continua aparecendo no item que o usa.
function opcoesDeTipo(tipoDoItem) {
  const tipos = listarTiposDeItem(estado);
  return tipoDoItem && !tipos.includes(tipoDoItem) ? [...tipos, tipoDoItem] : tipos;
}

function linhaDeItem(item, posicao) {
  const prefixo = `item${posicao}`;
  const medida = { obrigatorio: false, minimo: 0.01, maximo: MAIOR_MEDIDA };
  return `<div class="item" data-item="${prefixo}">
    ${campoDeTexto(`${prefixo}Nome`, 'Peça ou serviço', item.nome ?? '', { obrigatorio: false })}
    ${campoDeEscolhaOpcional(`${prefixo}Tipo`, 'Tipo', opcoesDeTipo(item.tipo), item.tipo ?? '', 'Sem tipo')}
    ${campoDeNumero(`${prefixo}Largura`, 'Largura (m)', item.largura, medida)}
    ${campoDeNumero(`${prefixo}Altura`, 'Altura (m)', item.altura, medida)}
    ${campoDeDinheiro(`${prefixo}Valor`, 'Valor (R$)', item.centavos ?? null, { obrigatorio: false })}
    <button type="button" class="botao so-icone perigo remover-item" aria-label="Remover item" data-dica="Remover item">${desenharIcone('excluir')}</button>
  </div>`;
}

function secaoDeItens(itens, titulo = 'Itens do orçamento', aberta = true) {
  const linhas = itens.length ? itens : [{}];
  return secaoDoFormulario(
    titulo,
    `<div class="largura-total" id="itens">${linhas.map(linhaDeItem).join('')}</div>
    <div class="itens-acoes largura-total"><button type="button" id="adicionar-item" class="botao pequeno">${desenharIcone('mais')}Adicionar item</button></div>
    <p id="itens-aviso" class="alerta largura-total" hidden></p>`,
    aberta,
  );
}

function pedirNomeDoItem(linha) {
  const campo = linha.querySelector('input');
  campo.closest('details').open = true;
  campo.setAttribute('aria-invalid', 'true');
  campo.focus();
  throw Error('Informe a peça ou o serviço para este item.');
}

// Ignora as linhas em branco. Item com tipo e sem nome fica com o tipo como nome.
function lerItens(formulario, exigirNome = false) {
  const itens = [];
  for (const linha of $('#itens').children) {
    const prefixo = linha.dataset.item;
    const tipo = formulario.get(`${prefixo}Tipo`) ?? '';
    const nome = formulario.get(`${prefixo}Nome`).trim() || tipo;
    const largura = lerNumero(formulario.get(`${prefixo}Largura`), { milhar: false });
    const altura = lerNumero(formulario.get(`${prefixo}Altura`), { milhar: false });
    const valor = lerNumero(formulario.get(`${prefixo}Valor`));
    const emBranco = !nome && largura === null && altura === null && valor === null;
    if (emBranco) continue;
    if (!nome && exigirNome) pedirNomeDoItem(linha);
    itens.push({ nome, ...(tipo && { tipo }), largura, altura, centavos: paraCentavos(valor) });
  }
  return itens;
}

function atualizarTotal(valor, semValor, nome = 'Valor orçado') {
  const rotulo = semValor && valor != null ? 'Total parcial' : nome;
  const pendencia = semValor
    ? textoMenor(textoDaContagem(semValor, 'item sem valor', 'itens sem valor'))
    : '';
  $('#itens-total').innerHTML =
    `<span>${rotulo}</span><strong>${formatarDinheiroOpcional(valor)}</strong>${pendencia}`;
}

// Só em orçamentos sem a lista de itens, em que os itens da janela são sugeridos.
function atualizarAvisoDeDiferenca(orcamento, valor) {
  const aviso = $('#itens-aviso');
  const semDiferenca = orcamento.valor == null || orcamento.valor === valor;
  aviso.hidden = semDiferenca || !!orcamento.itens;
  aviso.textContent = aviso.hidden
    ? ''
    : `Valor cadastrado: ${formatarDinheiro(orcamento.valor)}. Confira a diferença antes de salvar.`;
}

function itemDaPrevia(item) {
  const medidas = medidasDoItem(item);
  return (
    `<li><div><strong>${escaparHtml(item.nome) || 'Peça a definir'}</strong>${medidas ? textoMenor(`${medidas} m`) : ''}</div>` +
    `<span>${formatarDinheiroOpcional(item.centavos)}</span></li>`
  );
}

let orcamentoNoEditor = null;

function dataDaPrevia() {
  const partes = partesDaDataDigitada($('#formulario [name="data"]').value);
  return partes && dataExiste(partes[2], partes[1], partes[0]) ? partes.join('/') : 'Data a definir';
}

// Chamada a cada tecla, em acoes.js, depois que a data digitada é arrumada.
function atualizarPreviaDoOrcamento() {
  if (!$('#previa-conteudo')) return;
  const formulario = new FormData($('#formulario'));
  const itens = lerItens(formulario);
  const { valor, semValor } = somarItens(itens);
  atualizarTotal(valor, semValor);
  atualizarAvisoDeDiferenca(orcamentoNoEditor, valor);

  const cliente = formatarNome(formulario.get('cliente'));
  const lista = itens.length
    ? `<p class="previa-contagem">${textoDaContagem(itens.length, 'item', 'itens')}</p><ul>${itens.map(itemDaPrevia).join('')}</ul>`
    : '<p class="previa-vazia">Os itens aparecem aqui conforme você preenche o orçamento.</p>';
  $('#previa-conteudo').innerHTML = `<h3>Resumo do orçamento</h3>
    <p class="previa-cliente">${escaparHtml(cliente) || 'Cliente a definir'}</p>
    <div class="previa-dados"><span>${dataDaPrevia()}</span>${etiquetaDeSituacao(formulario.get('situacao'))}</div>
    ${lista}`;
}

function montarPartesDoEditor(orcamento) {
  $('#formulario .janela-topo').insertAdjacentHTML(
    'beforeend',
    '<output id="itens-total" aria-live="polite"></output>',
  );
  $('#formulario > .janela-campos').insertAdjacentHTML(
    'beforebegin',
    `<section id="previa" aria-label="Prévia do orçamento">
    <button type="button" id="previa-alternar" class="botao discreto" aria-controls="previa-conteudo" aria-expanded="false">Resumo do orçamento</button>
    <div id="previa-conteudo"></div>
  </section>`,
  );
  const pdf = criarBotao('Gerar PDF', 'gerar-pdf', { estilo: 'gerar-pdf' });
  const excluir = orcamento.id
    ? criarBotao('Excluir orçamento', 'excluir-orcamento', {
        chave: orcamento.id,
        estilo: 'discreto excluir-orcamento',
      })
    : '';
  $('#formulario .janela-acoes').insertAdjacentHTML('afterbegin', excluir + pdf);
}

async function removerItem(linha, adicionarItem) {
  const campos = [...linha.querySelectorAll('input')];
  const temConteudo = campos.some(campo => campo.value.trim());
  if (temConteudo) {
    const nome = campos[0].value.trim();
    const confirmado = await confirmarAcao(
      'Remover item?',
      `${nome || 'Este item'} será retirado da lista e o total será atualizado.`,
      'Remover item',
      { perigo: true },
    );
    if (!confirmado) return false;
  }
  const lista = linha.parentElement;
  const vizinho = linha.nextElementSibling || linha.previousElementSibling;
  linha.remove();
  if (lista.children.length) vizinho.querySelector('input').focus();
  else adicionarItem();
  return true;
}

// `aoMudar` é chamada depois de remover um item, para refazer o total.
function ligarListaDeItens(aoMudar) {
  const lista = $('#itens');
  let proximo = lista.children.length; // nunca diminui: dois itens não podem ter o mesmo nome de campo

  function adicionarItem() {
    lista.insertAdjacentHTML('beforeend', linhaDeItem({}, proximo++));
    lista.lastElementChild.querySelector('input').focus();
  }

  $('#adicionar-item').onclick = adicionarItem;
  lista.addEventListener('click', async evento => {
    const botao = evento.target.closest('.remover-item');
    if (!botao) return;
    const removido = await removerItem(botao.closest('.item'), adicionarItem);
    if (!removido) return;
    formularioAlterado = true;
    aoMudar();
  });
}

function ligarEditorDeItens(orcamento) {
  montarPartesDoEditor(orcamento);
  ligarListaDeItens(atualizarPreviaDoOrcamento);
  $('#previa-alternar').onclick = evento => alternarExpandido(evento.currentTarget);
  orcamentoNoEditor = orcamento;
  atualizarPreviaDoOrcamento();
}

const novoOrcamento = () => ({
  cliente: '',
  nomeCliente: '',
  descricao: '',
  data: hoje,
  valor: null,
  custos: [null, null, null, null],
  margem: null,
  situacao: 'Em orçamento',
  visita: '',
  local: '',
  observacoes: '',
});

// As seções opcionais abrem sozinhas quando já têm informação.
function camposDoOrcamento(orcamento, chave) {
  const sugestoesDeClientes = [...estado.clientes]
    .sort((a, b) => ordemAlfabetica(a.nome, b.nome))
    .map(cliente => `<option value="${escaparHtml(formatarNome(cliente.nome))}"></option>`)
    .join('');
  const cliente = secaoDoFormulario(
    'Cliente',
    `<datalist id="nomes-de-clientes">${sugestoesDeClientes}</datalist>` +
      campoDeTexto('cliente', 'Nome do cliente', chave ? nomeFormatadoDoCliente(orcamento) : '', {
        lista: 'nomes-de-clientes',
        largo: true,
      }),
    true,
  );
  const proposta = secaoDoFormulario(
    'Dados do orçamento',
    campoDeData('data', 'Data do orçamento', orcamento.data) +
      campoDeEscolha('situacao', 'Situação', SITUACOES_DO_ORCAMENTO, orcamento.situacao),
    true,
  );
  const precos = secaoDoFormulario(
    'Custos e margem',
    camposDeCusto(orcamento) +
      campoDeNumero('margem', 'Margem desejada (%)', orcamento.margem, {
        obrigatorio: false,
        minimo: 0,
        maximo: 99.99,
      }) +
      '<output class="calculo largura-total" id="orcamento-calculo"></output>',
    orcamento.situacao === 'Fechado' || orcamento.custos.some(valor => valor !== null),
  );
  const detalhes = secaoDoFormulario(
    'Visita, local e observações',
    campoDeEscolhaOpcional('visita', 'Visita', ['Sim', 'Não'], orcamento.visita) +
      campoDeTexto('local', 'Local', orcamento.local, { obrigatorio: false }) +
      campoDeObservacoes(orcamento.observacoes),
    orcamento.visita || orcamento.local || orcamento.observacoes,
  );
  return cliente + proposta + secaoDeItens(sugerirItens(orcamento)) + precos + detalhes;
}

// Devolve false se o usuário desistir.
async function confirmarMudancas(orcamento, chave, { nome, valor, situacao }) {
  const valorAntigoMudou = chave && !orcamento.itens && orcamento.valor != null && orcamento.valor !== valor;
  if (valorAntigoMudou) {
    const novoValor = valor === null ? 'deixado em branco' : formatarDinheiro(valor);
    const confirmado = await confirmarAcao(
      'Atualizar o valor do orçamento?',
      `O valor cadastrado é ${formatarDinheiro(orcamento.valor)}. Com os itens revisados, o valor será ${novoValor}.`,
      'Salvar novo valor',
    );
    if (!confirmado) return false;
  }
  if (orcamento.situacao !== 'Cancelado' && situacao === 'Cancelado') {
    return confirmarAcao(
      'Cancelar orçamento?',
      `O orçamento de ${formatarNome(nome)} ficará marcado como cancelado.`,
      'Cancelar orçamento',
      { perigo: true },
    );
  }
  return true;
}

// Se o nome não mudou, mantém o cliente já ligado.
function encontrarCliente(dados, orcamento, chave, nome) {
  const mesmoNome = chave && normalizarNome(nome) === normalizarNome(nomeDoCliente(orcamento));
  if (mesmoNome && orcamento.cliente) return buscarPorId(dados.clientes, orcamento.cliente);
  return buscarClientePorNome(nome, dados.clientes);
}

async function salvarOrcamento(formulario, orcamento, chave) {
  const nome = exigirTexto(formulario, 'cliente', 'o nome do cliente');
  const itens = lerItens(formulario, true);
  const { valor } = somarItens(itens);
  const situacao = formulario.get('situacao');
  if (!(await confirmarMudancas(orcamento, chave, { nome, valor, situacao }))) return null;

  const nomeAnterior = orcamento.nomeCliente ?? (chave ? nomeDoCliente(orcamento) : '');
  const margem = formulario.get('margem');
  await alterarDados(
    dados => {
      const cliente = encontrarCliente(dados, orcamento, chave, nome);
      gravarRegistro(dados.orcamentos, {
        ...orcamento,
        id: chave || criarId(dados, 'q'),
        cliente: cliente?.id ?? '',
        nomeCliente: manterOriginal(nomeAnterior, nome),
        itens,
        descricao: descreverItens(itens),
        data: formulario.get('data'),
        valor,
        custos: lerCustos(formulario),
        margem: margem === '' ? null : Number(margem),
        situacao,
        visita: formulario.get('visita'),
        local: formulario.get('local'),
        observacoes: formulario.get('observacoes'),
      });
    },
    situacao === 'Cancelado' ? 'Cancelamento do orçamento' : 'Orçamento salvo',
  );
  if (!chave) {
    // Para o orçamento novo aparecer na lista.
    buscas.orcamentos = '';
    filtroDeOrcamentos = 'Todos';
    clienteFiltrado = '';
    voltarParaAPrimeiraPagina();
  }
  return { mensagem: 'Orçamento salvo.', pagina: 'orcamentos' };
}

// Orçamento que já virou serviço abre no painel, só para consulta.
function abrirOrcamento(chave) {
  const orcamento = buscarPorId(estado.orcamentos, chave) ?? novoOrcamento();
  if (chave && servicoDoOrcamento(chave)) {
    abrirPainelDeDetalhes(orcamento, true);
    return;
  }
  abrirJanela({
    titulo: chave ? 'Editar orçamento' : 'Novo orçamento',
    campos: camposDoOrcamento(orcamento, chave),
    aoSalvar: formulario => salvarOrcamento(formulario, orcamento, chave),
    botao: 'Salvar orçamento',
  });
  ligarEditorDeItens(orcamento);
  atualizarPrecoMinimo();
  if (!chave) $('#formulario [name="cliente"]').focus();
}

function atualizarPrecoMinimo() {
  const caixa = $('#orcamento-calculo');
  if (!caixa) return;
  const formulario = new FormData($('#formulario'));
  const custosDigitados = NOMES_DOS_CUSTOS.map((_, i) => lerNumero(formulario.get(`custo${i}`)));
  const margem = lerNumero(formulario.get('margem'));
  const custosValidos = !custosDigitados.some(valorPendente);
  const margemValida = margem !== null && margem >= 0 && margem < 100;
  if (!custosValidos || !margemValida) {
    caixa.textContent = 'Preencha os custos e a margem para calcular o preço mínimo.';
    return;
  }
  const registro = { custos: custosDigitados.map(paraCentavos), margem };
  caixa.textContent = `Custo total: ${formatarDinheiro(calcularCusto(registro))} · Preço mínimo: ${formatarDinheiro(calcularPrecoMinimo(registro))}`;
}

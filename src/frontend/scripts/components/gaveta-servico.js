'use strict';

// Painel lateral com os detalhes de um orçamento ou serviço.

const MAIOR_RESUMO_NA_TABELA = 70;
const TAMANHO_DO_RESUMO_CORTADO = 60;

/** Não parte a última palavra. */
const cortarTexto = texto => texto.slice(0, TAMANHO_DO_RESUMO_CORTADO).replace(/\s+\S*$/, '') + '…';

function celulaDoServico(registro) {
  const itens = itensDoRegistro(registro);
  const resumo = resumirServico(registro, itens);
  const temVariosItens = itens.length > 1;
  if (!temVariosItens && resumo.length <= MAIOR_RESUMO_NA_TABELA) return escaparHtml(resumo);

  const rotulo = temVariosItens ? `Ver ${itens.length} itens` : 'Ver descrição';
  const resumoCurto = temVariosItens ? resumo : cortarTexto(resumo);
  return (
    `<span class="servico-resumo">${escaparHtml(resumoCurto)}</span>` +
    `<button type="button" class="servico-link" data-acao="ver-detalhes" data-chave="${escaparHtml(registro.id)}"` +
    ` aria-haspopup="dialog" aria-label="${rotulo} de ${escaparHtml(nomeFormatadoDoCliente(registro))}">${rotulo}${desenharIcone('seta')}</button>`
  );
}

/** Descrições livres fora do padrão viram uma lista simples. */
function listaDeItens(itens, estruturados) {
  if (!itens.length) return '<p class="texto-de-apoio">Descrição ainda não informada.</p>';
  if (!estruturados && !itens.every(item => item.medidas)) {
    const linhas = itens.map(item => `<li>${escaparHtml(formatarDescricao(item.nome))}</li>`);
    return `<ul class="detalhes-linhas">${linhas.join('')}</ul>`;
  }
  const montarLinha = item =>
    `<tr><th scope="row">${escaparHtml(item.nome)}</th>` +
    `<td>${escaparHtml(item.medidas) || '—'}</td><td>${formatarDinheiroOpcional(item.centavos)}</td></tr>`;
  return (
    '<table class="detalhes-itens">' +
    '<thead><tr><th>Peça ou serviço</th><th>Medidas (m)</th><th>Valor</th></tr></thead>' +
    `<tbody>${itens.map(montarLinha).join('')}</tbody></table>`
  );
}

function detalhesDoOrcamento(orcamento) {
  const detalhes = [
    ['Preço mínimo', temPrecoMinimo(orcamento) ? formatarDinheiro(calcularPrecoMinimo(orcamento)) : '—'],
    ['Visita', orcamento.visita],
    ['Local', orcamento.local],
    ['Observações', orcamento.observacoes],
  ]
    .filter(([, valor]) => valor)
    .map(([rotulo, valor]) => `<div><dt>${rotulo}</dt><dd>${escaparHtml(valor)}</dd></div>`);
  return `<dl class="detalhes-extras">${detalhes.join('')}</dl>`;
}

function avisoDeDiferenca(registro, itens) {
  const todosTemValor = itens.length > 0 && itens.every(item => item.centavos != null);
  if (!todosTemValor || registro.valor == null) return '';
  const soma = somar(itens, item => item.centavos);
  if (soma === registro.valor) return '';
  return (
    `<p class="alerta">A soma dos itens é ${formatarDinheiro(soma)}.` +
    ' Confira a diferença em relação ao total informado.</p>'
  );
}

function tituloDoTotal(registro, itens, ehOrcamento) {
  const parcial = registro.itens && registro.valor != null && itens.some(item => item.centavos == null);
  if (parcial) return 'Total parcial';
  return ehOrcamento ? 'Valor orçado' : 'Valor do serviço';
}

function abrirPainelDeDetalhes(registro, ehOrcamento) {
  const painel = $('#painel-de-detalhes');
  const itens = itensDoRegistro(registro);
  const tipo = ehOrcamento ? 'Orçamento' : 'Serviço';
  const situacao = ehOrcamento ? situacaoDoOrcamento(registro) : registro.situacao;
  painel.innerHTML = `<header class="detalhes-topo">
    <div><p>${tipo} · ${formatarData(registro.data)}</p><h2 id="detalhes-titulo">${escaparHtml(nomeFormatadoDoCliente(registro))}</h2></div>
    <button type="button" aria-label="Fechar painel" title="Fechar painel" class="botao detalhes-fechar" autofocus>${desenharIcone('fechar')}</button>
    <div class="detalhes-total"><div><span>${tituloDoTotal(registro, itens, ehOrcamento)}</span><strong>${formatarDinheiroOpcional(registro.valor)}</strong></div>${etiquetaDeSituacao(situacao)}</div>
  </header>
  <div class="detalhes-corpo">
    <h3>${itens.length > 1 ? textoDaContagem(itens.length, 'item', 'itens') : 'Descrição do serviço'}</h3>
    ${listaDeItens(itens, !!registro.itens)}${avisoDeDiferenca(registro, itens)}
    ${ehOrcamento ? detalhesDoOrcamento(registro) : ''}
  </div>`;
  painel.querySelector('.detalhes-fechar').onclick = () => painel.close();
  painel.showModal();
}

function mostrarDetalhes(chave) {
  const ehOrcamento = paginaAtual === 'orcamentos';
  const registro = buscarPorId(ehOrcamento ? estado.orcamentos : estado.servicos, chave);
  if (registro) abrirPainelDeDetalhes(registro, ehOrcamento);
}

// Clique na área escurecida
$('#painel-de-detalhes').addEventListener('click', evento => {
  const painel = evento.currentTarget;
  if (evento.target !== painel) return;
  if (evento.clientX < painel.getBoundingClientRect().left) painel.close();
});

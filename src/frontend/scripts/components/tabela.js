'use strict';

// O título da coluna define o alinhamento e a ordenação.

const COLUNAS_NUMERICAS = new Set([
  'Valor',
  'Valor orçado',
  'Preço mínimo',
  'Venda',
  'Custo',
  'Lucro',
  'Falta receber',
  'Falta pagar',
  'Saldo inicial',
  'Entradas',
  'Saídas',
  'Saldo calculado',
  'Extrato',
  'Diferença',
  'Destinado',
  'Retirado',
  'A retirar',
  'Previsto',
  'Acima do destinado',
  'Entradas previstas',
  'Saídas previstas',
  'Parte dos sócios',
  'A receber',
  'A pagar',
  'Líquido',
  'Vendas',
  'Custos',
  'Margem',
  'Empresa',
  'Recebimentos',
  'Outras entradas',
  'Devoluções',
  'Custos dos serviços',
  'Despesas',
  'Retiradas',
  'Saldo do mês',
  'Em aberto',
  'Participação',
  'Saldo previsto',
]);

/** Nas Análises há colunas com o nome dos sócios. */
const ehColunaNumerica = titulo =>
  COLUNAS_NUMERICAS.has(titulo) || (paginaAtual === 'analises' && listarSocios(estado).includes(titulo));

const COLUNAS_CURTAS = new Set([
  'Data',
  'Vencimento',
  'Situação',
  'Ações',
  'Parcela',
  'Referência',
  'Telefone',
  'Cidade',
  'Orçamentos',
  'Categoria',
  'Desde',
  'Itens',
  'Serviços',
]);

const COLUNAS_DE_DATA = new Set(['Data', 'Vencimento', 'Referência', 'Desde']);

/** { coluna, decrescente } de cada tabela. Sem escolha, vale a ordem da página. */
const ordensDasTabelas = {};

/** Para reordenar sem redesenhar a página. */
const tabelasNaTela = {};

const paginasDasTabelas = {};

const LINHAS_POR_PAGINA = 25;

function voltarParaAPrimeiraPagina() {
  for (const chave of Object.keys(paginasDasTabelas)) {
    if (chave.startsWith(`${paginaAtual}/`)) delete paginasDasTabelas[chave];
  }
}

const MOLDE = document.createElement('template');

function textoDaCelula(celula) {
  MOLDE.innerHTML = celula ?? '';
  return MOLDE.content.textContent.trim();
}

/** Número para dinheiro, 'aaaa-mm-dd' para datas, texto para o resto e null para vazios. */
function valorParaOrdenar(celula, titulo) {
  const texto = textoDaCelula(celula);
  if (!texto || texto === '—') return null;
  if (ehColunaNumerica(titulo)) {
    // 'R$ 1.234,56' ou '34,5%'
    const numero = /(-?)\s*(?:R\$\s*)?(\d[\d.]*(?:,\d+)?)/.exec(texto);
    return numero ? Number(numero[1] + numero[2].replaceAll('.', '').replace(',', '.')) : null;
  }
  if (COLUNAS_DE_DATA.has(titulo)) {
    const data = /(?:(\d{2})\/)?(\d{2})\/(\d{4})/.exec(texto);
    return data ? `${data[3]}-${data[2]}-${data[1] ?? '01'}` : null;
  }
  return texto;
}

/** Células vazias ficam sempre no fim. */
function ordenarLinhas(titulos, linhas, { coluna, decrescente }) {
  const posicao = titulos.indexOf(coluna);
  const comValor = linhas.map(linha => ({ linha, valor: valorParaOrdenar(linha[posicao], coluna) }));
  const comparar = (a, b) => {
    if (a.valor === null || b.valor === null) return Number(a.valor === null) - Number(b.valor === null);
    const diferenca =
      typeof a.valor === 'number' ? a.valor - b.valor : ordemAlfabetica(String(a.valor), String(b.valor));
    return decrescente ? -diferenca : diferenca;
  };
  return comValor.sort(comparar).map(item => item.linha);
}

function classeDaColuna(titulo) {
  if (COLUNAS_CURTAS.has(titulo)) return 'coluna-curta';
  if (ehColunaNumerica(titulo)) return 'coluna-numero';
  return 'coluna-texto';
}

function celulaDeTitulo(titulo, ordem, ordenavel = true) {
  const nome = escaparHtml(titulo);
  const ordenada = ordem?.coluna === titulo;
  const sentido = ordenada && ordem.decrescente ? 'descending' : 'ascending';
  const seta = desenharIcone(ordenada && ordem.decrescente ? 'decrescente' : 'crescente');
  const conteudo =
    titulo === 'Ações' || !ordenavel
      ? nome
      : `<button type="button" class="ordenar" data-coluna="${nome}">${nome}${seta}</button>`;
  return (
    `<th scope="col" role="columnheader" data-coluna="${nome}" class="${classeDaColuna(titulo)}"` +
    `${ordenada ? ` aria-sort="${sentido}"` : ''}>${conteudo}</th>`
  );
}

/** data-titulo é o rótulo da célula em telas estreitas. */
function celulaDeDados(celula, titulo, ehPrimeira) {
  const vazia = !celula || celula === '—';
  const estilo = classeDaColuna(titulo) + (vazia ? ' celula-vazia' : '');
  const valor = vazia ? '—' : celula;
  if (ehPrimeira) return `<th scope="row" role="rowheader" class="nome-do-registro ${estilo}">${valor}</th>`;
  return `<td role="cell" data-titulo="${escaparHtml(titulo)}" class="${estilo}">${valor}</td>`;
}

function botaoDePagina(rotulo, icone, passo, motivoParaNaoIr) {
  return (
    `<button type="button" class="botao so-icone trocar-pagina" data-passo="${passo}" aria-label="${rotulo}"` +
    `${motivoParaNaoIr ? atributosDeIndisponivel(motivoParaNaoIr) : ` data-dica="${rotulo}"`}>` +
    `${desenharIcone(icone)}</button>`
  );
}

function rodapeDasPaginas(total, porPagina, pagina) {
  const ultima = Math.ceil(total / porPagina);
  if (ultima <= 1) return '';
  const primeiraLinha = (pagina - 1) * porPagina + 1;
  const ultimaLinha = Math.min(pagina * porPagina, total);
  return (
    `<div class="paginas-da-tabela"><p role="status">${primeiraLinha} a ${ultimaLinha} de ${total}</p>` +
    '<div class="trocar-de-pagina">' +
    botaoDePagina('Página anterior', 'anterior', -1, pagina === 1 ? 'Esta é a primeira página' : '') +
    `<span>Página ${pagina} de ${ultima}</span>` +
    botaoDePagina('Próxima página', 'proximo', 1, pagina === ultima ? 'Esta é a última página' : '') +
    '</div></div>'
  );
}

/**
 * As células de `linhas` já vêm em HTML. Opções: `rodape` é a linha de totais, `limitada` fixa a
 * altura com rolagem e `porPagina` divide a tabela em páginas.
 */
function tabela(titulos, linhas, mensagemVazia = 'Nenhum registro nesta seção.', opcoes = {}) {
  if (!linhas.length) return `<p class="vazio">${escaparHtml(mensagemVazia)}</p>`;
  const { ordenavel = true, rodape = null, limitada = false, porPagina = 0 } = opcoes;

  // Página e títulos identificam a tabela.
  const chave = `${paginaAtual}/${titulos.join('|')}`;
  tabelasNaTela[chave] = { titulos, linhas, mensagemVazia, opcoes };
  const ordem = ordenavel ? ordensDasTabelas[chave] : null;
  const ordenadas = ordem ? ordenarLinhas(titulos, linhas, ordem) : linhas;

  // A página guardada pode não existir mais, como ao trocar de ano.
  const ultimaPagina = porPagina ? Math.ceil(ordenadas.length / porPagina) : 1;
  const pagina = Math.min(paginasDasTabelas[chave] ?? 1, ultimaPagina);
  paginasDasTabelas[chave] = pagina;
  const aMostrar = porPagina ? ordenadas.slice((pagina - 1) * porPagina, pagina * porPagina) : ordenadas;

  const colunas = titulos.map(titulo => celulaDeTitulo(titulo, ordem, ordenavel)).join('');
  const montarLinha = linha => {
    const celulas = linha.map((celula, posicao) => celulaDeDados(celula, titulos[posicao], posicao === 0));
    return `<tr role="row">${celulas.join('')}</tr>`;
  };
  const totais = rodape ? `<tfoot role="rowgroup">${montarLinha(rodape)}</tfoot>` : '';
  const conteudo =
    '<table role="table">' +
    `<thead role="rowgroup"><tr role="row">${colunas}</tr></thead>` +
    `<tbody role="rowgroup">${aMostrar.map(montarLinha).join('')}</tbody>${totais}` +
    '</table>';

  const identificacao = `data-tabela="${escaparHtml(chave)}"`;
  if (porPagina) {
    return (
      `<div class="tabela-em-paginas" ${identificacao}><div class="tabela-rolagem">${conteudo}</div>` +
      `${rodapeDasPaginas(ordenadas.length, porPagina, pagina)}</div>`
    );
  }
  const altura = limitada ? ' com-altura-limitada' : '';
  return `<div class="tabela-rolagem${altura}" ${identificacao}>${conteudo}</div>`;
}

function redesenharTabela(quadroDaTabela) {
  const chave = quadroDaTabela.dataset.tabela;
  const { titulos, linhas, mensagemVazia, opcoes } = tabelasNaTela[chave];
  const rolagem = quadroDaTabela.scrollLeft;
  quadroDaTabela.outerHTML = tabela(titulos, linhas, mensagemVazia, opcoes);
  const novoQuadro = document.querySelector(`[data-tabela="${CSS.escape(chave)}"]`);
  novoQuadro.scrollLeft = rolagem;
  return novoQuadro;
}

// Crescente, decrescente e de volta à ordem original
document.addEventListener('click', evento => {
  const titulo = evento.target.closest('.ordenar');
  if (!titulo) return;
  const quadroDaTabela = titulo.closest('[data-tabela]');
  const chave = quadroDaTabela.dataset.tabela;
  const { coluna } = titulo.dataset;
  const ordemAtual = ordensDasTabelas[chave];
  const mesmaColuna = ordemAtual?.coluna === coluna;
  if (mesmaColuna && ordemAtual.decrescente) delete ordensDasTabelas[chave];
  else ordensDasTabelas[chave] = { coluna, decrescente: mesmaColuna };
  paginasDasTabelas[chave] = 1;

  const novoQuadro = redesenharTabela(quadroDaTabela);
  novoQuadro.querySelector(`.ordenar[data-coluna="${CSS.escape(coluna)}"]`).focus({ preventScroll: true });
});

// O foco fica no botão usado ou, se ele foi desativado, no outro.
document.addEventListener('click', evento => {
  const botao = evento.target.closest('.trocar-pagina');
  if (!botao) return;
  const quadroDaTabela = botao.closest('[data-tabela]');
  const { passo } = botao.dataset;
  paginasDasTabelas[quadroDaTabela.dataset.tabela] += Number(passo);

  const botoes = redesenharTabela(quadroDaTabela).querySelectorAll('.trocar-pagina');
  const mesmoBotao = [...botoes].find(novo => novo.dataset.passo === passo);
  const comFoco = mesmoBotao.disabled ? [...botoes].find(novo => !novo.disabled) : mesmoBotao;
  comFoco.focus({ preventScroll: true });
});

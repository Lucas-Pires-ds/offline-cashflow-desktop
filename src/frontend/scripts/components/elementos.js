'use strict';

/** `acao` é uma chave de ACOES, em acoes.js. `indisponivel` é o motivo mostrado no botão desativado. */
function criarBotao(rotulo, acao, { chave = '', estilo = '', icone = '', indisponivel = '' } = {}) {
  const desenho = icone ? desenharIcone(icone) : '';
  return (
    `<button class="botao ${estilo}" type="button" data-acao="${acao}" data-chave="${escaparHtml(chave)}"` +
    `${atributosDeIndisponivel(indisponivel)}>${desenho}${escaparHtml(rotulo)}</button>`
  );
}

const atributosDeIndisponivel = motivo =>
  motivo ? ` disabled data-indisponivel data-dica="${escaparHtml(motivo)}"` : '';

/** O rótulo vira a dica e o nome para leitores de tela. */
function botaoDeIcone(rotulo, acao, icone, { chave = '', estilo = '', indisponivel = '' } = {}) {
  const dica = indisponivel ? atributosDeIndisponivel(indisponivel) : ` data-dica="${rotulo}"`;
  return (
    `<button type="button" class="botao so-icone ${estilo}" data-acao="${acao}"` +
    ` data-chave="${escaparHtml(chave)}" aria-label="${rotulo}"${dica}>` +
    `${desenharIcone(icone)}</button>`
  );
}

/** Cores em tabelas.css. */
const etiqueta = (rotulo, estilo = '') => `<span class="etiqueta ${estilo}">${escaparHtml(rotulo)}</span>`;

const CORES_DAS_SITUACOES = {
  // Parcelas e despesas
  'A vencer': 'aguardando',
  'Em aberto': 'aguardando',
  Parcial: 'em-preparo',
  'Serviço incompleto': 'atencao',
  'Em atraso': 'atencao',
  Recebido: 'positiva',
  Pago: 'positiva',
  // Orçamentos e serviços
  'Em orçamento': 'neutra',
  Enviado: 'aguardando',
  Fechado: 'positiva',
  'Em execução': 'em-preparo',
  'A receber': 'aguardando',
  Finalizado: 'concluida',
  'A iniciar': 'neutra',
  'Material comprado': 'em-preparo',
  'Execução agendada': 'aguardando',
  Concluído: 'concluida',
  Cancelado: 'encerrada',
  Perdido: 'atencao',
};

const etiquetaDeSituacao = situacao => etiqueta(situacao, CORES_DAS_SITUACOES[situacao] ?? 'neutra');

const valorColorido = centavos =>
  `<span class="${centavos < 0 ? 'erro' : ''}">${formatarDinheiro(centavos)}</span>`;

const textoMenor = rotulo => `<small>${escaparHtml(rotulo)}</small>`;

function quadro(titulo, conteudo, { acao = '', nota = '' } = {}) {
  const textoDaNota = nota ? `<p class="quadro-nota">${escaparHtml(nota)}</p>` : '';
  return (
    '<section class="quadro">' +
    `<div class="quadro-topo"><h2>${escaparHtml(titulo)}</h2>${acao}</div>` +
    `${textoDaNota}${conteudo}</section>`
  );
}

/** `texto` já vem em HTML. */
function faixaDeAviso(texto, { botao = '', papel = '' } = {}) {
  const atributoDePapel = papel ? ` role="${papel}"` : '';
  return `<div class="faixa-de-aviso"${atributoDePapel}><p>${texto}</p>${botao}</div>`;
}

function secaoDoFormulario(titulo, campos, aberta = false) {
  return (
    `<details class="secao largura-total"${aberta ? ' open' : ''}><summary>${escaparHtml(titulo)}</summary>` +
    `<div class="janela-campos">${campos}</div></details>`
  );
}

function celulaDePendencias(rotulo, detalhe = '') {
  if (!rotulo) return '—';
  const dica = detalhe ? ` data-dica="${escaparHtml(formatarDescricao(detalhe))}"` : '';
  return `<div class="pendencias"${dica}>${escaparHtml(formatarDescricao(rotulo))}</div>`;
}

const listaComContagem = (quantidade, singular, plural, conteudo) =>
  `<p class="contagem" role="status">${textoDaContagem(quantidade, singular, plural)}</p>${conteudo}`;

'use strict';

const MINIMO_DE_DIGITOS = 4;

function combinaComBusca(...campos) {
  const busca = normalizarParaBusca(buscas[paginaAtual]).trim();
  const posicao = normalizarParaBusca(campos.join(' '));
  const todasAsPalavras = busca.split(/\s+/).every(palavra => posicao.includes(palavra));
  return todasAsPalavras || combinaComTelefone(busca, campos);
}

/** Acha '99888-7766' com qualquer pontuação. */
function combinaComTelefone(busca, campos) {
  const soDigitos = campo => String(campo ?? '').replace(/\D/g, '');
  const pareceTelefone = /^[\d\s()+.-]+$/.test(busca) && soDigitos(busca).length >= MINIMO_DE_DIGITOS;
  return pareceTelefone && campos.some(campo => soDigitos(campo).includes(soDigitos(busca)));
}

/** `nome` só aparece para leitores de tela: na página, repetiria o título. */
function quadroDeBusca(nome, conteudo, textoDeAjuda, filtros = '') {
  const campoDeBusca =
    `<label class="campo-de-busca"><span class="so-para-leitor-de-tela">${textoDeAjuda}</span>${desenharIcone('busca')}` +
    `<input id="busca" type="search" value="${escaparHtml(buscas[paginaAtual] ?? '')}"` +
    ` placeholder="${textoDeAjuda}" autocomplete="off"></label>`;
  return (
    `<section class="quadro quadro-de-busca" aria-label="${nome}">` +
    `<div class="quadro-topo"><div class="filtros">${campoDeBusca}${filtros}</div></div>` +
    `<div id="resultados">${conteudo}</div></section>`
  );
}

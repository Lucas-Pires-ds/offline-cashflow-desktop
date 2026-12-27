'use strict';

// A ordem importa: a parte do primeiro é calculada antes, e o segundo fica com o restante.

const listarSocios = dados => [...(dados.socios ?? SOCIOS_INICIAIS)];

/** As retiradas guardam o nome do sócio. O mapa funciona mesmo se os dois nomes trocarem de lugar. */
function renomearSocios(dados, nomes) {
  const novoNome = new Map(listarSocios(dados).map((anterior, posicao) => [anterior, nomes[posicao]]));
  for (const retirada of dados.retiradas) {
    retirada.socio = novoNome.get(retirada.socio) ?? retirada.socio;
  }
  dados.socios = nomes;
}

'use strict';

const $ = seletor => document.querySelector(seletor);

const somar = (itens, obterValor) => itens.reduce((soma, item) => soma + obterValor(item), 0);

const buscarPorId = (lista, chave) => lista.find(registro => registro.id === chave);

/** 'q' vira 'Q-0007'. Avança o contador. */
function criarId(dados, tipo) {
  const numero = dados.proximosCodigos[tipo]++;
  return `${tipo.toUpperCase()}-${String(numero).padStart(4, '0')}`;
}

function gravarRegistro(lista, registro) {
  const posicao = lista.findIndex(existente => existente.id === registro.id);
  if (posicao < 0) lista.push(registro);
  else lista[posicao] = registro;
}

function agrupar(itens, obterChave) {
  const grupos = new Map();
  for (const item of itens) {
    const chave = obterChave(item);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(item);
  }
  return grupos;
}

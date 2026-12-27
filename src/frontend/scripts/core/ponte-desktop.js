'use strict';

/** Chama uma função de src/backend/api_desktop.py. */
async function chamarPython(nome, ...argumentos) {
  const resultado = await window.pywebview.api[nome](...argumentos);
  if (!resultado.ok) throw Error(resultado.erro);
  return resultado.valor;
}

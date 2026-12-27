'use strict';

// Preferência do computador: fica no arquivo de configuração, fora do backup e do Desfazer.

const TEMAS = [
  ['sistema', 'Igual ao Windows'],
  ['claro', 'Claro'],
  ['escuro', 'Escuro'],
];

const temaEscolhido = () => document.documentElement.dataset.tema ?? 'sistema';

function aplicarTema(tema) {
  if (tema === 'sistema') delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = tema;
}

async function escolherTema(tema) {
  const anterior = temaEscolhido();
  aplicarTema(tema);
  try {
    await chamarPython('salvar_tema', tema);
  } catch (erro) {
    aplicarTema(anterior);
    throw erro;
  }
}

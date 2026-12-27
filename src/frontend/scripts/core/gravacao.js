'use strict';

/** Estado anterior, para o Desfazer. */
let ultimaAlteracao = null;

/** `estado` só muda depois que a gravação dá certo. */
async function gravarEstado(dados) {
  if (motivoDaRecuperacao) throw Error('Restaure um backup antes de registrar alterações.');
  if (gravando) throw Error('Aguarde a gravação do lançamento anterior.');
  gravando = true;
  try {
    revisao = await chamarPython('salvar', dados, revisao);
    estado = dados;
  } catch (erro) {
    // A gravação pode ter falhado por um banco danificado.
    const carregado = await chamarPython('obter_estado');
    if (carregado.recuperacao) motivoDaRecuperacao = carregado.recuperacao;
    throw erro;
  } finally {
    gravando = false;
  }
}

/** `alteracao` recebe uma cópia: se ela ou a gravação falhar, `estado` não muda. */
async function alterarDados(alteracao, descricao = 'Alteração de cadastro') {
  const anterior = estado;
  const copia = structuredClone(estado);
  alteracao(copia);
  await gravarEstado(copia);
  ultimaAlteracao = { dados: anterior, revisao, descricao };
}

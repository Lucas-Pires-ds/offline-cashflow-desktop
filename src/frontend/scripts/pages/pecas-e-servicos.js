'use strict';

function acoesDoTipo(tipo, quantidade) {
  const editar = botaoDeIcone('Editar', 'tipo-de-item', 'editar', { chave: tipo });
  const excluir = botaoDeIcone('Excluir', 'excluir-tipo-de-item', 'excluir', {
    chave: tipo,
    estilo: 'perigo',
    indisponivel: quantidade ? 'Um tipo usado em algum item não pode ser excluído' : '',
  });
  return `<div class="acoes-da-linha">${editar}${excluir}</div>`;
}

function quadroDeTipos() {
  const linhas = listarTiposDeItem(estado).map(tipo => {
    const quantidade = contarItensDoTipo(estado, tipo);
    return [escaparHtml(tipo), quantidade ? String(quantidade) : '—', acoesDoTipo(tipo, quantidade)];
  });
  const lista = tabela(['Tipo', 'Itens', 'Ações'], linhas, 'Nenhum tipo cadastrado.');
  return quadro('Tipos cadastrados', lista, {
    nota: 'Opcional nos itens. Separa as vendas nas Análises.',
  });
}

const paginaDePecasEServicos = () => quadroDeTipos();

// A troca de nome vale também para os itens que já usam o tipo.
async function salvarTipoDeItem(formulario, nomeAnterior) {
  const nome = normalizarEspacos(exigirTexto(formulario, 'nome', 'o nome do tipo'));
  const repetido = buscarTipoDeItem(estado, nome);
  if (repetido && repetido !== nomeAnterior) throw Error('Já existe um tipo com esse nome.');

  await alterarDados(dados => {
    const outros = listarTiposDeItem(dados).filter(tipo => tipo !== nomeAnterior);
    dados.tiposDeItem = [...outros, nome];
    if (!nomeAnterior) return;
    for (const item of listarItens(dados)) {
      if (item.tipo === nomeAnterior) item.tipo = nome;
    }
  }, 'Tipo salvo');
  return { mensagem: 'Tipo salvo.' };
}

function abrirTipoDeItem(nomeAnterior) {
  abrirJanela({
    titulo: nomeAnterior ? 'Editar tipo' : 'Novo tipo',
    campos: campoDeTexto('nome', 'Nome do tipo', nomeAnterior, {
      largo: true,
      exemplo: 'Instalação, manutenção, projeto…',
    }),
    aoSalvar: formulario => salvarTipoDeItem(formulario, nomeAnterior),
    botao: 'Salvar tipo',
  });
  $('#formulario [name="nome"]').focus();
}

async function excluirTipoDeItem(nome) {
  if (!listarTiposDeItem(estado).includes(nome) || contarItensDoTipo(estado, nome)) return;
  const confirmado = await confirmarAcao(
    'Excluir tipo?',
    `O tipo ${nome} deixa de aparecer na lista dos itens.`,
    'Excluir tipo',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    dados.tiposDeItem = listarTiposDeItem(dados).filter(tipo => tipo !== nome);
  }, 'Exclusão do tipo');
  desenharTela();
  $('#pagina [data-acao="desfazer"]').focus({ preventScroll: true });
  avisar('Tipo excluído.');
}

'use strict';

const DE_FORA_DA_EMPRESA = 'De fora da empresa';

const origemDaMovimentacao = movimentacao =>
  veioDeFora(movimentacao) ? DE_FORA_DA_EMPRESA : nomeDaConta(movimentacao.origem);

function quadroDasMovimentacoes() {
  // Na mesma data, as últimas registradas ficam em cima.
  const linhas = [...listarMovimentacoes(estado)]
    .reverse()
    .sort((a, b) => b.data.localeCompare(a.data))
    .map(item => [
      formatarData(item.data),
      escaparHtml(origemDaMovimentacao(item)),
      escaparHtml(nomeDaConta(item.destino)),
      escaparHtml(formatarDescricao(item.descricao)) || '—',
      formatarDinheiro(item.valor),
      '<div class="acoes-da-linha">' +
        botaoDeIcone('Editar', 'movimentacao', 'editar', { chave: item.id }) +
        botaoDeIcone('Excluir', 'excluir-movimentacao', 'excluir', { chave: item.id, estilo: 'perigo' }) +
        '</div>',
    ]);
  const titulos = ['Data', 'Saiu de', 'Entrou em', 'Descrição', 'Valor', 'Ações'];
  const vazia = 'Nenhuma movimentação registrada.';
  return quadro(
    'Dinheiro movimentado entre contas',
    tabela(titulos, linhas, vazia, { porPagina: LINHAS_POR_PAGINA }),
    { acao: criarBotao('Movimentar dinheiro', 'movimentacao', { estilo: 'pequeno', icone: 'mais' }) },
  );
}

async function salvarMovimentacao(formulario, chave) {
  await alterarDados(
    dados => {
      const origem = formulario.get('origem');
      const destino = formulario.get('destino');
      const data = formulario.get('data');
      if (origem === destino) throw Error('Escolha contas diferentes para a saída e para a entrada.');
      if (origem) conferirConta(dados, origem, data);
      conferirConta(dados, destino, data);
      gravarRegistro(dados.movimentacoes, {
        id: chave || criarId(dados, 'm'),
        origem,
        destino,
        data,
        valor: lerDinheiro(formulario, 'valor'),
        descricao: formulario.get('descricao').trim(),
      });
    },
    chave ? 'Movimentação alterada' : 'Movimentação registrada',
  );
  return { mensagem: chave ? 'Movimentação alterada.' : 'Movimentação registrada.' };
}

function abrirMovimentacao(chave) {
  if (!estado.contas.length) {
    avisar('Cadastre uma conta antes de movimentar dinheiro.');
    return;
  }
  const nova = { origem: '', destino: '', data: hoje, valor: null, descricao: '' };
  const movimentacao = buscarPorId(listarMovimentacoes(estado), chave) ?? nova;
  abrirJanela({
    titulo: chave ? 'Editar movimentação' : 'Movimentar dinheiro',
    descricao: 'Saque, depósito, transferência ou aporte.',
    campos:
      campoDeEscolhaOpcional('origem', 'Saiu de', opcoesDeContas(), movimentacao.origem, DE_FORA_DA_EMPRESA) +
      campoDeEscolha('destino', 'Entrou em', opcoesDeContas(), movimentacao.destino) +
      campoDeData('data', 'Data', movimentacao.data, { maximo: hoje }) +
      campoDeDinheiro('valor', 'Valor (R$)', movimentacao.valor, { minimo: 0.01 }) +
      campoDeTexto('descricao', 'Descrição', movimentacao.descricao ?? '', {
        obrigatorio: false,
        largo: true,
        exemplo: 'Saque, depósito, aporte do sócio…',
      }),
    aoSalvar: formulario => salvarMovimentacao(formulario, chave),
    botao: chave ? 'Salvar movimentação' : 'Registrar movimentação',
  });
}

async function excluirMovimentacao(chave) {
  const movimentacao = buscarPorId(listarMovimentacoes(estado), chave);
  if (!movimentacao) return;

  const volta = veioDeFora(movimentacao) ? '' : ` e volta para ${nomeDaConta(movimentacao.origem)}`;
  const confirmado = await confirmarAcao(
    'Excluir movimentação?',
    `A movimentação de ${formatarDinheiro(movimentacao.valor)}, em ${formatarData(movimentacao.data)}, será removida.` +
      ` O valor sai de ${nomeDaConta(movimentacao.destino)}${volta}.`,
    'Excluir movimentação',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    dados.movimentacoes = listarMovimentacoes(dados).filter(registro => registro.id !== chave);
  }, 'Exclusão da movimentação');
  desenharTela();
  $('#pagina [data-acao="desfazer"]').focus({ preventScroll: true });
  avisar('Movimentação excluída.');
}

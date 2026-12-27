'use strict';

function celulaDeOrcamentos(cliente, quantidade) {
  if (!quantidade) return '—';
  const rotulo = `Ver ${textoDaContagem(quantidade, 'orçamento', 'orçamentos')} de ${formatarNome(cliente.nome)}`;
  return (
    `<button type="button" class="servico-link" data-acao="ver-orcamentos-do-cliente"` +
    ` data-chave="${escaparHtml(cliente.id)}" aria-label="${escaparHtml(rotulo)}">` +
    `${quantidade}${desenharIcone('seta')}</button>`
  );
}

function acoesDoCliente(cliente, podeSerExcluido) {
  const chave = cliente.id;
  const editar = botaoDeIcone('Editar', 'cliente', 'editar', { chave });
  const excluir = botaoDeIcone('Excluir', 'excluir-cliente', 'excluir', {
    chave,
    estilo: 'perigo',
    indisponivel: podeSerExcluido ? '' : 'Um cliente com orçamento ou serviço não pode ser excluído',
  });
  return `<div class="acoes-da-linha">${editar}${excluir}</div>`;
}

const linhaDoCliente = (cliente, contagem) => [
  escaparHtml(formatarNome(cliente.nome)),
  escaparHtml(formatarTelefone(cliente.telefone)) || '—',
  escaparHtml(formatarNome(cliente.cidade)) || '—',
  celulaDeOrcamentos(cliente, contagem.orcamentos),
  acoesDoCliente(cliente, semRegistros(contagem)),
];

function listaDeClientes() {
  const contagens = contarRegistrosPorCliente(estado);
  const clientes = estado.clientes
    .filter(cliente => combinaComBusca(cliente.nome, cliente.telefone, cliente.cidade))
    .sort((a, b) => ordemAlfabetica(a.nome, b.nome));
  const mensagemVazia = estado.clientes.length ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado.';
  const lista = tabela(
    ['Cliente', 'Telefone', 'Cidade', 'Orçamentos', 'Ações'],
    clientes.map(cliente => linhaDoCliente(cliente, contagens.get(cliente.id))),
    mensagemVazia,
    { porPagina: LINHAS_POR_PAGINA },
  );
  return listaComContagem(clientes.length, 'cliente', 'clientes', lista);
}

const paginaDeClientes = () =>
  quadroDeBusca('Lista de clientes', listaDeClientes(), 'Buscar nome, telefone ou cidade');

async function salvarCliente(formulario, cliente, chave) {
  await alterarDados(dados => {
    const nome = exigirTexto(formulario, 'nome', 'o nome do cliente');
    // O orçamento encontra o cliente pelo nome, que não pode repetir.
    const repetido = dados.clientes.some(
      outro => outro.id !== chave && normalizarNome(outro.nome) === normalizarNome(nome),
    );
    if (repetido) {
      throw Error('Já existe um cliente com esse nome.');
    }
    gravarRegistro(dados.clientes, {
      ...cliente,
      id: chave || criarId(dados, 'c'),
      nome: manterOriginal(cliente.nome, nome),
      telefone: formatarTelefone(formulario.get('telefone')),
      cidade: manterOriginal(cliente.cidade, formulario.get('cidade')),
      endereco: formulario.get('endereco'),
      observacoes: formulario.get('observacoes'),
    });
  });
  return { mensagem: 'Cliente salvo.' };
}

function abrirCliente(chave) {
  const novoCliente = { nome: '', telefone: '', cidade: '', endereco: '', observacoes: '' };
  const cliente = buscarPorId(estado.clientes, chave) ?? novoCliente;
  const contato = secaoDoFormulario(
    'Identificação e contato',
    campoDeTexto('nome', 'Nome do cliente', formatarNome(cliente.nome), { largo: true }) +
      campoDeTexto('telefone', 'Telefone', formatarTelefone(cliente.telefone), {
        tipo: 'tel',
        obrigatorio: false,
        exemplo: '(11) 99999-9999',
      }),
    true,
  );
  const endereco = secaoDoFormulario(
    'Endereço e observações',
    campoDeTexto('cidade', 'Cidade', formatarNome(cliente.cidade), { obrigatorio: false }) +
      campoDeTexto('endereco', 'Endereço', cliente.endereco, { obrigatorio: false }) +
      campoDeObservacoes(cliente.observacoes),
    true,
  );
  abrirJanela({
    titulo: chave ? 'Editar cliente' : 'Novo cliente',
    campos: contato + endereco,
    aoSalvar: formulario => salvarCliente(formulario, cliente, chave),
    botao: 'Salvar cliente',
  });
  if (!chave) $('#formulario [name="nome"]').focus();
}

async function excluirCliente(chave) {
  const cliente = buscarPorId(estado.clientes, chave);
  if (!cliente || !semRegistros(contarRegistrosPorCliente(estado).get(chave))) return;

  const confirmado = await confirmarAcao(
    'Excluir cliente?',
    `O cadastro de ${formatarNome(cliente.nome)} será removido da lista.`,
    'Excluir cliente',
    { perigo: true },
  );
  if (!confirmado) return;

  await alterarDados(dados => {
    dados.clientes = dados.clientes.filter(registro => registro.id !== chave);
  }, 'Exclusão do cliente');
  desenharTela();
  $('#pagina [data-acao="desfazer"]').focus({ preventScroll: true });
  avisar('Cliente excluído.');
}

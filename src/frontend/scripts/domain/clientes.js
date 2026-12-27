'use strict';

/** Sem cadastro, vale o nome escrito no registro. */
const nomeDoCliente = registro =>
  buscarPorId(estado.clientes, registro.cliente)?.nome || registro.nomeCliente || 'Cliente indisponível';

const nomeFormatadoDoCliente = registro => formatarNome(nomeDoCliente(registro));

/** null se houver dois clientes com o mesmo nome. */
function buscarClientePorNome(nome, clientes) {
  const encontrados = clientes.filter(cliente => normalizarNome(cliente.nome) === normalizarNome(nome));
  return encontrados.length === 1 ? encontrados[0] : null;
}

/** Registros sem cliente cadastrado são ligados pelo nome. */
function pertenceAoCliente(registro, cliente) {
  if (registro.cliente === cliente.id) return true;
  const semCadastro = !buscarPorId(estado.clientes, registro.cliente);
  return semCadastro && normalizarNome(registro.nomeCliente) === normalizarNome(cliente.nome);
}

/** Mesma regra de pertenceAoCliente, para todos os clientes de uma vez. */
function contarRegistrosPorCliente({ clientes, orcamentos, servicos }) {
  const contagens = new Map(clientes.map(({ id }) => [id, { orcamentos: 0, servicos: 0 }]));
  const porNome = agrupar(clientes, cliente => normalizarNome(cliente.nome));
  const contar = (registros, tipo) => {
    for (const { cliente, nomeCliente } of registros) {
      const donos = contagens.has(cliente)
        ? [{ id: cliente }]
        : (porNome.get(normalizarNome(nomeCliente)) ?? []);
      for (const { id } of donos) contagens.get(id)[tipo]++;
    }
  };
  contar(orcamentos, 'orcamentos');
  contar(servicos, 'servicos');
  return contagens;
}

const semRegistros = ({ orcamentos, servicos }) => !orcamentos && !servicos;

function contatoDoServico(servico) {
  const cadastrado =
    buscarPorId(estado.clientes, servico.cliente) ??
    buscarClientePorNome(nomeDoCliente(servico), estado.clientes);
  if (!cadastrado) return 'Cliente sem cadastro.';
  if (!cadastrado.telefone) return 'Cliente sem telefone.';
  return `Telefone do cliente: ${formatarTelefone(cadastrado.telefone)}`;
}

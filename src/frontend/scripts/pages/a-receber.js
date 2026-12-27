'use strict';

// Devolve '' quando a parcela pode ser recebida.
function motivoParaNaoReceber(linha) {
  if (estaEmAberto(linha)) return '';
  if (calcularSaldo(linha.parcela) === 0) return 'Esta parcela já foi recebida';
  if (linha.servico.situacao === 'Cancelado') return 'O serviço desta parcela foi cancelado';
  return 'Complete os dados do serviço para receber esta parcela';
}

function acoesDaParcela(linha) {
  const chave = `${linha.servico.id}:${linha.posicao}`;
  const indisponivel = motivoParaNaoReceber(linha);
  const historico = botaoDeIcone('Histórico', 'historico', 'historico', {
    chave,
    indisponivel: linha.parcela.recebimentos.length ? '' : 'Nenhum recebimento registrado',
  });
  const reagendar = botaoDeIcone('Reagendar', 'reagendar', 'calendario', { chave, indisponivel });
  const receber = criarBotao('Receber', 'receber', { chave, estilo: 'pequeno principal', indisponivel });
  return `<div class="acoes-da-linha">${historico}${reagendar}${receber}</div>`;
}

function linhaDaParcela(linha) {
  const { servico, parcela, posicao } = linha;
  // Serviço cancelado não tem mais nada a receber, mesmo com parcela não paga.
  const saldo = servico.situacao === 'Cancelado' ? 0 : calcularSaldo(parcela);
  return [
    escaparHtml(nomeFormatadoDoCliente(servico)),
    celulaDoServico(servico),
    `${posicao + 1} de ${servico.parcelas.length}`,
    formatarData(vencimentoAtual(parcela)),
    formatarDinheiro(parcela.valor),
    saldo ? formatarDinheiro(saldo) : '—',
    etiquetaDeSituacao(situacaoDaParcela(linha)),
    acoesDaParcela(linha),
  ];
}

function parcelaApareceNaLista(linha) {
  const { servico } = linha;
  if (servicoFiltrado && servico.id !== servicoFiltrado) return false;
  if (!combinaComBusca(nomeDoCliente(servico), servico.id, servico.descricao)) return false;
  if (filtroDeParcelas === 'Todas') return true;
  if (filtroDeParcelas === 'Em aberto') return estaEmAberto(linha);
  return situacaoDaParcela(linha) === filtroDeParcelas;
}

function listaDeParcelas() {
  const titulos = [
    'Cliente',
    'Serviço',
    'Parcela',
    'Vencimento',
    'Valor',
    'Falta receber',
    'Situação',
    'Ações',
  ];
  const linhas = listarParcelas(estado).filter(parcelaApareceNaLista).sort(porVencimento);
  const saldo = somar(
    linhas.filter(linha => estaAtivo(linha.servico)),
    linha => calcularSaldo(linha.parcela),
  );
  return (
    `<p class="contagem" role="status">${textoDaContagem(linhas.length, 'parcela', 'parcelas')}` +
    ` · ${formatarDinheiro(saldo)} em aberto nos serviços ativos</p>` +
    tabela(titulos, linhas.map(linhaDaParcela), 'Nenhuma parcela encontrada.', {
      porPagina: LINHAS_POR_PAGINA,
    })
  );
}

function faixaDoServicoEscolhido() {
  const servico = servicoFiltrado && buscarPorId(estado.servicos, servicoFiltrado);
  if (!servico) return '';
  return (
    `<div class="servico-filtrado"><p>Parcelas de <strong>${escaparHtml(identificarServico(servico))}</strong></p>` +
    `${criarBotao('Ver todos os serviços', 'ver-todos-os-servicos', { estilo: 'pequeno discreto' })}</div>`
  );
}

function paginaDeParcelas() {
  const filtro =
    '<select id="filtro-de-parcelas" aria-label="Filtrar por situação">' +
    `${opcoesDeEscolha([['Todas', 'Todas as situações'], 'Em aberto', 'Em atraso', 'Recebido'], filtroDeParcelas)}</select>`;
  return (
    faixaDoServicoEscolhido() +
    quadroDeBusca('Lista de parcelas', listaDeParcelas(), 'Buscar cliente ou serviço', filtro)
  );
}

function abrirParcelas({ servico = '', filtro }) {
  servicoFiltrado = servico;
  buscas.aReceber = '';
  filtroDeParcelas = filtro;
  irParaPagina('aReceber');
  $('#busca').focus({ preventScroll: true });
}

const mostrarParcelasDoServico = chave => abrirParcelas({ servico: chave, filtro: 'Todas' });

const mostrarParcelasEmAberto = chave =>
  abrirParcelas({ filtro: chave === 'em-atraso' ? 'Em atraso' : 'Em aberto' });

async function gerarParcelas(chave) {
  const servico = servicosParaParcelar().find(item => item.id === chave);
  if (!servico || servico.parcelas.length) {
    avisar('Nenhuma nova parcela criada.');
    return;
  }
  const parcelas = planejarParcelas(servico);
  if (!parcelas) throw Error('Escolha menos parcelas para este valor.');

  await alterarDados(dados => {
    const gravado = buscarPorId(dados.servicos, chave);
    if (gravado && estaAtivo(gravado) && !gravado.parcelas.length) gravado.parcelas = parcelas;
  }, 'Geração de parcelas');

  mostrarParcelasDoServico(chave);
  const criadas = textoDaContagem(parcelas.length, 'parcela criada', 'parcelas criadas');
  avisar(`${criadas}.`);
}

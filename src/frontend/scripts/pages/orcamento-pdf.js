'use strict';

function conferirItensDoPdf(itens, salvo) {
  const { valor, semValor } = somarItens(itens);
  if (!itens.length) throw Error('Adicione pelo menos um item para gerar o PDF.');
  if (semValor) throw Error('Preencha o valor de cada item para gerar o PDF.');
  if (salvo && valor !== salvo.valor) {
    throw Error('A soma dos itens difere do valor orçado.');
  }
  return valor;
}

// Devolve a mensagem de sucesso, ou null se o usuário desistir.
async function salvarPdf({ cliente, data, itens, salvo }) {
  const valor = conferirItensDoPdf(itens, salvo);
  const nome = await chamarPython('gerar_pdf', {
    empresa: estado.empresa ?? '',
    cliente,
    data,
    itens: itens.map(item => ({ nome: item.nome, medidas: medidasDoItem(item), centavos: item.centavos })),
    valor,
  });
  return nome ? `PDF salvo como ${nome}.` : null;
}

async function gerarPdfDaLista(chave) {
  const salvo = buscarPorId(estado.orcamentos, chave);
  const mensagem = await salvarPdf({
    cliente: nomeFormatadoDoCliente(salvo),
    data: salvo.data,
    itens: sugerirItens(salvo),
    salvo,
  });
  if (mensagem) avisar(mensagem);
}

// Usa o que está digitado, mesmo sem salvar. `lerDados` devolve o cliente, a data e os itens.
async function gerarPdfDaJanela(acao, lerDados) {
  const botao = $(`#formulario [data-acao="${acao}"]`);
  const caixaDeMensagem = $('#formulario-erro');
  enviandoFormulario = true;
  botao.disabled = true;
  caixaDeMensagem.textContent = '';
  caixaDeMensagem.classList.add('erro');
  try {
    const mensagem = await salvarPdf(lerDados());
    if (!mensagem) return;
    caixaDeMensagem.classList.remove('erro');
    caixaDeMensagem.textContent = mensagem;
  } catch (erro) {
    caixaDeMensagem.textContent = erro.message;
  } finally {
    enviandoFormulario = false;
    botao.disabled = false;
  }
}

function dadosDoPdfDoOrcamento() {
  const formulario = lerFormulario($('#formulario'));
  return {
    cliente: formatarNome(formulario.get('cliente')),
    data: formulario.get('data'),
    itens: lerItens(formulario, true),
  };
}

// Só os botões da lista informam a chave.
const gerarPdf = chave =>
  chave ? gerarPdfDaLista(chave) : gerarPdfDaJanela('gerar-pdf', dadosDoPdfDoOrcamento);

// O orçamento guarda a proposta original. Este PDF sai com os ajustes do serviço e a data de hoje.
function dadosDoPdfDoServico() {
  const servico = buscarPorId(estado.servicos, $('#divisao-previa').dataset.servico);
  return {
    cliente: nomeFormatadoDoCliente(servico),
    data: hoje,
    itens: lerItens(new FormData($('#formulario')), true),
  };
}

const gerarPdfDoServico = () => gerarPdfDaJanela('gerar-pdf-do-servico', dadosDoPdfDoServico);

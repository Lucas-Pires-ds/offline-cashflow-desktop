'use strict';

// Datas e números são campos de texto para seguir o padrão brasileiro mesmo em um Windows em inglês.
// As regras em data-* são conferidas por leitura-formulario.js.

const campo = (rotulo, conteudo, largo = false) =>
  `<label class="campo ${largo ? 'largura-total' : ''}"><span class="campo-rotulo">${escaparHtml(rotulo)}</span>` +
  `${conteudo}</label>`;

/** `lista` é o id de um datalist. */
function campoDeTexto(
  nome,
  rotulo,
  valor = '',
  { tipo = 'text', obrigatorio = true, largo, lista, exemplo = '' } = {},
) {
  const sugestoes = lista ? ` list="${escaparHtml(lista)}"` : '';
  const atributoObrigatorio = obrigatorio ? ' required' : '';
  const textoDeExemplo = exemplo ? ` placeholder="${escaparHtml(exemplo)}"` : '';
  return campo(
    rotulo,
    `<input name="${nome}" type="${tipo}" value="${escaparHtml(valor)}"${sugestoes}${textoDeExemplo}${atributoObrigatorio}>`,
    largo,
  );
}

const campoDeObservacoes = valor =>
  campo('Observações', `<textarea name="observacoes">${escaparHtml(valor)}</textarea>`, true);

/** Cada opção é um texto ou um par [valor, texto]. */
function opcoesDeEscolha(opcoes, valor) {
  const montarOpcao = opcao => {
    const [chave, rotulo] = Array.isArray(opcao) ? opcao : [opcao, opcao];
    return `<option value="${escaparHtml(chave)}"${chave === valor ? ' selected' : ''}>${escaparHtml(rotulo)}</option>`;
  };
  return opcoes.map(montarOpcao).join('');
}

function campoDeEscolha(nome, rotulo, opcoes, valor = '') {
  const lista = opcoesDeEscolha([['', 'Selecione'], ...opcoes], valor);
  return campo(
    rotulo,
    `<select name="${nome}" aria-label="${escaparHtml(rotulo)}" required>${lista}</select>`,
  );
}

function campoDeEscolhaOpcional(nome, rotulo, opcoes, valor = '', vazio = 'Não informado') {
  const lista = opcoesDeEscolha([['', vazio], ...opcoes], valor);
  return campo(rotulo, `<select name="${nome}" aria-label="${escaparHtml(rotulo)}">${lista}</select>`);
}

const opcoesDeContas = () =>
  [...estado.contas]
    .sort((a, b) => ordemAlfabetica(a.nome, b.nome))
    .map(conta => [conta.id, formatarNome(conta.nome)]);

const atributosDeRegra = (rotulo, minimo, maximo) =>
  `data-nome-do-campo="${escaparHtml(rotulo)}" data-minimo="${escaparHtml(minimo)}" data-maximo="${escaparHtml(maximo)}"`;

/** `milhar` mostra 2.345,00 em vez de 2345,00. */
function campoDeNumero(
  nome,
  rotulo,
  valor,
  { obrigatorio = true, largo, minimo, maximo, milhar = false } = {},
) {
  const ehPercentual = rotulo.endsWith('(%)');
  const formatado =
    valor === '' || valor == null
      ? ''
      : Number(valor).toLocaleString('pt-BR', {
          useGrouping: milhar,
          minimumFractionDigits: ehPercentual ? 0 : 2,
          maximumFractionDigits: 2,
        });
  return campo(
    rotulo,
    `<input name="${nome}" type="text" inputmode="decimal" data-numero${milhar ? ' data-milhar' : ''}` +
      ` ${atributosDeRegra(rotulo, minimo, maximo)} aria-label="${escaparHtml(rotulo)}"` +
      ` value="${escaparHtml(formatado)}"${obrigatorio ? ' required' : ''}>`,
    largo,
  );
}

const MAIOR_VALOR_EM_REAIS = 999999999;

/** Recebe centavos e mostra reais. */
const campoDeDinheiro = (nome, rotulo, centavos, opcoes = {}) =>
  campoDeNumero(nome, rotulo, centavos === null ? '' : centavos / 100, {
    minimo: 0,
    maximo: MAIOR_VALOR_EM_REAIS,
    milhar: true,
    ...opcoes,
  });

const camposDeCusto = registro =>
  NOMES_DOS_CUSTOS.map((rotulo, i) =>
    campoDeDinheiro(`custo${i}`, `${rotulo} (R$)`, registro.custos[i], { obrigatorio: false }),
  ).join('');

function campoDePeriodo(nome, rotulo, valor, tipo, { obrigatorio = true, largo, minimo, maximo } = {}) {
  const formato = tipo === 'mes' ? 'mm/aaaa' : 'dd/mm/aaaa';
  const dica = `formato-${nome}`;
  return campo(
    rotulo,
    `<span class="campo-com-calendario"><input name="${nome}" type="text" inputmode="numeric" autocomplete="off"` +
      ` aria-label="${escaparHtml(rotulo)}" aria-describedby="${dica}" data-periodo="${tipo}"` +
      ` ${atributosDeRegra(rotulo, minimo, maximo)} value="${escaparHtml(formatarDataDoCampo(valor))}"` +
      ` placeholder="${formato}" maxlength="${formato.length}"${obrigatorio ? ' required' : ''}>` +
      `${botaoDoCalendario()}</span>` +
      `<span class="so-para-leitor-de-tela" id="${dica}">${formato}</span>`,
    largo,
  );
}

/** Recebe 'aaaa-mm-dd' e mostra 'dd/mm/aaaa'. */
const campoDeData = (nome, rotulo, valor, opcoes) => campoDePeriodo(nome, rotulo, valor, 'data', opcoes);

/** Recebe 'aaaa-mm' e mostra 'mm/aaaa'. */
const campoDeMes = (nome, rotulo, valor, opcoes) => campoDePeriodo(nome, rotulo, valor, 'mes', opcoes);

/** Coloca as barras sem tirar o cursor do lugar. */
function formatarDataDigitada(campo) {
  const soMes = campo.dataset.periodo === 'mes';
  const digitado = campo.value;

  // Data colada no formato aaaa-mm-dd
  const formatoGuardado = soMes ? /^\d{4}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/;
  if (formatoGuardado.test(digitado)) {
    campo.value = formatarDataDoCampo(digitado);
    return;
  }

  // Não reagrupa uma data em andamento, como '1/2/2027' ou a correção só do dia.
  const emAndamento = soMes ? /^\d{0,2}(\/\d{0,4})?$/ : /^\d{0,2}(\/\d{0,2}(\/\d{0,4})?)?$/;
  if (emAndamento.test(digitado)) return;

  const digitos = digitado.replace(/\D/g, '');
  const grupos = soMes
    ? [digitos.slice(0, 2), digitos.slice(2, 6)]
    : [digitos.slice(0, 2), digitos.slice(2, 4), digitos.slice(4, 8)];
  const formatado = grupos.filter(Boolean).join('/');
  if (digitado === formatado) return;

  const digitosAntesDoCursor = (digitado.slice(0, campo.selectionStart).match(/\d/g) ?? []).length;
  campo.value = formatado;
  const cursor = posicaoDepoisDosDigitos(formatado, digitosAntesDoCursor);
  campo.setSelectionRange(cursor, cursor);
}

/** '1/2/2027' vira '01/02/2027'. */
function completarDataDigitada(campo) {
  const soMes = campo.dataset.periodo === 'mes';
  const partes = partesDaDataDigitada(campo.value, soMes);
  if (partes) campo.value = (soMes ? partes.slice(1) : partes).join('/');
}

/** Só a partir de dez dígitos, quando dá para saber onde termina o DDD. */
function formatarTelefoneDigitado(campo) {
  const digitado = campo.value;
  if (digitado.replace(/\D/g, '').length < 10) return;
  const formatado = formatarTelefone(digitado);
  if (digitado === formatado) return;
  const digitosAntesDoCursor = (digitado.slice(0, campo.selectionStart).match(/\d/g) ?? []).length;
  campo.value = formatado;
  const cursor = posicaoDepoisDosDigitos(formatado, digitosAntesDoCursor);
  campo.setSelectionRange(cursor, cursor);
}

function posicaoDepoisDosDigitos(texto, quantidade) {
  let posicao = 0;
  let vistos = 0;
  while (posicao < texto.length && vistos < quantidade) {
    if (/\d/.test(texto[posicao])) vistos++;
    posicao++;
  }
  return posicao;
}

'use strict';

// Os erros lançados aqui aparecem no próprio formulário.

/** O valor já vem de lerFormulario com ponto decimal. */
function lerDinheiro(formulario, nome, opcional = false) {
  const digitado = formulario.get(nome);
  if (opcional && digitado === '') return null;
  if (digitado === '' || digitado === null || !Number.isFinite(Number(digitado))) {
    throw Error('Informe todos os valores monetários obrigatórios.');
  }
  return Math.round(Number(digitado) * 100);
}

/** Os que ficaram em branco viram null. */
const lerCustos = formulario => NOMES_DOS_CUSTOS.map((_, i) => lerDinheiro(formulario, `custo${i}`, true));

function exigirTexto(formulario, nome, rotulo) {
  const valor = String(formulario.get(nome) ?? '').trim();
  if (!valor) throw Error(`Preencha ${rotulo}.`);
  return valor;
}

/** Recusa 29/02/2025. */
function dataExiste(ano, mes, dia) {
  const instante = new Date(0);
  instante.setUTCFullYear(Number(ano), Number(mes) - 1, Number(dia));
  return (
    ano !== '0000' &&
    instante.getUTCFullYear() === Number(ano) &&
    instante.getUTCMonth() + 1 === Number(mes) &&
    instante.getUTCDate() === Number(dia)
  );
}

/** '1/2/2027' vira ['01', '02', '2027']. No campo de mês, o dia é '01'. */
function partesDaDataDigitada(texto, soMes = false) {
  const partes = (soMes ? /^(\d{1,2})\/(\d{4})$/ : /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/).exec(texto.trim());
  if (!partes) return null;
  const [dia, mes, ano] = soMes ? ['1', partes[1], partes[2]] : partes.slice(1);
  return [dia.padStart(2, '0'), mes.padStart(2, '0'), ano];
}

// Fora desta faixa quase sempre é erro de digitação, como 2062 no lugar de 2026.
const ANO_MAIS_ANTIGO = 2000;
const ANOS_A_FRENTE = 10;

/** Devolve 'aaaa-mm-dd' ou 'aaaa-mm'. */
function lerCampoDeData(campo) {
  const valor = campo.value.trim();
  if (!valor && !campo.required) return '';

  const { nomeDoCampo, minimo, maximo } = campo.dataset;
  const soMes = campo.dataset.periodo === 'mes';
  const exemplo = soMes ? 'um mês válido como 03/2026' : 'uma data válida como 23/03/2026';
  const partes = partesDaDataDigitada(valor, soMes);
  if (!partes || !dataExiste(partes[2], partes[1], partes[0])) {
    throw Error(`${nomeDoCampo}: informe ${exemplo}.`);
  }
  const [dia, mes, ano] = partes;
  const ultimoAno = Number(hoje.slice(0, 4)) + ANOS_A_FRENTE;
  if (Number(ano) < ANO_MAIS_ANTIGO || Number(ano) > ultimoAno) {
    throw Error(`${nomeDoCampo}: confira o ano. Ele precisa estar entre ${ANO_MAIS_ANTIGO} e ${ultimoAno}.`);
  }

  const iso = soMes ? `${ano}-${mes}` : `${ano}-${mes}-${dia}`;
  if (minimo && iso < minimo) {
    throw Error(`${nomeDoCampo}: informe a partir de ${formatarDataDoCampo(minimo)}.`);
  }
  if (maximo && iso > maximo) throw Error(`${nomeDoCampo}: informe até ${formatarDataDoCampo(maximo)}.`);
  return iso;
}

/** Devolve texto com ponto decimal. */
function lerCampoDeNumero(campo) {
  const digitado = campo.value.trim();
  if (!digitado && !campo.required) return '';

  const { nomeDoCampo, minimo, maximo } = campo.dataset;
  if (!digitado) throw Error(`${nomeDoCampo}: preencha este campo.`);
  const valor = lerNumero(digitado, { milhar: 'milhar' in campo.dataset });
  const limite = texto => Number(texto).toLocaleString('pt-BR');
  if (valor === null && /^-?\d*[.,]\d{3,}$/.test(digitado)) {
    throw Error(`${nomeDoCampo}: use no máximo duas casas depois da vírgula, como 12,50.`);
  }
  if (valor === null) throw Error(`${nomeDoCampo}: informe um número válido, como 12,50.`);
  if (minimo !== '' && valor < Number(minimo)) {
    throw Error(`${nomeDoCampo}: informe um valor a partir de ${limite(minimo)}.`);
  }
  if (maximo !== '' && valor > Number(maximo)) {
    throw Error(`${nomeDoCampo}: informe um valor de até ${limite(maximo)}.`);
  }
  return String(valor);
}

function conferirCampo(campo) {
  if (!campo.willValidate || campo.validity.valid) return;
  const rotulo = campo.labels?.[0]?.firstChild?.textContent?.trim() || 'Campo';
  if (!campo.validity.valueMissing) throw Error(`${rotulo}: confira o valor informado.`);
  const pedido = campo.tagName === 'SELECT' ? 'escolha uma opção' : 'preencha este campo';
  throw Error(`${rotulo}: ${pedido}.`);
}

function destacarCampo(campo) {
  const secaoFechada = campo.closest('details:not([open])');
  if (secaoFechada) secaoFechada.open = true;
  campo.setAttribute('aria-invalid', 'true');
  campo.focus();
}

function lerFormulario(formulario) {
  const valores = new FormData(formulario);
  for (const campo of formulario.elements) {
    if (!campo.name || campo.disabled) continue;
    campo.removeAttribute('aria-invalid');
    try {
      if (campo.dataset.periodo) valores.set(campo.name, lerCampoDeData(campo));
      else if (campo.hasAttribute('data-numero')) valores.set(campo.name, lerCampoDeNumero(campo));
      else conferirCampo(campo);
    } catch (erro) {
      destacarCampo(campo);
      throw erro;
    }
  }
  return valores;
}

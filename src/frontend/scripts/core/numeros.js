'use strict';

// Dinheiro é sempre um inteiro, em centavos.

const FORMATO_DE_MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 38500 vira 'R$ 385,00'. */
const formatarDinheiro = centavos => FORMATO_DE_MOEDA.format(centavos / 100);

const formatarDinheiroOpcional = centavos => (centavos === null ? '—' : formatarDinheiro(centavos));

/** 1500000 vira 'R$ 15 mil', e 45000 vira 'R$ 450'. */
function formatarDinheiroCurto(centavos) {
  const sinal = centavos < 0 ? '-' : '';
  const reais = Math.abs(centavos) / 100;
  const resumir = (valor, unidade) =>
    `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${unidade}`;
  if (reais >= 1000000) return `${sinal}R$ ${resumir(reais / 1000000, ' mi')}`;
  if (reais >= 1000) return `${sinal}R$ ${resumir(reais / 1000, ' mil')}`;
  return `${sinal}R$ ${resumir(reais, '')}`;
}

/** 0.6 vira '0,60'. */
function formatarMedida(valor) {
  if (valor == null) return '';
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const paraCentavos = valor => (valor === null ? null : Math.round(valor * 100));

const SO_COM_VIRGULA = /^-?\d*,\d{1,2}$/; // 12,5
const COM_MILHAR = /^-?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d{1,2})?$/; // 1.234 · 1.234,56
const COM_PONTO = /^-?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/; // 12.5 · 1234

/** null se não for um número. Nas medidas, `milhar` é false: '1.234' não pode virar 1234 metros. */
function lerNumero(digitado, { milhar = true } = {}) {
  const texto = String(digitado ?? '').trim();
  const padraoBrasileiro = SO_COM_VIRGULA.test(texto) || (milhar && COM_MILHAR.test(texto));
  const normalizado = padraoBrasileiro ? texto.replaceAll('.', '').replace(',', '.') : texto;
  if (!COM_PONTO.test(normalizado)) return null;
  const valor = Number(normalizado);
  return Number.isFinite(valor) ? valor : null;
}

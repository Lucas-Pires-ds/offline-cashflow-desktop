'use strict';

// Datas são texto 'aaaa-mm-dd': comparam com < e > e não mudam com o fuso horário.

function dataLocal(data = new Date()) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return [ano, mes, dia].join('-');
}

function somarDias(quantidade, inicio = dataLocal()) {
  const [ano, mes, dia] = inicio.split('-').map(Number);
  return dataLocal(new Date(ano, mes - 1, dia + quantidade));
}

/** 31/01 mais um mês é 28/02. */
function avancarMeses(quantidade, inicio) {
  const [ano, mes, dia] = inicio.split('-').map(Number);
  const ultimoDiaDoMes = new Date(ano, mes + quantidade, 0).getDate();
  return dataLocal(new Date(ano, mes - 1 + quantidade, Math.min(dia, ultimoDiaDoMes)));
}

/** Atualizada por main.js na virada do dia. */
let hoje = dataLocal();

const MILISSEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000;

/** Negativo quando a data já passou. */
function diasAte(data) {
  const [ano, mes, dia] = data.split('-').map(Number);
  const [anoDeHoje, mesDeHoje, diaDeHoje] = hoje.split('-').map(Number);
  const diferenca = Date.UTC(ano, mes - 1, dia) - Date.UTC(anoDeHoje, mesDeHoje - 1, diaDeHoje);
  return Math.round(diferenca / MILISSEGUNDOS_POR_DIA);
}

/** '2026-12-23' vira '23/12/2026', e '2026-12' vira '12/2026'. */
const formatarData = data => (data ? data.split('-').reverse().join('/') : '—');

/** 'hoje, 11:50', 'ontem, 18:03' ou 'em 24/12/2026'. */
function formatarQuando(valor) {
  const instante = new Date(valor);
  if (Number.isNaN(instante.getTime())) return 'em data desconhecida';
  const dia = dataLocal(instante);
  const hora = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' }).format(instante);
  if (dia === hoje) return `hoje, ${hora}`;
  if (diasAte(dia) === -1) return `ontem, ${hora}`;
  return `em ${formatarData(dia)}`;
}

const formatarDataDoCampo = iso => (iso ? formatarData(iso) : '');

/** '23/12/2026, 17:30'. */
function formatarDataEHora(valor) {
  if (!valor) return '—';
  const instante = new Date(valor);
  if (Number.isNaN(instante.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(instante);
}

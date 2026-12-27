'use strict';

// Mini calendário dos campos de data e de mês. É um popover para não ser cortado pelas janelas.

const DIAS_DA_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const NOMES_DOS_MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const FORMATO_DO_MES = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

const PASSOS_DAS_TECLAS = {
  dias: { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 },
  meses: { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 },
};

/** { campo, soMes, escolhido, mes, foco }, ou null com o calendário fechado. */
let calendarioAberto = null;

/** O toque no botão já fecha o popover, e o clique que vem em seguida não pode abrir de novo. */
let estavaAbertoNoToque = false;

const botaoDoCalendario = () =>
  '<button type="button" class="abrir-calendario" tabindex="-1" aria-label="Abrir calendário"' +
  ` data-dica="Abrir calendário">${desenharIcone('calendario')}</button>`;

function elementoDoCalendario() {
  let calendario = $('#calendario');
  if (calendario) return calendario;

  calendario = document.createElement('div');
  calendario.id = 'calendario';
  calendario.popover = 'auto';
  calendario.setAttribute('role', 'group');
  calendario.setAttribute('aria-label', 'Escolher data');
  calendario.addEventListener('click', aoClicarNoCalendario);
  calendario.addEventListener('keydown', aoTeclarNoCalendario);
  calendario.addEventListener('beforetoggle', evento => {
    if (evento.newState === 'closed') calendarioAberto = null;
  });
  return calendario;
}

/** 'aaaa-mm-dd', 'aaaa-mm' ou '' se for inválida. */
function valorDoCampoDeData(campo) {
  try {
    // Sem os limites, para abrir no mês digitado mesmo fora deles.
    const semLimites = { value: campo.value, required: true, dataset: { periodo: campo.dataset.periodo } };
    return campo.value.trim() ? lerCampoDeData(semLimites) : '';
  } catch {
    return '';
  }
}

/** somarMeses('2026-12', 1) é '2027-01'. */
function somarMeses(mes, quantidade) {
  const [ano, numero] = mes.split('-').map(Number);
  return dataLocal(new Date(ano, numero - 1 + quantidade, 1)).slice(0, 7);
}

function estaNoLimite(campo, valor) {
  const { minimo, maximo } = campo.dataset;
  return !(minimo && valor < minimo) && !(maximo && valor > maximo);
}

/** Só o botão que recebe o foco entra na ordem do Tab. */
function botaoDoPeriodo(valor, rotulo, { campo, escolhido, foco }) {
  const classes = [valor === escolhido ? 'escolhido' : '', hoje.startsWith(valor) ? 'atual' : ''];
  return (
    `<button type="button" data-valor="${valor}" class="${classes.join(' ').trim()}"` +
    ` tabindex="${valor === foco ? 0 : -1}"${valor === escolhido ? ' aria-pressed="true"' : ''}` +
    `${estaNoLimite(campo, valor) ? '' : ' disabled'}>${rotulo}</button>`
  );
}

function gradeDeDias(estadoDoCalendario) {
  const [ano, mes] = estadoDoCalendario.mes.split('-').map(Number);
  const primeiroDiaDaSemana = new Date(ano, mes - 1, 1).getDay();
  const diasNoMes = new Date(ano, mes, 0).getDate();
  const cabecalho = DIAS_DA_SEMANA.map(dia => `<span class="dia-da-semana">${dia}</span>`).join('');
  const vazios = '<span></span>'.repeat(primeiroDiaDaSemana);
  const dias = Array.from({ length: diasNoMes }, (_, posicao) => {
    const dia = String(posicao + 1).padStart(2, '0');
    return botaoDoPeriodo(`${estadoDoCalendario.mes}-${dia}`, posicao + 1, estadoDoCalendario);
  });
  return `<div class="calendario-grade">${cabecalho}${vazios}${dias.join('')}</div>`;
}

function gradeDeMeses(estadoDoCalendario) {
  const ano = estadoDoCalendario.mes.slice(0, 4);
  const meses = NOMES_DOS_MESES.map((nome, posicao) => {
    const mes = `${ano}-${String(posicao + 1).padStart(2, '0')}`;
    return botaoDoPeriodo(mes, nome, estadoDoCalendario);
  });
  return `<div class="calendario-grade de-meses">${meses.join('')}</div>`;
}

function desenharCalendario() {
  const { soMes, mes } = calendarioAberto;
  const [ano, numero] = mes.split('-').map(Number);
  const titulo = soMes ? String(ano) : FORMATO_DO_MES.format(new Date(ano, numero - 1, 1));
  const periodo = soMes ? 'Ano' : 'Mês';
  const calendario = elementoDoCalendario();
  calendario.innerHTML =
    '<div class="calendario-topo">' +
    `<button type="button" data-passo="-1" aria-label="${periodo} anterior">${desenharIcone('anterior')}</button>` +
    `<strong aria-live="polite">${titulo}</strong>` +
    `<button type="button" data-passo="1" aria-label="Próximo ${periodo.toLowerCase()}">${desenharIcone('proximo')}</button>` +
    '</div>' +
    (soMes ? gradeDeMeses(calendarioAberto) : gradeDeDias(calendarioAberto)) +
    '<div class="calendario-rodape">' +
    `<button type="button" class="botao pequeno discreto" data-valor="${soMes ? hoje.slice(0, 7) : hoje}"` +
    `${estaNoLimite(calendarioAberto.campo, soMes ? hoje.slice(0, 7) : hoje) ? '' : ' disabled'}>` +
    `${soMes ? 'Este mês' : 'Hoje'}</button></div>`;
  calendario.querySelector('.calendario-grade [tabindex="0"]')?.focus();
}

function posicionarCalendario(campo) {
  const calendario = elementoDoCalendario();
  const { left, top, bottom } = campo.getBoundingClientRect();
  const { offsetWidth: largura, offsetHeight: altura } = calendario;
  const margem = 6;
  const cabeEmbaixo = bottom + margem + altura <= window.innerHeight;
  const esquerda = Math.min(left, window.innerWidth - largura - margem);
  calendario.style.left = `${Math.max(margem, esquerda)}px`;
  calendario.style.top = `${cabeEmbaixo ? bottom + margem : Math.max(margem, top - margem - altura)}px`;
}

function abrirCalendario(campo) {
  const soMes = campo.dataset.periodo === 'mes';
  const escolhido = valorDoCampoDeData(campo);
  const inicio = escolhido || (soMes ? hoje.slice(0, 7) : hoje);
  const calendario = elementoDoCalendario();
  // Com um dialog aberto, o que está fora dele não recebe cliques.
  (campo.closest('dialog') ?? document.body).append(calendario);
  calendarioAberto = { campo, soMes, escolhido, mes: inicio.slice(0, 7), foco: inicio };
  calendario.showPopover();
  desenharCalendario();
  posicionarCalendario(campo);
}

function mudarMesDoCalendario(novoFoco) {
  calendarioAberto.foco = novoFoco;
  calendarioAberto.mes = novoFoco.slice(0, 7);
  desenharCalendario();
  posicionarCalendario(calendarioAberto.campo);
}

function escolherNoCalendario(valor) {
  const { campo } = calendarioAberto;
  campo.value = formatarData(valor);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  elementoDoCalendario().hidePopover();
  campo.focus();
}

function aoClicarNoCalendario(evento) {
  const botao = evento.target.closest('button');
  if (!botao || !calendarioAberto) return;
  if (botao.dataset.valor) {
    escolherNoCalendario(botao.dataset.valor);
    return;
  }
  const passo = Number(botao.dataset.passo) * (calendarioAberto.soMes ? 12 : 1);
  const novoMes = somarMeses(calendarioAberto.mes, passo);
  const { soMes, foco } = calendarioAberto;
  mudarMesDoCalendario(soMes ? `${novoMes.slice(0, 4)}${foco.slice(4)}` : `${novoMes}-01`);
  elementoDoCalendario().querySelector(`[data-passo="${botao.dataset.passo}"]`).focus();
}

function aoTeclarNoCalendario(evento) {
  const atual = evento.target.closest('.calendario-grade button')?.dataset.valor;
  if (!atual || !calendarioAberto) return;
  const { soMes } = calendarioAberto;
  const passo = PASSOS_DAS_TECLAS[soMes ? 'meses' : 'dias'][evento.key];
  const pagina = { PageUp: -1, PageDown: 1 }[evento.key];
  if (!passo && !pagina) return;
  evento.preventDefault();

  let novoFoco;
  if (soMes) novoFoco = somarMeses(atual, passo ?? pagina * 12);
  else if (passo) novoFoco = somarDias(passo, atual);
  else novoFoco = `${somarMeses(atual.slice(0, 7), pagina)}-01`;
  // Um dia desativado não recebe foco.
  if (estaNoLimite(calendarioAberto.campo, novoFoco)) mudarMesDoCalendario(novoFoco);
}

const campoDoBotao = botao => botao.parentElement.querySelector('input');

document.addEventListener('pointerdown', evento => {
  const botao = evento.target.closest('.abrir-calendario');
  estavaAbertoNoToque = !!botao && calendarioAberto?.campo === campoDoBotao(botao);
});
document.addEventListener('click', evento => {
  const botao = evento.target.closest('.abrir-calendario');
  if (botao && !estavaAbertoNoToque) abrirCalendario(campoDoBotao(botao));
});

// Ao rolar ou redimensionar, o calendário ficaria fora do lugar.
function fecharCalendario() {
  if (calendarioAberto) elementoDoCalendario().hidePopover();
}
document.addEventListener('scroll', fecharCalendario, true);
window.addEventListener('resize', fecharCalendario);

// Alt + seta para baixo, como nos selects.
document.addEventListener('keydown', evento => {
  const noCampoDeData = evento.target.matches?.('input[data-periodo]');
  if (noCampoDeData && evento.altKey && evento.key === 'ArrowDown') {
    evento.preventDefault();
    abrirCalendario(evento.target);
  }
});

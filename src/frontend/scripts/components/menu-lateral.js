'use strict';

/** O último grupo fica no pé da barra. */
const GRUPOS_DO_MENU = [
  { titulo: 'Visão geral', paginas: ['painel', 'analises'] },
  { titulo: 'Operação', paginas: ['orcamentos', 'servicos'] },
  { titulo: 'Financeiro', paginas: ['aReceber', 'contasAPagar', 'contas', 'retiradas'] },
  { titulo: 'Cadastros', paginas: ['clientes', 'pecasEServicos'] },
  { titulo: 'Sistema', paginas: ['configuracoes', 'backup'] },
];

function resumoDoBackup() {
  if (emDemonstracao) return { texto: 'Desligado', alerta: false };
  if (!situacaoDasCopias) return { texto: '', alerta: false };
  const { pasta, ultima, erro, outro } = situacaoDasCopias;
  if (erro) return { texto: 'Com falha', alerta: true };
  if (!pasta) return { texto: 'Sem pasta escolhida', alerta: true };
  if (outro) return { texto: 'Outro computador', alerta: true };
  if (!ultima?.salva_em) return { texto: 'Ainda não feito', alerta: true };
  return { texto: `Feito ${formatarQuando(ultima.salva_em)}`, alerta: false };
}

function botaoDoMenu(chave) {
  const { titulo } = SECOES[chave];
  const marcaDePaginaAtual = chave === paginaAtual ? ' aria-current="page"' : '';
  const backup = chave === 'backup' ? resumoDoBackup() : { texto: '', alerta: false };
  const resumo = backup.texto ? `<small>${backup.texto}</small>` : '';
  const descricao = backup.texto ? ` aria-description="${backup.texto}"` : '';
  const alerta = backup.alerta ? ' class="com-alerta"' : '';
  return (
    `<button type="button" data-acao="ir-para" data-chave="${chave}" aria-label="${titulo}"` +
    `${descricao}${alerta}${marcaDePaginaAtual}>${desenharIcone(chave)}<span>${titulo}${resumo}</span></button>`
  );
}

function grupoDoMenu({ titulo, paginas }) {
  return (
    `<div class="grupo-do-menu" role="group" aria-label="${titulo}">` +
    `<p class="titulo-do-grupo" aria-hidden="true">${titulo}</p>${paginas.map(botaoDoMenu).join('')}</div>`
  );
}

const montarMenu = () => GRUPOS_DO_MENU.map(grupoDoMenu).join('');

/** Troca só o botão, sem redesenhar a página. */
function atualizarBackupNoMenu() {
  const botao = $('#menu [data-chave="backup"]');
  if (!botao) return;
  const tinhaFoco = botao === document.activeElement;
  botao.outerHTML = botaoDoMenu('backup');
  if (tinhaFoco) $('#menu [data-chave="backup"]').focus({ preventScroll: true });
}

const menuEstaRecolhido = () => $('.estrutura').classList.contains('menu-recolhido');

function atualizarBotaoDoMenu() {
  const recolhido = menuEstaRecolhido();
  const botao = $('#recolher-menu');
  botao.innerHTML = desenharIcone(recolhido ? 'proximo' : 'anterior');
  botao.setAttribute('aria-expanded', String(!recolhido));
  botao.setAttribute('aria-label', recolhido ? 'Expandir menu' : 'Recolher menu');
}

function recolherOuExpandirMenu() {
  $('.estrutura').classList.toggle('menu-recolhido');
  atualizarBotaoDoMenu();
}

function alternarExpandido(botao) {
  const expandido = botao.getAttribute('aria-expanded') === 'true';
  botao.setAttribute('aria-expanded', String(!expandido));
}

// A dica fica fora da barra, que a cortaria por causa da rolagem.
function mostrarDicaDoMenu(evento) {
  const botao = evento.target.closest('button');
  const dica = $('#dica-do-menu');
  dica.hidden = !botao || !menuEstaRecolhido();
  if (dica.hidden) return;
  const { right, top, height } = botao.getBoundingClientRect();
  const resumo = botao.querySelector('small')?.textContent;
  dica.textContent = [botao.getAttribute('aria-label'), resumo].filter(Boolean).join(' · ');
  dica.style.left = `${right + 8}px`;
  dica.style.top = `${top + height / 2}px`;
}

function esconderDicaDoMenu() {
  $('#dica-do-menu').hidden = true;
}

$('#menu').addEventListener('pointerover', mostrarDicaDoMenu);
$('#menu').addEventListener('focusin', mostrarDicaDoMenu);
$('#menu').addEventListener('pointerleave', esconderDicaDoMenu);
$('#menu').addEventListener('focusout', esconderDicaDoMenu);

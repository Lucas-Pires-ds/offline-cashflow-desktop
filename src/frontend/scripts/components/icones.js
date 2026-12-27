'use strict';

/** Área de 24 × 24. Os do menu têm o nome da página. */
const DESENHOS = {
  painel: '<path d="M3 4v16h18M7 14l4-4 4 2 5-6m-4 0h4v4"/>',
  analises: '<path d="M3 20h18M7 20v-7m5 7V5m5 15v-10"/>',
  orcamentos: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  servicos:
    '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12a18 18 0 0 0 18 0m-9 2v2"/>',
  // Setas do extrato: entrada para baixo, saída para cima
  aReceber: '<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6m0-4.5V15h4.5"/>',
  contasAPagar: '<circle cx="12" cy="12" r="9"/><path d="M9 15l6-6m-4.5 0H15v4.5"/>',
  contas: '<path d="M3 9h18L12 4zM6 12v5m6-5v5m6-5v5M3 20h18"/>',
  // Carteira
  retiradas:
    '<path d="M4 7a2 2 0 0 1 2-2h11v4"/>' +
    '<path d="M4 7a2 2 0 0 0 2 2h13a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2z"/><path d="M15.5 14h1"/>',
  clientes:
    '<path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M17 5a3 3 0 0 1 0 6m4 9v-2a4 4 0 0 0-3-4"/><circle cx="9" cy="7.5" r="3.5"/>',
  // Etiqueta de preço
  pecasEServicos: '<path d="M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5z"/><circle cx="8.5" cy="8.5" r="1.2"/>',
  configuracoes:
    '<path d="M4 6h8m4 0h4M4 12h2m4 0h10M4 18h10m4 0h2"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  backup: '<path d="M6 18a4 4 0 0 1-.5-8A6.5 6.5 0 0 1 17.8 8a5 5 0 0 1 .2 10m-6 3v-9m-3 3 3-3 3 3"/>',
  busca: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  // "PDF" em traços, para ficar nítido no tamanho pequeno
  pdf:
    '<path d="M5 10.5V3h9.5L19 7.5v3M14.5 3v4.5H19"/>' +
    '<path d="M3 21v-7.5h2.2a2.2 2.2 0 0 1 0 4.4H3"/>' +
    '<path d="M9.5 13.5V21h1.2a3 3 0 0 0 3-3v-1.5a3 3 0 0 0-3-3z"/>' +
    '<path d="M21 13.5h-3.8V21m0-3.7h3"/>',
  editar: '<path d="m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>',
  excluir: '<path d="M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  desfazer: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
  historico: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  anterior: '<path d="m14 6-6 6 6 6"/>',
  crescente: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
  decrescente: '<path d="M12 5v14m-6-6 6 6 6-6"/>',
  proximo: '<path d="m10 6 6 6-6 6"/>',
  ver: '<path d="M2 12c5-10 15-10 20 0-5 10-15 10-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  seta: '<path d="M5 12h13m-5-5 5 5-5 5"/>',
  fechar: '<path d="m6 6 12 12M18 6 6 18"/>',
};

const ATRIBUTOS_DO_ICONE =
  'class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" ' +
  'stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"';

const desenharIcone = nome => `<svg ${ATRIBUTOS_DO_ICONE}>${DESENHOS[nome] ?? ''}</svg>`;

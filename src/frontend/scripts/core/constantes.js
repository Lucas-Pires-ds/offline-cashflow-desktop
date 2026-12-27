'use strict';

const SECOES = {
  painel: {
    titulo: 'Fluxo de caixa',
    descricao: 'Saldo, pendências e previsão.',
  },
  analises: {
    titulo: 'Análises',
    descricao: 'Resultado do ano.',
  },
  orcamentos: {
    titulo: 'Orçamentos',
    descricao: 'Preço mínimo, situação e PDF.',
  },
  servicos: {
    titulo: 'Serviços',
    descricao: 'Execução, custos e lucro.',
  },
  aReceber: {
    titulo: 'A receber',
    descricao: 'Parcelas dos serviços.',
  },
  contasAPagar: {
    titulo: 'A pagar',
    descricao: 'Despesas fora do custo dos serviços.',
  },
  contas: {
    titulo: 'Contas',
    descricao: 'Saldos, conciliação e transferências.',
  },
  retiradas: {
    titulo: 'Retiradas',
    descricao: 'Lucro destinado e pago aos sócios.',
  },
  clientes: {
    titulo: 'Clientes',
    descricao: 'Contatos e orçamentos de cada cliente.',
  },
  pecasEServicos: {
    titulo: 'Peças e serviços',
    descricao: 'Tipos usados nos itens dos orçamentos.',
  },
  configuracoes: {
    titulo: 'Configurações',
    descricao: 'Aparência e dados da empresa.',
  },
  backup: {
    titulo: 'Backup',
    descricao: 'Cópias de segurança e restauração.',
  },
};

/** Usados até os sócios serem cadastrados em Configurações. */
const SOCIOS_INICIAIS = ['Sócio 1', 'Sócio 2'];

const SITUACOES_DO_SERVICO = [
  'A iniciar',
  'Material comprado',
  'Execução agendada',
  'Concluído',
  'Cancelado',
];

const SITUACOES_DO_ORCAMENTO = ['Em orçamento', 'Enviado', 'Fechado', 'Cancelado', 'Perdido'];

/** Fases do orçamento que virou serviço. Calculadas em faseDoServico, não são gravadas. */
const FASES_DO_SERVICO = ['Em execução', 'A receber', 'Finalizado'];

const FORMAS_DE_PAGAMENTO = ['Pix', 'Dinheiro', 'Cartão', 'A definir', 'Transferência', 'Boleto', 'Outro'];

const MAXIMO_DE_PARCELAS = 12;

/** 'À vista', 'Sinal + 50%', '2x' até '12x'. */
const CONDICOES_DE_RECEBIMENTO = [
  'À vista',
  'Sinal + 50%',
  ...Array.from({ length: MAXIMO_DE_PARCELAS - 1 }, (_, posicao) => `${posicao + 2}x`),
];

const PERCENTUAIS_DA_EMPRESA = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const PERCENTUAIS_DO_SOCIO = [10, 20, 25, 30, 33.3, 40, 50, 60, 70, 75, 80, 90, 100];

/** Na mesma ordem de registro.custos. */
const NOMES_DOS_CUSTOS = ['Materiais', 'Mão de obra', 'Deslocamento', 'Outros custos'];

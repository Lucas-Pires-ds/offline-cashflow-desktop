// Roda na página, antes do aplicativo, no lugar de src/backend/api_desktop.py.
// Os dados gravados ficam em window.dadosGravados.
(() => {
  const diaRelativo = dias => {
    const data = new Date();
    data.setDate(data.getDate() + dias);
    return [
      data.getFullYear(),
      String(data.getMonth() + 1).padStart(2, '0'),
      String(data.getDate()).padStart(2, '0'),
    ].join('-');
  };

  const clientes = ['Residencial Horizonte', 'Marcenaria Casa do Lago', 'Ateliê Ipê', 'Clínica Jardim Norte'];
  const trabalhos = [
    'Troca do painel frontal',
    'Montagem da recepção',
    'Balcão sob medida para recepção',
    'Manutenção do letreiro',
  ];
  // dia e vencimento são contados a partir de hoje
  const vendas = [
    { valor: 485000, custo: 128000, dia: -5, vencimento: -4, recebido: 200000 },
    { valor: 320000, custo: 76000, dia: -1, vencimento: -1, recebido: 30000 },
    { valor: 615000, custo: 181000, dia: 4, vencimento: 0, recebido: 80000 },
    { valor: 280000, custo: 98000, dia: 11, vencimento: 5, recebido: 0 },
  ];

  const criarOrcamento = (venda, i) => ({
    id: `Q-000${i + 1}`,
    cliente: `C-000${i + 1}`,
    descricao: trabalhos[i],
    data: diaRelativo(-12 + i),
    valor: venda.valor,
    custos: [venda.custo, 0, 0, 0],
    margem: 25,
    situacao: 'Fechado',
  });

  // Só a primeira das duas parcelas pode ter um recebimento.
  const criarParcelas = (venda, i) => {
    const recebimento = {
      valor: venda.recebido,
      data: diaRelativo(-7),
      conta: 'A-0001',
      forma: 'Pix',
    };
    return [
      {
        valor: venda.valor / 2,
        vencimento: diaRelativo(venda.vencimento),
        recebimentos: venda.recebido ? [recebimento] : [],
      },
      { valor: venda.valor / 2, vencimento: diaRelativo(16 + i * 3), recebimentos: [] },
    ];
  };

  const criarServico = (venda, i) => ({
    id: `S-000${i + 1}`,
    orcamento: `Q-000${i + 1}`,
    cliente: `C-000${i + 1}`,
    descricao: trabalhos[i],
    data: diaRelativo(venda.dia),
    valor: venda.valor,
    custos: [venda.custo, 0, 0, 0],
    margem: 25,
    situacao: i < 2 ? 'Concluído' : 'Execução agendada',
    conta: 'A-0001',
    percentualEmpresa: 70,
    percentualPrimeiroSocio: 50,
    condicaoRecebimento: '2x',
    parcelas: criarParcelas(venda, i),
  });

  window.dadosGravados = {
    versao: 2,
    empresa: 'Ateliê Exemplo',
    socios: ['Marina', 'Rafael'],
    proximosCodigos: { q: 5, s: 5, c: 5, a: 3, w: 2, p: 1, m: 1 },
    contasAPagar: [],
    movimentacoes: [],
    retiradas: [
      {
        id: 'W-0001',
        socio: 'Marina',
        data: diaRelativo(-1),
        mesReferencia: diaRelativo(0).slice(0, 7),
        conta: 'A-0001',
        valor: 28000,
      },
    ],
    clientes: clientes.map((nome, i) => ({
      id: `C-000${i + 1}`,
      nome,
      telefone: '',
      cidade: '',
      observacoes: '',
    })),
    contas: [
      {
        id: 'A-0001',
        nome: 'Conta principal',
        saldoInicial: 420000,
        dataSaldoInicial: diaRelativo(-60),
        saldoExtrato: 550000,
      },
      {
        id: 'A-0002',
        nome: 'Caixa da oficina',
        saldoInicial: 120000,
        dataSaldoInicial: diaRelativo(-60),
        saldoExtrato: null,
      },
    ],
    orcamentos: vendas.map(criarOrcamento),
    servicos: vendas.map(criarServico),
  };

  let revisao = 0;
  const sucesso = valor => ({ ok: true, valor });

  window.pywebview = {
    api: {
      obter_estado: () => sucesso({ dados: structuredClone(window.dadosGravados), revisao, recuperacao: '' }),
      salvar: (dados, revisaoEsperada) => {
        if (revisaoEsperada !== revisao) return { ok: false, erro: 'A revisão mudou.' };
        window.dadosGravados = structuredClone(dados);
        revisao++;
        return sucesso(revisao);
      },
      salvar_tema: tema => {
        window.temaGravado = tema;
        return sucesso(null);
      },
      situacao_das_copias: () =>
        sucesso({
          pasta: 'OneDrive\\Backups-OfflineCashflow',
          ultima: { salva_em: new Date().toISOString() },
          erro: '',
          ha_alteracoes: false,
          local: 'C:\\Dados\\cashflow.sqlite3',
        }),
    },
  };
})();

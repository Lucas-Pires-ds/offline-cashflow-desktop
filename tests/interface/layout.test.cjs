const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const {
  abrirNavegador,
  abrirAplicativo,
  capturar,
  botao,
  irPara,
  fecharJanela,
} = require('../support/navegador.cjs');

const LARGURAS = [1440, 1280, 1024, 820, 768, 390, 320];
const LARGURAS_CAPTURADAS = [1440, 1024, 390];

let navegador, pagina, conferirErros;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1440,
    altura: 960,
    espera: 30000,
  }));
});
after(() => navegador?.close());

const larguraDoConteudo = () => pagina.evaluate(() => document.documentElement.scrollWidth);

test('o painel cabe em todas as larguras', async () => {
  await pagina.getByRole('heading', { name: 'Fluxo de caixa', exact: true }).waitFor();
  await pagina.evaluate(() => document.fonts.ready);
  for (const largura of LARGURAS) {
    await pagina.setViewportSize({ width: largura, height: largura >= 700 ? 920 : 844 });
    assert.equal(await larguraDoConteudo(), largura, `Painel: conteúdo cortado em ${largura}px`);
    const saldo = pagina.getByRole('heading', { name: 'Disponível da empresa', exact: true });
    assert.equal(await saldo.isVisible(), true);
    if (LARGURAS_CAPTURADAS.includes(largura)) {
      await capturar(pagina, `painel-${largura}`, { fullPage: true });
    }
  }
});

test('as tabelas do painel aparecem inteiras, sem rolar para o lado', async () => {
  const tamanho = pagina.viewportSize();
  for (const largura of [1366, 1280, 1240, 1200, 1100, 1000, 820]) {
    await pagina.setViewportSize({ width: largura, height: 900 });
    const cortadas = await pagina
      .locator('.area-do-caixa .tabela-rolagem')
      .evaluateAll(tabelas => tabelas.filter(tabela => tabela.scrollWidth > tabela.clientWidth).length);
    assert.equal(cortadas, 0, `largura de ${largura}px`);
  }
  await pagina.setViewportSize(tamanho);
});

test('o menu cabe sem rolar nas alturas comuns de notebook', async () => {
  const tamanho = pagina.viewportSize();
  for (const altura of [697, 720, 768, 800, 801, 900]) {
    await pagina.setViewportSize({ width: 1366, height: altura });
    const sobra = await pagina.locator('aside').evaluate(menu => menu.scrollHeight - menu.clientHeight);
    assert.equal(sobra, 0, `altura de ${altura}px`);
  }
  await pagina.setViewportSize(tamanho);
});

test('o menu de telas estreitas abre, navega e fecha', async () => {
  await botao(pagina, 'Menu').click();
  await irPara(pagina, 'Orçamentos');
  assert.equal(await botao(pagina, 'Menu').getAttribute('aria-expanded'), 'false');
  assert.equal(await larguraDoConteudo(), 320);
});

test('a busca ignora acentos', async () => {
  await pagina.getByRole('searchbox').fill('Atelie');
  assert.equal(await pagina.getByRole('rowheader').count(), 1);
  await pagina.setViewportSize({ width: 1440, height: 960 });
  await pagina.getByRole('searchbox').fill('');
  await capturar(pagina, 'orcamentos');
});

test('os prazos e o movimento do mês batem com os saldos do caixa', async () => {
  await irPara(pagina, 'Fluxo de caixa');
  const contas = await pagina.evaluate(() => {
    const resultado = calcularCaixa(estado, hoje);
    const faixas = agruparPorPrazo(resultado);
    const movimentos = listarMovimentos(estado, hoje);
    const saldosIniciais = somar(
      estado.contas.filter(conta => conta.dataSaldoInicial <= hoje),
      conta => conta.saldoInicial,
    );
    const custosFuturos = somar(
      estado.servicos.filter(servico => estaAtivo(servico) && servico.data > hoje),
      calcularCusto,
    );
    return {
      aReceber: [somar(faixas, faixa => faixa.aReceber), resultado.aReceber],
      aPagar: [
        somar(faixas, faixa => faixa.aPagar),
        custosFuturos + somar(listarDespesasEmAberto(estado), faltaPagar),
      ],
      saldo: [saldosIniciais + somar(movimentos, movimento => movimento.valor), resultado.saldo],
      atrasado: [faixas[0].aReceber, resultado.vencido],
    };
  });

  // O dia 30 entra na faixa "8 a 30 dias" e na previsão.
  const noDia30 = await pagina.evaluate(() => {
    const dados = structuredClone(estado);
    const parcela = dados.servicos.flatMap(servico => servico.parcelas).find(item => calcularSaldo(item) > 0);
    parcela.vencimento = somarDias(30, hoje);
    delete parcela.vencimentoRevisado;
    const resultado = calcularCaixa(dados, hoje);
    const faixas = agruparPorPrazo(resultado).slice(0, 3);
    const previsao = preverSaldo(resultado);
    return {
      ultimoDia: previsao.at(-1).dia,
      entradas: [somar(previsao, ponto => ponto.entradas), somar(faixas, faixa => faixa.aReceber)],
    };
  });
  assert.equal(noDia30.ultimoDia, 30);
  assert.equal(noDia30.entradas[0], noDia30.entradas[1]);
  for (const [nome, [calculado, esperado]] of Object.entries(contas)) {
    assert.equal(calculado, esperado, nome);
  }

  const atencao = pagina.getByRole('region', { name: 'Precisa de atenção' });
  await atencao.getByText('2 parcelas em atraso', { exact: true }).waitFor();
  await botao(atencao, 'Ver parcelas').click();
  await pagina.getByRole('heading', { name: 'A receber', exact: true }).waitFor();
  assert.equal(await pagina.getByLabel('Filtrar por situação').inputValue(), 'Em atraso');
  assert.equal(await pagina.getByRole('rowheader').count(), 2);
});

test('o recebimento mostra a prévia, grava e devolve o foco', async () => {
  const receber = botao(pagina, 'Receber').first();
  const janela = pagina.getByRole('dialog');
  await receber.focus();
  await pagina.keyboard.press('Enter');
  await janela.getByRole('heading', { name: 'Registrar recebimento', exact: true }).waitFor();
  await pagina.keyboard.press('Escape');
  assert.equal(await receber.evaluate(elemento => elemento === document.activeElement), true);

  await receber.click();
  await janela.getByLabel('Valor recebido').fill('150');
  await janela.getByText('Saldo após este recebimento: R$ 275,00.').waitFor();
  await janela.getByLabel('Conta de entrada').selectOption('A-0001');
  await janela.getByLabel('Forma de pagamento').selectOption('Pix');
  await capturar(pagina, 'recebimento');
  await botao(janela, 'Registrar recebimento').click();
  await pagina.getByText('Recebimento registrado.', { exact: true }).waitFor();
  const gravado = await pagina.evaluate(
    () => dadosGravados.servicos[0].parcelas[0].recebimentos.at(-1).valor,
  );
  assert.equal(gravado, 15000);
});

test('a previsão e a página de backup abrem', async () => {
  await irPara(pagina, 'Fluxo de caixa');
  await pagina.getByText('Ver a previsão dia a dia', { exact: true }).click();
  await pagina.getByRole('columnheader', { name: 'Saldo previsto', exact: true }).waitFor();

  const linhas = pagina.locator('.previsao tbody tr');
  const ultimoSaldo = await linhas.last().locator('td').last().innerText();
  const previsto = pagina
    .locator('.indicador')
    .filter({ has: pagina.getByRole('heading', { name: 'Previsto em 30 dias', exact: true }) });
  assert.equal(await previsto.locator('.indicador-valor').innerText(), ultimoSaldo);

  const dias = pagina.locator('.grafico-dia');
  assert.equal(await dias.count(), await linhas.count());
  const detalhe = dias.first().locator('.grafico-detalhe');
  assert.equal(await detalhe.isVisible(), false);
  await dias.first().hover();
  assert.equal(await detalhe.isVisible(), true);
  assert.match(await detalhe.innerText(), /^Hoje, \d{2}\/\d{2}/);
  await capturar(pagina, 'previsao');
  await irPara(pagina, 'Backup');
  await pagina.getByText('Pasta de destino', { exact: true }).waitFor();
  await capturar(pagina, 'backup');
});

test('clicar no título de uma coluna ordena, inverte e, na terceira vez, volta à ordem original', async () => {
  await pagina.setViewportSize({ width: 1280, height: 800 });
  await irPara(pagina, 'Serviços');
  const titulo = nome => pagina.getByRole('columnheader', { name: nome, exact: true });
  const ordenarPor = nome => botao(titulo(nome), nome).click();
  // O R$ vem seguido de um espaço especial.
  const valores = async nome =>
    (await pagina.locator(`td[data-titulo="${nome}"]`).allInnerTexts()).map(texto =>
      texto.replaceAll('\u00a0', ' '),
    );
  const vendas = ['R$ 2.800,00', 'R$ 3.200,00', 'R$ 4.850,00', 'R$ 6.150,00'];
  const ordemOriginal = await valores('Venda');

  await ordenarPor('Venda');
  assert.deepEqual(await valores('Venda'), vendas);
  assert.equal(await titulo('Venda').getAttribute('aria-sort'), 'ascending');
  await ordenarPor('Venda');
  assert.deepEqual(await valores('Venda'), vendas.toReversed());
  assert.equal(await titulo('Venda').getAttribute('aria-sort'), 'descending');
  await ordenarPor('Venda');
  assert.deepEqual(await valores('Venda'), ordemOriginal);
  assert.equal(await titulo('Venda').getAttribute('aria-sort'), null);

  // As datas seguem o calendário, e não a ordem do texto.
  await ordenarPor('Data');
  const datas = (await valores('Data')).map(data => data.split('/').reverse().join('-'));
  assert.deepEqual(datas, datas.toSorted());
  assert.equal(await titulo('Venda').getAttribute('aria-sort'), null);

  await irPara(pagina, 'Clientes');
  await irPara(pagina, 'Serviços');
  assert.equal(await titulo('Data').getAttribute('aria-sort'), 'ascending');
  assert.equal(await titulo('Ações').getByRole('button').count(), 0);
});

test('a soma das parcelas que não bate com o serviço vira pendência', async () => {
  await pagina.evaluate(() => {
    estado.servicos[1].parcelas[1].valor += 500;
    desenharTela();
  });
  const linha = pagina.getByRole('row').filter({ hasText: 'Marcenaria Casa do Lago' });
  assert.equal(await linha.locator('[data-titulo="Pendências"]').innerText(), 'Conferir parcelas');
  assert.match(await linha.locator('.pendencias').getAttribute('data-dica'), /As parcelas somam/);
});

test('um serviço que já recebeu dinheiro não volta a ficar incompleto', async () => {
  await irPara(pagina, 'Serviços');
  const [cliente, antes] = await pagina.evaluate(() => {
    const comRecebimento = estado.servicos.find(
      servico => !servico.cadastroPendente && servico.parcelas.some(parcela => parcela.recebimentos.length),
    );
    return [nomeFormatadoDoCliente(comRecebimento), JSON.stringify(dadosGravados)];
  });
  const janela = pagina.getByRole('dialog');
  await botao(pagina.getByRole('row').filter({ hasText: cliente }), 'Editar').click();
  await janela.getByLabel('Data do serviço', { exact: true }).fill('');
  await botao(janela, 'Salvar serviço').click();
  await janela
    .getByText('Este serviço já tem recebimentos. Para salvar, informe data do serviço.', { exact: true })
    .waitFor();
  await fecharJanela(pagina);
  assert.equal(await pagina.evaluate(() => JSON.stringify(dadosGravados)), antes);
});

test('trocar a condição de recebimento refaz as parcelas que não têm recebimento', async () => {
  const [semRecebimento, comRecebimento] = await pagina.evaluate(() => {
    const ativos = estado.servicos.filter(servico => estaAtivo(servico) && servico.parcelas.length);
    const recebeu = servico => servico.parcelas.some(parcela => parcela.recebimentos.length);
    return [ativos.find(servico => !recebeu(servico)), ativos.find(recebeu)].map(servico => ({
      id: servico.id,
      cliente: nomeFormatadoDoCliente(servico),
      valor: servico.valor,
    }));
  });
  const janela = pagina.getByRole('dialog');
  const condicao = janela.getByLabel('Condição de recebimento', { exact: true });
  const parcelasDe = id =>
    pagina.evaluate(codigo => buscarPorId(dadosGravados.servicos, codigo).parcelas, id);

  await botao(pagina.getByRole('row').filter({ hasText: semRecebimento.cliente }), 'Editar').click();
  await condicao.selectOption('3x');
  await botao(janela, 'Salvar serviço').click();
  await pagina
    .getByText('Serviço atualizado. As parcelas foram refeitas.', {
      exact: true,
    })
    .waitFor();
  const refeitas = await parcelasDe(semRecebimento.id);
  assert.deepEqual(
    refeitas.map(parcela => parcela.condicao),
    ['3x', '3x', '3x'],
  );
  assert.equal(
    refeitas.reduce((soma, parcela) => soma + parcela.valor, 0),
    semRecebimento.valor,
  );

  const antes = await parcelasDe(comRecebimento.id);
  await botao(pagina.getByRole('row').filter({ hasText: comRecebimento.cliente }), 'Editar').click();
  await condicao.selectOption('À vista');
  await botao(janela, 'Salvar serviço').click();
  await janela.getByText(/^Estorne os recebimentos antes de trocar a condição/).waitFor();
  await fecharJanela(pagina);
  assert.deepEqual(await parcelasDe(comRecebimento.id), antes);
});

test('a lista de orçamentos mostra a fase do serviço', async () => {
  const fases = await pagina.evaluate(() => {
    const parcela = (valor, recebido) => ({
      valor,
      vencimento: hoje,
      recebimentos: recebido ? [{ valor: recebido }] : [],
    });
    const servicos = [
      { situacao: 'A iniciar', parcelas: [] },
      { situacao: 'Execução agendada', parcelas: [parcela(100, 100)] },
      { situacao: 'Concluído', parcelas: [] },
      { situacao: 'Concluído', parcelas: [parcela(100, 100), parcela(100, 40)] },
      { situacao: 'Concluído', parcelas: [parcela(100, 100)] },
      { situacao: 'Cancelado', parcelas: [parcela(100, 0)] },
    ];
    return servicos.map(faseDoServico);
  });
  assert.deepEqual(fases, [
    'Em execução',
    'Em execução',
    'A receber',
    'A receber',
    'Finalizado',
    'Cancelado',
  ]);

  await irPara(pagina, 'Orçamentos');
  const situacoes = await pagina.locator('td[data-titulo="Situação"]').allInnerTexts();
  const esperadas = await pagina.evaluate(() => estado.orcamentos.map(situacaoDoOrcamento).sort());
  assert.deepEqual(situacoes.toSorted(), esperadas);
  assert.ok(situacoes.some(situacao => ['Em execução', 'A receber', 'Finalizado'].includes(situacao)));
  const opcoes = await pagina.getByLabel('Filtrar por situação').locator('option').allInnerTexts();
  assert.deepEqual(opcoes, [
    'Todas as situações',
    'Em orçamento',
    'Enviado',
    'Fechado',
    'Cancelado',
    'Perdido',
    'Em execução',
    'A receber',
    'Finalizado',
    'Fechados com pendências',
  ]);
});

test('os itens e o valor são alterados no serviço, e o orçamento fica como foi proposto', async () => {
  const [semRecebimento, comRecebimento] = await pagina.evaluate(() => {
    const ativos = estado.servicos.filter(servico => estaAtivo(servico) && servico.parcelas.length);
    const recebeu = servico => servico.parcelas.some(parcela => parcela.recebimentos.length);
    return [ativos.find(servico => !recebeu(servico)), ativos.find(recebeu)].map(servico => ({
      id: servico.id,
      cliente: nomeFormatadoDoCliente(servico),
      valor: servico.valor,
      recebido: somar(servico.parcelas, calcularRecebido),
    }));
  });
  // Só guarda o que a tela pediu ao Python.
  await pagina.evaluate(() => {
    window.pdfsPedidos = [];
    window.pywebview.api.gerar_pdf = dados => {
      window.pdfsPedidos.push(dados);
      return { ok: true, valor: 'Proposta.pdf' };
    };
  });
  const janela = pagina.getByRole('dialog');
  const emReais = centavos => (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const gravado = id =>
    pagina.evaluate(codigo => {
      const servico = buscarPorId(dadosGravados.servicos, codigo);
      return {
        valor: servico.valor,
        itens: servico.itens,
        parcelas: servico.parcelas.map(parcela => parcela.valor),
        orcamento: buscarPorId(dadosGravados.orcamentos, servico.orcamento).valor,
      };
    }, id);
  const esperarValor = (id, valor) =>
    pagina.waitForFunction(
      ([codigo, esperado]) => buscarPorId(dadosGravados.servicos, codigo).valor === esperado,
      [id, valor],
    );
  const abrirItens = async cliente => {
    await irPara(pagina, 'Serviços');
    await botao(pagina.getByRole('row').filter({ hasText: cliente }), 'Editar').click();
    await janela.getByText('Itens e valor do serviço', { exact: true }).click();
  };

  // Sem recebimento: o valor novo refaz as parcelas.
  await abrirItens(semRecebimento.cliente);
  await janela.getByLabel('Valor (R$)', { exact: true }).fill('7.000,00');
  await janela
    .locator('#itens-total')
    .getByText(/7\.000,00/)
    .waitFor();
  await botao(janela, 'Gerar PDF').click();
  await janela.getByText(/^PDF salvo como/).waitFor();
  const [pedido, hoje] = await pagina.evaluate(() => [window.pdfsPedidos.at(-1), hoje]);
  assert.deepEqual(
    [pedido.cliente, pedido.data, pedido.valor, pedido.itens.length],
    [semRecebimento.cliente, hoje, 700000, 1],
  );
  await botao(janela, 'Salvar serviço').click();
  await esperarValor(semRecebimento.id, 700000);
  const refeito = await gravado(semRecebimento.id);
  assert.equal(refeito.itens[0].centavos, 700000);
  assert.equal(
    refeito.parcelas.reduce((soma, valor) => soma + valor, 0),
    700000,
  );
  assert.equal(refeito.orcamento, semRecebimento.valor);

  // Com recebimento: a diferença vai para a última parcela em aberto.
  const antes = await gravado(comRecebimento.id);
  await abrirItens(comRecebimento.cliente);
  await janela.getByLabel('Valor (R$)', { exact: true }).fill(emReais(comRecebimento.valor + 50000));
  await botao(janela, 'Salvar serviço').click();
  await esperarValor(comRecebimento.id, comRecebimento.valor + 50000);
  await pagina.getByText(/A diferença foi para as parcelas em aberto/).waitFor();
  const ajustado = await gravado(comRecebimento.id);
  assert.deepEqual(ajustado.parcelas, [...antes.parcelas.slice(0, -1), antes.parcelas.at(-1) + 50000]);

  await abrirItens(comRecebimento.cliente);
  await janela.getByLabel('Valor (R$)', { exact: true }).fill(emReais(comRecebimento.recebido - 100));
  await botao(janela, 'Salvar serviço').click();
  await janela.getByText(/não pode ficar menor do que o já recebido/).waitFor();
  await fecharJanela(pagina);
  assert.deepEqual(await gravado(comRecebimento.id), ajustado);

  const ajustes = await pagina.evaluate(() => {
    const parcela = (valor, recebido = 0) => ({
      valor,
      vencimento: hoje,
      origem: 'Automático',
      recebimentos: recebido ? [{ valor: recebido }] : [],
    });
    const casos = [
      { valor: 300, parcelas: [parcela(100, 100), parcela(100)] },
      { valor: 300, parcelas: [parcela(100, 100), parcela(100, 100)] },
      { valor: 150, parcelas: [parcela(100, 100), parcela(100)] },
      { valor: 100, parcelas: [parcela(100, 100), parcela(100)] },
      { valor: 120, parcelas: [parcela(100, 100), parcela(100, 40)] },
    ];
    return casos.map(servico => {
      const coube = ajustarParcelasAoValor({ ...servico, data: hoje, condicaoRecebimento: '2x' });
      return [coube, servico.valor];
    });
  });
  assert.deepEqual(
    ajustes.map(([coube]) => coube),
    [true, true, true, true, false],
  );
});

test('as listas principais aparecem de 25 em 25, e a busca volta para a primeira página', async () => {
  await pagina.evaluate(() => {
    for (let numero = 1; numero <= 30; numero++) {
      const codigo = String(numero).padStart(2, '0');
      estado.clientes.push({
        id: `C-90${codigo}`,
        nome: `Cliente de teste ${codigo}`,
        telefone: '',
        cidade: '',
      });
    }
  });
  await irPara(pagina, 'Clientes');
  const linhas = pagina.locator('tbody tr');
  const contagem = () => pagina.locator('.paginas-da-tabela [role="status"]').innerText();
  assert.equal(await linhas.count(), 25);
  assert.equal(await contagem(), '1 a 25 de 34');

  await botao(pagina, 'Próxima página').click();
  assert.equal(await linhas.count(), 9);
  assert.equal(await contagem(), '26 a 34 de 34');

  await pagina.getByRole('searchbox').fill('teste');
  assert.equal(await contagem(), '1 a 25 de 30');
  // "teste 0" encontra de 01 a 09 e também o 10, o 20 e o 30.
  await pagina.getByRole('searchbox').fill('teste 0');
  assert.equal(await linhas.count(), 12);
  assert.equal(await botao(pagina, 'Próxima página').count(), 0);
  await pagina.getByRole('searchbox').fill('');

  for (const nome of ['A pagar', 'A receber', 'Orçamentos', 'Serviços']) {
    await irPara(pagina, nome);
    const filtro = pagina.getByLabel('Filtrar por situação');
    assert.equal(await filtro.locator('option').first().innerText(), 'Todas as situações', nome);
    if (nome === 'A pagar') assert.equal(await filtro.inputValue(), 'Em aberto');
  }
});

test('nenhum erro de JavaScript', () => conferirErros());

const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const {
  abrirNavegador,
  abrirAplicativo,
  capturar,
  botao,
  irPara,
  fecharJanela: descartarJanela,
} = require('../support/navegador.cjs');

const CLIENTES = ['Ateliê Ipê', 'Clínica Jardim Norte', 'Marcenaria Casa do Lago', 'Residencial Horizonte'];

let navegador, pagina, janela, conferirErros;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1280,
    altura: 720,
    espera: 6500,
  }));
  janela = pagina.getByRole('dialog');
});
after(() => navegador?.close());

const campo = rotulo => janela.getByLabel(rotulo, { exact: true });
const janelaComTitulo = titulo => pagina.getByRole('dialog', { name: titulo });
const linhaCom = texto => pagina.getByRole('row').filter({ hasText: texto });
const celula = (linha, coluna) => linha.locator(`[data-titulo="${coluna}"]`);
const alinhamento = elemento => elemento.evaluate(alvo => getComputedStyle(alvo).textAlign);
const temFoco = elemento => elemento.evaluate(alvo => alvo === document.activeElement);
const mostrarSecao = titulo => janela.getByText(titulo, { exact: true }).click();
const fecharJanela = () => descartarJanela(pagina);
const desfazer = () => botao(pagina, 'Desfazer').click();
const aviso = texto => pagina.getByText(texto, { exact: true }).waitFor();
const coluna = nome => pagina.getByRole('columnheader', { name: nome, exact: true }).waitFor();
const larguraDoMenu = () => pagina.locator('aside').evaluate(menu => menu.offsetWidth);

const clienteNovo = () => linhaCom('Cliente Fictício');
const propostaEmTexto = () => linhaCom('Proposta em Texto');
const editor = () => janelaComTitulo('Editar orçamento');
const painelDeDetalhes = () => pagina.locator('#painel-de-detalhes');
const linhasDeItem = () => editor().locator('.item');

test('os dois quadros do painel ficam alinhados', async () => {
  const quadros = await pagina.evaluate(() =>
    [...document.querySelectorAll('.area-do-caixa > section')].map(quadro => {
      const { x, y, width, height } = quadro.getBoundingClientRect();
      const titulo = quadro.querySelector('h2').getBoundingClientRect().y;
      const divisoria = quadro.querySelector('.quadro-titulo').getBoundingClientRect().bottom;
      return { x, y, width, height, titulo, divisoria };
    }),
  );
  for (const medida of ['y', 'width', 'height', 'titulo', 'divisoria']) {
    // A largura da janela pode deixar frações de pixel.
    assert.ok(Math.abs(quadros[0][medida] - quadros[1][medida]) < 0.5, medida);
  }
  await capturar(pagina, 'painel-notebook');
});

test('o menu continua recolhido ao trocar de página', async () => {
  await botao(pagina, 'Recolher menu').click();
  assert.equal(await larguraDoMenu(), 62);
  assert.equal(await botao(pagina, 'Expandir menu').getAttribute('aria-expanded'), 'false');
  await irPara(pagina, 'Clientes');
  assert.equal(await larguraDoMenu(), 62);
  assert.deepEqual(await pagina.getByRole('rowheader').allTextContents(), CLIENTES);

  const dica = pagina.locator('#dica-do-menu');
  await botao(pagina.getByRole('navigation'), 'Serviços').hover();
  assert.equal(await dica.innerText(), 'Serviços');
  await pagina.locator('h1').hover();
  assert.equal(await dica.isVisible(), false);

  await botao(pagina, 'Expandir menu').click();
  assert.equal(await botao(pagina, 'Recolher menu').getAttribute('aria-expanded'), 'true');
});

test('o menu tem cinco grupos e mostra a situação do backup', async () => {
  const menu = pagina.getByRole('navigation');
  const grupos = await menu
    .getByRole('group')
    .evaluateAll(lista => lista.map(grupo => grupo.getAttribute('aria-label')));
  assert.deepEqual(grupos, ['Visão geral', 'Operação', 'Financeiro', 'Cadastros', 'Sistema']);

  const resumo = botao(menu, 'Backup').locator('small');
  assert.match(await resumo.innerText(), /^Feito hoje, \d{2}:\d{2}$/);

  const [semPasta, comFalha] = await pagina.evaluate(() => {
    const original = situacaoDasCopias;
    const textoCom = situacao => {
      situacaoDasCopias = situacao;
      atualizarBackupNoMenu();
      return document.querySelector('#menu .com-alerta small')?.textContent;
    };
    const textos = [
      textoCom({ pasta: '', ultima: {}, erro: '' }),
      textoCom({ pasta: 'Pasta', ultima: {}, erro: 'A pasta não está disponível.' }),
    ];
    situacaoDasCopias = original;
    atualizarBackupNoMenu();
    return textos;
  });
  assert.deepEqual([semPasta, comFalha], ['Sem pasta escolhida', 'Com falha']);
  assert.equal(await menu.locator('.com-alerta').count(), 0);
});

test('o orçamento novo abre com cliente, dados e itens à vista e a prévia vazia', async () => {
  await irPara(pagina, 'Orçamentos');
  await botao(pagina, 'Novo orçamento').click();
  const abertas = await janela.locator('details[open] > summary').allInnerTexts();
  assert.deepEqual(abertas, ['Cliente', 'Dados do orçamento', 'Itens do orçamento']);
  assert.equal(await temFoco(campo('Nome do cliente')), true);
  assert.equal(await janela.locator('input[type="tel"]').count(), 0);
  assert.equal(await janela.locator('.janela-topo #itens-total').count(), 1);
  assert.equal(await janela.getByRole('button', { name: 'Excluir orçamento' }).count(), 0);
  await janela.locator('#previa').getByText('Cliente a definir').waitFor();

  await pagina.setViewportSize({ width: 820, height: 720 });
  const alternarPrevia = botao(janela, 'Resumo do orçamento');
  await alternarPrevia.click();
  assert.equal(await janela.locator('#previa-conteudo').isVisible(), true);
  await alternarPrevia.click();
  await pagina.setViewportSize({ width: 1280, height: 720 });
  await capturar(pagina, 'novo-orcamento');

  const sugestoes = await janela
    .locator('datalist option')
    .evaluateAll(opcoes => opcoes.map(opcao => opcao.value));
  assert.deepEqual(sugestoes, CLIENTES);
});

test('um campo obrigatório em branco abre a sua seção', async () => {
  await mostrarSecao('Cliente');
  assert.equal(await campo('Nome do cliente').isVisible(), false);
  await botao(janela, 'Salvar orçamento').click();
  assert.equal(await campo('Nome do cliente').isVisible(), true);
  await campo('Nome do cliente').fill('Cliente Fictício');
  await janela.locator('#previa').getByText('Cliente Fictício', { exact: true }).waitFor();
  await mostrarSecao('Cliente');
  assert.equal(await campo('Nome do cliente').isVisible(), false);

  assert.equal(await campo('Data do orçamento').isVisible(), true);
  assert.equal(await campo('Data do orçamento').getAttribute('placeholder'), 'dd/mm/aaaa');
  // Só o leitor de tela lê o formato.
  assert.equal(await janela.locator('small#formato-data').count(), 0);
  assert.equal(await janela.locator('span#formato-data').count(), 1);
  await mostrarSecao('Dados do orçamento');
  assert.equal(await campo('Data do orçamento').isVisible(), false);

  await botao(janela, 'Salvar orçamento').click();
  await pagina.getByRole('rowheader', { name: /Cliente Fictício/ }).waitFor();
});

test('a lista de orçamentos separa situação e pendências', async () => {
  await pagina.evaluate(() => {
    const completo = {
      ...estado.orcamentos[0],
      id: 'Q-0900',
      cliente: '',
      nomeCliente: 'Proposta Completa',
    };
    const pendente = {
      ...completo,
      id: 'Q-0901',
      nomeCliente: 'Proposta Pendente',
      descricao: '',
      valor: null,
    };
    estado.orcamentos.push(completo, pendente);
    desenharTela();
  });
  for (const nome of ['Pendências', 'Cliente', 'Serviço', 'Data', 'Situação', 'Ações']) {
    await coluna(nome);
  }

  const pendente = linhaCom('Proposta Pendente');
  assert.equal(await celula(pendente, 'Situação').innerText(), 'Fechado');
  // Não estar fechado aparece só na dica do botão: a coluna Situação já mostra.
  assert.equal(await celula(clienteNovo(), 'Pendências').innerText(), 'Faltam 4 dados');
  assert.equal(
    await botao(clienteNovo(), 'Criar serviço').getAttribute('data-dica'),
    'Orçamento não fechado. Faltam descrição do serviço, valor orçado, custos e margem',
  );

  assert.equal(await celula(pendente, 'Pendências').innerText(), 'Faltam 2 dados');
  assert.equal(
    await pendente.locator('.pendencias').getAttribute('data-dica'),
    'Faltam descrição do serviço e valor orçado',
  );
  for (const nome of ['Serviço', 'Data', 'Situação', 'Ações', 'Valor orçado']) {
    assert.equal(await alinhamento(celula(pendente, nome)), 'center');
  }
  assert.equal(await alinhamento(celula(pendente, 'Pendências')), 'center');
});

test('os botões do orçamento ficam lado a lado e seguem a ordem do teclado', async () => {
  const completo = linhaCom('Proposta Completa');
  const botoes = completo.locator('.acoes-da-linha .so-icone');
  const acoes = await botoes.evaluateAll(lista =>
    lista.map(item => {
      const { top, left } = item.getBoundingClientRect();
      return { nome: item.dataset.dica, top, left, temIcone: !!item.querySelector('svg') };
    }),
  );
  assert.deepEqual(
    acoes.map(acao => acao.nome),
    ['Gerar PDF', 'Editar', 'Excluir'],
  );
  assert.ok(acoes.every(acao => acao.temIcone && acao.top === acoes[0].top));
  assert.ok(acoes[0].left < acoes[1].left && acoes[1].left < acoes[2].left);

  await botoes.first().focus();
  await pagina.keyboard.press('Tab');
  assert.equal(await temFoco(botoes.nth(1)), true);
  await pagina.keyboard.press('Tab');
  assert.equal(await temFoco(botoes.last()), true);

  // Largura de um notebook comum.
  await pagina.setViewportSize({ width: 1366, height: 700 });
  const cabeNaTela = await pagina
    .locator('.tabela-rolagem')
    .evaluate(tabela => tabela.scrollWidth <= tabela.clientWidth);
  assert.equal(cabeNaTela, true);
  await capturar(pagina, 'icones-orcamentos');
  await pagina.setViewportSize({ width: 1280, height: 720 });

  assert.equal(await alinhamento(celula(completo, 'Serviço')), 'left');
  assert.equal(await celula(completo, 'Pendências').innerText(), '—');
  assert.equal(await botao(completo, 'Criar serviço').isEnabled(), true);
  assert.equal(await botao(linhaCom('Proposta Pendente'), 'Criar serviço').isDisabled(), true);
  await capturar(pagina, 'orcamentos-pendencias');
  await pagina.evaluate(() => {
    const deTeste = ['Q-0900', 'Q-0901'];
    estado.orcamentos = estado.orcamentos.filter(orcamento => !deTeste.includes(orcamento.id));
  });
});

test('a parcela recebida em parte mostra o valor, o que falta e as três ações na mesma linha', async () => {
  await irPara(pagina, 'A receber');
  // Parcela de R$ 2.425,00, vencida, com R$ 2.000,00 já recebidos.
  const linha = linhaCom('Residencial Horizonte').first();
  const semEspacoEspecial = async elemento => (await elemento.innerText()).replaceAll('\u00a0', ' ');
  assert.equal(await semEspacoEspecial(celula(linha, 'Valor')), 'R$ 2.425,00');
  assert.equal(await semEspacoEspecial(celula(linha, 'Falta receber')), 'R$ 425,00');
  assert.equal(await celula(linha, 'Situação').innerText(), 'Em atraso');

  const acoes = await linha.locator('.acoes-da-linha button').evaluateAll(lista =>
    lista.map(item => ({
      nome: item.textContent || item.dataset.dica,
      topo: item.getBoundingClientRect().top,
    })),
  );
  assert.deepEqual(
    acoes.map(acao => acao.nome),
    ['Histórico', 'Reagendar', 'Receber'],
  );
  assert.ok(acoes.every(acao => Math.abs(acao.topo - acoes[0].topo) < 4));
});

test('o cliente novo tem o telefone formatado e pode ser excluído enquanto não tem orçamento', async () => {
  await irPara(pagina, 'Clientes');
  await botao(pagina, 'Novo cliente').click();
  assert.equal(await temFoco(campo('Nome do cliente')), true);
  await campo('Nome do cliente').fill('Cliente Sem Orçamento');
  await campo('Telefone').pressSequentially('11987654321');
  assert.equal(await campo('Telefone').inputValue(), '(11) 98765-4321');
  await botao(janela, 'Salvar cliente').click();

  const novo = linhaCom('Cliente Sem Orçamento');
  assert.equal(await celula(novo, 'Telefone').innerText(), '(11) 98765-4321');
  assert.equal(await celula(novo, 'Orçamentos').innerText(), '—');

  await botao(novo, 'Excluir').click();
  await botao(janelaComTitulo('Excluir cliente?'), 'Excluir cliente').click();
  await aviso('Cliente excluído.');
  assert.equal(await novo.count(), 0);
  await desfazer();
  assert.equal(await novo.count(), 1);
  await botao(novo, 'Excluir').click();
  await botao(janelaComTitulo('Excluir cliente?'), 'Excluir cliente').click();
  await aviso('Cliente excluído.');

  const comOrcamento = linhaCom('Ateliê Ipê');
  assert.equal(await botao(comOrcamento, 'Excluir').isDisabled(), true);
  await botao(comOrcamento, 'Ver 1 orçamento de Ateliê Ipê').click();
  await pagina.getByText('Orçamentos de Ateliê Ipê', { exact: true }).waitFor();
  assert.equal(await pagina.getByRole('rowheader').count(), 1);
  await botao(pagina, 'Ver todos os orçamentos').click();
  assert.ok((await pagina.getByRole('rowheader').count()) > 1);
});

test('a contagem por cliente segue o código e, sem cadastro, o nome', async () => {
  const [contagens, umAUm] = await pagina.evaluate(() => {
    const [a, b] = estado.clientes;
    const orcamentos = [
      { cliente: a.id, nomeCliente: b.nome }, // o código vale mais que o nome
      { cliente: '', nomeCliente: ` ${a.nome.toUpperCase()} ` },
      { cliente: 'C-9999', nomeCliente: b.nome },
      { cliente: '', nomeCliente: 'Outra pessoa' },
    ];
    const contagem = contarRegistrosPorCliente({ clientes: [a, b], orcamentos, servicos: [orcamentos[2]] });
    const contar = cliente => orcamentos.filter(registro => pertenceAoCliente(registro, cliente)).length;
    return [[a, b].map(({ id }) => contagem.get(id)), [a, b].map(contar)];
  });
  assert.deepEqual(contagens, [
    { orcamentos: 2, servicos: 0 },
    { orcamentos: 1, servicos: 1 },
  ]);
  assert.deepEqual(umAUm, [2, 1]);
});

test('as seções dos cadastros abrem e fecham', async () => {
  await irPara(pagina, 'Clientes');
  await botao(pagina, 'Novo cliente').click();
  assert.equal(await campo('Telefone').isVisible(), true);
  await mostrarSecao('Identificação e contato');
  assert.equal(await campo('Nome do cliente').isVisible(), false);
  await botao(janela, 'Salvar cliente').click();
  assert.equal(await campo('Nome do cliente').isVisible(), true);
  await fecharJanela();

  await irPara(pagina, 'Contas');
  await pagina.evaluate(() => {
    estado.contas[0].nome = 'CONTA PRINCIPAL';
    desenharTela();
  });
  assert.match(await pagina.getByRole('rowheader').nth(1).innerText(), /^Conta Principal/);
  await botao(linhaCom('Conta Principal'), 'Editar').click();
  await mostrarSecao('Conta e saldo inicial');
  assert.equal(await campo('Data do saldo inicial').isVisible(), false);
  await fecharJanela();

  await irPara(pagina, 'Retiradas');
  await botao(pagina, 'Registrar retirada').click();
  await mostrarSecao('Dados da retirada');
  assert.equal(await campo('Data da retirada').isVisible(), false);
  await fecharJanela();
});

test('a divisão do lucro aceita valores fixos e percentuais', async () => {
  await irPara(pagina, 'Serviços');
  await pagina.evaluate(() => {
    Object.assign(estado.servicos[0], {
      cadastroPendente: true,
      percentualEmpresa: null,
    });
    desenharTela();
  });
  const linha = linhaCom('Residencial Horizonte');
  await coluna('Pendências');
  assert.equal(await celula(linha, 'Pendências').innerText(), 'Falta divisão do lucro');
  assert.equal(await celula(linha, 'Situação').innerText(), 'Concluído');

  await botao(linha, 'Completar').click();
  const modoDaEmpresa = campo('Calcular parte da empresa no lucro');
  const modoDoSocio = campo('Calcular parte de Marina no valor dos sócios');
  const valorDoSocio = campo('Parte de Marina no valor dos sócios (R$)');
  // O R$ vem seguido de um espaço especial.
  const previa = async () =>
    (await janela.locator('#divisao-previa').textContent()).replaceAll('\u00a0', ' ');
  await mostrarSecao('Dados do serviço');
  assert.equal(await campo('Data do serviço').isVisible(), false);

  await modoDaEmpresa.selectOption('reais');
  await campo('Parte da empresa no lucro (R$)').fill('3.500,55');
  await modoDoSocio.selectOption('reais');
  await valorDoSocio.fill('100,00');
  assert.equal(await previa(), 'Parte de Marina: informe até R$ 69,45, o valor disponível para os sócios.');
  await botao(janela, 'Salvar serviço').click();
  assert.match(await janela.getByRole('alert').textContent(), /informe até/);

  await valorDoSocio.fill('20,01');
  assert.equal(await previa(), 'Empresa: R$ 3.500,55 · Marina: R$ 20,01 · Rafael: R$ 49,44');
  await botao(janela, 'Salvar serviço').click();
  await botao(linha, 'Editar').waitFor();
  const gravado = await pagina.evaluate(() => {
    const servico = dadosGravados.servicos[0];
    return {
      percentualEmpresa: servico.percentualEmpresa,
      percentualPrimeiroSocio: servico.percentualPrimeiroSocio,
      valorFixoEmpresa: servico.valorFixoEmpresa,
      valorFixoPrimeiroSocio: servico.valorFixoPrimeiroSocio,
      divisao: dividirLucro(servico),
      cadastroPendente: servico.cadastroPendente,
    };
  });
  assert.deepEqual(gravado, {
    percentualEmpresa: null,
    percentualPrimeiroSocio: null,
    valorFixoEmpresa: 350055,
    valorFixoPrimeiroSocio: 2001,
    divisao: [350055, 2001, 4944],
    cadastroPendente: false,
  });

  await botao(linha, 'Editar').click();
  assert.equal(await campo('Parte da empresa no lucro (R$)').inputValue(), '3.500,55');
  await modoDoSocio.selectOption('percentual');
  await campo('Parte de Marina no valor dos sócios (%)').selectOption('50');
  assert.equal(await previa(), 'Empresa: R$ 3.500,55 · Marina: R$ 34,73 · Rafael: R$ 34,72');
  await capturar(pagina, 'divisao-servico');
  await botao(janela, 'Salvar serviço').click();
  await aviso('Serviço atualizado.');
  assert.deepEqual(
    await pagina.evaluate(() => dividirLucro(dadosGravados.servicos[0])),
    [350055, 3473, 3472],
  );
});

test('o custo do serviço pode sair de duas contas, com o valor da outra em reais', async () => {
  await irPara(pagina, 'Serviços');
  const linha = linhaCom('Residencial Horizonte');
  // O custo é de R$ 1.280,00 e sai inteiro da conta principal.
  const saidas = () =>
    pagina.evaluate(() => calcularCaixa(estado, hoje).contas.map(conta => [conta.id, conta.saidas]));
  const [[, daPrincipal], [, doCaixa]] = await saidas();
  const outraConta = campo('Outra conta');
  const valorDaOutra = campo('Valor que saiu dela (R$)');
  const dividir = botao(janela, 'Dividir o custo com outra conta');
  const previa = async () =>
    (await janela.locator('#custo-por-conta').textContent()).replaceAll('\u00a0', ' ');

  await botao(linha, 'Editar').click();
  assert.equal(await outraConta.isVisible(), false);
  await dividir.click();
  assert.equal(await dividir.isVisible(), false);
  await outraConta.selectOption('A-0001');
  await valorDaOutra.fill('267,00');
  assert.equal(await previa(), 'Cada conta só pode aparecer uma vez na divisão do custo.');
  await outraConta.selectOption('A-0002');
  await valorDaOutra.fill('2.000,00');
  assert.equal(
    await previa(),
    'As outras contas somam R$ 2.000,00, mais do que o custo do serviço, R$ 1.280,00.',
  );
  await botao(janela, 'Salvar serviço').click();
  assert.match(await janela.getByRole('alert').textContent(), /mais do que o custo/);

  await valorDaOutra.fill('267,00');
  assert.equal(
    await previa(),
    'Custo de R$ 1.280,00. Conta Principal: R$ 1.013,00 · Caixa da Oficina: R$ 267,00',
  );
  await capturar(pagina, 'custo-em-duas-contas');
  await botao(janela, 'Salvar serviço').click();
  await aviso('Serviço atualizado.');
  assert.deepEqual(await pagina.evaluate(() => dadosGravados.servicos[0].outrasContasDoCusto), [
    { conta: 'A-0002', valor: 26700 },
  ]);
  assert.deepEqual(await saidas(), [
    ['A-0001', daPrincipal - 26700],
    ['A-0002', doCaixa + 26700],
  ]);

  await irPara(pagina, 'Contas');
  assert.equal(await botao(linhaCom('Caixa da Oficina'), 'Excluir').isDisabled(), true);
  await irPara(pagina, 'Serviços');
  await botao(linha, 'Editar').click();
  assert.equal(await valorDaOutra.inputValue(), '267,00');
  await botao(janela, 'Remover outra conta').click();
  assert.equal(await dividir.isVisible(), true);
  await botao(janela, 'Salvar serviço').click();
  await aviso('Serviço atualizado.');
  assert.equal(await pagina.evaluate(() => 'outrasContasDoCusto' in dadosGravados.servicos[0]), false);
  assert.deepEqual(await saidas(), [
    ['A-0001', daPrincipal],
    ['A-0002', doCaixa],
  ]);
});

test('adiar o serviço leva junto as parcelas que venciam na data antiga', async () => {
  // A segunda parcela passa a vencer no dia do serviço, como as recém-geradas.
  const dataAntiga = await pagina.evaluate(() => {
    const servico = estado.servicos[3];
    servico.parcelas[1].vencimento = servico.data;
    return servico.data;
  });
  const vencimentos = () =>
    pagina.evaluate(() => dadosGravados.servicos[3].parcelas.map(parcela => parcela.vencimento));
  const primeiroVencimento = await pagina.evaluate(() => estado.servicos[3].parcelas[0].vencimento);

  await irPara(pagina, 'Serviços');
  await botao(linhaCom('Clínica Jardim Norte'), 'Editar').click();
  await campo('Data do serviço').fill('18/12/2027');
  await botao(janela, 'Salvar serviço').click();
  await aviso('Serviço atualizado. A parcela que vencia na data antiga agora vence em 18/12/2027.');
  assert.deepEqual(await vencimentos(), [primeiroVencimento, '2027-12-18']);
  await desfazer();
  assert.equal(await pagina.evaluate(() => dadosGravados.servicos[3].data), dataAntiga);
});

test('reagendamento e estorno pedem confirmação e podem ser desfeitos', async () => {
  const primeiraParcela = () => pagina.evaluate(() => dadosGravados.servicos[0].parcelas[0]);
  await irPara(pagina, 'A receber');
  await coluna('Parcela');
  const original = await primeiraParcela();
  const linha = linhaCom('Residencial Horizonte').filter({ hasText: '1 de 2' });

  await botao(linha, 'Reagendar').click();
  await campo('Novo vencimento').fill('18/12/2027');
  await botao(janela, 'Salvar parcela').click();
  await aviso('Vencimento atualizado.');
  assert.equal((await primeiraParcela()).vencimentoRevisado, '2027-12-18');
  await desfazer();
  assert.deepEqual(await primeiraParcela(), original);

  // Parcela de R$ 2.425,00 com R$ 2.000,00 recebidos. A diferença vai para a outra em aberto.
  const valores = () =>
    pagina.evaluate(() => dadosGravados.servicos[0].parcelas.map(parcela => parcela.valor));
  const previaDaParcela = async () =>
    (await janela.locator('#parcela-previa').textContent()).replaceAll('\u00a0', ' ');
  await botao(linha, 'Reagendar').click();
  assert.equal(await janela.locator('#parcela-previa').isVisible(), false);
  await campo('Valor da parcela (R$)').fill('1.000,00');
  assert.match(await previaDaParcela(), /o mínimo é R\$ 2\.000,00, já recebido/);
  await campo('Valor da parcela (R$)').fill('2.100,00');
  assert.equal(await previaDaParcela(), 'Os R$ 325,00 que saem desta parcela vão para a parcela 2.');
  await botao(janela, 'Salvar parcela').click();
  await pagina
    .getByText(/^Parcela atualizada\. Os R\$\s325,00 que saem desta parcela vão para a parcela 2\.$/)
    .waitFor();
  assert.deepEqual(await valores(), [210000, 275000]);
  await desfazer();
  assert.deepEqual(await valores(), [242500, 242500]);

  await botao(linha, 'Histórico').click();
  const historico = janelaComTitulo('Recebimentos da parcela');
  const pergunta = janelaComTitulo('Estornar recebimento?');
  await botao(historico, 'Estornar').click();
  await pergunta.getByText(/será retirado do caixa/).waitFor();
  await botao(pergunta, 'Voltar').click();
  await pergunta.waitFor({ state: 'hidden' });
  assert.deepEqual(await primeiraParcela(), original);

  await botao(historico, 'Estornar').click();
  await botao(pergunta, 'Estornar recebimento').click();
  await aviso('Recebimento estornado.');
  assert.equal((await primeiraParcela()).recebimentos.length, 0);
  await desfazer();
  assert.deepEqual(await primeiraParcela(), original);
});

test('cancelar um orçamento pede confirmação e pode ser desfeito', async () => {
  await irPara(pagina, 'Orçamentos');
  await botao(clienteNovo(), 'Editar').click();
  const pergunta = janelaComTitulo('Cancelar orçamento?');
  await editor().getByLabel('Situação', { exact: true }).selectOption('Cancelado');
  await botao(editor(), 'Salvar orçamento').click();
  await botao(pergunta, 'Voltar').click();
  await pergunta.waitFor({ state: 'hidden' });
  assert.equal(await pagina.evaluate(() => dadosGravados.orcamentos.at(-1).situacao), 'Em orçamento');

  await botao(editor(), 'Salvar orçamento').click();
  await botao(pergunta, 'Cancelar orçamento').click();
  await clienteNovo().getByText('Cancelado', { exact: true }).waitFor();
  await desfazer();
  await clienteNovo().getByText('Em orçamento', { exact: true }).waitFor();
});

test('o editor soma os itens e gera o PDF antes de salvar', async () => {
  await botao(clienteNovo(), 'Editar').click();
  await campo('Peça ou serviço').fill('Painel');
  await campo('Largura (m)').fill('0,80');
  await campo('Altura (m)').fill('1,50');
  await campo('Valor (R$)').fill('385,00');
  for (let i = 0; i < 2; i++) {
    await editor().getByRole('button', { name: 'Adicionar item' }).click();
    await campo('Peça ou serviço').last().fill('Prateleira dupla');
    await editor().getByText('Total parcial', { exact: true }).waitFor();
    await campo('Valor (R$)').last().fill('800,00');
  }
  await editor().locator('#itens-total').getByText('R$ 1.985,00').waitFor();

  // No lugar do Python, só anota o que recebeu.
  await pagina.evaluate(() => {
    window.pdfsGerados = [];
    window.pywebview.api.gerar_pdf = orcamento => {
      window.pdfsGerados.push(orcamento);
      return { ok: true, valor: 'Orçamento de teste.pdf' };
    };
  });
  await botao(editor(), 'Gerar PDF').click();
  await editor()
    .getByText(/PDF salvo/)
    .waitFor();
  const pdf = await pagina.evaluate(() => window.pdfsGerados[0]);
  // Custos e margem não podem sair no PDF.
  assert.deepEqual(Object.keys(pdf).sort(), ['cliente', 'data', 'empresa', 'itens', 'valor']);
  assert.equal(pdf.empresa, 'Ateliê Exemplo');
  assert.equal(pdf.cliente, 'Cliente Fictício');
  assert.equal(pdf.valor, 198500);
  assert.deepEqual(pdf.itens[0], { nome: 'Painel', medidas: '0,80 × 1,50', centavos: 38500 });
  assert.equal(pdf.itens[1].medidas, '');
  assert.equal(await pagina.evaluate(() => dadosGravados.orcamentos.at(-1).valor), null);

  const previa = editor().locator('#previa');
  assert.equal(await previa.locator('li').count(), 3);
  await previa.getByText('0,80 × 1,50 m', { exact: true }).waitFor();
  await previa.getByText('R$ 385,00').waitFor();
  await capturar(pagina, 'previa-orcamento');
});

test('o cabeçalho do editor fica fixo ao rolar', async () => {
  const posicao = await editor().evaluate(elemento => {
    const campos = elemento.querySelector('#formulario > .janela-campos');
    campos.scrollTop = campos.scrollHeight;
    return {
      janela: elemento.getBoundingClientRect().top,
      cabecalho: elemento.querySelector('.janela-topo').getBoundingClientRect().top,
      rolagem: campos.scrollTop,
    };
  });
  assert.ok(posicao.rolagem > 0);
  assert.equal(posicao.janela, posicao.cabecalho);
  await capturar(pagina, 'itens-orcamento');
});

test('o PDF da lista é igual ao do editor, e o painel mostra os itens', async () => {
  await botao(editor(), 'Salvar orçamento').click();
  await botao(clienteNovo(), 'Gerar PDF').click();
  await pagina
    .locator('#aviso')
    .getByText(/PDF salvo/)
    .waitFor();
  const [doEditor, daLista] = await pagina.evaluate(() => window.pdfsGerados);
  assert.deepEqual(daLista, doEditor);

  const verItens = clienteNovo().getByRole('button', { name: /Ver 3 itens/ });
  await verItens.click();
  const painel = painelDeDetalhes();
  await painel.getByRole('heading', { name: 'Cliente Fictício', exact: true }).waitFor();
  assert.equal(await painel.locator('tbody tr').count(), 3);
  assert.equal(await painel.getByText('Prateleira dupla', { exact: true }).count(), 2);
  assert.equal(await painel.getByText('0,80 × 1,50', { exact: true }).count(), 1);
  await pagina.keyboard.press('Escape');
  assert.equal(await temFoco(verItens), true);
});

test('os itens gravados voltam ao editor e podem ser removidos', async () => {
  await botao(clienteNovo(), 'Editar').click();
  assert.equal(await linhasDeItem().count(), 3);
  assert.equal(await campo('Largura (m)').first().inputValue(), '0,80');
  assert.equal(await campo('Altura (m)').last().inputValue(), '');
  await linhasDeItem().last().getByRole('button', { name: 'Remover item' }).click();
  await janelaComTitulo('Remover item?').getByRole('button', { name: 'Remover item' }).click();
  await editor().locator('#itens-total').getByText('R$ 1.185,00').waitFor();
  await fecharJanela();

  await pagina.getByRole('searchbox').fill('dupla');
  assert.equal(await clienteNovo().count(), 1);
  await pagina.getByRole('searchbox').fill('');
});

test('uma descrição em texto livre vira itens, e a diferença de valor é avisada', async () => {
  const descricao = 'Painel 0,50x1,00: R$180,50Balcão 1,20 x 2,00: R$1.500,00';
  const centavos = await pagina.evaluate(
    texto => lerItensDaDescricao(texto).map(item => item.centavos),
    descricao,
  );
  assert.deepEqual(centavos, [18050, 150000]);
  assert.deepEqual(
    await pagina.evaluate(() => lerItensDaDescricao('Troca do painel\nRevisão dos encaixes')),
    [{ nome: 'Troca do painel' }, { nome: 'Revisão dos encaixes' }],
  );

  await pagina.evaluate(texto => {
    estado.orcamentos.push({
      ...estado.orcamentos[0],
      id: 'Q-0999',
      cliente: '',
      nomeCliente: 'Proposta em Texto',
      descricao: texto,
      valor: 168000, // 50 centavos a menos que a soma dos itens
    });
    desenharTela();
  }, descricao);
  await botao(propostaEmTexto(), 'Gerar PDF').click();
  await pagina.getByText(/A soma dos itens difere/).waitFor();

  await botao(propostaEmTexto(), 'Editar').click();
  assert.equal(await linhasDeItem().count(), 2);
  assert.equal(await editor().getByText('Ver descrição original', { exact: true }).count(), 0);
  assert.equal(
    await editor()
      .getByText(/Confira os itens sugeridos/)
      .count(),
    0,
  );
  await editor().getByRole('button', { name: 'Salvar orçamento' }).click();
  await janelaComTitulo('Atualizar o valor do orçamento?').getByRole('button', { name: 'Voltar' }).click();
  assert.equal(await pagina.evaluate(() => estado.orcamentos.at(-1).valor), 168000);

  await campo('Valor (R$)').last().fill('1.499,50');
  await editor().getByRole('button', { name: 'Salvar orçamento' }).click();
  await editor().waitFor({ state: 'hidden' });
  const gravado = await pagina.evaluate(() => dadosGravados.orcamentos.at(-1));
  assert.equal(gravado.itens.length, 2);
});

test('um item sem valor impede o PDF e a criação do serviço', async () => {
  await botao(propostaEmTexto(), 'Editar').click();
  await campo('Valor (R$)').last().fill('');
  await editor().getByRole('button', { name: 'Salvar orçamento' }).click();
  await propostaEmTexto().getByText('Parcial', { exact: true }).waitFor();
  await botao(propostaEmTexto(), 'Gerar PDF').click();
  await pagina.getByText(/Preencha o valor de cada item/).waitFor();
  assert.equal(await pagina.evaluate(() => window.pdfsGerados.length), 2);
  assert.equal(await celula(propostaEmTexto(), 'Pendências').innerText(), 'Falta valor dos itens');
  const criarServico = botao(propostaEmTexto(), 'Criar serviço');
  assert.equal(await criarServico.isDisabled(), true);
  assert.equal(await criarServico.getAttribute('data-dica'), 'Falta valor dos itens');
});

test('o orçamento completo vira serviço e passa a ser só para consulta', async () => {
  await botao(propostaEmTexto(), 'Editar').click();
  await campo('Valor (R$)').last().fill('1.499,50');
  await editor().getByRole('button', { name: 'Salvar orçamento' }).click();
  await propostaEmTexto().getByRole('button', { name: 'Criar serviço' }).click();
  await pagina.getByRole('heading', { name: 'Serviços', exact: true }).waitFor();
  assert.equal(await pagina.evaluate(() => dadosGravados.servicos.at(-1).itens.length), 2);

  assert.equal(await celula(propostaEmTexto(), 'Pendências').innerText(), 'Faltam 4 dados');
  assert.equal(await botao(propostaEmTexto(), 'Completar').isEnabled(), true);
  assert.equal(await botao(propostaEmTexto(), 'Gerar parcelas').isDisabled(), true);
  const filtro = pagina.getByLabel('Filtrar por situação');
  await filtro.selectOption('Concluído');
  assert.equal(await propostaEmTexto().count(), 0);
  await filtro.selectOption('Com pendências');
  assert.equal(await propostaEmTexto().count(), 1);
  await filtro.selectOption('Todos');

  await irPara(pagina, 'Orçamentos');
  assert.equal(await botao(propostaEmTexto(), 'Excluir').isDisabled(), true);
  assert.equal(await botao(propostaEmTexto(), 'Criar serviço').isDisabled(), true);
  assert.equal(await botao(propostaEmTexto(), 'Ver orçamento').count(), 1);
  await botao(pagina, 'Ver orçamento').first().click();
  await painelDeDetalhes().getByText('Preço mínimo', { exact: true }).waitFor();
  await botao(painelDeDetalhes(), 'Fechar painel').click();
});

test('excluir pela lista ou pelo editor pede confirmação e pode ser desfeito', async () => {
  const pergunta = janelaComTitulo('Excluir orçamento?');
  await botao(clienteNovo(), 'Excluir').click();
  await pergunta.getByText(/Cliente Fictício/).waitFor();
  await botao(pergunta, 'Voltar').click();
  await pergunta.waitFor({ state: 'hidden' });
  assert.equal(await clienteNovo().count(), 1);

  await botao(clienteNovo(), 'Excluir').click();
  await botao(pergunta, 'Excluir orçamento').click();
  await clienteNovo().waitFor({ state: 'detached' });
  await desfazer();
  await clienteNovo().waitFor();

  await botao(clienteNovo(), 'Editar').click();
  await campo('Peça ou serviço').first().fill('Mudança ainda não salva');
  await botao(editor(), 'Excluir orçamento').click();
  await pergunta.getByText(/alterações ainda não salvas/).waitFor();
  await botao(pergunta, 'Excluir orçamento').click();
  await editor().waitFor({ state: 'hidden' });
  await clienteNovo().waitFor({ state: 'detached' });
  await desfazer();
  await clienteNovo().waitFor();
  const primeiroItem = await pagina.evaluate(
    () =>
      dadosGravados.orcamentos.find(orcamento => orcamento.nomeCliente === 'Cliente Fictício').itens[0].nome,
  );
  assert.equal(primeiroItem, 'Painel');
});

test('nenhum erro de JavaScript', () => conferirErros());

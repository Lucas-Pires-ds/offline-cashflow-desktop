const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { abrirNavegador, abrirAplicativo, capturar, botao, irPara } = require('../support/navegador.cjs');

let navegador, pagina, conferirErros;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1366,
    altura: 800,
    espera: 6500,
  }));
  await pagina.getByRole('heading', { name: 'Fluxo de caixa', exact: true }).waitFor();
  await irPara(pagina, 'Análises');
});
after(() => navegador?.close());

const quadro = titulo =>
  pagina
    .locator('section.quadro')
    .filter({ has: pagina.getByRole('heading', { name: titulo, exact: true }) });
const anoEscolhido = () => pagina.getByLabel('Ano analisado').inputValue();
// O R$ vem seguido de um espaço especial.
const celulas = async linha =>
  (await linha.locator('th, td').allInnerTexts()).map(texto => texto.replaceAll('\u00a0', ' '));

// Refaz a conta a partir dos dados gravados.
const contaDoAno = ano =>
  pagina.evaluate(anoDaConta => {
    const dinheiro = centavos => formatarDinheiro(centavos).replaceAll('\u00a0', ' ');
    const ativos = dadosGravados.servicos.filter(
      servico => servico.data.startsWith(anoDaConta) && servico.situacao !== 'Cancelado',
    );
    const vendas = ativos.reduce((soma, servico) => soma + servico.valor, 0);
    const custos = ativos.reduce(
      (soma, servico) => soma + servico.custos.reduce((total, custo) => total + custo, 0),
      0,
    );
    const orcamentos = dadosGravados.orcamentos.filter(orcamento => orcamento.data.startsWith(anoDaConta));
    return {
      servicos: String(ativos.length),
      vendas: dinheiro(vendas),
      custos: dinheiro(custos),
      lucro: dinheiro(vendas - custos),
      orcamentos: orcamentos.length,
    };
  }, ano);

test('o resultado de cada ano soma os serviços ativos daquele ano', async () => {
  const anos = await pagina.getByLabel('Ano analisado').locator('option').allInnerTexts();
  for (const ano of anos) {
    await pagina.getByLabel('Ano analisado').selectOption(ano);
    const esperado = await contaDoAno(ano);
    const total = await celulas(quadro('Resultado dos serviços').locator('tfoot tr'));
    assert.deepEqual(
      total.slice(0, 5),
      ['Total', esperado.servicos, esperado.vendas, esperado.custos, esperado.lucro],
      `Ano ${ano}`,
    );
  }
  await pagina.getByLabel('Ano analisado').selectOption(anos.at(-1));
  await capturar(pagina, 'analises', { fullPage: true });
});

test('as tabelas por mês não mudam de ordem, e a de clientes pode ser ordenada', async () => {
  assert.equal(await quadro('Resultado dos serviços').getByRole('button').count(), 0);
  assert.equal(await quadro('Entradas e saídas do caixa').getByRole('button').count(), 0);

  const clientes = quadro('Por cliente');
  const vendas = async () =>
    (await clientes.locator('td[data-titulo="Vendas"]').allInnerTexts()).map(texto =>
      Number(texto.replace(/[^\d,]/g, '').replace(',', '.')),
    );
  const maiorPrimeiro = await vendas();
  assert.deepEqual(
    maiorPrimeiro,
    maiorPrimeiro.toSorted((a, b) => b - a),
  );
  await botao(clientes, 'Vendas').click();
  const menorPrimeiro = await vendas();
  assert.deepEqual(
    menorPrimeiro,
    menorPrimeiro.toSorted((a, b) => a - b),
  );
});

test('os serviços sem tipo ficam juntos, e os orçamentos do ano são contados', async () => {
  const tipos = await celulas(quadro('Por tipo de peça ou serviço').locator('tbody tr').first());
  assert.deepEqual([tipos[0], tipos[3]], ['Sem tipo', '100%']);

  const esperado = await contaDoAno(await anoEscolhido());
  const feitos = await quadro('Orçamentos')
    .locator('dl div')
    .filter({ hasText: 'Orçamentos feitos' })
    .locator('dd')
    .innerText();
  assert.match(feitos, new RegExp(`^${esperado.orcamentos} `));
});

test('a lista por cliente aparece de dez em dez', async () => {
  // Os clientes fictícios cabem em uma página.
  const clientes = quadro('Por cliente');
  assert.equal(await botao(clientes, 'Próxima página').count(), 0);

  const antes = await clientes.locator('tbody tr').count();
  await pagina.evaluate(() => {
    const modelo = servicosDoAno(estado, anoDasAnalises)[0];
    for (let numero = 1; numero <= 12; numero++) {
      estado.servicos.push({
        ...structuredClone(modelo),
        id: `S-9${String(numero).padStart(3, '0')}`,
        orcamento: '',
        cliente: '',
        nomeCliente: `Cliente de teste ${String(numero).padStart(2, '0')}`,
      });
    }
    desenharTela();
  });
  const total = antes + 12;
  const contagem = () => clientes.locator('.paginas-da-tabela [role="status"]').innerText();
  assert.equal(await clientes.locator('tbody tr').count(), 10);
  assert.equal(await contagem(), `1 a 10 de ${total}`);
  assert.equal(await botao(clientes, 'Página anterior').isDisabled(), true);

  await botao(clientes, 'Próxima página').click();
  assert.equal(await clientes.locator('tbody tr').count(), total - 10);
  assert.equal(await contagem(), `11 a ${total} de ${total}`);
  assert.equal(await botao(clientes, 'Próxima página').isDisabled(), true);
  await capturar(pagina, 'analises-por-cliente');

  await botao(clientes, 'Cliente').click();
  assert.equal(await contagem(), `1 a 10 de ${total}`);
  const nomes = await clientes.getByRole('rowheader').allInnerTexts();
  assert.deepEqual(
    nomes,
    nomes.toSorted((a, b) => a.localeCompare(b, 'pt-BR')),
  );
});

test('nenhum erro de JavaScript', () => conferirErros());

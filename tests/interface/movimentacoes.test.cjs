const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { abrirNavegador, abrirAplicativo, capturar, botao, irPara } = require('../support/navegador.cjs');

let navegador, pagina, janela, conferirErros, antes;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1366,
    altura: 800,
    espera: 6500,
  }));
  janela = pagina.getByRole('dialog');
  await pagina.getByRole('heading', { name: 'Fluxo de caixa', exact: true }).waitFor();
  antes = await saldos();
});
after(() => navegador?.close());

const campo = rotulo => janela.getByLabel(rotulo, { exact: true });
const janelaComTitulo = titulo => pagina.getByRole('dialog', { name: titulo });
const linhaCom = texto => pagina.getByRole('row').filter({ hasText: texto });
const aviso = texto => pagina.getByText(texto, { exact: true }).waitFor();

const saldos = () =>
  pagina.evaluate(() => {
    const resultado = calcularCaixa(estado, hoje);
    const [principal, caixa] = resultado.contas.map(conta => conta.saldo);
    return { principal, caixa, total: resultado.saldo };
  });

test('um saque muda o saldo das duas contas e não muda o da empresa', async () => {
  await irPara(pagina, 'Contas');
  await pagina.getByText(/Nenhuma movimentação registrada/).waitFor();
  await botao(pagina, 'Movimentar dinheiro').click();
  await campo('Saiu de').selectOption('A-0001');
  await campo('Entrou em').selectOption('A-0001');
  await campo('Valor (R$)').fill('500,00');
  await campo('Descrição').fill('Saque');
  await botao(janela, 'Registrar movimentação').click();
  assert.match(await janela.getByRole('alert').textContent(), /contas diferentes/);

  await campo('Entrou em').selectOption('A-0002');
  await botao(janela, 'Registrar movimentação').click();
  await aviso('Movimentação registrada.');
  assert.deepEqual(await saldos(), {
    principal: antes.principal - 50000,
    caixa: antes.caixa + 50000,
    total: antes.total,
  });
  const linha = linhaCom('Saque');
  assert.match(await linha.innerText(), /Conta Principal\s+Caixa da Oficina\s+Saque\s+R\$\s500,00/);
  const contaDoCaixa = linhaCom('Caixa da Oficina').first();
  assert.equal(await botao(contaDoCaixa, 'Excluir').isDisabled(), true);
});

test('o dinheiro que vem de fora aumenta o saldo da empresa e aparece no movimento do mês', async () => {
  await botao(pagina, 'Movimentar dinheiro').click();
  // Sem conta de saída, o dinheiro veio de fora da empresa.
  await campo('Entrou em').selectOption('A-0002');
  await campo('Valor (R$)').fill('1.000,00');
  await campo('Descrição').fill('Aporte do sócio');
  await botao(janela, 'Registrar movimentação').click();
  await aviso('Movimentação registrada.');
  assert.deepEqual(await saldos(), {
    principal: antes.principal - 50000,
    caixa: antes.caixa + 150000,
    total: antes.total + 100000,
  });
  assert.match(await linhaCom('Aporte do sócio').innerText(), /De fora da empresa\s+Caixa da Oficina/);
  await capturar(pagina, 'movimentacoes');

  await irPara(pagina, 'Fluxo de caixa');
  const movimento = pagina.locator('section', { hasText: 'Lançamentos do mês.' });
  assert.match(await movimento.innerText(), /Outras entradas\s+R\$\s1\.000,00/);
});

test('o dinheiro de fora fica alinhado com os outros valores nas análises', async () => {
  await irPara(pagina, 'Análises');
  const celula = pagina.locator('td[data-titulo="Outras entradas"]').first();
  assert.equal(await celula.evaluate(alvo => getComputedStyle(alvo).textAlign), 'right');
  await irPara(pagina, 'Contas');
});

test('a movimentação pode ser corrigida, e excluir pede confirmação e pode ser desfeito', async () => {
  await irPara(pagina, 'Contas');
  await botao(linhaCom('Saque'), 'Editar').click();
  assert.equal(await campo('Valor (R$)').inputValue(), '500,00');
  await campo('Valor (R$)').fill('300,00');
  await botao(janela, 'Salvar movimentação').click();
  await aviso('Movimentação alterada.');
  assert.equal((await saldos()).principal, antes.principal - 30000);

  await botao(linhaCom('Saque'), 'Excluir').click();
  const pergunta = janelaComTitulo('Excluir movimentação?');
  await pergunta.getByText(/volta para Conta Principal/).waitFor();
  await botao(pergunta, 'Excluir movimentação').click();
  await aviso('Movimentação excluída.');
  assert.equal((await saldos()).principal, antes.principal);
  await botao(pagina, 'Desfazer').click();
  await aviso('Alteração desfeita.');
  assert.equal((await saldos()).principal, antes.principal - 30000);
  assert.deepEqual(
    await pagina.evaluate(() => dadosGravados.movimentacoes.map(item => [item.id, item.origem, item.valor])),
    [
      ['M-0001', 'A-0001', 30000],
      ['M-0002', '', 100000],
    ],
  );
});

test('nenhum erro de JavaScript', () => conferirErros());

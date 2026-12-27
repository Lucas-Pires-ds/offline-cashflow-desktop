const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { abrirNavegador, abrirAplicativo, capturar, botao, irPara } = require('../support/navegador.cjs');

let navegador, pagina, janela, conferirErros;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1366,
    altura: 800,
    espera: 6500,
  }));
  janela = pagina.getByRole('dialog');
});
after(() => navegador?.close());

const campo = rotulo => janela.getByLabel(rotulo, { exact: true });
const janelaComTitulo = titulo => pagina.getByRole('dialog', { name: titulo });
const linhaCom = texto => pagina.getByRole('row').filter({ hasText: texto });
const aviso = texto => pagina.getByText(texto, { exact: true }).waitFor();
const itensGravados = () => pagina.evaluate(() => dadosGravados.orcamentos.at(-1).itens);

test('o tipo do item é opcional e, sem nome, vira o nome do item', async () => {
  await irPara(pagina, 'Orçamentos');
  await botao(pagina, 'Novo orçamento').click();
  await campo('Nome do cliente').fill('Cliente dos Tipos');
  const tipos = await campo('Tipo').locator('option').allInnerTexts();
  assert.deepEqual(tipos, ['Sem tipo', 'Fabricação', 'Instalação', 'Manutenção', 'Projeto', 'Reparo']);

  await campo('Tipo').selectOption('Fabricação');
  await campo('Valor (R$)').fill('950,00');
  await botao(janela, 'Adicionar item').click();
  await campo('Peça ou serviço').last().fill('Prateleira do corredor');
  await campo('Valor (R$)').last().fill('300,00');
  await capturar(pagina, 'tipo-do-item');
  await botao(janela, 'Salvar orçamento').click();
  await aviso('Orçamento salvo.');

  assert.deepEqual(await itensGravados(), [
    { nome: 'Fabricação', tipo: 'Fabricação', largura: null, altura: null, centavos: 95000 },
    { nome: 'Prateleira do corredor', largura: null, altura: null, centavos: 30000 },
  ]);
});

test('trocar o nome de um tipo vale para os itens que já usam o tipo', async () => {
  await irPara(pagina, 'Peças e serviços');
  assert.equal(await linhaCom('Fabricação').locator('[data-titulo="Itens"]').innerText(), '1');
  assert.equal(await botao(linhaCom('Fabricação'), 'Excluir').isDisabled(), true);

  await botao(linhaCom('Fabricação'), 'Editar').click();
  await campo('Nome do tipo').fill('Fabricação sob medida');
  await botao(janela, 'Salvar tipo').click();
  await aviso('Tipo salvo.');
  assert.equal((await itensGravados())[0].tipo, 'Fabricação sob medida');
});

test('um tipo novo não pode repetir outro, e o que ninguém usa pode ser excluído', async () => {
  await botao(pagina, 'Novo tipo').click();
  await campo('Nome do tipo').fill('projeto');
  await botao(janela, 'Salvar tipo').click();
  await janela.getByText('Já existe um tipo com esse nome.').waitFor();
  await campo('Nome do tipo').fill('Consultoria');
  await botao(janela, 'Salvar tipo').click();
  await aviso('Tipo salvo.');

  await botao(linhaCom('Consultoria'), 'Excluir').click();
  await botao(janelaComTitulo('Excluir tipo?'), 'Excluir tipo').click();
  await aviso('Tipo excluído.');
  const tipos = await pagina.evaluate(() => dadosGravados.tiposDeItem);
  assert.deepEqual(tipos, ['Fabricação sob medida', 'Instalação', 'Manutenção', 'Projeto', 'Reparo']);
});

test('nenhum erro de JavaScript', () => conferirErros());

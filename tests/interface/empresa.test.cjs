const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { abrirNavegador, abrirAplicativo, botao, irPara } = require('../support/navegador.cjs');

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
const gravados = () =>
  pagina.evaluate(() => ({
    empresa: dadosGravados.empresa,
    socios: dadosGravados.socios,
    retirada: dadosGravados.retiradas[0].socio,
  }));

async function preencher(empresa, primeiro, segundo) {
  await irPara(pagina, 'Configurações');
  await botao(pagina, 'Editar empresa e sócios').click();
  await campo('Nome da empresa').fill(empresa);
  await campo('Primeiro sócio').fill(primeiro);
  await campo('Segundo sócio').fill(segundo);
  await botao(janela, 'Salvar dados').click();
}

test('os nomes novos valem para a divisão do lucro e para as retiradas já registradas', async () => {
  assert.equal((await gravados()).retirada, 'Marina');
  await preencher('Estúdio <Novo>', 'Beatriz', 'Rafael');
  await janela.waitFor({ state: 'hidden' });
  assert.deepEqual(await gravados(), {
    empresa: 'Estúdio <Novo>',
    socios: ['Beatriz', 'Rafael'],
    retirada: 'Beatriz',
  });
  await pagina.getByText('Estúdio <Novo>', { exact: true }).waitFor();

  await irPara(pagina, 'Serviços');
  await botao(pagina.getByRole('row').filter({ hasText: 'Residencial Horizonte' }), 'Editar').click();
  assert.match(await janela.locator('#divisao-previa').textContent(), /Beatriz: .+Rafael: /);
  await pagina.keyboard.press('Escape');
});

test('com os nomes invertidos, a retirada continua com a mesma posição na divisão', async () => {
  await preencher('Estúdio Novo', 'Rafael', 'Beatriz');
  await janela.waitFor({ state: 'hidden' });
  const { socios, retirada } = await gravados();
  assert.deepEqual(socios, ['Rafael', 'Beatriz']);
  // O lucro é dividido pela posição do sócio. Se a retirada seguisse o nome, os saldos se misturariam.
  assert.equal(retirada, 'Rafael');
});

test('Configurações não tem botão no alto nem o cadastro de tipos', async () => {
  await irPara(pagina, 'Configurações');
  assert.equal(await pagina.locator('.cabecalho .acoes button').count(), 0);
  const quadros = await pagina.locator('main h2').allInnerTexts();
  assert.deepEqual(quadros, ['Aparência', 'Empresa e sócios', 'Demonstração']);
});

test('dois sócios não podem ter o mesmo nome', async () => {
  await preencher('Estúdio Novo', 'Rafael', 'rafael');
  await janela.getByText('Informe nomes diferentes para os dois sócios.').waitFor();
  assert.deepEqual((await gravados()).socios, ['Rafael', 'Beatriz']);
});

test('nenhum erro de JavaScript', () => conferirErros());

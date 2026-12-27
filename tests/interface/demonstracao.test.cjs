const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const {
  abrirNavegador,
  abrirAplicativo,
  capturar,
  botao,
  irPara,
  DADOS_FICTICIOS,
} = require('../support/navegador.cjs');

let navegador, pagina, conferirErros;

// Faz o papel do Python: base vazia até abrir a demonstração, e depois a fictícia.
function simularTrocaDeBase() {
  const sucesso = valor => ({ ok: true, valor });
  const inventados = window.dadosGravados;
  const bases = {
    usuario: { dados: null, revisao: 0 },
    demonstracao: { dados: null, revisao: 0 },
  };
  let atual = 'usuario';
  window.bases = bases;
  const estadoDaTela = () =>
    sucesso({
      ...structuredClone(bases[atual]),
      recuperacao: '',
      demonstracao: atual === 'demonstracao',
    });
  Object.assign(window.pywebview.api, {
    obter_estado: () => estadoDaTela(),
    salvar: (dados, revisao) => {
      if (revisao !== bases[atual].revisao) return { ok: false, erro: 'A revisão mudou.' };
      bases[atual] = { dados: structuredClone(dados), revisao: revisao + 1 };
      return sucesso(revisao + 1);
    },
    abrir_demonstracao: () => {
      bases.demonstracao = { dados: structuredClone(inventados), revisao: 1 };
      atual = 'demonstracao';
      return estadoDaTela();
    },
    fechar_demonstracao: () => {
      atual = 'usuario';
      return estadoDaTela();
    },
  });
}

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1366,
    altura: 860,
    espera: 6500,
    preparar: async nova => {
      await nova.addInitScript({ path: DADOS_FICTICIOS });
      await nova.addInitScript(simularTrocaDeBase);
    },
  }));
});
after(() => navegador?.close());

const janela = () => pagina.getByRole('dialog');
const faixa = () => pagina.getByText('Dados de exemplo', { exact: true });
const abrir = () => botao(pagina, 'Abrir demonstração').click();
const voltar = () => botao(pagina.locator('.faixa-de-aviso'), 'Sair da demonstração').click();

async function criarCliente(nome) {
  await irPara(pagina, 'Clientes');
  await botao(pagina, 'Novo cliente').click();
  await janela().getByLabel('Nome do cliente', { exact: true }).fill(nome);
  await botao(janela(), 'Salvar cliente').click();
  await pagina.getByRole('rowheader', { name: nome }).waitFor();
}

test('com a base vazia, o painel convida para a demonstração', async () => {
  await pagina.getByText('Veja o app com dados de exemplo.').waitFor();
  await capturar(pagina, 'demonstracao-convite');
  await abrir();
  await faixa().waitFor();
  assert.equal(await pagina.getByText('Veja o app com dados de exemplo.').count(), 0);
  assert.equal(await pagina.evaluate(() => estado.servicos.length), 4);
  await capturar(pagina, 'demonstracao-aberta');
});

test('a faixa aparece em todas as páginas, e o backup fica desligado', async () => {
  for (const nome of ['Análises', 'Orçamentos', 'Contas', 'Configurações', 'Backup']) {
    await irPara(pagina, nome);
    assert.equal(await faixa().count(), 1, nome);
  }
  await pagina.getByText('Indisponível na demonstração.').waitFor();
  assert.equal(await pagina.getByRole('button', { name: /pasta|Fazer backup|Restaurar/ }).count(), 0);
  const resumo = botao(pagina.getByRole('navigation'), 'Backup').locator('small');
  assert.equal(await resumo.innerText(), 'Desligado');
});

test('o que é feito na demonstração não chega aos dados do usuário', async () => {
  await criarCliente('Cliente Da Demonstração');
  assert.equal(await botao(pagina, 'Desfazer').count(), 1);
  await voltar();
  await faixa().waitFor({ state: 'detached' });
  // Desfazer aqui gravaria a demonstração por cima dos dados do usuário.
  assert.equal(await botao(pagina, 'Desfazer').count(), 0);
  assert.deepEqual(
    await pagina.evaluate(() => [estado.clientes.length, window.bases.usuario.revisao]),
    [0, 0],
  );
});

test('depois do primeiro lançamento, o botão continua em Configurações', async () => {
  await pagina.evaluate(() => {
    estado.contas.push({ id: 'A-0001', nome: 'Minha conta', saldoInicial: 0, dataSaldoInicial: hoje });
    estado.proximosCodigos.a = 2;
  });
  await criarCliente('Cliente De Verdade');
  await irPara(pagina, 'Fluxo de caixa');
  assert.equal(await botao(pagina, 'Abrir demonstração').count(), 0);

  await irPara(pagina, 'Configurações');
  await capturar(pagina, 'demonstracao-configuracoes');
  await abrir();
  await faixa().waitFor();
  const nomes = await pagina.evaluate(() => estado.clientes.map(cliente => cliente.nome));
  assert.equal(nomes.length, 4);
  await voltar();
  await faixa().waitFor({ state: 'detached' });
  assert.deepEqual(await pagina.evaluate(() => estado.clientes.map(cliente => cliente.nome)), [
    'Cliente De Verdade',
  ]);
});

test('se a demonstração não puder ser criada, nada muda', async () => {
  await pagina.evaluate(() => {
    window.pywebview.api.abrir_demonstracao = () => ({ ok: false, erro: 'Disco cheio.' });
  });
  await irPara(pagina, 'Configurações');
  await abrir();
  await pagina.getByText('Disco cheio.', { exact: true }).waitFor();
  assert.equal(await faixa().count(), 0);
  assert.equal(await pagina.evaluate(() => estado.clientes.length), 1);
  assert.equal(await botao(pagina, 'Abrir demonstração').isEnabled(), true);
});

test('nenhum erro de JavaScript', () => conferirErros());

const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { abrirNavegador, abrirAplicativo, botao, irPara } = require('../support/navegador.cjs');

let navegador;
before(async () => {
  navegador = await abrirNavegador();
});
after(() => navegador?.close());

// window.chamadas guarda o que a tela pediu ao Python.
function simularPython(baseDanificada) {
  const sucesso = valor => ({ ok: true, valor });
  const criarDados = nomeCliente => ({
    versao: 2,
    proximosCodigos: { q: 2, s: 1, c: 1, a: 1, w: 1, p: 1, m: 1 },
    clientes: [],
    contas: [],
    servicos: [],
    retiradas: [],
    contasAPagar: [],
    movimentacoes: [],
    orcamentos: [
      {
        id: 'Q-0001',
        nomeCliente,
        data: '2026-12-23',
        valor: null,
        custos: [null, null, null, null],
        margem: null,
        situacao: 'Em orçamento',
      },
    ],
  });
  const copia = criarDados('Cliente fictício restaurado');
  const anterior = criarDados('Cliente fictício anterior');

  window.chamadas = [];
  window.cancelamentos = [];
  window.pywebview = {
    api: {
      obter_estado: () =>
        sucesso(
          baseDanificada
            ? { dados: null, revisao: null, recuperacao: 'A base está ilegível.' }
            : { dados: anterior, revisao: 3, recuperacao: '' },
        ),
      situacao_das_copias: () => sucesso({ pasta: '', ultima: {}, erro: '', local: 'banco.sqlite3' }),
      escolher_arquivo: () =>
        sucesso({
          identificador: 'copia-de-teste',
          nome: 'copia.sqlite3',
          contagens: {
            orcamentos: 1,
            servicos: 0,
            parcelas: 0,
            recebimentos: 0,
            retiradas: 0,
            contas: 0,
          },
          atualizado_em: '2026-12-23T19:00:00Z',
          salva_em: '2026-12-23T20:00:00Z',
        }),
      restaurar: identificador => {
        window.chamadas.push(identificador);
        return sucesso({ dados: copia, revisao: 1, recuperacao: '', preservada: 'anterior.bin' });
      },
      cancelar_restauracao: identificador => {
        window.cancelamentos.push(identificador);
        return sucesso(null);
      },
      salvar: (dados, revisao) => {
        window.chamadas.push([dados.orcamentos[0].nomeCliente, revisao]);
        return sucesso(revisao + 1);
      },
    },
  };
}

async function restaurarCopia(pagina) {
  const janela = pagina.getByRole('dialog', { name: 'Conferir backup' });
  const chamadas = () => pagina.evaluate(() => window.chamadas);
  await botao(pagina, 'Restaurar backup').click();
  await janela.getByText('Última alteração', { exact: true }).waitFor();
  await janela.getByText(/Backup feito em/).waitFor();
  await janela.getByText('Os dados atuais serão substituídos.').waitFor();
  assert.deepEqual(await chamadas(), []);

  await botao(pagina, 'Restaurar e substituir').click();
  await pagina.getByRole('heading', { name: 'Fluxo de caixa', exact: true }).waitFor();
  assert.deepEqual(await chamadas(), ['copia-de-teste']);

  await botao(pagina, 'Orçamentos').click();
  await pagina.getByRole('rowheader', { name: 'Cliente Fictício Restaurado', exact: true }).waitFor();
}

const abrir = baseDanificada =>
  abrirAplicativo(navegador, {
    largura: 1024,
    altura: 720,
    espera: 8000,
    preparar: pagina => pagina.addInitScript(simularPython, baseDanificada),
  });

test('com a base danificada, abre em recuperação e não oferece desfazer', async () => {
  const { pagina, conferirErros } = await abrir(true);
  await pagina.getByText('Recuperação de dados.', { exact: true }).waitFor();
  await restaurarCopia(pagina);
  assert.equal(await botao(pagina, 'Desfazer').count(), 0);
  conferirErros();
});

test('desistir da restauração descarta o arquivo preparado', async () => {
  const { pagina, conferirErros } = await abrir(false);
  await irPara(pagina, 'Backup');
  const janela = pagina.getByRole('dialog', { name: 'Conferir backup' });
  const desistencias = [() => botao(janela, 'Cancelar').click(), () => pagina.keyboard.press('Escape')];
  for (const desistir of desistencias) {
    await botao(pagina, 'Restaurar backup').click();
    await janela.waitFor();
    await desistir();
    await janela.waitFor({ state: 'hidden' });
  }
  await pagina.waitForFunction(() => window.cancelamentos.length === 2);
  assert.deepEqual(await pagina.evaluate(() => window.cancelamentos), ['copia-de-teste', 'copia-de-teste']);
  assert.deepEqual(await pagina.evaluate(() => window.chamadas), []);
  conferirErros();
});

test('com a base em uso, a restauração pode ser desfeita', async () => {
  const { pagina, conferirErros } = await abrir(false);
  await irPara(pagina, 'Backup');
  await restaurarCopia(pagina);
  await botao(pagina, 'Desfazer').click();
  await pagina.getByRole('rowheader', { name: 'Cliente Fictício Anterior', exact: true }).waitFor();
  assert.deepEqual(await pagina.evaluate(() => window.chamadas), [
    'copia-de-teste',
    ['Cliente fictício anterior', 1],
  ]);
  conferirErros();
});

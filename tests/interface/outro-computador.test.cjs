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

let navegador;

before(async () => {
  navegador = await abrirNavegador();
});
after(() => navegador?.close());

// O que o Python informa ao encontrar o backup de outro computador.
function simularOutroComputador(relacao) {
  const sucesso = valor => ({ ok: true, valor });
  const { situacao_das_copias: situacaoComum } = window.pywebview.api;
  window.outro = {
    computador: 'LOJA <1>',
    caminho: 'loja.sqlite3',
    salva_em: '2026-12-23T20:00:00Z',
    relacao,
  };
  window.chamadas = [];
  Object.assign(window.pywebview.api, {
    situacao_das_copias: () => sucesso({ ...situacaoComum().valor, outro: window.outro }),
    preparar_backup_do_outro: () => {
      window.chamadas.push('preparar');
      const contagens = { orcamentos: 9, servicos: 8, parcelas: 7, recebimentos: 6, retiradas: 5, contas: 2 };
      return sucesso({
        identificador: 'da-loja',
        contagens,
        atuais: { ...contagens, orcamentos: 4 },
        relacao,
        atualizado_em: '2026-12-23T19:00:00Z',
        atuais_atualizados_em: '2026-12-22T19:00:00Z',
        salva_em: window.outro.salva_em,
      });
    },
    restaurar: identificador => {
      window.chamadas.push(`restaurar ${identificador}`);
      window.outro = null;
      return sucesso({ dados: window.dadosGravados, revisao: 20, recuperacao: '' });
    },
    cancelar_restauracao: () => sucesso(null),
    manter_este_computador: () => {
      window.chamadas.push('manter');
      window.outro = null;
      return sucesso(11);
    },
  });
}

const abrir = relacao =>
  abrirAplicativo(navegador, {
    largura: 1366,
    altura: 860,
    espera: 8000,
    preparar: async pagina => {
      await pagina.addInitScript({ path: DADOS_FICTICIOS });
      await pagina.addInitScript(simularOutroComputador, relacao);
    },
  });

const chamadas = pagina => pagina.evaluate(() => window.chamadas);
const faixa = pagina => pagina.locator('.faixa-de-aviso', { hasText: 'LOJA <1>' });

test('com o outro na frente, o aviso leva direto à comparação e à restauração', async () => {
  const { pagina, conferirErros } = await abrir('mais_novo');
  await faixa(pagina)
    .getByText(/tem um backup mais recente/)
    .waitFor();
  assert.equal(await botao(pagina, 'Manter estes').count(), 0);
  const menu = botao(pagina.getByRole('navigation'), 'Backup').locator('small');
  assert.equal(await menu.innerText(), 'Outro computador');
  await capturar(pagina, 'outro-computador-na-frente');

  await botao(faixa(pagina), 'Conferir backup').click();
  const janela = pagina.getByRole('dialog', { name: 'Conferir backup' });
  await janela.getByText('Mais recente que os dados em uso.').waitFor();
  const linha = janela.getByRole('row').filter({ hasText: 'Orçamentos' });
  assert.deepEqual(await linha.locator('td').allInnerTexts(), ['9', '4']);
  await capturar(pagina, 'outro-computador-comparacao');
  assert.deepEqual(await chamadas(pagina), ['preparar']);
  await botao(janela, 'Restaurar e substituir').click();
  await pagina.getByText(/Backup restaurado/).waitFor();
  assert.deepEqual(await chamadas(pagina), ['preparar', 'restaurar da-loja']);
  conferirErros();
});

test('na divergência, dá para ficar com os dados daqui', async () => {
  const { pagina, conferirErros } = await abrir('divergente');
  await irPara(pagina, 'Backup');
  await faixa(pagina)
    .getByText(/Há lançamentos diferentes neste computador/)
    .waitFor();
  await capturar(pagina, 'outro-computador-divergencia');

  const pergunta = pagina.getByRole('dialog', { name: 'Manter os dados deste computador?' });
  await botao(faixa(pagina), 'Manter estes').click();
  await botao(pergunta, 'Voltar').click();
  assert.deepEqual(await chamadas(pagina), []);

  await botao(faixa(pagina), 'Manter estes').click();
  await botao(pergunta, 'Manter estes').click();
  await pagina.getByText('Dados mantidos. Backup feito.', { exact: true }).waitFor();
  assert.deepEqual(await chamadas(pagina), ['manter']);
  assert.equal(await faixa(pagina).count(), 0);
  // As próximas gravações partem da revisão nova.
  assert.equal(await pagina.evaluate(() => revisao), 11);
  conferirErros();
});

test('o aviso que surge com o aplicativo aberto aparece no Fluxo de caixa', async () => {
  const { pagina, conferirErros } = await abrir('mais_novo');
  await faixa(pagina).waitFor();
  await pagina.evaluate(async () => {
    window.outro = null;
    await atualizarSituacaoDasCopias();
  });
  assert.equal(await faixa(pagina).count(), 0);
  await pagina.evaluate(async () => {
    window.outro = { computador: 'LOJA <1>', salva_em: '2026-12-24T10:00:00Z', relacao: 'divergente' };
    await atualizarSituacaoDasCopias();
  });
  assert.equal(await faixa(pagina).count(), 1);
  conferirErros();
});

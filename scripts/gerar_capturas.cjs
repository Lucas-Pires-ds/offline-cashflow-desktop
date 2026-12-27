// Tira as imagens do README. Rode antes gerar_interface.py e exportar_demonstracao.py.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { RAIZ, abrirNavegador, abrirAplicativo, irPara } = require('../tests/support/navegador.cjs');

const DEMONSTRACAO = path.join(RAIZ, 'build/demonstracao.json');
const SIMULACAO = path.join(RAIZ, 'tests/support/dados-ficticios.js');
const LARGURA = 1366;
const ALTURA = 860;
const DESTINO = path.join(RAIZ, 'docs/imagens');

const PAGINAS = [
  ['Fluxo de caixa', 'fluxo-de-caixa'],
  ['Fluxo de caixa', 'fluxo-de-caixa-escuro', { tema: 'escuro' }],
  ['Fluxo de caixa', 'previsao', { trecho: '.quadro-da-previsao' }],
  ['Fluxo de caixa', 'previsao-escuro', { trecho: '.quadro-da-previsao', tema: 'escuro' }],
  ['Serviços', 'servicos', { preparar: ordenarPelaDataMaisNova }],
  ['Orçamentos', 'editor-orcamento', { preparar: abrirOrcamentoEnviado }],
];

async function ordenarPelaDataMaisNova(pagina) {
  const coluna = pagina.locator('thead th[data-coluna="Data"] button');
  await coluna.click();
  await coluna.click();
}

async function abrirOrcamentoEnviado(pagina) {
  const linha = pagina.getByRole('row').filter({ hasText: 'Enviado' }).first();
  await linha.getByRole('button', { name: 'Editar' }).click();
  await pagina.getByRole('dialog').waitFor();
}

async function tirarCapturas() {
  const dados = JSON.parse(fs.readFileSync(DEMONSTRACAO, 'utf8'));
  fs.mkdirSync(DESTINO, { recursive: true });
  const navegador = await abrirNavegador();
  try {
    const { pagina, conferirErros } = await abrirAplicativo(navegador, {
      largura: LARGURA,
      altura: ALTURA,
      espera: 6500,
      preparar: async pagina => {
        // dados-ficticios.js simula o Python. Os dados dele são trocados pelos da demonstração.
        await pagina.addInitScript({ path: SIMULACAO });
        await pagina.addInitScript(demonstracao => {
          window.dadosGravados = demonstracao;
        }, dados);
      },
    });
    await pagina.evaluate(() => document.fonts.ready);
    for (const [titulo, nome, { trecho, preparar, tema = 'claro' } = {}] of PAGINAS) {
      await pagina.evaluate(nome => aplicarTema(nome), tema);
      await irPara(pagina, titulo);
      await pagina.getByRole('heading', { name: titulo, exact: true, level: 1 }).waitFor();
      await preparar?.(pagina);
      await pagina.mouse.move(700, 5);
      const alvo = trecho ? pagina.locator(trecho) : pagina;
      await alvo.screenshot({ path: path.join(DESTINO, `${nome}.png`), animations: 'disabled' });
    }
    conferirErros();
  } finally {
    await navegador.close();
  }
}

tirarCapturas().catch(erro => {
  console.error(erro.message);
  process.exitCode = 1;
});

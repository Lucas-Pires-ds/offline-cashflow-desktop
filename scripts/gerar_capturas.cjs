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

// `altura` aumenta a janela para mostrar mais da página.
const PAGINAS = [
  ['Fluxo de caixa', 'fluxo-de-caixa', { altura: 1500 }],
  ['Análises', 'analises'],
  ['Orçamentos', 'orcamentos'],
  ['Serviços', 'servicos', { ordenar: 'Data' }],
  ['Fluxo de caixa', 'fluxo-de-caixa-escuro', { tema: 'escuro' }],
];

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
    for (const [titulo, nome, { altura = ALTURA, ordenar, tema = 'claro' } = {}] of PAGINAS) {
      await pagina.evaluate(nome => aplicarTema(nome), tema);
      await pagina.setViewportSize({ width: LARGURA, height: altura });
      await irPara(pagina, titulo);
      await pagina.getByRole('heading', { name: titulo, exact: true, level: 1 }).waitFor();
      if (ordenar) {
        // O primeiro clique ordena do mais antigo para o mais novo.
        const coluna = pagina.locator(`thead th[data-coluna="${ordenar}"] button`);
        await coluna.click();
        await coluna.click();
      }
      await pagina.mouse.move(700, 5);
      await pagina.screenshot({ path: path.join(DESTINO, `${nome}.png`) });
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

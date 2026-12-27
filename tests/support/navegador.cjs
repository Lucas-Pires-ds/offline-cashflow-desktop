// Os testes de cada arquivo usam a mesma página e rodam na ordem em que aparecem.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '../..');
const PASTA_DE_CAPTURAS = path.join(RAIZ, 'build/test-artifacts');
const INTERFACE = pathToFileURL(path.join(RAIZ, 'build/interface.html')).href;
const DADOS_FICTICIOS = path.join(__dirname, 'dados-ficticios.js');

const abrirNavegador = () =>
  chromium.launch({
    executablePath: process.env.OFFLINE_CASHFLOW_NAVEGADOR,
    headless: true,
    chromiumSandbox: true,
  });

// `preparar` roda antes de o aplicativo carregar. Sem ele, entram os dados fictícios.
async function abrirAplicativo(navegador, { idioma = 'pt-BR', largura, altura, espera, preparar }) {
  const pagina = await navegador.newPage({
    locale: idioma,
    viewport: { width: largura, height: altura },
  });
  const erros = [];
  pagina.on('pageerror', erro => erros.push(erro.message));
  pagina.setDefaultTimeout(espera);
  if (preparar) await preparar(pagina);
  else await pagina.addInitScript({ path: DADOS_FICTICIOS });
  await pagina.goto(INTERFACE);
  return { pagina, conferirErros: () => assert.deepEqual(erros, []) };
}

function capturar(pagina, nome, opcoes = {}) {
  fs.mkdirSync(PASTA_DE_CAPTURAS, { recursive: true });
  return pagina.screenshot({ path: path.join(PASTA_DE_CAPTURAS, `${nome}.png`), ...opcoes });
}

const botao = (onde, nome) => onde.getByRole('button', { name: nome, exact: true });

// Se algo foi preenchido, o aplicativo pergunta antes de descartar.
async function fecharJanela(pagina) {
  await pagina.keyboard.press('Escape');
  const descartar = pagina.locator('#janela-de-confirmacao[open] #confirmacao-confirmar');
  if (await descartar.isVisible()) await descartar.click();
}

const irPara = (pagina, nome) => botao(pagina.getByRole('navigation'), nome).click();

module.exports = {
  RAIZ,
  DADOS_FICTICIOS,
  abrirNavegador,
  abrirAplicativo,
  capturar,
  botao,
  irPara,
  fecharJanela,
};

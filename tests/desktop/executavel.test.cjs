// Testa dist/OfflineCashflow.exe. Gere antes com scripts/build.ps1.
const assert = require('node:assert/strict');
const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { setTimeout: esperar } = require('node:timers/promises');
const { promisify } = require('node:util');
const { chromium } = require('playwright');
const { RAIZ, botao } = require('../support/navegador.cjs');

const executar = promisify(execFile);
// Para testar outro arquivo, por exemplo quando o de dist está aberto.
const EXECUTAVEL = path.resolve(
  process.env.OFFLINE_CASHFLOW_EXECUTAVEL ?? path.join(RAIZ, 'dist/OfflineCashflow.exe'),
);
const PORTA_DE_TESTE = 18473;
const NOME_DA_COPIA =
  /^OfflineCashflow - [\w-]+-[0-9a-f]{6} - \d{4}-\d{2}-\d{2} \d{2}h\d{2}m\d{2}s\.sqlite3$/;

const pastaDeTeste = fs.mkdtempSync(path.join(RAIZ, 'build/exe-test-'));
const pastaDeDados = path.join(pastaDeTeste, 'dados');
const pastaDaNuvem = path.join(pastaDeTeste, 'sincronizacao');

let aplicativo, navegador, pagina;

// O teste não alcança a janela do Windows que escolhe a pasta.
async function prepararConfiguracao() {
  const codigo = [
    'import sys',
    'from pathlib import Path',
    'sys.path.insert(0, "src")',
    'from backend.armazenamento import Armazenamento',
    'armazenamento = Armazenamento(Path(sys.argv[1]))',
    'armazenamento.escolher_pasta(Path(sys.argv[2]))',
    'armazenamento.salvar_tema("escuro")',
  ].join('\n');
  await executar('python', ['-B', '-c', codigo, pastaDeDados, pastaDaNuvem], { cwd: RAIZ });
}

function abrirExecutavel() {
  return spawn(EXECUTAVEL, [], {
    windowsHide: true,
    env: {
      ...process.env,
      // Evita abrir os dados em uso neste computador.
      OFFLINE_CASHFLOW_DATA_DIR: pastaDeDados,
      WEBVIEW2_USER_DATA_FOLDER: path.join(pastaDeTeste, 'webview'),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORTA_DE_TESTE} --disable-background-networking`,
    },
  });
}

async function conectar() {
  const mensagens = [];
  let ultimoErro = '';
  aplicativo.stderr?.on('data', dados => mensagens.push(String(dados)));
  const limite = Date.now() + 30000;
  while (Date.now() < limite && aplicativo.exitCode === null) {
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${PORTA_DE_TESTE}`, { timeout: 1200 });
    } catch (erro) {
      ultimoErro = erro.message;
      await esperar(300);
    }
  }
  throw Error(`O WebView2 não iniciou a conexão de teste. ${mensagens.join(' ')} ${ultimoErro}`);
}

async function fecharPelaJanela() {
  const { stdout } = await executar(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Get-CimInstance Win32_Process -Filter 'ParentProcessId = ${aplicativo.pid}' | Select-Object -ExpandProperty ProcessId`,
    ],
    { windowsHide: true },
  );
  const filhos = stdout.trim().split(/\s+/).filter(Boolean);
  await executar(
    'python',
    [path.join(RAIZ, 'tests/support/fechar_janela.py'), String(aplicativo.pid), ...filhos],
    { windowsHide: true },
  );
  for (let i = 0; i < 70 && aplicativo.exitCode === null; i++) await esperar(220);
}

before(async () => {
  fs.mkdirSync(pastaDaNuvem);
  await prepararConfiguracao();
  aplicativo = abrirExecutavel();
  navegador = await conectar();
  // Na primeira abertura, a conexão pode ficar pronta antes da página.
  const [contexto] = navegador.contexts();
  pagina = contexto.pages()[0] ?? (await contexto.waitForEvent('page'));
  pagina.setDefaultTimeout(10000);
});

after(async () => {
  await navegador?.close().catch(() => {});
  if (aplicativo?.exitCode === null) {
    const encerrar = ['/PID', String(aplicativo.pid), '/T', '/F'];
    await executar('taskkill.exe', encerrar, { windowsHide: true }).catch(() => {});
  }
});

const copias = () =>
  fs
    .readdirSync(path.join(pastaDaNuvem, 'Backups-OfflineCashflow'))
    .filter(arquivo => arquivo.endsWith('.sqlite3'));

async function criarOrcamento(nome) {
  await botao(pagina, 'Novo orçamento').click();
  const janela = pagina.getByRole('dialog');
  const campo = rotulo => janela.getByLabel(rotulo, { exact: true });
  await janela.getByLabel('Nome do cliente').fill(nome);
  await campo('Peça ou serviço').fill('Painel');
  await campo('Largura (m)').fill('0,80');
  await campo('Altura (m)').fill('1,50');
  await campo('Valor (R$)').fill('385,00');
  await janela.getByRole('button', { name: 'Adicionar item' }).click();
  await campo('Peça ou serviço').last().fill('Balcão');
  await campo('Valor (R$)').last().fill('1.165,00');
  await janela.locator('#itens-total').getByText('R$ 1.550,00').waitFor();
  assert.equal(await janela.locator('#previa li').count(), 2);
  assert.match(await janela.getByLabel('Data do orçamento').inputValue(), /^\d{2}\/\d{2}\/\d{4}$/);
  await janela.getByRole('button', { name: 'Salvar orçamento' }).click();
  await pagina.getByRole('rowheader', { name: new RegExp(nome, 'i') }).waitFor();
}

test('abre a interface gravada dentro do executável', async () => {
  await pagina.getByRole('heading', { name: 'Fluxo de caixa', exact: true }).waitFor();
  assert.match(pagina.url(), /^file:\/\/\/.*\/interface\.html#tema=escuro$/);
  await botao(pagina, 'Recolher menu').click();
  assert.equal(await pagina.locator('aside').evaluate(menu => menu.offsetWidth), 62);
  await botao(pagina, 'Expandir menu').click();
});

test('abre no tema gravado, e a troca fica na configuração', async () => {
  const fundo = () => pagina.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.equal(await fundo(), 'rgb(15, 21, 34)');
  await botao(pagina.getByRole('navigation'), 'Configurações').click();
  await pagina.getByLabel('Tema', { exact: true }).selectOption('Claro');
  assert.equal(await fundo(), 'rgb(244, 245, 250)');
  const lerTema = () =>
    JSON.parse(fs.readFileSync(path.join(pastaDeDados, 'backup-config.json'), 'utf8')).tema;
  for (let i = 0; i < 20 && lerTema() !== 'claro'; i++) await esperar(100);
  assert.equal(lerTema(), 'claro');
  await botao(pagina.getByRole('navigation'), 'Orçamentos').click();
});

test('a demonstração abre em uma pasta separada e volta para a base do usuário', async () => {
  await botao(pagina, 'Fluxo de caixa').click();
  await botao(pagina, 'Abrir demonstração').click();
  await pagina.getByText('Dados de exemplo', { exact: true }).waitFor();
  assert.ok((await pagina.evaluate(() => estado.servicos.length)) > 400);
  assert.equal(fs.existsSync(path.join(pastaDeDados, 'demonstracao', 'cashflow.sqlite3')), true);
  await pagina.screenshot({ path: path.join(pastaDeTeste, 'demonstracao.png') });
  await botao(pagina, 'Sair da demonstração').click();
  await pagina.getByText('Dados de exemplo', { exact: true }).waitFor({ state: 'detached' });
  assert.equal(await pagina.evaluate(() => estado.servicos.length), 0);
  await botao(pagina.getByRole('navigation'), 'Orçamentos').click();
});

test('grava, exclui e desfaz no banco de verdade', async () => {
  await criarOrcamento('Cliente fictício A');
  const linha = pagina.getByRole('row').filter({ hasText: 'Cliente Fictício A' });
  await botao(linha, 'Excluir').click();
  const pergunta = pagina.getByRole('dialog', { name: 'Excluir orçamento?' });
  await botao(pergunta, 'Excluir orçamento').click();
  await linha.waitFor({ state: 'detached' });
  await botao(pagina, 'Desfazer').click();
  await linha.waitFor();

  await pagina.getByRole('button', { name: /Ver 2 itens/ }).click();
  const painel = pagina.locator('#painel-de-detalhes');
  await painel.getByText('0,80 × 1,50', { exact: true }).waitFor();
  await painel.getByRole('button', { name: 'Fechar painel' }).click();
});

test('Fazer backup grava uma cópia com data e hora no nome', async () => {
  await botao(pagina.getByRole('navigation'), 'Backup').click();
  await botao(pagina, 'Fazer backup').click();
  await pagina.getByText(/Último backup feito/).waitFor();
  assert.equal(copias().length, 1);
  assert.match(copias()[0], NOME_DA_COPIA);
  assert.equal(await botao(pagina, 'Fechar aplicativo').count(), 0);
  await pagina.screenshot({ path: path.join(pastaDeTeste, 'backup.png') });
});

test('fechar a janela grava outra cópia e encerra o aplicativo', async () => {
  await botao(pagina, 'Fluxo de caixa').click();
  await criarOrcamento('Cliente fictício B');
  await fecharPelaJanela();
  assert.equal(aplicativo.exitCode, 0);
  assert.equal(copias().length, 2);
});

const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const {
  abrirNavegador,
  abrirAplicativo,
  capturar,
  botao,
  irPara,
  fecharJanela,
} = require('../support/navegador.cjs');

const PAGINAS = [
  'Fluxo de caixa',
  'Análises',
  'Orçamentos',
  'Serviços',
  'Clientes',
  'A receber',
  'A pagar',
  'Contas',
  'Retiradas',
  'Peças e serviços',
  'Configurações',
  'Backup',
];
// Nível AA da WCAG para texto comum.
const CONTRASTE_MINIMO = 4.5;

let navegador, pagina, conferirErros;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1366,
    altura: 900,
    espera: 6500,
  }));
  await pagina.getByRole('heading', { name: 'Fluxo de caixa', exact: true }).waitFor();
});
after(() => navegador?.close());

const corDeFundo = () => pagina.evaluate(() => getComputedStyle(document.body).backgroundColor);
const CLARO = 'rgb(244, 245, 250)';
const ESCURO = 'rgb(15, 21, 34)';

// Botões desativados não entram na regra da WCAG.
const textosComPoucoContraste = () =>
  pagina.evaluate(minimo => {
    const lerCor = texto => {
      const [r, g, b, a = 1] = texto.match(/[\d.]+/g).map(Number);
      return { r, g, b, a };
    };
    const misturar = (cima, baixo) => {
      const canal = nome => cima[nome] * cima.a + baixo[nome] * (1 - cima.a);
      return { r: canal('r'), g: canal('g'), b: canal('b'), a: 1 };
    };
    const luminancia = cor => {
      const [r, g, b] = [cor.r, cor.g, cor.b].map(valor => {
        const canal = valor / 255;
        return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const fundoDe = elemento => {
      const camadas = [];
      for (let atual = elemento; atual; atual = atual.parentElement) {
        const cor = lerCor(getComputedStyle(atual).backgroundColor);
        if (cor.a) camadas.push(cor);
        if (cor.a === 1) break;
      }
      return camadas.reverse().reduce((baixo, cima) => misturar(cima, baixo), lerCor('rgb(255, 255, 255)'));
    };
    const raiz = document.querySelector('dialog[open]') ?? document.body;
    const problemas = new Set();
    for (const elemento of raiz.querySelectorAll('*')) {
      const temTexto = [...elemento.childNodes].some(no => no.nodeType === 3 && no.data.trim());
      const ehCampo = elemento.matches('input, select, textarea');
      if ((!temTexto && !ehCampo) || !elemento.checkVisibility({ visibilityProperty: true })) continue;
      if (elemento.closest(':disabled, svg, option, .so-para-leitor-de-tela')) continue;
      const fundo = fundoDe(elemento);
      const texto = misturar(lerCor(getComputedStyle(elemento).color), fundo);
      const [maior, menor] = [luminancia(texto), luminancia(fundo)].sort((a, b) => b - a);
      const contraste = (maior + 0.05) / (menor + 0.05);
      if (contraste < minimo) {
        const nome = elemento.className || elemento.tagName;
        problemas.add(`${nome}: ${elemento.textContent.trim().slice(0, 30)} (${contraste.toFixed(2)})`);
      }
    }
    return [...problemas];
  }, CONTRASTE_MINIMO);

test('sem escolha, o aplicativo segue o tema do Windows', async () => {
  await pagina.emulateMedia({ colorScheme: 'light' });
  assert.equal(await corDeFundo(), CLARO);
  await pagina.emulateMedia({ colorScheme: 'dark' });
  assert.equal(await corDeFundo(), ESCURO);
  await pagina.emulateMedia({ colorScheme: 'light' });
});

test('a escolha vale na hora, é gravada e ganha do tema do Windows', async () => {
  await irPara(pagina, 'Configurações');
  const tema = pagina.getByLabel('Tema', { exact: true });
  assert.equal(await tema.inputValue(), 'sistema');
  await tema.selectOption('Escuro');
  assert.equal(await corDeFundo(), ESCURO);
  assert.equal(await pagina.evaluate(() => window.temaGravado), 'escuro');
  // O tema não entra na base nem no Desfazer.
  assert.equal(await botao(pagina, 'Desfazer').count(), 0);
  await irPara(pagina, 'Clientes');
  await irPara(pagina, 'Configurações');
  assert.equal(await tema.inputValue(), 'escuro');
});

test('se a escolha não puder ser gravada, o tema anterior volta', async () => {
  await pagina.evaluate(() => {
    window.salvarTemaDeVerdade = window.pywebview.api.salvar_tema;
    window.pywebview.api.salvar_tema = () => ({ ok: false, erro: 'Disco indisponível.' });
  });
  const tema = pagina.getByLabel('Tema', { exact: true });
  await tema.selectOption('Claro');
  await pagina.getByText('Disco indisponível.', { exact: true }).waitFor();
  assert.equal(await tema.inputValue(), 'escuro');
  assert.equal(await corDeFundo(), ESCURO);
  await pagina.evaluate(() => {
    window.pywebview.api.salvar_tema = window.salvarTemaDeVerdade;
  });
});

test('o tema do endereço vale antes de os dados carregarem', async () => {
  const outra = await navegador.newPage({ colorScheme: 'light' });
  await outra.goto(`${pagina.url()}#tema=escuro`); // sem o Python simulado, a tela fica carregando
  assert.equal(await outra.evaluate(() => getComputedStyle(document.body).backgroundColor), ESCURO);
  await outra.goto('about:blank');
  await outra.goto(`${pagina.url()}#tema=roxo`);
  assert.equal(await outra.evaluate(() => getComputedStyle(document.body).backgroundColor), CLARO);
  await outra.close();
});

for (const tema of ['claro', 'escuro']) {
  test(`no tema ${tema}, todo texto tem contraste suficiente`, async () => {
    await pagina.evaluate(nome => {
      aplicarTema(nome);
      filtroDeParcelas = 'Todas';
      filtroDeDespesas = 'Todas';
      // Cobre as cores de todas as situações.
      SITUACOES_DO_ORCAMENTO.forEach((situacao, i) => {
        estado.orcamentos.push({ ...estado.orcamentos[0], id: `Q-08${i}`, situacao });
      });
      SITUACOES_DO_SERVICO.forEach((situacao, i) => {
        const servico = structuredClone(estado.servicos[0]);
        estado.servicos.push({ ...servico, id: `S-08${i}`, orcamento: '', situacao });
      });
    }, tema);
    const problemas = [];
    const conferir = async onde =>
      problemas.push(...(await textosComPoucoContraste()).map(texto => `${onde} · ${texto}`));
    for (const nome of PAGINAS) {
      await irPara(pagina, nome);
      await conferir(nome);
      await capturar(pagina, `tema-${tema}-${nome}`, { fullPage: true });
    }

    await irPara(pagina, 'Orçamentos');
    await botao(pagina, 'Novo orçamento').click();
    await conferir('Janela do orçamento');
    await capturar(pagina, `tema-${tema}-janela`);
    await fecharJanela(pagina);
    await botao(pagina, 'Ver orçamento').first().click();
    await conferir('Painel de detalhes');
    await capturar(pagina, `tema-${tema}-detalhes`);
    await pagina.keyboard.press('Escape');
    await irPara(pagina, 'Serviços');
    await botao(pagina, 'Editar').first().click();
    await pagina.getByRole('dialog').getByLabel('Situação', { exact: true }).selectOption('Cancelado');
    await conferir('Janela do serviço');
    await capturar(pagina, `tema-${tema}-servico`);
    await fecharJanela(pagina);
    await irPara(pagina, 'Orçamentos');
    await pagina.locator('main button[aria-label="Excluir"]:enabled').first().click();
    await conferir('Confirmação');
    await capturar(pagina, `tema-${tema}-confirmacao`);
    await pagina.keyboard.press('Escape');
    assert.deepEqual([...new Set(problemas)], []);
  });
}

test('nenhum erro de JavaScript', () => conferirErros());

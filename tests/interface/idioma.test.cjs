const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const {
  abrirNavegador,
  abrirAplicativo,
  capturar,
  botao,
  irPara,
  fecharJanela: descartarJanela,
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
const TERMOS_TECNICOS = /\bSQLite\b|\bJSON\b|\.sqlite3\b|\b[QS]-\d{4}\b|\bBanco em uso\b/i;
const DATA_BRASILEIRA = /^\d{2}\/\d{2}\/\d{4}$/;

let navegador, pagina, janela, conferirErros, hoje, hojeFormatado;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    idioma: 'en-US',
    largura: 1280,
    altura: 860,
    espera: 6000,
  }));
  janela = pagina.getByRole('dialog');
  [hoje, hojeFormatado] = await pagina.evaluate(() => [hoje, formatarData(hoje)]);
});
after(() => navegador?.close());

const campo = nome => janela.getByLabel(nome, { exact: true });
const fecharJanela = () => descartarJanela(pagina);

test('nenhuma página mostra termos técnicos ou códigos', async () => {
  for (const nome of PAGINAS) {
    await irPara(pagina, nome);
    await pagina.getByRole('heading', { name: nome, exact: true }).waitFor();
    assert.doesNotMatch(await pagina.getByRole('main').innerText(), TERMOS_TECNICOS, `Página ${nome}`);
  }
});

test('o orçamento novo começa com a data de hoje no padrão brasileiro', async () => {
  await irPara(pagina, 'Orçamentos');
  await botao(pagina, 'Novo orçamento').click();
  assert.equal(await campo('Data do orçamento').inputValue(), hojeFormatado);
  await fecharJanela();
});

test('trocar só o dia da data não embaralha o campo nem o resumo do orçamento', async () => {
  await irPara(pagina, 'Orçamentos');
  await botao(pagina, 'Novo orçamento').click();
  const data = janela.locator('[name="data"]');
  const resumo = () => janela.locator('.previa-dados > span').first().textContent();
  const [, mes, ano] = hojeFormatado.split('/');
  assert.equal(await resumo(), hojeFormatado);

  // Sem o dia, o mês e o ano ficam no lugar, e o resumo espera a data completa.
  await data.click();
  await pagina.keyboard.press('Home');
  await pagina.keyboard.press('Delete');
  await pagina.keyboard.press('Delete');
  assert.equal(await data.inputValue(), `/${mes}/${ano}`);
  assert.equal(await resumo(), 'Data a definir');

  await pagina.keyboard.type('1');
  assert.equal(await data.inputValue(), `1/${mes}/${ano}`);
  assert.equal(await resumo(), `01/${mes}/${ano}`);
  await pagina.keyboard.type('5');
  assert.equal(await data.inputValue(), `15/${mes}/${ano}`);
  assert.equal(await resumo(), `15/${mes}/${ano}`);

  await data.fill('');
  await data.pressSequentially(`15${mes}${ano}`);
  assert.equal(await data.inputValue(), `15/${mes}/${ano}`);
  assert.equal(await resumo(), `15/${mes}/${ano}`);

  // Dia e mês de um dígito são completados ao sair do campo.
  await data.fill('');
  await data.pressSequentially('1/2/2027');
  assert.equal(await data.inputValue(), '1/2/2027');
  await pagina.keyboard.press('Tab');
  assert.equal(await data.inputValue(), '01/02/2027');
  assert.equal(await resumo(), '01/02/2027');
  await fecharJanela();
});

test('números, datas, telefones e nomes digitados são lidos do jeito certo', async () => {
  const lidos = await pagina.evaluate(() => {
    const erroDaData = valor => {
      try {
        return lerCampoDeData({
          value: valor,
          required: true,
          dataset: { nomeDoCampo: 'Data', periodo: 'data' },
        });
      } catch (erro) {
        return erro.message;
      }
    };
    const anoLimite = Number(hoje.slice(0, 4)) + 10;
    return {
      numeros: [
        lerNumero('1.234'),
        lerNumero('1.234,56'),
        lerNumero('0,6'),
        lerNumero('12.5'),
        // O zero na frente mostra que o ponto não separa milhares.
        lerNumero('0.605'),
        // Nas medidas, o ponto nunca separa milhares.
        lerNumero('1.234', { milhar: false }),
        lerNumero('1,25', { milhar: false }),
      ],
      datas: [
        erroDaData('1/2/2027'),
        erroDaData('31/02/2027'),
        erroDaData('26/12/2062'),
        erroDaData('01/01/1900'),
        erroDaData(`31/12/${anoLimite}`),
      ],
      anoLimite,
      telefones: [
        '11987654321',
        '1133334444',
        '98765-4321',
        '3333-4444',
        '0800 123 4567',
        '+55 11 98765-4321',
      ].map(formatarTelefone),
      nomes: ['MARIA DA SILVA', 'joão de souza', 'Maria da silva', 'LG Construtora LTDA', 'Banco BB'].map(
        formatarNome,
      ),
    };
  });
  assert.deepEqual(lidos.numeros, [1234, 1234.56, 0.6, 12.5, null, null, 1.25]);
  const foraDaFaixa = `Data: confira o ano. Ele precisa estar entre 2000 e ${lidos.anoLimite}.`;
  assert.deepEqual(lidos.datas, [
    '2027-02-01',
    'Data: informe uma data válida como 23/03/2026.',
    foraDaFaixa,
    foraDaFaixa,
    `${lidos.anoLimite}-12-31`,
  ]);
  assert.deepEqual(lidos.telefones, [
    '(11) 98765-4321',
    '(11) 3333-4444',
    '98765-4321',
    '3333-4444',
    '0800 123 4567',
    '+55 11 98765-4321',
  ]);
  assert.deepEqual(lidos.nomes, [
    'Maria da Silva',
    'João de Souza',
    'Maria da Silva',
    'LG Construtora LTDA',
    'Banco BB',
  ]);
});

test('siglas e marcas não perdem as maiúsculas', async () => {
  const lidos = await pagina.evaluate(() => ({
    nomes: ['OdontoVida', 'PagBank', 'iFood', 'BB', 'LG CONSTRUTORA', 'DR JOÃO', 'ANA', 'casa e cia me'].map(
      formatarNome,
    ),
    descricoes: ['IPTU', 'iptu 2027', 'CONTA DE LUZ', 'TROCA DO CANO DE PVC', 'Conta VIVO'].map(
      formatarDescricao,
    ),
  }));
  assert.deepEqual(lidos.nomes, [
    'OdontoVida',
    'PagBank',
    'iFood',
    'BB',
    'LG Construtora',
    'Dr João',
    'Ana',
    'Casa e Cia ME',
  ]);
  assert.deepEqual(lidos.descricoes, [
    'IPTU',
    'IPTU 2027',
    'Conta de luz',
    'Troca do cano de PVC',
    'Conta VIVO',
  ]);
});

test('corrigir só as maiúsculas de um nome é gravado', async () => {
  await irPara(pagina, 'Clientes');
  const gravado = () => pagina.evaluate(() => dadosGravados.clientes.at(-1).nome);
  const salvar = async nome => {
    await campo('Nome do cliente').fill(nome);
    await botao(janela, 'Salvar cliente').click();
    await janela.waitFor({ state: 'hidden' });
  };
  await botao(pagina, 'Novo cliente').click();
  await salvar('lg construtora');
  await botao(pagina.getByRole('row').filter({ hasText: 'Lg Construtora' }), 'Editar').click();
  await salvar('LG Construtora');
  assert.equal(await gravado(), 'LG Construtora');
  // Sem mudança, o texto original continua como foi digitado.
  await pagina.evaluate(() => {
    estado.clientes.at(-1).nome = 'LG CONSTRUTORA';
    desenharTela();
  });
  await botao(pagina.getByRole('row').filter({ hasText: 'LG Construtora' }), 'Editar').click();
  await campo('Cidade').fill('Monte Claro');
  await botao(janela, 'Salvar cliente').click();
  await janela.waitFor({ state: 'hidden' });
  assert.equal(await gravado(), 'LG CONSTRUTORA');
  await irPara(pagina, 'Fluxo de caixa');
});

test('a medida com três casas é recusada com uma explicação', async () => {
  await botao(pagina, 'Novo orçamento').click();
  await campo('Nome do cliente').fill('Cliente da medida');
  await janela.getByLabel('Peça ou serviço').first().fill('Painel');
  await janela.getByLabel('Largura (m)').first().fill('0.605');
  await botao(janela, 'Salvar orçamento').click();
  await janela
    .getByText('Largura (m): use no máximo duas casas depois da vírgula, como 12,50.', { exact: true })
    .waitFor();
  await fecharJanela();
});

test('o aplicativo aberto de um dia para o outro passa a usar a data nova', async () => {
  const [antes, depois, real] = await pagina.evaluate(() => {
    hoje = somarDias(-1, hoje); // como se o aplicativo estivesse aberto desde ontem
    const ontem = hoje;
    conferirViradaDoDia();
    return [ontem, hoje, dataLocal()];
  });
  assert.notEqual(antes, real);
  assert.equal(depois, real);
});

test('o calendário abre em português e preenche a data pelo mouse e pelo teclado', async () => {
  await botao(pagina, 'Novo orçamento').click();
  const calendario = pagina.locator('#calendario');
  await campo('Data do orçamento').fill('10/03/2026');
  await botao(janela, 'Abrir calendário').click();
  assert.equal(await calendario.locator('strong').textContent(), 'março de 2026');
  assert.equal(await calendario.locator('[aria-pressed="true"]').textContent(), '10');

  await botao(calendario, 'Próximo mês').click();
  await botao(calendario, '15').click();
  assert.equal(await campo('Data do orçamento').inputValue(), '15/04/2026');
  assert.equal(await calendario.isVisible(), false);
  await janela.locator('#previa').getByText('15/04/2026').waitFor();

  await campo('Data do orçamento').press('Alt+ArrowDown');
  await pagina.keyboard.press('ArrowRight');
  await pagina.keyboard.press('ArrowDown');
  await pagina.keyboard.press('Enter');
  assert.equal(await campo('Data do orçamento').inputValue(), '23/04/2026');

  // Esc fecha só o calendário.
  await botao(janela, 'Abrir calendário').click();
  await botao(janela, 'Abrir calendário').click();
  assert.equal(await calendario.isVisible(), false);
  await botao(janela, 'Abrir calendário').click();
  await pagina.keyboard.press('Escape');
  assert.equal(await calendario.isVisible(), false);
  assert.equal(await campo('Data do orçamento').isVisible(), true);
  await capturar(pagina, 'calendario');
  await fecharJanela();
});

test('nomes em maiúsculas são arrumados e o serviço não mostra o código', async () => {
  await irPara(pagina, 'Serviços');
  await pagina.evaluate(() => {
    estado.clientes[0].nome = 'MARIA DA SILVA';
    desenharTela();
  });
  const maria = pagina.getByRole('row').filter({ hasText: 'Maria da Silva' });
  assert.equal(await maria.count(), 1);
  assert.doesNotMatch(await maria.innerText(), /S-0001/);
  await botao(maria, 'Editar').click();
  assert.match(await campo('Data do serviço').inputValue(), DATA_BRASILEIRA);
  assert.doesNotMatch(await janela.innerText(), TERMOS_TECNICOS);
  await fecharJanela();
});

test('Ver parcelas mostra só o serviço escolhido', async () => {
  const maria = pagina.getByRole('row').filter({ hasText: 'Maria da Silva' });
  await botao(maria, 'Ver parcelas').click();
  await pagina
    .locator('#pagina')
    .getByText('Maria da Silva · Troca do painel frontal', { exact: true })
    .waitFor();
  assert.equal(await pagina.getByRole('rowheader').count(), 2);
  assert.equal(await pagina.getByRole('searchbox').inputValue(), '');
});

test('reagendamento, recebimento e conta usam datas e valores brasileiros', async () => {
  await botao(pagina, 'Reagendar').first().click();
  assert.match(await campo('Novo vencimento').inputValue(), DATA_BRASILEIRA);
  await fecharJanela();

  await botao(pagina, 'Receber').first().click();
  assert.equal(await campo('Data do recebimento').inputValue(), hojeFormatado);
  assert.match(await campo('Valor recebido (R$)').inputValue(), /^\d+,\d{2}$/);
  await fecharJanela();

  await botao(pagina, 'Ver todos os serviços').click();
  assert.ok((await pagina.getByRole('rowheader').count()) > 2);

  await irPara(pagina, 'Contas');
  await botao(pagina, 'Editar').first().click();
  assert.match(await campo('Data do saldo inicial').inputValue(), DATA_BRASILEIRA);
  await fecharJanela();
});

test('o calendário respeita a data máxima e também escolhe meses', async () => {
  await irPara(pagina, 'Retiradas');
  await botao(pagina, 'Registrar retirada').click();
  const calendario = pagina.locator('#calendario');

  // A retirada não aceita data futura.
  await botao(janela, 'Abrir calendário').first().click();
  assert.equal(await botao(calendario, 'Hoje').isEnabled(), true);
  await botao(calendario, 'Próximo mês').click();
  assert.equal(await calendario.locator('.calendario-grade button:enabled').count(), 0);
  await pagina.keyboard.press('Escape');

  await botao(janela, 'Abrir calendário').last().click();
  assert.equal(await calendario.locator('strong').textContent(), hoje.slice(0, 4));
  await botao(calendario, 'jan').click();
  assert.equal(await campo('Mês de referência').inputValue(), `01/${hoje.slice(0, 4)}`);
  await fecharJanela();
});

test('a retirada recusa datas inexistentes e grava no formato interno', async () => {
  const mes = hoje.slice(0, 7);
  const mesFormatado = mes.split('-').reverse().join('/');
  await irPara(pagina, 'Retiradas');
  await botao(pagina, 'Registrar retirada').click();
  assert.equal(await campo('Data da retirada').inputValue(), hojeFormatado);
  assert.equal(await campo('Mês de referência').inputValue(), mesFormatado);
  await campo('Sócio').selectOption('Marina');
  await campo('Conta de saída').selectOption('A-0001');
  await campo('Valor pago (R$)').fill('1.025,50');

  await campo('Data da retirada').fill('29/02/2025');
  await botao(janela, 'Registrar retirada').click();
  await janela.getByText(/Data da retirada: informe uma data válida/).waitFor();
  assert.equal(await campo('Data da retirada').getAttribute('aria-invalid'), 'true');

  // Data colada no formato interno.
  await campo('Data da retirada').fill(hoje);
  assert.equal(await campo('Data da retirada').inputValue(), hojeFormatado);

  await campo('Mês de referência').fill('132026');
  await botao(janela, 'Registrar retirada').click();
  await janela.getByText(/Mês de referência: informe um mês válido/).waitFor();

  await campo('Mês de referência').fill(mesFormatado.replace('/', ''));
  assert.equal(await campo('Mês de referência').inputValue(), mesFormatado);
  assert.equal(await janela.locator('#formulario-erro').textContent(), '');
  await capturar(pagina, 'retirada-pt-br');

  await botao(janela, 'Registrar retirada').click();
  await pagina.getByText('Retirada registrada.', { exact: true }).waitFor();
  const gravada = await pagina.evaluate(() => {
    const retirada = dadosGravados.retiradas.at(-1);
    return [retirada.data, retirada.mesReferencia, retirada.valor];
  });
  assert.deepEqual(gravada, [hoje, mes, 102550]);
});

test('nenhum erro de JavaScript', () => conferirErros());

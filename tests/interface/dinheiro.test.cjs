const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { abrirNavegador, abrirAplicativo, capturar, botao, irPara } = require('../support/navegador.cjs');

let navegador, pagina, janela, conferirErros;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1366,
    altura: 800,
    espera: 6500,
  }));
  janela = pagina.getByRole('dialog');
  await pagina.getByRole('heading', { name: 'Fluxo de caixa', exact: true }).waitFor();
});
after(() => navegador?.close());

const campo = rotulo => janela.getByLabel(rotulo, { exact: true });
const linhaCom = texto => pagina.getByRole('row').filter({ hasText: texto });
const semEspacoEspecial = texto => texto.replaceAll('\u00a0', ' ');
const caixa = () =>
  pagina.evaluate(() => {
    const { saldo, disponivel } = calcularCaixa(estado, hoje);
    const movimentos = listarMovimentos(estado, hoje);
    const inicial = somar(estado.contas, conta => conta.saldoInicial);
    // O saldo e a soma dos movimentos são calculados separadamente e precisam bater.
    return { saldo, disponivel, pelosMovimentos: inicial + somar(movimentos, item => item.valor) };
  });

async function abrirServico(cliente) {
  await irPara(pagina, 'Serviços');
  await botao(linhaCom(cliente), 'Editar').click();
}

async function confirmarCancelamento() {
  await botao(janela, 'Salvar serviço').click();
  const pergunta = pagina.getByRole('dialog', { name: 'Cancelar serviço?' });
  const texto = semEspacoEspecial(await pergunta.innerText());
  await botao(pergunta, 'Cancelar serviço').click();
  await pagina.locator('#janela').waitFor({ state: 'hidden' });
  return texto;
}

test('somar meses respeita o último dia do mês e a virada do ano', async () => {
  const datas = await pagina.evaluate(() => [
    avancarMeses(1, '2027-01-31'),
    avancarMeses(1, '2028-01-31'),
    avancarMeses(2, '2027-01-31'),
    avancarMeses(3, '2026-11-30'),
    avancarMeses(0, '2026-12-31'),
  ]);
  assert.deepEqual(datas, ['2027-02-28', '2028-02-29', '2027-03-31', '2027-02-28', '2026-12-31']);
});

test('as parcelas nascem uma por mês e acompanham a data nova do serviço', async () => {
  const lidos = await pagina.evaluate(() => {
    const planejar = condicaoRecebimento => ({
      data: '2027-01-31',
      valor: 100000,
      condicaoRecebimento,
      parcelas: planejarParcelas({ data: '2027-01-31', valor: 100000, condicaoRecebimento }),
    });
    const vencimentos = servico => servico.parcelas.map(parcela => parcela.vencimento);
    const servico = planejar('3x');
    const antes = vencimentos(servico);
    servico.parcelas[1].vencimentoRevisado = '2027-02-10'; // combinado à parte: não muda
    servico.data = '2027-02-15';
    const novos = levarParcelasParaANovaData(servico, '2027-01-31');
    return { antes, novos, depois: vencimentos(servico), sinal: vencimentos(planejar('Sinal + 50%')) };
  });
  assert.deepEqual(lidos.antes, ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.deepEqual(lidos.novos, ['2027-02-15', '2027-04-15']);
  assert.deepEqual(lidos.depois, ['2027-02-15', '2027-02-28', '2027-04-15']);
  assert.deepEqual(lidos.sinal, ['2027-01-31', '2027-01-31']);
});

test('mudar o valor do serviço mantém os vencimentos combinados', async () => {
  const antes = await pagina.evaluate(() => {
    const servico = estado.servicos[3]; // sem recebimentos
    servico.parcelas[0].vencimentoRevisado = somarDias(40);
    desenharTela();
    return servico.parcelas.map(vencimentoAtual);
  });
  await abrirServico('Clínica Jardim Norte');
  await janela.getByText('Itens e valor do serviço', { exact: true }).click();
  await campo('Valor (R$)').fill('2.810,00');
  await botao(janela, 'Salvar serviço').click();
  await pagina.getByText(/Os vencimentos foram mantidos/).waitFor();
  const depois = await pagina.evaluate(() => {
    const { parcelas } = dadosGravados.servicos[3];
    return { datas: parcelas.map(vencimentoAtual), valores: parcelas.map(parcela => parcela.valor) };
  });
  assert.deepEqual(depois, { datas: antes, valores: [140500, 140500] });

  // Só a última parcela absorve a mudança.
  const combinados = await pagina.evaluate(() => {
    const servico = { ...structuredClone(estado.servicos[3]), valor: 300000 };
    servico.parcelas[0].valor = 200000;
    servico.parcelas[1].valor = 81000;
    repartirValorNovo(servico, 281000);
    return servico.parcelas.map(parcela => parcela.valor);
  });
  assert.deepEqual(combinados, [200000, 100000]);
});

test('o lucro dos sócios é reservado conforme o cliente paga', async () => {
  const lidos = await pagina.evaluate(() => {
    const dados = structuredClone(estado);
    const servico = dados.servicos[0];
    // Lucro de R$ 1.000: metade da empresa, e R$ 250 para cada sócio.
    Object.assign(servico, { valor: 300000, custos: [200000, 0, 0, 0], data: somarDias(20) });
    Object.assign(servico, { percentualEmpresa: 50, percentualPrimeiroSocio: 50 });
    servico.parcelas = [
      { valor: 150000, vencimento: hoje, recebimentos: [] },
      { valor: 150000, vencimento: somarDias(25), recebimentos: [] },
    ];
    Object.assign(dados, { servicos: [servico], retiradas: [] });
    const resumo = () => {
      const resultado = calcularCaixa(dados, hoje);
      const previsao = preverSaldo(resultado);
      return {
        reservado: resultado.reservas.map(reserva => reserva.reservado),
        previsto: resultado.reservas.map(reserva => reserva.previsto),
        previsaoFecha:
          previsao.at(-1).saldo - resultado.disponivel ===
          somar(previsao, ponto => ponto.entradas - ponto.saidas - ponto.socios),
        ganho: previsao.at(-1).saldo - resultado.disponivel,
      };
    };
    const semReceber = resumo();
    servico.parcelas[0].recebimentos.push({ valor: 150000, data: hoje, conta: 'A-0001' });
    return { semReceber, comMetade: resumo() };
  });
  // Sem recebimento nada é reservado, e a previsão desconta a parte dos sócios das parcelas.
  assert.deepEqual(lidos.semReceber, {
    reservado: [0, 0],
    previsto: [25000, 25000],
    previsaoFecha: true,
    ganho: 50000, // o lucro da empresa
  });
  assert.deepEqual(lidos.comMetade, {
    reservado: [12500, 12500],
    previsto: [12500, 12500],
    previsaoFecha: true,
    ganho: -75000, // ainda entram 1.500, saem 2.000 de custo e 250 são dos sócios
  });
});

test('cancelar mantém o custo gasto e o sinal, e a devolução sai do caixa', async () => {
  // Residencial Horizonte: venda de R$ 4.850, custo de R$ 1.280 e R$ 2.000 recebidos.
  const antes = await caixa();
  await abrirServico('Residencial Horizonte');
  assert.equal(await campo('Custo já gasto (R$)').isVisible(), false);
  await campo('Situação').selectOption('Cancelado');
  assert.equal(await campo('Custo já gasto (R$)').inputValue(), '1.280,00');
  await campo('Custo já gasto (R$)').fill('500,00');
  await campo('Valor devolvido ao cliente (R$)').fill('2.000,01');
  await campo('Conta de saída da devolução').selectOption('A-0002');
  await confirmarErro(/informe até R\$.2\.000,00/);

  await campo('Valor devolvido ao cliente (R$)').fill('800,00');
  assert.match(
    semEspacoEspecial(await janela.locator('#cancelamento-previa').textContent()),
    /Recebido: R\$ 2\.000,00 · Gasto: R\$ 500,00 · Devolvido: R\$ 800,00\. Resultado para a empresa: R\$ 700,00/,
  );
  await capturar(pagina, 'cancelamento');
  assert.match(await confirmarCancelamento(), /Resultado para a empresa: R\$ 700,00/);

  const depois = await caixa();
  assert.equal(depois.saldo, antes.saldo + 128000 - 50000 - 80000);
  assert.equal(depois.saldo, depois.pelosMovimentos);
  const celulas = (await linhaCom('Residencial Horizonte').locator('td').allInnerTexts()).map(
    semEspacoEspecial,
  );
  assert.deepEqual(celulas.slice(2, 5), ['R$ 1.200,00', 'R$ 500,00', 'R$ 700,00']);

  await irPara(pagina, 'Fluxo de caixa');
  const movimento = pagina.getByRole('region', { name: /^Movimento de/ });
  assert.match(semEspacoEspecial(await movimento.innerText()), /Devoluções a clientes\s+-R\$ 800,00/);
  await irPara(pagina, 'Contas');
  assert.equal(await botao(linhaCom('Caixa da Oficina').first(), 'Excluir').isDisabled(), true);
});

async function confirmarErro(texto) {
  await botao(janela, 'Salvar serviço').click();
  await botao(pagina.getByRole('dialog', { name: 'Cancelar serviço?' }), 'Cancelar serviço').click();
  await janela.getByText(texto).waitFor();
}

test('um serviço com devolução só volta a ser ativo depois de zerar a devolução', async () => {
  await abrirServico('Residencial Horizonte');
  await campo('Situação').selectOption('Concluído');
  await botao(janela, 'Salvar serviço').click();
  await janela.getByText(/Zere o valor devolvido antes de reativar/).waitFor();

  await campo('Situação').selectOption('Cancelado');
  await campo('Valor devolvido ao cliente (R$)').fill('0,00');
  await botao(janela, 'Salvar serviço').click();
  await pagina.locator('#janela').waitFor({ state: 'hidden' });
  await abrirServico('Residencial Horizonte');
  await campo('Situação').selectOption('Concluído');
  await botao(janela, 'Salvar serviço').click();
  await pagina.locator('#janela').waitFor({ state: 'hidden' });
  assert.equal(await pagina.evaluate(() => dadosGravados.servicos[0].cancelamento), undefined);
});

test('cancelar um serviço que ainda não começou não tira custo do caixa', async () => {
  const antes = await caixa();
  await abrirServico('Clínica Jardim Norte');
  await campo('Situação').selectOption('Cancelado');
  assert.equal(await campo('Custo já gasto (R$)').inputValue(), '0,00');
  assert.equal(await campo('Valor devolvido ao cliente (R$)').count(), 0); // nada foi recebido
  await confirmarCancelamento();
  assert.equal((await caixa()).saldo, antes.saldo);
});

test('nenhum erro de JavaScript', () => conferirErros());

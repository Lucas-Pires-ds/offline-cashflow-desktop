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

const VALOR_DA_DESPESA = 150000; // em centavos

let navegador, pagina, janela, conferirErros, antes;

before(async () => {
  navegador = await abrirNavegador();
  ({ pagina, conferirErros } = await abrirAplicativo(navegador, {
    largura: 1366,
    altura: 800,
    espera: 6500,
  }));
  janela = pagina.getByRole('dialog');
  await pagina.getByRole('heading', { name: 'Fluxo de caixa', exact: true }).waitFor();
  antes = await caixa();
});
after(() => navegador?.close());

const campo = rotulo => janela.getByLabel(rotulo, { exact: true });
const janelaComTitulo = titulo => pagina.getByRole('dialog', { name: titulo });
const linhaCom = texto => pagina.getByRole('row').filter({ hasText: texto });
const celula = (linha, coluna) => linha.locator(`[data-titulo="${coluna}"]`);
const aviso = texto => pagina.getByText(texto, { exact: true }).waitFor();
const despesa = () => linhaCom('Aluguel da oficina');

const caixa = () =>
  pagina.evaluate(() => {
    const resultado = calcularCaixa(estado, hoje);
    return { saldo: resultado.saldo, previsto: saldoNoFimDaPrevisao(resultado, preverSaldo(resultado)) };
  });

test('a despesa lançada entra na previsão do caixa', async () => {
  await irPara(pagina, 'A pagar');
  await pagina.getByText(/Nenhuma despesa lançada/).waitFor();
  await botao(pagina, 'Nova despesa').click();
  await campo('Descrição').fill('Aluguel da oficina');
  await campo('Categoria').fill('Aluguel');
  await campo('Valor (R$)').fill('1.500,00');
  await botao(janela, 'Salvar despesa').click();
  await aviso('Despesa salva.');

  assert.equal(await celula(despesa(), 'Situação').innerText(), 'Em aberto');
  assert.equal(await botao(despesa(), 'Pagar').isEnabled(), true);
  assert.equal(await botao(despesa(), 'Desfazer pagamento').isDisabled(), true);
  // O contador só é criado na primeira despesa.
  const [codigo, proximo] = await pagina.evaluate(() => [
    dadosGravados.contasAPagar[0].id,
    dadosGravados.proximosCodigos.p,
  ]);
  assert.deepEqual([codigo, proximo], ['P-0001', 2]);
  assert.deepEqual(await caixa(), { saldo: antes.saldo, previsto: antes.previsto - VALOR_DA_DESPESA });
});

test('a despesa paga sai do saldo da conta escolhida', async () => {
  await botao(despesa(), 'Pagar').click();
  assert.equal(await campo('Valor pago (R$)').inputValue(), '1.500,00');
  await campo('Conta de saída').selectOption('A-0002');
  await botao(janela, 'Registrar pagamento').click();
  await aviso('Pagamento registrado.');

  // A lista abre em "Em aberto".
  assert.equal(await despesa().count(), 0);
  await pagina.getByLabel('Filtrar por situação').selectOption('Todas');
  assert.equal(await celula(despesa(), 'Situação').innerText(), 'Pago');
  assert.equal(await botao(despesa(), 'Pagar').isDisabled(), true);
  assert.equal(await botao(despesa(), 'Desfazer pagamento').isEnabled(), true);
  await capturar(pagina, 'a-pagar');

  const depois = await caixa();
  assert.equal(depois.saldo, antes.saldo - VALOR_DA_DESPESA);
  assert.equal(depois.previsto, antes.previsto - VALOR_DA_DESPESA);

  await irPara(pagina, 'Contas');
  assert.equal(await botao(linhaCom('Caixa da Oficina'), 'Excluir').isDisabled(), true);
});

test('desfazer o pagamento e excluir a despesa devolvem os valores', async () => {
  await irPara(pagina, 'A pagar');
  await botao(despesa(), 'Desfazer pagamento').click();
  await botao(janelaComTitulo('Desfazer pagamento?'), 'Desfazer pagamento').click();
  await aviso('Pagamento desfeito.');
  assert.equal((await caixa()).saldo, antes.saldo);

  await botao(despesa(), 'Excluir').click();
  await botao(janelaComTitulo('Excluir despesa?'), 'Excluir despesa').click();
  await aviso('Despesa excluída.');
  assert.deepEqual(await caixa(), antes);

  await botao(pagina, 'Desfazer').click();
  assert.equal(await despesa().count(), 1);
});

test('a despesa pode ser paga aos poucos, e o que falta continua na previsão', async () => {
  const semEspacoEspecial = texto => texto.replaceAll('\u00a0', ' ');
  const faltaPagar = async () => semEspacoEspecial(await celula(despesa(), 'Falta pagar').innerText());
  const situacao = () => celula(despesa(), 'Situação').innerText();
  await pagina.getByLabel('Filtrar por situação').selectOption('Todas');

  // Quem pagou mais do que falta edita o valor da despesa.
  await botao(despesa(), 'Pagar').click();
  await campo('Valor pago (R$)').fill('2.000,00');
  await campo('Conta de saída').selectOption('A-0002');
  await botao(janela, 'Registrar pagamento').click();
  await janela.getByText(/só faltam R\$\s1\.500,00/).waitFor();

  await campo('Valor pago (R$)').fill('500,00');
  await botao(janela, 'Registrar pagamento').click();
  await pagina.getByText(/^Pagamento registrado\. Ainda faltam R\$\s1\.000,00\.$/).waitFor();
  assert.deepEqual([await faltaPagar(), await situacao()], ['R$ 1.000,00', 'Parcial']);
  // R$ 500,00 saíram da conta, e os R$ 1.000,00 que faltam continuam na previsão.
  assert.deepEqual(await caixa(), {
    saldo: antes.saldo - 50000,
    previsto: antes.previsto - VALOR_DA_DESPESA,
  });

  await botao(despesa(), 'Pagar').click();
  assert.equal(await campo('Valor pago (R$)').inputValue(), '1.000,00');
  await campo('Conta de saída').selectOption('A-0001');
  await botao(janela, 'Registrar pagamento').click();
  await aviso('Pagamento registrado.');
  assert.deepEqual([await faltaPagar(), await situacao()], ['R$ 0,00', 'Pago']);
  assert.equal(await botao(despesa(), 'Pagar').isDisabled(), true);

  await botao(despesa(), 'Editar').click();
  await campo('Valor (R$)').fill('1.000,00');
  await botao(janela, 'Salvar despesa').click();
  await janela.getByText(/já foram pagos R\$\s1\.500,00/).waitFor();
  await fecharJanela(pagina);

  await botao(despesa(), 'Desfazer pagamento').click();
  const pergunta = janelaComTitulo('Desfazer pagamento?');
  assert.match(
    semEspacoEspecial(await pergunta.innerText()),
    /O pagamento de R\$ 1\.000,00, de \d{2}\/\d{2}\/\d{4},/,
  );
  assert.match(await pergunta.innerText(), /volta para o saldo de Conta Principal/);
  await botao(pergunta, 'Desfazer pagamento').click();
  await aviso('Pagamento desfeito.');
  assert.deepEqual([await faltaPagar(), await situacao()], ['R$ 1.000,00', 'Parcial']);

  await botao(despesa(), 'Desfazer pagamento').click();
  await botao(pergunta, 'Desfazer pagamento').click();
  await pagina.getByRole('row').filter({ hasText: 'Aluguel da oficina' }).getByText('Em aberto').waitFor();
  assert.deepEqual(await caixa(), { saldo: antes.saldo, previsto: antes.previsto - VALOR_DA_DESPESA });
  assert.equal(await botao(despesa(), 'Desfazer pagamento').isDisabled(), true);

  await botao(despesa(), 'Excluir').click();
  await botao(janelaComTitulo('Excluir despesa?'), 'Excluir despesa').click();
  await aviso('Despesa excluída.');
});

test('Enter vai para o campo seguinte, e Esc pergunta antes de descartar', async () => {
  await irPara(pagina, 'Clientes');
  await botao(pagina, 'Novo cliente').click();
  const confirmacao = janelaComTitulo('Descartar as alterações?');
  const temFoco = elemento => elemento.evaluate(alvo => alvo === document.activeElement);

  await campo('Nome do cliente').fill('Cliente pela metade');
  await pagina.keyboard.press('Enter');
  assert.equal(await temFoco(campo('Telefone')), true);
  assert.equal(
    await pagina.evaluate(() => dadosGravados.clientes.some(c => c.nome === 'Cliente pela metade')),
    false,
  );

  await pagina.keyboard.press('Escape');
  await botao(confirmacao, 'Voltar').click();
  assert.equal(await campo('Nome do cliente').inputValue(), 'Cliente pela metade');
  await botao(janela, 'Cancelar').click();
  await botao(confirmacao, 'Descartar').click();
  await pagina.locator('#janela').waitFor({ state: 'hidden' });

  await botao(pagina, 'Novo cliente').click();
  await pagina.keyboard.press('Escape');
  await pagina.locator('#janela').waitFor({ state: 'hidden' });
  assert.equal(await confirmacao.count(), 0);
});

test('a retirada registrada pode ser corrigida', async () => {
  await irPara(pagina, 'Retiradas');
  await botao(linhaCom('Marina').last(), 'Editar').click();
  await janelaComTitulo('Editar retirada').waitFor();
  assert.equal(await campo('Sócio').inputValue(), 'Marina');
  assert.equal(await campo('Valor pago (R$)').inputValue(), '280,00');
  await campo('Observações').fill('Conferida com o extrato');
  await botao(janela, 'Salvar retirada').click();
  await aviso('Retirada alterada.');

  const retiradas = await pagina.evaluate(() => dadosGravados.retiradas);
  assert.equal(retiradas.length, 1);
  assert.deepEqual(
    [retiradas[0].id, retiradas[0].valor, retiradas[0].observacoes],
    ['W-0001', 28000, 'Conferida com o extrato'],
  );
});

test('a conta sem lançamentos e a retirada podem ser excluídas', async () => {
  await irPara(pagina, 'Contas');
  // A conta principal tem lançamentos. A outra, nenhum.
  assert.equal(await botao(linhaCom('Conta Principal'), 'Excluir').isDisabled(), true);
  await botao(linhaCom('Caixa da Oficina'), 'Excluir').click();
  await botao(janelaComTitulo('Excluir conta?'), 'Excluir conta').click();
  await aviso('Conta excluída.');
  assert.equal(await linhaCom('Caixa da Oficina').count(), 0);
  await botao(pagina, 'Desfazer').click();
  assert.equal(await linhaCom('Caixa da Oficina').count(), 1);

  await irPara(pagina, 'Retiradas');
  const saldoAntes = (await caixa()).saldo;
  await botao(pagina, 'Excluir').click();
  await botao(janelaComTitulo('Excluir retirada?'), 'Excluir retirada').click();
  await aviso('Retirada excluída.');
  await pagina.getByText('Nenhuma retirada registrada.', { exact: true }).waitFor();
  // A retirada era de R$ 280,00.
  assert.equal((await caixa()).saldo, saldoAntes + 28000);
});

test('contas e clientes não aceitam um nome que já existe', async () => {
  await irPara(pagina, 'Contas');
  await botao(pagina, 'Nova conta').click();
  await campo('Nome da conta').fill('conta principal');
  await botao(janela, 'Salvar conta').click();
  await janela.getByText('Já existe uma conta com esse nome.', { exact: true }).waitFor();
  await fecharJanela(pagina);

  await irPara(pagina, 'Clientes');
  await botao(pagina, 'Novo cliente').click();
  await campo('Nome do cliente').fill('ATELIÊ IPÊ');
  await botao(janela, 'Salvar cliente').click();
  await janela.getByText(/^Já existe um cliente com esse nome\./).waitFor();
  await fecharJanela(pagina);

  await botao(linhaCom('Ateliê Ipê'), 'Editar').click();
  await botao(janela, 'Salvar cliente').click();
  await aviso('Cliente salvo.');
});

test('o filtro Fechado mostra os orçamentos que ainda não viraram serviço', async () => {
  await irPara(pagina, 'Orçamentos');
  const esperados = await pagina.evaluate(
    () =>
      estado.orcamentos.filter(
        orcamento => orcamento.situacao === 'Fechado' && !servicoDoOrcamento(orcamento.id),
      ).length,
  );
  await pagina.getByLabel('Filtrar por situação').selectOption('Fechado');
  assert.equal(await pagina.getByRole('rowheader').count(), esperados);
  await pagina.getByLabel('Filtrar por situação').selectOption({ label: 'Todas as situações' });

  const pendencia = await pagina.evaluate(() => {
    const servico = structuredClone(estado.servicos.find(item => estaAtivo(item) && item.parcelas.length));
    const antes = pendenciaDoServico(servico).texto;
    for (const parcela of servico.parcelas) Object.assign(parcela, { origem: 'Automático', condicao: '3x' });
    servico.condicaoRecebimento = 'À vista';
    return [antes, pendenciaDoServico(servico)];
  });
  assert.equal(pendencia[0], '');
  assert.equal(pendencia[1].texto, 'Conferir parcelas');
  assert.match(pendencia[1].detalhe, /geradas como 3x, e a condição do serviço agora é À vista/);
});

test('nenhum erro de JavaScript', () => conferirErros());

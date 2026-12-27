// Os dados de exemplo são os do Python, e a previsão é a da tela.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { test, before, after } = require('node:test');
const { RAIZ, abrirNavegador, abrirAplicativo, DADOS_FICTICIOS } = require('../support/navegador.cjs');

// Inclui os dias em volta do salário, a virada do ano e 29 de fevereiro.
const DATAS = [
  '2026-12-27',
  '2027-01-31',
  '2027-04-05',
  '2027-06-27',
  '2027-09-08',
  '2027-12-10',
  '2028-02-29',
  '2031-08-15',
];

const CRIAR_DADOS = `
import json, sys
from datetime import date
sys.path.insert(0, 'src')
from backend.demonstracao import MENOR_SALDO_PREVISTO, criar_dados
datas = {data: criar_dados(date.fromisoformat(data)) for data in sys.argv[1:]}
print(json.dumps({'alvo': MENOR_SALDO_PREVISTO * 100, 'datas': datas}))
`;

let navegador, exemplos;

before(async () => {
  const opcoes = { cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
  exemplos = JSON.parse(execFileSync('python', ['-B', '-c', CRIAR_DADOS, ...DATAS], opcoes));
  navegador = await abrirNavegador();
});
after(() => navegador?.close());

for (const data of DATAS) {
  test(`aberta em ${data}, a previsão fica negativa por poucos dias`, async () => {
    const { pagina, conferirErros } = await abrirAplicativo(navegador, {
      largura: 1366,
      altura: 860,
      preparar: async nova => {
        await nova.clock.setFixedTime(new Date(`${data}T10:00:00`));
        await nova.addInitScript({ path: DADOS_FICTICIOS });
        await nova.addInitScript(dados => {
          window.dadosGravados = dados;
        }, exemplos.datas[data]);
      },
    });
    const atencao = pagina.getByRole('region', { name: 'Precisa de atenção' });
    await atencao.getByText(/^O saldo da empresa fica negativo em/).waitFor();
    const { hojeEm, saldos } = await pagina.evaluate(() => {
      const caixa = calcularCaixa(estado, hoje);
      return { hojeEm: caixa.disponivel, saldos: preverSaldo(caixa).map(ponto => ponto.saldo) };
    });
    const menor = Math.min(...saldos);
    // O ajuste do Python é em centenas de reais. A sobra são centavos de arredondamento.
    assert.ok(menor <= exemplos.alvo + 100 && menor > exemplos.alvo - 10100, `menor saldo: ${menor}`);
    assert.ok(hojeEm > 0, `saldo de hoje: ${hojeEm}`);
    assert.ok(saldos.at(-1) > 0, `saldo no fim: ${saldos.at(-1)}`);
    assert.ok(saldos.filter(saldo => saldo < 0).length <= 4);
    conferirErros();
    await pagina.close();
  });
}

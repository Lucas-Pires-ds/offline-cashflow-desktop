# Offline Cashflow Desktop

[![Testes](https://github.com/Lucas-Pires-ds/offline-cashflow-desktop/actions/workflows/testes.yml/badge.svg?branch=main)](https://github.com/Lucas-Pires-ds/offline-cashflow-desktop/actions/workflows/testes.yml)
[![Versão](https://img.shields.io/github/v/release/Lucas-Pires-ds/offline-cashflow-desktop?label=vers%C3%A3o)](https://github.com/Lucas-Pires-ds/offline-cashflow-desktop/releases/latest)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)

Controle financeiro para pequenas empresas de serviço, como marcenarias e serralherias. É um aplicativo Windows que funciona sem internet e substitui a planilha de quem cuida do financeiro sozinho.

O orçamento aprovado vira serviço, o serviço gera as parcelas, e tudo entra no caixa. Com isso o app responde quanto a empresa pode gastar hoje, se vai faltar dinheiro nos próximos 30 dias e quanto cada serviço deu de lucro.

![Página Fluxo de caixa, com os saldos do dia e as pendências](docs/imagens/fluxo-de-caixa.png#gh-light-mode-only)
![Página Fluxo de caixa, com os saldos do dia e as pendências](docs/imagens/fluxo-de-caixa-escuro.png#gh-dark-mode-only)

## Download

**[Baixar OfflineCashflow.exe](https://github.com/Lucas-Pires-ds/offline-cashflow-desktop/releases/latest/download/OfflineCashflow.exe)** (Windows 10 ou 11, 64 bits)

Não precisa instalar. Abra o arquivo e clique em **Abrir demonstração** para ver o app com quase dois anos de dados de exemplo.

> O executável não tem assinatura digital, então o Windows pode exibir um aviso. Clique em **Mais informações** e depois em **Executar assim mesmo**.

## Origem

Um cliente assumiu o administrativo da empresa que tem com um sócio. O controle era em caderno, e depois passou para uma planilha de uma aba só. Informações se perdiam e os valores não batiam no fim do mês.

Primeiro montei uma planilha melhor para ele. Depois fiz este app, porque com planilha e VBA eu ficava limitado no que dava para personalizar. Está em uso desde dezembro de 2026: os serviços ficaram organizados e os valores passaram a bater.

Esta é a versão genérica: marca, nomes e valores são fictícios.

## O que o app faz

**Caixa.** Nem todo o dinheiro da conta é da empresa: uma parte é lucro que os sócios ainda não retiraram. O app separa os dois e projeta o saldo dia a dia, com aviso quando ele vai ficar negativo.

![Gráfico da previsão de saldo para os próximos 30 dias](docs/imagens/previsao.png#gh-light-mode-only)
![Gráfico da previsão de saldo para os próximos 30 dias](docs/imagens/previsao-escuro.png#gh-dark-mode-only)

**Orçamentos.** Itens com medidas, custos e margem desejada. O app calcula o preço mínimo e gera o PDF para o cliente.

**Serviços.** Parcelas em até 12 vezes, recebimento parcial, reagendamento e cancelamento com devolução.

**Contas.** Despesas a pagar, transferências, retiradas dos sócios e conferência com o extrato do banco.

**Análises.** Resultado do ano por mês, cliente e tipo de serviço.

| Orçamento | Serviços |
|---|---|
| ![Edição de um orçamento](docs/imagens/editor-orcamento.png#gh-light-mode-only)![Edição de um orçamento](docs/imagens/editor-orcamento-escuro.png#gh-dark-mode-only) | ![Lista de serviços](docs/imagens/servicos.png#gh-light-mode-only)![Lista de serviços](docs/imagens/servicos-escuro.png#gh-dark-mode-only) |

## Detalhes técnicos

**Tecnologias:** Python, pywebview, SQLite e JavaScript puro. O PDF é feito com ReportLab, e o executável, com PyInstaller.

- **Centavos inteiros.** Nenhum valor é gravado com casas decimais, para as somas não acumularem erro de arredondamento.
- **Lucro proporcional ao recebido.** Se o cliente pagou metade, só metade do lucro dos sócios fica reservada.
- **Backup entre computadores.** Cada cópia leva um vetor de versões. Assim o app sabe se ela é mais nova, mais antiga ou se os dois computadores mudaram os dados separadamente. Comparar só a data não mostraria o último caso.
- **Gravação.** Cada alteração é uma transação e informa a revisão de onde partiu. Se a base já estiver em outra, a gravação é recusada.
- **Mudança de formato.** Uma base antiga é convertida em uma cópia, que só entra no lugar da original depois de validada.
- **Testes.** Cobrem o backend, a interface em um navegador real e o próprio `.exe`. Também medem o contraste dos textos (WCAG AA) nos temas claro e escuro.

A explicação completa está em [arquitetura](docs/arquitetura.md) e [modelo de dados](docs/modelo-de-dados.md).

## Rodar pelo código

Requer Windows, Python 3.11 (64 bits) e o WebView2 Runtime, que já vem no Windows 11.

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts\gerar_interface.py
.\.venv\Scripts\python.exe src\main.py
```

### Testes

Requer também o Node.js.

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests   # backend

npm ci
npx playwright install chromium
npm test                                                   # interface
```

### Executável

```powershell
.\scripts\build.ps1      # gera dist\OfflineCashflow.exe
npm run test:desktop     # testa o .exe
```

Ao receber uma tag `v*`, o GitHub Actions gera, testa e publica o executável.

## Limitações

- Só Windows, um usuário por vez.
- Dois sócios fixos.
- Se dois computadores mudarem os dados separadamente, é preciso escolher uma das bases. O app não junta as duas.
- Os dados não são criptografados.

## Licença

[MIT](LICENSE). As fontes em `src/assets` usam a SIL Open Font License.

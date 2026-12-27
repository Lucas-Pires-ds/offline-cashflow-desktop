# Offline Cashflow Desktop

Controle financeiro para pequenas empresas de serviço, como marcenarias e serralherias. Aplicativo Windows, offline.

Substitui a planilha de quem cuida do financeiro sozinho: orçamentos, serviços, parcelas e despesas ficam no mesmo lugar, e o app calcula o saldo disponível, a previsão de 30 dias e o lucro de cada serviço.

![Fluxo de caixa](docs/imagens/fluxo-de-caixa.png)

Python, pywebview, SQLite e JavaScript puro.

## Download

**[Baixar OfflineCashflow.exe](https://github.com/Lucas-Pires-ds/offline-cashflow-desktop/releases/latest/download/OfflineCashflow.exe)** (Windows 10 ou 11, 64 bits). Não precisa instalar: é só abrir o arquivo e clicar em **Abrir demonstração** para ver o app com dados de exemplo.

O executável não tem assinatura digital, então o Windows pode exibir um aviso. Para continuar, clique em **Mais informações** e depois em **Executar assim mesmo**.

## Origem

Um cliente assumiu o administrativo da empresa que tem com um sócio. O controle era em caderno, e depois passou para uma planilha de uma aba só. Informações se perdiam e os valores não batiam no fim do mês.

Primeiro montei uma planilha melhor para ele. Depois fiz este app, porque com planilha e VBA eu ficava limitado no que dava para personalizar. Está em uso desde dezembro de 2026: os serviços ficaram organizados e os valores passaram a bater.

Esta é a versão genérica: marca, nomes e valores são fictícios.

## Funcionalidades

- Orçamentos com itens, custos, margem, preço mínimo e PDF
- Serviços com parcelas, recebimento parcial, reagendamento, cancelamento e devolução
- Contas a pagar, transferências e conciliação com o extrato
- Previsão de caixa de 30 dias
- Lucro dividido entre a empresa e os sócios, na proporção do que já foi recebido
- Resultado anual por mês, cliente e tipo de serviço
- Backup automático, inclusive com mais de um computador na mesma pasta
- Tema claro e escuro

| | |
|---|---|
| ![Orçamentos](docs/imagens/orcamentos.png) | ![Análises](docs/imagens/analises.png) |
| ![Serviços](docs/imagens/servicos.png) | ![Tema escuro](docs/imagens/fluxo-de-caixa-escuro.png) |

## Como rodar pelo código

Requer Windows, Python 3.11 (64 bits) e o WebView2 Runtime, que já vem no Windows 11.

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts\gerar_interface.py
.\.venv\Scripts\python.exe src\main.py
```

O app abre vazio. A demonstração carrega quase dois anos de dados de exemplo.

## Testes

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests   # backend

npm ci
npx playwright install chromium
npm test                                                   # interface
```

`npm run lint` confere a formatação (Prettier e Ruff, em `requirements-dev.txt`).

## Executável

```powershell
.\scripts\build.ps1      # dist\OfflineCashflow.exe
npm run test:desktop     # testa o .exe
```

Uma tag `v*` gera, testa e publica o executável pelo GitHub Actions.

## Detalhes técnicos

- **Gravação:** transação única com controle de concorrência otimista.
- **Vários computadores:** um vetor de versões indica se o backup está à frente, atrás ou divergente.
- **Migrações:** aplicadas em uma cópia, que só substitui a base depois de validada.
- **Dinheiro:** sempre em centavos inteiros.
- **Interface:** empacotada em um único HTML pelo `gerar_interface.py`.
- **Acessibilidade:** os testes medem o contraste de texto (WCAG AA) nos dois temas.

Mais em [arquitetura](docs/arquitetura.md) e [modelo de dados](docs/modelo-de-dados.md).

## Limitações

- Só Windows, um usuário por vez.
- Dois sócios fixos.
- Bases que divergiram não são mescladas: é preciso escolher uma.
- Os dados não são criptografados.

## Licença

[MIT](LICENSE). As fontes em `src/assets` usam a SIL Open Font License.

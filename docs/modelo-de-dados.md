# Modelo de dados

SQLite em `%LOCALAPPDATA%\OfflineCashflow\cashflow.sqlite3` (`OFFLINE_CASHFLOW_DATA_DIR` muda a pasta). Uma tabela, `estado_app`, com uma linha:

| Coluna | |
|---|---|
| `linhagem` | Identifica a base e suas cópias |
| `revisao` | Sobe 1 a cada gravação |
| `atualizado_em` | UTC |
| `dados` | Registros, em JSON |
| `versoes` | Vetor de versões, em JSON |

`application_id` identifica o app e `user_version`, o formato (atual: 2).

## Convenções

- Dinheiro em centavos: R$ 385,00 é `38500`.
- Datas em `aaaa-mm-dd` e meses em `aaaa-mm`. `""` é não informado.
- `null` em um valor é diferente de zero: ainda não foi informado.
- Códigos por tipo: `C` cliente, `A` conta, `Q` orçamento, `S` serviço, `W` retirada, `P` despesa, `M` movimentação. Ex.: `Q-0001`.

`validacao.py` confere a estrutura, exigida para abrir a base. `regras.py` confere cada registro alterado e os backups restaurados.

## Raiz

| Campo | |
|---|---|
| `versao` | Igual a `user_version` |
| `empresa`, `socios` | Nome da empresa e dos dois sócios |
| `proximosCodigos` | Próximo número de cada tipo |
| `clientes`, `contas`, `orcamentos`, `servicos`, `retiradas`, `contasAPagar`, `movimentacoes` | Registros |
| `tiposDeItem` | Tipos cadastrados em Peças e serviços |
| `inicioDistribuicao`, `saldoInicialSocios` | Início da divisão do lucro e saldo de cada sócio nessa data |

## Conta

| Campo | |
|---|---|
| `saldoInicial`, `dataSaldoInicial` | Não aceita lançamentos anteriores a essa data |
| `saldoExtrato` | Informado pelo banco, para conciliação |

O saldo atual é calculado em `domain/fluxo-de-caixa.js`.

## Orçamento

| Campo | |
|---|---|
| `cliente`, `nomeCliente` | Código do cliente, ou só o nome quando não há cadastro |
| `itens` | `nome`, `tipo`, `largura`, `altura` (metros) e `centavos` |
| `descricao` | Itens em texto. Sem `itens`, o app tenta extraí-los daqui |
| `valor` | Soma dos itens |
| `custos` | Materiais, mão de obra, deslocamento e outros, nessa ordem |
| `margem` | Percentual. Preço mínimo = custo ÷ (1 − margem) |
| `situacao`, `data`, `visita`, `local`, `observacoes` | |

## Serviço

Nasce de um orçamento fechado, com cópia dos itens, valor e custos. O orçamento não muda mais.

| Campo | |
|---|---|
| `orcamento` | Um serviço por orçamento |
| `data` | Quando os custos saem do caixa |
| `conta`, `outrasContasDoCusto` | De onde sai o custo. As outras contas têm `conta` e `valor` |
| `condicaoRecebimento` | `À vista`, `Sinal + 50%` ou `2x` a `12x` |
| `percentualEmpresa` ou `valorFixoEmpresa` | Parte da empresa no lucro |
| `percentualPrimeiroSocio` ou `valorFixoPrimeiroSocio` | Parte do primeiro sócio no restante |
| `cadastroPendente` | Fora do caixa enquanto faltarem dados |
| `parcelas` | |
| `cancelamento` | `data`, `custoGasto` e `devolucao` (`valor`, `data`, `conta`) |

- O lucro é destinado aos sócios na proporção do que foi recebido.
- Prejuízo e resultado de serviço cancelado ficam com a empresa.
- Se o valor muda, os vencimentos são mantidos.

### Parcela

| Campo | |
|---|---|
| `valor`, `vencimento` | De `2x` a `12x`, uma por mês |
| `vencimentoRevisado` | Data reagendada |
| `origem` | `Automático` ou `Manual` |
| `recebimentos` | `valor`, `data`, `conta` e `forma` |

## Despesa (`contasAPagar`)

`descricao`, `categoria`, `fornecedor`, `vencimento`, `valor` e `pagamentos` (`data`, `conta`, `valor`).

## Retirada

`socio`, `data`, `conta`, `valor` e `mesReferencia`.

## Movimentação

`origem`, `destino`, `data`, `valor` e `descricao`. Sem `origem`, é um aporte.

## `backup-config.json`

| Campo | |
|---|---|
| `pasta` | Destino dos backups |
| `tema` | `sistema`, `claro` ou `escuro` |
| `computador` | `nome` e `codigo`. Um nome diferente gera outro código |
| `inicializado` | Se o banco sumir depois disso, o app avisa em vez de criar outro |
| `ultima_copia`, `erro_copia` | |

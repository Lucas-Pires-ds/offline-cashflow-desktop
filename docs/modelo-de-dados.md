# Modelo de dados

Os registros ficam em um JSON, gravado em uma única linha do SQLite. O motivo está em [arquitetura](arquitetura.md#gravação).

```mermaid
erDiagram
  CLIENTE |o--o{ ORCAMENTO : pede
  ORCAMENTO ||--o| SERVICO : vira
  SERVICO ||--o{ PARCELA : gera
  PARCELA ||--o{ RECEBIMENTO : recebe
  DESPESA ||--o{ PAGAMENTO : recebe
  CONTA ||--o{ RECEBIMENTO : entra
  CONTA ||--o{ PAGAMENTO : sai
  CONTA ||--o{ RETIRADA : sai
  CONTA ||--o{ MOVIMENTACAO : "entra ou sai"
```

## Convenções

- **Dinheiro** é um inteiro em centavos: R$ 385,00 é `38500`.
- **Datas** são `aaaa-mm-dd`, e meses, `aaaa-mm`. Texto vazio é data não informada.
- **`null` não é zero.** Um custo `null` ainda não foi informado. Zero quer dizer que não houve custo.
- **Códigos** têm uma letra por tipo: `C` cliente, `A` conta, `Q` orçamento, `S` serviço, `W` retirada, `P` despesa e `M` movimentação. Exemplo: `Q-0001`.

## Exemplo

Um serviço de R$ 2.350,00 em duas vezes, com a primeira parcela paga:

```json
{
  "id": "S-0012",
  "orcamento": "Q-0015",
  "cliente": "C-0003",
  "nomeCliente": "Café Aurora",
  "itens": [
    { "nome": "Painel de sinalização", "tipo": "Fabricação", "largura": 1.8, "altura": 0.9, "centavos": 235000 }
  ],
  "descricao": "Painel de sinalização",
  "valor": 235000,
  "custos": [80000, 40000, 6000, 0],
  "data": "2026-12-10",
  "situacao": "Concluído",
  "conta": "A-0001",
  "condicaoRecebimento": "2x",
  "percentualEmpresa": 60,
  "percentualPrimeiroSocio": 50,
  "cadastroPendente": false,
  "parcelas": [
    {
      "valor": 117500,
      "vencimento": "2026-12-10",
      "origem": "Automático",
      "condicao": "2x",
      "recebimentos": [{ "valor": 117500, "data": "2026-12-10", "conta": "A-0001", "forma": "Pix" }]
    },
    { "valor": 117500, "vencimento": "2027-01-10", "origem": "Automático", "condicao": "2x", "recebimentos": [] }
  ]
}
```

## Cálculos

Saldos, lucro e situação das parcelas não são gravados. O app calcula a partir dos registros. Com o serviço do exemplo:

| Valor | Conta | Resultado |
|---|---|---|
| Lucro | 2.350,00 − 1.260,00 | R$ 1.090,00 |
| Parte da empresa | 60% de 1.090,00 | R$ 654,00 |
| Parte de cada sócio | 50% dos 436,00 restantes | R$ 218,00 |
| Já reservado para cada sócio | metade, porque o cliente pagou metade | R$ 109,00 |

- **Disponível da empresa** = saldo das contas − reserva dos sócios. A reserva é o lucro já destinado a eles menos o que retiraram.
- **Preço mínimo** = custo ÷ (1 − margem). A margem é sobre o preço, não sobre o custo.
- **Arredondamento:** a última parcela e o segundo sócio ficam com a diferença de centavos, para a soma bater com o total.
- **Prejuízo** fica todo com a empresa, assim como o resultado de um serviço cancelado.

## Campos

Todo registro tem `id`. Quase todos têm `observacoes`.

### Raiz

| Campo | Descrição |
|---|---|
| `versao` | Versão do formato, igual ao `user_version` do SQLite |
| `empresa`, `socios` | Nome da empresa e dos dois sócios |
| `proximosCodigos` | Próximo número de cada tipo de código |
| `clientes`, `contas`, `orcamentos`, `servicos`, `retiradas`, `contasAPagar`, `movimentacoes` | Listas de registros |
| `tiposDeItem` | Tipos cadastrados em Peças e serviços |
| `inicioDistribuicao`, `saldoInicialSocios` | Opcionais: quando a divisão do lucro começou e o saldo de cada sócio nessa data. Não há tela para editá-los |

### Cliente

`nome`, `telefone`, `cidade` e `endereco`.

### Conta

| Campo | Descrição |
|---|---|
| `nome` | Nome da conta |
| `saldoInicial`, `dataSaldoInicial` | Ponto de partida. A conta não aceita lançamentos anteriores a essa data |
| `saldoExtrato` | Saldo informado pelo banco, para conferência |

### Orçamento

| Campo | Descrição |
|---|---|
| `cliente`, `nomeCliente` | Código do cliente, ou só o nome quando não há cadastro |
| `itens` | `nome`, `tipo`, `largura` e `altura` em metros, e `centavos` |
| `descricao` | Itens em texto. Se não houver `itens`, o app tenta extraí-los daqui |
| `valor` | Soma dos itens |
| `custos` | Materiais, mão de obra, deslocamento e outros, nessa ordem |
| `margem` | Percentual desejado |
| `situacao` | `Em orçamento`, `Enviado`, `Fechado`, `Cancelado` ou `Perdido` |
| `data`, `visita`, `local` | Data do orçamento, se houve visita e o local do serviço |

### Serviço

Nasce de um orçamento fechado e leva uma cópia dos itens, do valor e dos custos. A partir daí o orçamento não muda mais. Cada orçamento tem no máximo um serviço.

| Campo | Descrição |
|---|---|
| `orcamento` | Código do orçamento de origem |
| `situacao` | `A iniciar`, `Material comprado`, `Execução agendada`, `Concluído` ou `Cancelado` |
| `data` | Dia em que os custos saem do caixa |
| `conta`, `outrasContasDoCusto` | De onde sai o custo. As outras contas têm `conta` e `valor`, e a principal paga o restante |
| `condicaoRecebimento` | `À vista`, `Sinal + 50%` ou de `2x` a `12x` |
| `percentualEmpresa` ou `valorFixoEmpresa` | Parte da empresa no lucro |
| `percentualPrimeiroSocio` ou `valorFixoPrimeiroSocio` | Parte do primeiro sócio no que sobra. O segundo fica com o resto |
| `cadastroPendente` | `true` enquanto faltam dados. O serviço fica fora do caixa |
| `parcelas` | Veja abaixo |
| `cancelamento` | `data`, `custoGasto` e, se houve, `devolucao` com `valor`, `data` e `conta` |

### Parcela

| Campo | Descrição |
|---|---|
| `valor`, `vencimento` | De `2x` a `12x`, vence uma por mês |
| `vencimentoRevisado` | Nova data, quando a parcela é reagendada. A original é mantida |
| `origem` | `Automático`, ou `Manual` se o valor foi alterado |
| `condicao` | Condição de recebimento usada para gerar a parcela |
| `recebimentos` | `valor`, `data`, `conta` e `forma`. Pode haver mais de um |

### Despesa, retirada e movimentação

| Registro | Campos |
|---|---|
| Despesa (`contasAPagar`) | `descricao`, `categoria`, `fornecedor`, `vencimento`, `valor` e `pagamentos` (`data`, `conta`, `valor`) |
| Retirada | `socio`, `data`, `conta`, `valor` e `mesReferencia` |
| Movimentação | `origem`, `destino`, `data`, `valor` e `descricao`. Sem `origem`, o dinheiro veio de fora |

## Arquivos

Ficam em `%LOCALAPPDATA%\OfflineCashflow`. A variável `OFFLINE_CASHFLOW_DATA_DIR` muda a pasta.

### `cashflow.sqlite3`

Uma tabela, `estado_app`, com uma linha:

| Coluna | Descrição |
|---|---|
| `registro_unico` | Sempre 1. Impede uma segunda linha |
| `linhagem` | Identifica a base e as cópias dela |
| `revisao` | Sobe 1 a cada gravação |
| `atualizado_em` | Data da última gravação, em UTC |
| `dados` | O JSON descrito acima |
| `versoes` | [Vetor de versões](arquitetura.md#backup-entre-computadores), em JSON |

O `application_id` do SQLite identifica o app, e o `user_version`, o formato (atual: 2).

### `backup-config.json`

Fica fora da base porque é próprio de cada computador.

| Campo | Descrição |
|---|---|
| `pasta` | Destino dos backups |
| `tema` | `sistema`, `claro` ou `escuro` |
| `computador` | `nome` e `codigo`. Se o nome do Windows mudar, o app gera outro código |
| `inicializado` | Indica que já houve uma base aqui. Se ela sumir, o app avisa em vez de criar outra |
| `ultima_copia`, `erro_copia` | Resultado do último backup |

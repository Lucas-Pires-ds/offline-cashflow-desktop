# Arquitetura

O app é um processo Python que abre uma janela do WebView2 pelo pywebview. A interface é uma página HTML local e chama funções do Python direto, sem servidor nem porta aberta.

```mermaid
flowchart LR
  subgraph interface [Interface em JavaScript]
    pages[pages/] --> domain[domain/]
    pages --> gravacao[core/gravacao.js]
  end
  subgraph backend [Backend em Python]
    api[api_desktop.py] --> armazenamento[armazenamento.py]
    api --> pdf[orcamento_pdf.py]
  end
  gravacao -->|pywebview| api
  armazenamento --> banco[(SQLite)]
  armazenamento --> copias[Pasta de backup]
```

## Divisão do trabalho

Os cálculos (saldo, previsão, lucro, parcelas) ficam no JavaScript, em `domain/`, porque a tela precisa deles a cada mudança. O Python não refaz as contas. Ele confere se os dados fazem sentido antes de gravar e cuida do que depende do Windows: arquivos, backup e PDF.

A conferência tem duas partes:

- **`validacao.py`** confere a estrutura: valores inteiros, vínculos que existem, códigos sem repetição. Sem isso a base nem abre.
- **`regras.py`** confere cada registro: datas, situações, total recebido maior que a parcela. Só olha o que mudou, para um registro antigo com problema não impedir os lançamentos novos.

## Gravação

A base inteira é um JSON em uma única linha do SQLite. Cada gravação troca o JSON todo.

| A favor | Contra |
|---|---|
| Nenhuma alteração fica pela metade, mesmo quando mexe em orçamento, serviço e parcelas ao mesmo tempo | Não dá para consultar os registros com SQL |
| O Desfazer só precisa guardar o estado anterior | O custo de gravar cresce com a base |

Os dados de exemplo, com quase dois anos e cerca de 500 serviços, ocupam 650 KB. Nesse volume a troca compensa.

A base tem um número de revisão, que sobe 1 a cada gravação. Antes de gravar, o app confere se esse número ainda é o mesmo de quando a tela carregou os dados. Se não for, a base foi alterada por outro caminho, e o app recusa a gravação para não apagar essa alteração.

```mermaid
flowchart LR
  salvar[Salvar] --> validos([Dados válidos?])
  validos -->|sim| revisao([Mesma revisão?])
  revisao -->|sim| gravar[Grava]
  validos -->|não| erro[Mostra o erro e não grava]
  revisao -->|não| erro
```

No código, o caminho é `alterarDados` em `gravacao.js` e depois `salvar` em `armazenamento.py`.

## Backup entre computadores

O usuário escolhe uma pasta, que pode ser sincronizada pela nuvem. O app grava uma cópia por hora, se houver mudanças, e outra ao fechar. Ficam as 3 mais novas, até 3 do dia e a última de cada dia por 30 dias.

Vários computadores podem usar a mesma pasta. O nome do arquivo leva o código do computador, e cada um só apaga as próprias cópias.

Para comparar duas cópias, cada base guarda um vetor de versões, com um número por computador:

| Backup | Base aberta | Situação do backup |
|---|---|---|
| `{casa: 5, loja: 4}` | `{casa: 5, loja: 3}` | Mais novo |
| `{casa: 5}` | `{casa: 5, loja: 3}` | Mais antigo |
| `{casa: 4, loja: 4}` | `{casa: 5, loja: 3}` | Divergente: os dois mudaram |

Pela data, o terceiro caso pareceria só um backup mais novo, e restaurar perderia o que foi feito em `casa`. Quando há divergência, o app avisa e o usuário escolhe qual base fica.

Na prática, o número é o relógio em milissegundos, e nunca volta. Um contador simples poderia repetir um número depois de uma restauração, e duas bases diferentes pareceriam iguais.

## Restauração e recuperação

O backup escolhido é copiado, convertido se for de um formato antigo e conferido. O usuário vê um resumo antes de confirmar. A base que estava em uso vai para `bases-anteriores`.

Se o banco sumir ou não puder ser lido, o app abre só a página Backup e não grava nada até uma restauração. Ele não cria uma base vazia no lugar, porque isso esconderia a perda.

Os arquivos são gravados com nome temporário e renomeados no fim. Se o processo parar no meio, o arquivo anterior continua inteiro.

## Mudança de formato

O `user_version` do SQLite guarda a versão do formato. Uma base antiga é convertida em uma cópia, que só entra no lugar da original depois de validada.

Para criar um formato novo:

1. Aumente `VERSAO_DOS_DADOS` em `validacao.py`.
2. Escreva a migração em `migracoes.py`.
3. Teste com um arquivo no formato antigo em `tests/test_dados.py`.

## Interface

O `gerar_interface.py` junta HTML, CSS, scripts, fontes e imagens em um único `interface.html`, aberto por `file://`. Módulos ES não carregam por `file://`, então os scripts dividem o escopo global e seguem a ordem do `index.html`.

- `desenharTela` monta a página a partir de `estado`.
- Os botões têm `data-acao` e `data-chave`. Um único ouvinte, em `acoes.js`, chama a função certa.
- As páginas mudam os dados por `alterarDados`, e `estado` só é trocado depois que a gravação dá certo.
- Texto digitado pelo usuário passa por `escaparHtml` antes de ir para a página.
- As cores usam `light-dark()` e ficam em `styles/base.css`.

## Demonstração

Abre em uma pasta própria, separada da base do usuário. É recriada a cada abertura, com datas relativas a hoje, para sempre haver parcelas a vencer e em atraso, e uma previsão que fica negativa por poucos dias. O backup fica desligado enquanto ela está aberta.

## Pastas

| Caminho | Conteúdo |
|---|---|
| `src/main.py` | Janela, instância única e backup periódico |
| `src/backend/api_desktop.py` | Funções que a interface pode chamar |
| `src/backend/armazenamento.py` | Gravação, backup e restauração |
| `src/backend/banco_dados.py` | Leitura e cópia dos arquivos SQLite |
| `src/backend/copias_seguranca.py` | Nome e limpeza dos backups |
| `src/backend/versoes.py` | Comparação entre computadores |
| `src/backend/migracoes.py` | Conversão de formatos antigos |
| `src/backend/validacao.py`, `regras.py` | Conferência dos dados |
| `src/backend/orcamento_pdf.py` | PDF do orçamento |
| `src/backend/demonstracao.py` | Dados de exemplo |
| `src/frontend/scripts/core/` | Estado, gravação, datas e números |
| `src/frontend/scripts/domain/` | Cálculos, sem HTML |
| `src/frontend/scripts/components/` | Tabela, formulário, calendário e janelas |
| `src/frontend/scripts/pages/` | Páginas e formulários |

Os campos de cada registro estão em [modelo de dados](modelo-de-dados.md).

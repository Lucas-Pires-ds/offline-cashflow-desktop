# Arquitetura

O pywebview abre uma janela com a interface e expõe as funções de `ApiDesktop` para o JavaScript. As regras de negócio ficam na interface; o Python cuida de gravação, validação, backup e PDF.

```mermaid
flowchart LR
  A[acoes.js] --> B[pages/] --> C[core/gravacao.js] -->|pywebview| D[api_desktop.py]
  B --> E[domain/]
  D --> F[armazenamento.py] --> G[(SQLite)]
  F --> H[Pasta de backup]
  D --> I[orcamento_pdf.py]
```

## Pastas

| Caminho | Conteúdo |
|---|---|
| `src/main.py` | Janela, instância única e backup periódico |
| `src/backend/armazenamento.py` | Gravação, backup e restauração |
| `src/backend/validacao.py`, `regras.py` | Estrutura da base e regras de cada registro |
| `src/backend/versoes.py`, `migracoes.py` | Comparação entre computadores e formatos antigos |
| `src/backend/demonstracao.py` | Dados de exemplo |
| `src/frontend/scripts/core/` | Estado, datas, números e ponte com o Python |
| `src/frontend/scripts/domain/` | Cálculos, sem HTML |
| `src/frontend/scripts/components/` | Tabela, formulário, calendário, janelas |
| `src/frontend/scripts/pages/` | Uma página por arquivo |

## Interface

Não há `import`: módulos ES não carregam por `file://`. Os scripts dividem o escopo global e são carregados na ordem do `index.html`.

- `desenharTela` monta a página a partir de `estado`.
- Os botões usam `data-acao` e `data-chave`, tratados por um único ouvinte em `acoes.js`.
- Toda alteração passa por `alterarDados`, que trabalha em uma cópia e só troca o `estado` depois de gravar. O Desfazer guarda o estado anterior.
- Texto digitado pelo usuário passa por `escaparHtml`.
- As cores usam `light-dark()` e ficam em `styles/base.css`.

## Gravação

A tela envia a revisão que conhece. Se a base estiver em outra, a gravação é recusada. Arquivos são escritos com nome temporário e renomeados no fim.

Se o banco não puder ser lido, o app abre só a página Backup e não altera o arquivo.

## Backup

Um por hora, se houver mudanças, e outro ao fechar. Ficam os 3 mais novos, até 3 do dia e o último de cada dia por 30 dias.

O nome do arquivo leva o código do computador, e cada um só apaga os próprios. A base guarda um vetor de versões, com um número por computador:

| Backup | Base | Situação |
|---|---|---|
| `{casa: 5, loja: 4}` | `{casa: 5, loja: 3}` | mais novo |
| `{casa: 5}` | `{casa: 5, loja: 3}` | mais antigo |
| `{casa: 4, loja: 4}` | `{casa: 5, loja: 3}` | divergente |

O número é o relógio em milissegundos, sem nunca voltar, para não se repetir depois de uma restauração.

## Mudanças de formato

`user_version` guarda a versão. Bases e backups antigos são migrados em uma cópia, validados e só então usados; a base original vai para `bases-anteriores`.

1. Aumente `VERSAO_DOS_DADOS` em `validacao.py`.
2. Escreva a migração em `migracoes.py`.
3. Teste com um arquivo no formato antigo em `tests/test_dados.py`.

## Demonstração

Fica em uma pasta própria e é recriada a cada abertura, com datas relativas a hoje. O backup é recusado enquanto ela está aberta.

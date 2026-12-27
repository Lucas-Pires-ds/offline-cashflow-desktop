'use strict';

// Orçamentos sem lista de itens têm só a descrição em texto, e os itens são extraídos dela.

/** 'Painel 0,80x1,50: R$ 385,00': nome, largura, altura e preço. */
const ITEM_NA_DESCRICAO =
  /([\p{L}][^:\n]*?)\s+(\d+(?:[,.]\d+)?)\s*[x×]\s*(\d+(?:[,.]\d+)?)\s*(?:m\s*)?:\s*(?:R\$\s*)?(\d+(?:\.\d{3})*,\d{2})/giu;

/** null se sobrar texto que não faz parte de um item. */
function lerItensDaLinha(linha) {
  const itens = [];
  let fim = 0;
  for (const trecho of linha.matchAll(ITEM_NA_DESCRICAO)) {
    const textoEntreItens = linha.slice(fim, trecho.index).trim();
    if (textoEntreItens) return null;
    const [, nome, largura, altura, preco] = trecho;
    itens.push({
      nome: formatarDescricao(nome.replace(/\s+/g, ' ')),
      medidas: [largura, altura].map(valor => valor.replace('.', ',')).join(' × '),
      centavos: Number(preco.replace(/[.,]/g, '')),
    });
    fim = trecho.index + trecho[0].length;
  }
  return fim === linha.length ? itens : null;
}

/** Se alguma linha foge do padrão, cada linha vira um item só com nome. */
function lerItensDaDescricao(descricao) {
  const linhas = String(descricao ?? '')
    .split(/\r?\n/)
    .map(linha => linha.trim())
    .filter(Boolean);
  const itensPorLinha = linhas.map(lerItensDaLinha);
  if (itensPorLinha.includes(null)) return linhas.map(nome => ({ nome }));
  return itensPorLinha.flat();
}

function itensDoRegistro(registro) {
  if (!registro.itens) return lerItensDaDescricao(registro.descricao);
  return registro.itens.map(item => ({ ...item, medidas: medidasDoItem(item) }));
}

/** '0,80 × 1,50', 'L 0,80' ou 'A 1,50'. */
function medidasDoItem(item) {
  const largura = formatarMedida(item.largura);
  const altura = formatarMedida(item.altura);
  if (largura && altura) return `${largura} × ${altura}`;
  if (largura) return `L ${largura}`;
  if (altura) return `A ${altura}`;
  return '';
}

function sugerirItens(orcamento) {
  if (orcamento.itens) return orcamento.itens;
  const partes = lerItensDaDescricao(orcamento.descricao);
  if (!partes.length) return orcamento.valor == null ? [] : [{ nome: '', centavos: orcamento.valor }];
  const valorUnico = partes.length === 1 ? orcamento.valor : null;
  return partes.map(parte => {
    const [largura, altura] = (parte.medidas ?? '').split(' × ');
    return {
      nome: parte.nome,
      largura: lerNumero(largura),
      altura: lerNumero(altura),
      centavos: parte.centavos ?? valorUnico,
    };
  });
}

function descreverItens(itens) {
  const descreverItem = item => {
    const preco = item.centavos == null ? '' : formatarDinheiro(item.centavos);
    return [item.nome, medidasDoItem(item), preco].filter(Boolean).join(' · ');
  };
  return itens.map(descreverItem).join('\n');
}

/** `valor` é null se nenhum item tiver valor. */
function somarItens(itens) {
  const comValor = itens.filter(item => item.centavos != null);
  return {
    valor: comValor.length ? somar(comValor, item => item.centavos) : null,
    semValor: itens.length - comValor.length,
  };
}

function resumirServico(registro, itens = itensDoRegistro(registro)) {
  if (registro.itens && itens.length === 1) {
    return [itens[0].nome, itens[0].medidas].filter(Boolean).join(' · ');
  }
  if (itens.length < 2) return formatarDescricao(registro.descricao);

  return textoDaContagem(itens.length, 'item', 'itens');
}

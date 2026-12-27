'use strict';

const HTML_SEGURO = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Obrigatório em todo dado do usuário que entra no HTML. */
const escaparHtml = valor => String(valor ?? '').replace(/[&<>"']/g, caractere => HTML_SEGURO[caractere]);

/** '1 parcela' ou '2 parcelas'. */
const textoDaContagem = (quantidade, singular, plural) =>
  `${quantidade} ${quantidade === 1 ? singular : plural}`;

const LISTA_COM_E = new Intl.ListFormat('pt-BR', { style: 'long', type: 'conjunction' });

/** ['custos', 'margem'] vira 'custos e margem'. */
const juntarComE = palavras => LISTA_COM_E.format(palavras);

const ordemAlfabetica = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true }).compare;

const normalizarNome = valor =>
  String(valor ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR');

const normalizarParaBusca = valor =>
  String(valor ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

const PARTICULAS_DE_NOME = new Set(['da', 'das', 'de', 'do', 'dos', 'e']);
const SIGLAS = new Set(
  'ME MEI EPP RJ SP CPF CNPJ II III IV IPTU IPVA INSS FGTS ICMS ISS LED MDF USB'.split(' '),
);
const ABREVIACOES = new Set(['DR', 'SR', 'JR']);
const PALAVRA = /\p{L}[\p{L}\p{M}]*/gu;

const normalizarEspacos = valor =>
  String(valor ?? '')
    .trim()
    .replace(/\s+/g, ' ');

const emMaiusculas = texto => texto === texto.toLocaleUpperCase('pt-BR');
const emMinusculas = texto => texto === texto.toLocaleLowerCase('pt-BR');
const comInicialMaiuscula = palavra => palavra[0].toLocaleUpperCase('pt-BR') + palavra.slice(1);

/** As conhecidas e, em maiúsculas, as que não têm vogal: LG, BB, PVC. */
function ehSigla(palavra) {
  const maiusculas = palavra.toLocaleUpperCase('pt-BR');
  if (SIGLAS.has(maiusculas)) return true;
  if (palavra !== maiusculas || palavra.length < 2 || ABREVIACOES.has(palavra)) return false;
  return !/[AEIOUY]/.test(palavra.normalize('NFD'));
}

/** 'MARIA DA SILVA' vira 'Maria da Silva'. 'PagBank' e 'LG Construtora' ficam como foram digitados. */
function formatarNome(valor) {
  const texto = normalizarEspacos(valor);
  const todoEmMaiusculas = emMaiusculas(texto);
  let posicao = 0;
  return texto.replace(PALAVRA, escrita => {
    const ehPrimeira = posicao++ === 0;
    if (ehSigla(escrita)) return escrita.toLocaleUpperCase('pt-BR');
    const palavra = escrita.toLocaleLowerCase('pt-BR');
    if (!ehPrimeira && PARTICULAS_DE_NOME.has(palavra)) return palavra;
    return todoEmMaiusculas || emMinusculas(escrita) ? comInicialMaiuscula(palavra) : escrita;
  });
}

/** Só mexe em textos todos em maiúsculas ou todos em minúsculas. */
function formatarDescricao(valor) {
  const texto = String(valor ?? '').trim();
  if (!emMaiusculas(texto) && !emMinusculas(texto)) return texto;
  return texto
    .replace(PALAVRA, palavra =>
      ehSigla(palavra) ? palavra.toLocaleUpperCase('pt-BR') : palavra.toLocaleLowerCase('pt-BR'),
    )
    .replace(/\p{L}/u, letra => letra.toLocaleUpperCase('pt-BR'));
}

/** (11) 98765-4321 ou 98765-4321. Com +, 0800 e outros tamanhos ficam como estão. */
function formatarTelefone(valor) {
  const texto = normalizarEspacos(valor);
  const digitos = texto.replace(/\D/g, '');
  if (texto.startsWith('+') || digitos.startsWith('0')) return texto;

  // 8 dígitos no fixo, 9 no celular
  const comTraco = numero => `${numero.slice(0, -4)}-${numero.slice(-4)}`;
  if (digitos.length === 8 || digitos.length === 9) return comTraco(digitos);
  if (digitos.length === 10 || digitos.length === 11) {
    return `(${digitos.slice(0, 2)}) ${comTraco(digitos.slice(2))}`;
  }
  return texto;
}

/** O formulário mostra o texto formatado. Se o usuário não mexeu nele, grava o original. */
const manterOriginal = (original, digitado, formatar = formatarNome) =>
  normalizarEspacos(digitado) === formatar(original) ? original : digitado;

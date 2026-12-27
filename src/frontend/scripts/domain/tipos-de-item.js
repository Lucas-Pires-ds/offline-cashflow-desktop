'use strict';

// O item guarda o nome do tipo, não um código. O tipo é opcional.

/** Usados até o usuário mexer na lista. */
const TIPOS_INICIAIS = ['Fabricação', 'Instalação', 'Manutenção', 'Projeto', 'Reparo'];

const listarTiposDeItem = dados => [...(dados.tiposDeItem ?? TIPOS_INICIAIS)].sort(ordemAlfabetica);

/** O serviço guarda uma cópia dos itens do orçamento. */
const listarItens = dados =>
  [...dados.orcamentos, ...dados.servicos].flatMap(registro => registro.itens ?? []);

const contarItensDoTipo = (dados, tipo) => listarItens(dados).filter(item => item.tipo === tipo).length;

/** Evita cadastrar 'reparo' e 'Reparo'. */
const buscarTipoDeItem = (dados, nome) =>
  listarTiposDeItem(dados).find(tipo => normalizarNome(tipo) === normalizarNome(nome));

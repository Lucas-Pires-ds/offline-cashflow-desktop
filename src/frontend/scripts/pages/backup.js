'use strict';

// Só o serviço de nuvem e as duas últimas pastas.
function resumirCaminho(caminho) {
  const partes = caminho.split(/[\\/]/).filter(Boolean);
  const nuvem = partes.find(parte => /onedrive|google drive|meu drive/i.test(parte));
  const semRepetidos = new Set([nuvem, partes.at(-2), partes.at(-1)].filter(Boolean));
  return [...semRepetidos].join(' › ');
}

function avisoDeRecuperacao() {
  if (!motivoDaRecuperacao) return '';
  const texto =
    `<strong>Recuperação de dados.</strong> ${escaparHtml(motivoDaRecuperacao)}` +
    ' Restaure um backup para continuar.';
  return faixaDeAviso(texto, { papel: 'alert' });
}

function quadroDeCopias(situacao) {
  const pasta = situacao.pasta
    ? `<strong class="backup-caminho">${escaparHtml(resumirCaminho(situacao.pasta))}</strong>`
    : 'Nenhuma pasta selecionada.';
  const ultimaCopia = situacao.ultima.salva_em
    ? `Último backup feito em <strong>${formatarDataEHora(situacao.ultima.salva_em)}</strong>.`
    : 'Ainda não há um backup.';
  const alteracoes =
    situacao.ha_alteracoes && situacao.ultima.salva_em ? ' Há alterações desde esse backup.' : '';
  const erro = situacao.erro ? `<p class="erro" role="status">${escaparHtml(situacao.erro)}</p>` : '';
  const corpo =
    '<div class="backup-conteudo">' +
    `<p class="backup-pasta"><small>Pasta de destino</small>${pasta}</p>` +
    `<p>${ultimaCopia}${alteracoes}</p>` +
    '<p class="texto-de-apoio">Automático durante o uso e ao fechar.</p>' +
    `${erro}</div>`;

  const escolherPasta = criarBotao('Escolher pasta', 'escolher-pasta', { estilo: 'pequeno' });
  const fazerBackup =
    situacao.pasta && !motivoDaRecuperacao
      ? ` ${criarBotao('Fazer backup', 'fazer-backup', { estilo: 'principal' })}`
      : '';
  return quadro('Backup dos dados', corpo, {
    acao: `<div class="acoes">${escolherPasta}${fazerBackup}</div>`,
  });
}

const quadroDeRecuperacao = () =>
  quadro(
    'Recuperar dados',
    '<div class="backup-conteudo">' +
      `<div class="acoes backup-acoes">${criarBotao('Restaurar backup', 'restaurar-backup')}</div></div>`,
  );

function paginaDeBackup() {
  if (emDemonstracao) {
    return quadro('Backup dos dados', '<p class="vazio">Indisponível na demonstração.</p>');
  }
  if (!situacaoDasCopias) {
    return quadro('Backup', '<p class="vazio">Carregando as informações do backup…</p>');
  }
  return `${avisoDeRecuperacao()}${avisoDeOutroComputador()}
  ${quadroDeCopias(situacaoDasCopias)}
  ${quadroDeRecuperacao()}`;
}

async function atualizarSituacaoDasCopias() {
  const avisoAnterior = JSON.stringify(situacaoDasCopias?.outro);
  situacaoDasCopias = await chamarPython('situacao_das_copias');
  const avisoMudou = JSON.stringify(situacaoDasCopias.outro) !== avisoAnterior;
  // O Backup é sempre redesenhado. O Fluxo de caixa, só quando muda o aviso de outro computador.
  const redesenhar = paginaAtual === 'backup' || (paginaAtual === 'painel' && avisoMudou);
  if (redesenhar && !$('#janela').open) desenharTela();
  else atualizarBackupNoMenu();
}

// A primeira cópia confirma que dá para gravar na pasta.
async function escolherPastaDeCopias() {
  const escolhida = await chamarPython('escolher_pasta');
  if (!escolhida) return;
  situacaoDasCopias = escolhida;
  if (motivoDaRecuperacao) {
    desenharTela();
    avisar('Pasta salva. Restaure um backup para continuar.');
    return;
  }
  try {
    await chamarPython('fazer_copia');
    avisar('Backup feito.');
  } finally {
    await atualizarSituacaoDasCopias();
  }
}

async function fazerCopiaAgora() {
  try {
    const resultado = await chamarPython('fazer_copia');
    avisar(`Backup feito em ${formatarDataEHora(resultado.salva_em)}.`);
  } finally {
    await atualizarSituacaoDasCopias();
  }
}

const TEXTOS_DA_RESTAURACAO = {
  titulo: 'Conferir backup',
  botao: 'Restaurar e substituir',
  desfazer: 'Restauração do backup',
  sucesso: 'Backup restaurado.',
};

const TEXTOS_DA_RELACAO = {
  igual: 'Iguais aos dados em uso.',
  mais_novo: 'Mais recente que os dados em uso.',
  mais_antigo: 'Mais antigo que os dados em uso.',
  divergente: 'Cada lado tem lançamentos que o outro não tem.',
  outra_base: 'De outra base de dados.',
};

const QUANTIDADES_DO_BACKUP = [
  ['Orçamentos', 'orcamentos'],
  ['Serviços', 'servicos'],
  ['Parcelas', 'parcelas'],
  ['Recebimentos', 'recebimentos'],
  ['Retiradas', 'retiradas'],
  ['Contas', 'contas'],
];

// Sem nada lançado aqui, só o backup aparece.
function resumoDoArquivo({ contagens, atuais, relacao, salva_em: salvoEm, ...datas }) {
  const comparar = atuais && Object.values(atuais).some(quantidade => quantidade > 0);
  const linhas = [
    ['Última alteração', datas.atualizado_em, datas.atuais_atualizados_em].map((valor, coluna) =>
      coluna ? formatarDataEHora(valor) : valor,
    ),
    ...QUANTIDADES_DO_BACKUP.map(([rotulo, chave]) => [
      rotulo,
      String(contagens[chave]),
      String(atuais?.[chave] ?? ''),
    ]),
  ].map(linha => (comparar ? linha : linha.slice(0, 2)));
  const titulos = comparar ? ['Dados', 'No backup', 'Em uso agora'] : ['Dados', 'No backup'];
  const salvo = salvoEm ? `<p>Backup feito em <strong>${formatarDataEHora(salvoEm)}</strong>.</p>` : '';
  const explicacao = comparar && relacao ? `<p>${TEXTOS_DA_RELACAO[relacao]}</p>` : '';
  return (
    `<div class="largura-total backup-resumo">${salvo}${explicacao}` +
    tabela(titulos, linhas, '', { ordenavel: false }) +
    '<p class="alerta">Os dados atuais serão substituídos.</p></div>'
  );
}

async function restaurarArquivo(arquivo) {
  const anterior = motivoDaRecuperacao ? null : estado;
  const carregado = await chamarPython('restaurar', arquivo.identificador);
  estado = carregado.dados;
  revisao = carregado.revisao;
  motivoDaRecuperacao = carregado.recuperacao;
  ultimaAlteracao = anterior ? { dados: anterior, revisao, descricao: TEXTOS_DA_RESTAURACAO.desfazer } : null;
  limparEscolhasDaTela();
  return { mensagem: TEXTOS_DA_RESTAURACAO.sucesso, pagina: 'painel' };
}

function confirmarRestauracao(arquivo) {
  abrirJanela({
    titulo: TEXTOS_DA_RESTAURACAO.titulo,
    campos: resumoDoArquivo(arquivo),
    aoSalvar: () => restaurarArquivo(arquivo),
    botao: TEXTOS_DA_RESTAURACAO.botao,
  });
  // Ao desistir, o Python apaga o arquivo preparado. Depois de restaurar, ele já não existe.
  const descartar = () => chamarPython('cancelar_restauracao', arquivo.identificador).catch(() => {});
  $('#janela').addEventListener('close', descartar, { once: true });
}

async function escolherArquivoParaRestaurar() {
  const arquivo = await chamarPython('escolher_arquivo');
  if (arquivo) confirmarRestauracao(arquivo);
}

// Outro computador, com a mesma pasta de backup, tem lançamentos que este não tem.
function avisoDeOutroComputador() {
  const outro = situacaoDasCopias?.outro;
  if (!outro) return '';
  const nome = `<strong>${escaparHtml(outro.computador)}</strong>`;
  const quando = formatarDataEHora(outro.salva_em);
  const conferir = criarBotao('Conferir backup', 'restaurar-do-outro', { estilo: 'pequeno' });
  if (outro.relacao === 'mais_novo') {
    return faixaDeAviso(`O computador ${nome} tem um backup mais recente, de ${quando}.`, {
      botao: conferir,
      papel: 'status',
    });
  }
  const manter = criarBotao('Manter estes', 'manter-este-computador', { estilo: 'pequeno' });
  return faixaDeAviso(`Há lançamentos diferentes neste computador e em ${nome}.`, {
    botao: `<div class="acoes">${conferir}${manter}</div>`,
    papel: 'status',
  });
}

const restaurarDoOutroComputador = async () =>
  confirmarRestauracao(await chamarPython('preparar_backup_do_outro'));

// O outro computador passa a receber o aviso.
async function manterEsteComputador() {
  const { computador } = situacaoDasCopias.outro;
  const confirmado = await confirmarAcao(
    'Manter os dados deste computador?',
    `Os lançamentos feitos só em ${computador} ficam de fora. O backup dele não é apagado.`,
    'Manter estes',
  );
  if (!confirmado) return;
  revisao = await chamarPython('manter_este_computador');
  ultimaAlteracao = null; // a base foi regravada, e o Desfazer anterior não serve mais
  situacaoDasCopias = await chamarPython('situacao_das_copias');
  desenharTela();
  avisar('Dados mantidos. Backup feito.');
}

'use strict';

// Base de exemplo, recriada em uma pasta própria cada vez que é aberta.

const botaoDaDemonstracao = () =>
  emDemonstracao
    ? criarBotao('Sair da demonstração', 'fechar-demonstracao', { estilo: 'pequeno' })
    : criarBotao('Abrir demonstração', 'abrir-demonstracao', { estilo: 'pequeno' });

const faixaDaDemonstracao = () =>
  emDemonstracao
    ? faixaDeAviso('<strong>Dados de exemplo</strong>', { botao: botaoDaDemonstracao(), papel: 'status' })
    : '';

const conviteDaDemonstracao = () =>
  faixaDeAviso('Veja o app com dados de exemplo.', { botao: botaoDaDemonstracao() });

const quadroDaDemonstracao = () => quadro('Demonstração', '', { acao: botaoDaDemonstracao() });

async function trocarDeBase(funcaoDoPython) {
  const carregado = await chamarPython(funcaoDoPython);
  estado = carregado.dados ?? criarDadosVazios();
  revisao = carregado.revisao;
  motivoDaRecuperacao = carregado.recuperacao;
  emDemonstracao = carregado.demonstracao;
  // Desfazer aqui gravaria os dados de uma base por cima da outra.
  ultimaAlteracao = null;
  limparEscolhasDaTela();
  situacaoDasCopias = await chamarPython('situacao_das_copias');
  irParaPagina(motivoDaRecuperacao ? 'backup' : 'painel');
}

const abrirDemonstracao = () => trocarDeBase('abrir_demonstracao');
const fecharDemonstracao = () => trocarDeBase('fechar_demonstracao');

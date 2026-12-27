'use strict';

const MAIOR_NOME = 80;

function quadroDaAparencia() {
  const escolha =
    '<label class="escolha-do-tema">Tema' +
    `<select id="tema-do-aplicativo" aria-label="Tema">${opcoesDeEscolha(TEMAS, temaEscolhido())}</select></label>`;
  return quadro('Aparência', escolha);
}

function quadroDaEmpresa() {
  const [primeiro, segundo] = listarSocios(estado);
  const linha = [estado.empresa || 'Não informado', primeiro, segundo].map(escaparHtml);
  return quadro('Empresa e sócios', tabela(['Nome da empresa', 'Primeiro sócio', 'Segundo sócio'], [linha]), {
    acao: criarBotao('Editar empresa e sócios', 'empresa', { estilo: 'pequeno' }),
  });
}

function lerNomeCurto(formulario, nome, rotulo) {
  const valor = normalizarEspacos(exigirTexto(formulario, nome, rotulo));
  if (valor.length > MAIOR_NOME) throw Error(`Use até ${MAIOR_NOME} letras para ${rotulo}.`);
  return valor;
}

async function salvarEmpresa(formulario) {
  const empresa = lerNomeCurto(formulario, 'empresa', 'o nome da empresa');
  const socios = [
    lerNomeCurto(formulario, 'primeiroSocio', 'o nome do primeiro sócio'),
    lerNomeCurto(formulario, 'segundoSocio', 'o nome do segundo sócio'),
  ];
  if (normalizarNome(socios[0]) === normalizarNome(socios[1])) {
    throw Error('Informe nomes diferentes para os dois sócios.');
  }
  await alterarDados(dados => {
    dados.empresa = empresa;
    renomearSocios(dados, socios);
  }, 'Dados da empresa salvos');
  return { mensagem: 'Dados da empresa salvos.' };
}

function abrirEmpresa() {
  const [primeiro, segundo] = listarSocios(estado);
  abrirJanela({
    titulo: 'Editar empresa e sócios',
    campos:
      campoDeTexto('empresa', 'Nome da empresa', estado.empresa, { largo: true }) +
      campoDeTexto('primeiroSocio', 'Primeiro sócio', primeiro) +
      campoDeTexto('segundoSocio', 'Segundo sócio', segundo),
    aoSalvar: salvarEmpresa,
    botao: 'Salvar dados',
  });
}

const paginaDeConfiguracoes = () => quadroDaAparencia() + quadroDaEmpresa() + quadroDaDemonstracao();

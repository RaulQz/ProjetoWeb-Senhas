/**
 * validacao.js - Validação e normalização dos dados de entrada (camada de serviços).
 * Toda entrada que vem da rota passa por aqui antes de tocar no banco.
 * Cada função devolve o valor já limpo ou lança ErroValidacao (HTTP 400).
 */
const { ErroValidacao } = require('./erros');

/**
 * Garante que o valor é texto. O corpo JSON pode trazer número, objeto ou
 * array no lugar de string: sem esta checagem, essas entradas passariam
 * por funções que esperam texto e causariam comportamento imprevisível.
 *
 * @param {*} valor - Valor recebido.
 * @param {string} campo - Nome do campo, usado na mensagem de erro.
 * @returns {string} O próprio valor.
 * @throws {ErroValidacao} Se não for string.
 */
function exigirTexto(valor, campo) {
  if (typeof valor !== 'string') {
    throw new ErroValidacao(`O campo "${campo}" é obrigatório e deve ser texto.`);
  }
  return valor;
}

/**
 * Calcula um dígito verificador do CPF.
 * Cada dígito da base é multiplicado por um peso decrescente; a soma
 * (via reduce) define o dígito pela regra do módulo 11.
 *
 * @param {number[]} base - Dígitos já conhecidos (9 para o 1º, 10 para o 2º).
 * @returns {number} O dígito verificador (0 a 9).
 */
function calcularDigito(base) {
  const soma = base.reduce((acc, digito, i) => acc + digito * (base.length + 1 - i), 0);
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}

/**
 * Valida o CPF pelos dígitos verificadores e devolve só os 11 números.
 * Aceita com ou sem pontuação ("529.982.247-25" ou "52998224725").
 *
 * @param {*} cpf - CPF informado.
 * @returns {string} CPF com 11 dígitos, sem pontuação.
 * @throws {ErroValidacao} Se não for texto, não tiver 11 dígitos, for sequência
 *         repetida (ex.: 111.111.111-11) ou tiver dígitos verificadores errados.
 */
function normalizarCpf(cpf) {
  const digitos = exigirTexto(cpf, 'cpf').replace(/\D/g, '');

  // Sequências repetidas passam na conta do módulo 11, mas não são CPFs reais.
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) {
    throw new ErroValidacao('CPF inválido.');
  }

  const numeros = digitos.split('').map(Number);
  const primeiro = calcularDigito(numeros.slice(0, 9));
  const segundo = calcularDigito(numeros.slice(0, 10));
  if (primeiro !== numeros[9] || segundo !== numeros[10]) {
    throw new ErroValidacao('CPF inválido.');
  }
  return digitos;
}

/**
 * Valida o nome: texto de 3 a 100 caracteres, sem espaços nas pontas.
 *
 * @param {*} nome - Nome informado.
 * @returns {string} Nome sem espaços nas pontas.
 * @throws {ErroValidacao} Se estiver fora do tamanho permitido.
 */
function validarNome(nome) {
  const limpo = exigirTexto(nome, 'nome').trim();
  if (limpo.length < 3 || limpo.length > 100) {
    throw new ErroValidacao('O nome deve ter entre 3 e 100 caracteres.');
  }
  return limpo;
}

/**
 * Valida o telefone: só números, espaços, parênteses, "+" e hífen,
 * com 10 ou 11 dígitos (DDD + número).
 *
 * @param {*} telefone - Telefone informado.
 * @returns {string} Telefone sem espaços nas pontas.
 * @throws {ErroValidacao} Se tiver caracteres inválidos ou quantidade errada de dígitos.
 */
function validarTelefone(telefone) {
  const limpo = exigirTexto(telefone, 'telefone').trim();
  const qtdDigitos = limpo.replace(/\D/g, '').length;
  if (!/^[\d\s()+-]+$/.test(limpo) || qtdDigitos < 10 || qtdDigitos > 11) {
    throw new ErroValidacao('Telefone inválido. Informe o DDD e o número.');
  }
  return limpo;
}

/**
 * Valida a senha de cadastro: de 8 a 72 caracteres.
 * O limite de 72 existe porque o bcrypt ignora o que passar de 72 bytes.
 *
 * @param {*} senha - Senha informada.
 * @returns {string} A própria senha (nunca é alterada nem registrada em log).
 * @throws {ErroValidacao} Se estiver fora do tamanho permitido.
 */
function validarSenha(senha) {
  const texto = exigirTexto(senha, 'senha');
  if (texto.length < 8 || texto.length > 72) {
    throw new ErroValidacao('A senha deve ter entre 8 e 72 caracteres.');
  }
  return texto;
}

/**
 * Valida o cadastro completo de um cliente.
 *
 * @param {{nome: *, cpf: *, telefone: *, senha: *}} dados - Corpo da requisição.
 * @returns {{nome: string, cpf: string, telefone: string, senha: string}} Dados limpos.
 * @throws {ErroValidacao} No primeiro campo inválido.
 */
function validarCadastro(dados) {
  // O corpo pode vir vazio ou não ser objeto; evita erro ao ler as propriedades.
  const { nome, cpf, telefone, senha } = dados || {};
  return {
    nome: validarNome(nome),
    cpf: normalizarCpf(cpf),
    telefone: validarTelefone(telefone),
    senha: validarSenha(senha),
  };
}

module.exports = {
  normalizarCpf,
  validarNome,
  validarTelefone,
  validarSenha,
  validarCadastro,
};
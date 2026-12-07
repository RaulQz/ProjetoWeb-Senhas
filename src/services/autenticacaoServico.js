/**
 * autenticacaoServico.js - Cadastro, login e verificação de token (JWT).
 * Regras de segurança de acesso ficam aqui; as rotas apenas repassam os dados.
 * Senhas só existem em texto puro dentro destas funções; no banco vai o hash bcrypt.
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dados = require('../data/usuariosDados');
const { validarCadastro, normalizarCpf } = require('./validacao');
const { ErroConflito, ErroNaoAutenticado } = require('./erros');

const CUSTO_HASH = 10; // custo do bcrypt: equilíbrio entre segurança e velocidade
const MENSAGEM_LOGIN = 'CPF ou senha incorretos.';
const SEGREDO_MODELO = 'troque-por-um-segredo-longo-e-aleatorio'; // valor do .env.example

/**
 * Lê o segredo do JWT do ambiente e recusa valores fracos.
 * Roda ao carregar o módulo: se o .env estiver errado, o servidor nem sobe
 * (falhar cedo é melhor do que assinar tokens com um segredo previsível).
 *
 * @returns {string} Segredo para assinar e verificar tokens.
 * @throws {Error} Se JWT_SECRET faltar, for curto ou for o valor do modelo.
 */
function obterSegredo() {
  const segredo = process.env.JWT_SECRET;
  if (!segredo || segredo.length < 16 || segredo === SEGREDO_MODELO) {
    throw new Error('JWT_SECRET ausente ou fraco no .env. Gere um valor aleatório (veja .env.example).');
  }
  return segredo;
}

const SEGREDO = obterSegredo();

// Hash de uma senha qualquer, usado quando o CPF não existe: o login gasta o mesmo
// tempo com CPF inexistente e com senha errada, e ninguém descobre quais CPFs são clientes.
const HASH_FALSO = bcrypt.hashSync('senha-que-nunca-sera-usada', CUSTO_HASH);

/**
 * Cadastra um novo cliente.
 *
 * @param {{nome: *, cpf: *, telefone: *, senha: *}} dadosBrutos - Corpo da requisição.
 * @returns {{id: number, nome: string, papel: string}} O cliente criado (sem CPF nem hash).
 * @throws {ErroValidacao} Se algum campo for inválido.
 * @throws {ErroConflito} Se já existir cadastro com o CPF.
 */
function cadastrarCliente(dadosBrutos) {
  const { nome, cpf, telefone, senha } = validarCadastro(dadosBrutos);

  if (dados.buscarPorCpf(cpf)) {
    throw new ErroConflito('Já existe um cadastro com este CPF.');
  }

  try {
    const id = dados.inserirCliente({
      nome,
      cpf,
      telefone,
      senhaHash: bcrypt.hashSync(senha, CUSTO_HASH),
    });
    return { id, nome, papel: 'cliente' };
  } catch (erro) {
    // Duas requisições com o mesmo CPF ao mesmo tempo: o UNIQUE do banco decide.
    if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ErroConflito('Já existe um cadastro com este CPF.');
    }
    throw erro;
  }
}

/**
 * Autentica por CPF e senha e emite um token JWT.
 * A mensagem de falha é a mesma para CPF inexistente, CPF inválido e senha errada,
 * para não revelar quais CPFs estão cadastrados.
 *
 * @param {*} cpfBruto - CPF informado.
 * @param {*} senha - Senha informada.
 * @returns {{token: string, usuario: {id: number, nome: string, papel: string}}}
 * @throws {ErroNaoAutenticado} Se as credenciais não conferirem.
 */
function autenticar(cpfBruto, senha) {
  let cpf;
  try {
    cpf = normalizarCpf(cpfBruto);
  } catch (erro) {
    throw new ErroNaoAutenticado(MENSAGEM_LOGIN);
  }
  if (typeof senha !== 'string') {
    throw new ErroNaoAutenticado(MENSAGEM_LOGIN);
  }

  const usuario = dados.buscarPorCpf(cpf);
  const confere = bcrypt.compareSync(senha, usuario ? usuario.senha_hash : HASH_FALSO);
  if (!usuario || !confere) {
    throw new ErroNaoAutenticado(MENSAGEM_LOGIN);
  }

  // O token leva só o id (campo padrão "sub") e o papel: nada de CPF ou nome,
  // pois o conteúdo do JWT é legível por quem o possui (só não é alterável).
  const token = jwt.sign({ papel: usuario.papel }, SEGREDO, {
    algorithm: 'HS256',
    subject: String(usuario.id),
    expiresIn: process.env.JWT_EXPIRES_IN || '2h',
  });
  return { token, usuario: { id: usuario.id, nome: usuario.nome, papel: usuario.papel } };
}

/**
 * Confere a assinatura e a validade de um token JWT.
 * Fixa o algoritmo aceito (HS256) para barrar tokens forjados com "alg: none".
 *
 * @param {string} token - Token recebido no cabeçalho Authorization.
 * @returns {{id: number, papel: string}} Identidade do usuário autenticado.
 * @throws {ErroNaoAutenticado} Se o token for inválido, adulterado ou expirado.
 */
function verificarToken(token) {
  try {
    const carga = jwt.verify(token, SEGREDO, { algorithms: ['HS256'] });
    return { id: Number(carga.sub), papel: carga.papel };
  } catch (erro) {
    throw new ErroNaoAutenticado('Token inválido ou expirado.');
  }
}

module.exports = { cadastrarCliente, autenticar, verificarToken };
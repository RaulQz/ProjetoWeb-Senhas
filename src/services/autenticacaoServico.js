/**
 * autenticacaoServico.js - Login da equipe e verificação de token (JWT).
 * Só a equipe entra no sistema: clientes não têm conta (a recepção cadastra os dados deles).
 * Senhas só existem em texto puro dentro destas funções; no banco vai o hash bcrypt.
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dados = require('../data/usuariosDados');
const { validarLogin } = require('./validacao');
const { ErroNaoAutenticado } = require('./erros');

const CUSTO_HASH = 10; // custo do bcrypt: equilíbrio entre segurança e velocidade
const MENSAGEM_LOGIN = 'Login ou senha incorretos.';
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

// Hash de uma senha qualquer, usado quando o login não existe: a verificação gasta o mesmo
// tempo com login inexistente e com senha errada, e ninguém descobre quais logins existem.
const HASH_FALSO = bcrypt.hashSync('senha-que-nunca-sera-usada', CUSTO_HASH);

/**
 * Autentica um membro da equipe por login e senha e emite um token JWT.
 * A mensagem de falha é a mesma para login inválido, login inexistente e senha errada,
 * para não revelar quais logins estão cadastrados.
 *
 * @param {*} loginBruto - Login informado (maiúsculas e espaços nas pontas são ignorados).
 * @param {*} senha - Senha informada.
 * @returns {{token: string, usuario: {id: number, nome: string, papel: string}}}
 * @throws {ErroNaoAutenticado} Se as credenciais não conferirem.
 */
function autenticar(loginBruto, senha) {
  let login;
  try {
    login = validarLogin(loginBruto);
  } catch (erro) {
    throw new ErroNaoAutenticado(MENSAGEM_LOGIN);
  }
  if (typeof senha !== 'string') {
    throw new ErroNaoAutenticado(MENSAGEM_LOGIN);
  }

  const usuario = dados.buscarPorLogin(login);
  const confere = bcrypt.compareSync(senha, usuario ? usuario.senha_hash : HASH_FALSO);
  if (!usuario || !confere) {
    throw new ErroNaoAutenticado(MENSAGEM_LOGIN);
  }

  // O token leva só o id (campo padrão "sub") e o papel: o conteúdo do JWT é legível
  // por quem o possui (só não é alterável), então nada de dados pessoais dentro dele.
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

module.exports = { autenticar, verificarToken };
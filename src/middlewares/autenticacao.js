/**
 * autenticacao.js - Middlewares de autenticação (quem é você) e autorização por papel (o que pode).
 * "autenticar" lê o token JWT e preenche req.usuario; "exigirPapel" barra papéis não permitidos.
 * A identidade usada pelas rotas vem SEMPRE daqui, nunca do corpo ou da URL.
 */
const { verificarToken } = require('../services/autenticacaoServico');
const { ErroNaoAutenticado, ErroProibido } = require('../services/erros');

/**
 * Exige um token válido no cabeçalho "Authorization: Bearer <token>".
 * Em caso de sucesso, deixa a identidade em req.usuario ({ id, papel }).
 *
 * @param {import('express').Request} req - Requisição.
 * @param {import('express').Response} res - Resposta.
 * @param {import('express').NextFunction} next - Próximo middleware (ou o tratador de erros).
 */
function autenticar(req, res, next) {
  const cabecalho = req.headers.authorization || '';
  const [esquema, token] = cabecalho.split(' ');
  if (esquema !== 'Bearer' || !token) {
    return next(new ErroNaoAutenticado('Faça login para continuar.'));
  }
  try {
    req.usuario = verificarToken(token);
    return next();
  } catch (erro) {
    return next(erro);
  }
}

/**
 * Cria um middleware que só deixa passar usuários com um dos papéis informados.
 * Deve vir DEPOIS de "autenticar", que é quem define req.usuario.
 *
 * @param {...string} papeis - Papéis permitidos (ex.: 'cliente', 'atendente').
 * @returns {import('express').RequestHandler} Middleware que responde 403 para os demais papéis.
 */
function exigirPapel(...papeis) {
  return (req, res, next) => {
    if (!papeis.includes(req.usuario.papel)) {
      return next(new ErroProibido('Seu perfil não tem acesso a este recurso.'));
    }
    return next();
  };
}

module.exports = { autenticar, exigirPapel };
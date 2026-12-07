/**
 * erros.js - Tratamento centralizado de erros e de rotas inexistentes.
 * Todo erro lançado pelas rotas e serviços termina aqui e vira uma resposta JSON
 * padronizada ({ erro: "mensagem" }), então nenhuma rota precisa de try/catch próprio.
 */
const { ErroDeRegra } = require('../services/erros');

/**
 * Responde 404 para qualquer caminho que nenhuma rota atendeu.
 * Deve ser registrado DEPOIS de todas as rotas.
 *
 * @param {import('express').Request} req - Requisição.
 * @param {import('express').Response} res - Resposta.
 */
function rotaNaoEncontrada(req, res) {
  res.status(404).json({ erro: 'Rota não encontrada.' });
}

/**
 * Converte qualquer erro em resposta HTTP. O Express reconhece este middleware
 * como tratador de erros pelos 4 parâmetros: não remova o "next", mesmo sem uso.
 *
 * - ErroDeRegra (serviços): usa o status e a mensagem do próprio erro (400, 401, 403, 404, 409).
 * - JSON malformado ou grande demais: 400 / 413.
 * - Qualquer outro: 500 com mensagem genérica. Detalhes técnicos (stack, SQL, caminhos)
 *   ficam só no log do servidor, para não revelar a estrutura interna a quem ataca.
 *
 * @param {Error} erro - Erro capturado.
 * @param {import('express').Request} req - Requisição.
 * @param {import('express').Response} res - Resposta.
 * @param {import('express').NextFunction} next - Exigido pela assinatura do Express.
 */
// eslint-disable-next-line no-unused-vars
function tratarErros(erro, req, res, next) {
  if (erro instanceof ErroDeRegra) {
    return res.status(erro.status).json({ erro: erro.message });
  }
  if (erro.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido.' });
  }
  if (erro.type === 'entity.too.large') {
    return res.status(413).json({ erro: 'Corpo da requisição grande demais.' });
  }

  console.error(`Erro inesperado em ${req.method} ${req.originalUrl.split('?')[0]}:`, erro);
  return res.status(500).json({ erro: 'Erro interno do servidor.' });
}

module.exports = { rotaNaoEncontrada, tratarErros };
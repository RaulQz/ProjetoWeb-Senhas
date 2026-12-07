/**
 * registroRequisicoes.js - Middleware próprio que registra cada requisição no console.
 * Mostra método, caminho, status e tempo de resposta, útil para depurar a API.
 * NÃO registra corpo, cabeçalhos nem query string: CPF e senha nunca podem ir para log.
 */

/**
 * Registra uma linha por requisição, quando a resposta termina.
 * Escuta o evento "finish" porque só nele o status final já é conhecido.
 *
 * @param {import('express').Request} req - Requisição.
 * @param {import('express').Response} res - Resposta.
 * @param {import('express').NextFunction} next - Passa o controle ao próximo middleware.
 */
function registroRequisicoes(req, res, next) {
  const inicio = Date.now();
  res.on('finish', () => {
    const duracao = Date.now() - inicio;
    // originalUrl guarda o caminho completo (req.path perde o prefixo do Router).
    // O split remove a query string, para não gravar dados que viajem na URL.
    const caminho = req.originalUrl.split('?')[0];
    console.log(`${req.method} ${caminho} -> ${res.statusCode} (${duracao}ms)`);
  });
  next();
}

module.exports = registroRequisicoes;
/**
 * limitadorLogin.js - Limita tentativas de login por IP (defesa contra adivinhação de senha).
 * Só tentativas que FALHAM contam: quem acerta a senha não é punido.
 * Ao estourar o limite, responde 429 pelo mesmo formato de erro do resto da API.
 */
const rateLimit = require('express-rate-limit');
const { ErroDeRegra } = require('../services/erros');

const limitadorLogin = rateLimit({
  windowMs: 15 * 60 * 1000, // janela de 15 minutos
  limit: 10,                // 10 tentativas falhas por IP nessa janela
  skipSuccessfulRequests: true,
  standardHeaders: true,    // informa o limite restante nos cabeçalhos RateLimit-*
  legacyHeaders: false,
  handler: (req, res, next) =>
    next(new ErroDeRegra('Muitas tentativas de login. Tente novamente em alguns minutos.', 429)),
});

module.exports = limitadorLogin;
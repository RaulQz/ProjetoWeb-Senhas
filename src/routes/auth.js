/**
 * auth.js - Rotas públicas de cadastro e login (/api/auth).
 * Só traduz HTTP: lê o corpo, chama o serviço e escolhe o status da resposta.
 */
const { Router } = require('express');
const autenticacao = require('../services/autenticacaoServico');
const limitadorLogin = require('../middlewares/limitadorLogin');

const router = Router();

// 201 Created: um cliente novo passou a existir.
router.post('/cadastro', (req, res) => {
  const cliente = autenticacao.cadastrarCliente(req.body);
  res.status(201).json({ usuario: cliente });
});

// 200 OK com o token. O limitador protege só esta rota contra força bruta.
router.post('/login', limitadorLogin, (req, res) => {
  const { cpf, senha } = req.body || {};
  res.status(200).json(autenticacao.autenticar(cpf, senha));
});

module.exports = router;
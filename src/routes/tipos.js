/**
 * tipos.js - Rota pública com os tipos de atendimento (GET /api/tipos).
 * Não expõe dado pessoal, então não exige login.
 */
const { Router } = require('express');
const consultas = require('../services/consultasServico');

const router = Router();

router.get('/', (req, res) => {
  res.status(200).json(consultas.listarTipos());
});

module.exports = router;
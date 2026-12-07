/**
 * status.js - Rota de verificação de saúde da API (GET /api/status).
 * Serve para confirmar rapidamente que o servidor está no ar.
 */
const { Router } = require('express');

const router = Router();

// Sem dados sensíveis: só identifica o sistema e informa que está online.
router.get('/', (req, res) => {
  res.status(200).json({ sistema: 'FilaFácil', status: 'online' });
});

module.exports = router;
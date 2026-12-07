/**
 * atendimento.js - Rotas do ATENDENTE para gerenciar fila e chamadas (/api/atendimento).
 * Todas exigem login com papel "atendente": um cliente recebe 403 em qualquer uma delas.
 */
const { Router } = require('express');
const senhas = require('../services/senhasServico');
const consultas = require('../services/consultasServico');
const { autenticar, exigirPapel } = require('../middlewares/autenticacao');

const router = Router();
router.use(autenticar, exigirPapel('atendente'));

// Fila de espera de hoje; filtro opcional ?tipoId=1.
router.get('/fila', (req, res) => {
  const { tipoId } = req.query;
  res.status(200).json(consultas.listarFila(tipoId === undefined ? undefined : Number(tipoId)));
});

// Senhas chamadas ou em atendimento (o que ainda precisa ser iniciado/finalizado).
router.get('/em-andamento', (req, res) => {
  res.status(200).json(consultas.listarEmAndamento());
});

// Movimento do dia por tipo e status (agregação).
router.get('/resumo', (req, res) => {
  res.status(200).json(consultas.resumoDoDia());
});

// Chama a próxima do tipo, na ordem de chegada. 404 se ninguém aguarda.
router.post('/chamar', (req, res) => {
  const { tipoId } = req.body || {};
  res.status(200).json(senhas.chamarProxima(req.usuario.id, tipoId));
});

// Transições de status. 409 se a senha não estiver no status de origem correto.
router.post('/:id/iniciar', (req, res) => {
  res.status(200).json(senhas.iniciarAtendimento(Number(req.params.id)));
});

router.post('/:id/ausente', (req, res) => {
  res.status(200).json(senhas.marcarAusente(Number(req.params.id)));
});

router.post('/:id/finalizar', (req, res) => {
  res.status(200).json(senhas.finalizarAtendimento(Number(req.params.id)));
});

module.exports = router;
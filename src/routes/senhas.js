/**
 * senhas.js - Rotas do CLIENTE para as próprias senhas (/api/senhas).
 * Todas exigem login com papel "cliente". O id do cliente vem do token (req.usuario),
 * nunca do corpo ou da URL: é isso que impede um cliente de agir em nome de outro.
 */
const { Router } = require('express');
const senhas = require('../services/senhasServico');
const consultas = require('../services/consultasServico');
const { autenticar, exigirPapel } = require('../middlewares/autenticacao');

const router = Router();
router.use(autenticar, exigirPapel('cliente'));

// 201 Created: nova senha. 409 se o cliente já tiver uma ativa.
router.post('/', (req, res) => {
  const { tipoId } = req.body || {};
  res.status(201).json(senhas.retirarSenha(req.usuario.id, tipoId));
});

// 200 com a senha ativa e a posição na fila; 204 (sem corpo) se não houver senha ativa.
router.get('/minha', (req, res) => {
  const senha = consultas.consultarMinhaSenha(req.usuario.id);
  if (!senha) {
    return res.status(204).end();
  }
  return res.status(200).json(senha);
});

// 204 No Content: cancelada com sucesso. 403 se a senha for de outro cliente.
router.delete('/:id', (req, res) => {
  senhas.cancelarSenha(req.usuario.id, Number(req.params.id));
  res.status(204).end();
});

module.exports = router;
/**
 * consultasServico.js - Consultas de leitura expostas pela API (tipos, fila, painel).
 * Separado do senhasServico para manter as regras que ALTERAM dados em um só lugar.
 * Não contém SQL: chama a camada de dados.
 */
const dados = require('../data/senhasDados');
const { ErroValidacao } = require('./erros');

/**
 * Lista os tipos de atendimento disponíveis.
 *
 * @returns {Array<{id: number, nome: string, prefixo: string}>}
 */
function listarTipos() {
  return dados.listarTipos();
}

/**
 * Consulta a senha ativa do cliente, com a posição na fila quando está aguardando.
 *
 * @param {number} clienteId - Id do cliente autenticado (vem do token JWT).
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string, posicao?: number} | null}
 *          A senha ativa, ou null se o cliente não tiver nenhuma.
 */
function consultarMinhaSenha(clienteId) {
  const ativa = dados.buscarSenhaAtivaDoCliente(clienteId);
  if (!ativa) {
    return null;
  }
  const senha = dados.buscarSenhaPorId(ativa.id);
  if (senha.status === 'aguardando') {
    senha.posicao = dados.contarAFrente(senha.id) + 1; // 1 = próxima a ser chamada
  }
  return senha;
}

/**
 * Lista a fila de espera de hoje, opcionalmente filtrada por tipo.
 *
 * @param {number} [tipoId] - Tipo de atendimento; se omitido, traz todos.
 * @returns {Array<{id: number, codigo: string, tipo: string, cliente: string, criada_em: string}>}
 * @throws {ErroValidacao} Se tipoId for informado e não for um inteiro positivo.
 */
function listarFila(tipoId) {
  if (tipoId !== undefined && (!Number.isInteger(tipoId) || tipoId <= 0)) {
    throw new ErroValidacao('Tipo de atendimento inválido.');
  }
  return dados.listarFilaEspera(tipoId);
}

/**
 * Lista as senhas que estão sendo atendidas agora (chamadas ou em atendimento).
 *
 * @returns {Array<{id: number, codigo: string, tipo: string, cliente: string, status: string, chamada_em: string}>}
 */
function listarEmAndamento() {
  return dados.listarEmAndamento();
}

/**
 * Resumo do dia: quantidade de senhas por tipo e status.
 *
 * @returns {Array<{tipo: string, status: string, total: number}>}
 */
function resumoDoDia() {
  return dados.contarPorTipoEStatus();
}

module.exports = { listarTipos, consultarMinhaSenha, listarFila, listarEmAndamento, resumoDoDia };
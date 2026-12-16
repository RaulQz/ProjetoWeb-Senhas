/**
 * consultasServico.js - Consultas de leitura da equipe (tipos, fila, andamento, resumo do dia).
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
 * @returns {Array<{id: number, codigo: string, tipo: string, cliente: string, status: string,
 *                  mesa: string, atendente: string, chamada_em: string}>}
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

module.exports = { listarTipos, listarFila, listarEmAndamento, resumoDoDia };
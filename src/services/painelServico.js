/**
 * painelServico.js - Monta os dados da TV pública da recepção.
 * Entrega apenas códigos de senha, mesas e contagens: nenhum dado pessoal sai daqui.
 * Não contém SQL: chama a camada de dados.
 */
const dados = require('../data/painelDados');

const MAX_CHAMADAS = 5; // quantas chamadas recentes a TV mostra
const MAX_PROXIMAS = 5; // quantos códigos da fila a TV mostra

/**
 * Reúne o que a TV precisa em uma única resposta.
 *
 * @returns {{
 *   chamadas: Array<{codigo: string, mesa: string, chamada_em: string}>,
 *   proximas: string[],
 *   aguardando: number
 * }} Últimas chamadas (a primeira é a mais recente), próximos códigos da fila e
 *    o total de pessoas aguardando.
 */
function obterPainel() {
  return {
    chamadas: dados.listarUltimasChamadas(MAX_CHAMADAS),
    proximas: dados.listarProximasDaFila(MAX_PROXIMAS),
    aguardando: dados.contarAguardando(),
  };
}

module.exports = { obterPainel };
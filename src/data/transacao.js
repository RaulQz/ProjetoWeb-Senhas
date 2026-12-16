/**
 * transacao.js - Permite que os serviços agrupem várias operações do banco em uma só
 * transação ("tudo ou nada"), sem que o serviço precise conhecer o banco diretamente.
 * Mantém a regra das camadas: só a camada de dados fala com o SQLite.
 */
const db = require('./conexao');

/**
 * Executa a função dentro de uma transação. Se ela lançar qualquer erro, TODAS as
 * alterações feitas dentro dela são desfeitas e o erro continua sendo lançado.
 * A função precisa ser síncrona (o better-sqlite3 não aceita await dentro da transação).
 *
 * @template T
 * @param {() => T} funcao - Operações a executar juntas.
 * @returns {T} O valor devolvido pela função.
 */
function emTransacao(funcao) {
  return db.transaction(funcao)();
}

module.exports = { emTransacao };
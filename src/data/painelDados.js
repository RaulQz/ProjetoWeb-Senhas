/**
 * painelDados.js - Consultas SQL do painel PÚBLICO (a TV da recepção).
 * O painel não exige login, então nenhuma consulta aqui lê dados pessoais:
 * só código da senha, mesa e horário. Isso vale por construção, não por esquecimento.
 * Todo valor externo entra por parâmetro (?), nunca concatenado.
 */
const db = require('./conexao');

/**
 * Lista as últimas senhas chamadas hoje, da mais recente para a mais antiga.
 * Inclui senhas que já passaram para atendimento ou terminaram: o painel mostra o
 * histórico recente de chamadas, não apenas quem ainda não se apresentou.
 *
 * @param {number} limite - Quantidade máxima de chamadas.
 * @returns {Array<{codigo: string, mesa: string, chamada_em: string}>}
 */
function listarUltimasChamadas(limite) {
  const sql = `
    SELECT t.prefixo || printf('%03d', s.numero) AS codigo,
           s.mesa,
           s.chamada_em
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
     WHERE s.chamada_em IS NOT NULL
       AND s.data_emissao = date('now', 'localtime')
     ORDER BY s.chamada_em DESC, s.id DESC
     LIMIT ?`;
  return db.prepare(sql).all(limite);
}

/**
 * Lista os códigos das próximas senhas da fila, na ordem em que serão chamadas.
 *
 * @param {number} limite - Quantidade máxima de códigos.
 * @returns {string[]} Códigos (ex.: ["A004", "A005"]).
 */
function listarProximasDaFila(limite) {
  const sql = `
    SELECT t.prefixo || printf('%03d', s.numero) AS codigo
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
     WHERE s.status = 'aguardando'
       AND s.data_emissao = date('now', 'localtime')
     ORDER BY s.criada_em, s.id
     LIMIT ?`;
  return db.prepare(sql).all(limite).map((linha) => linha.codigo);
}

/**
 * Conta quantas senhas de hoje ainda aguardam chamada.
 *
 * @returns {number}
 */
function contarAguardando() {
  const sql = `
    SELECT COUNT(*) AS total
      FROM senhas
     WHERE status = 'aguardando'
       AND data_emissao = date('now', 'localtime')`;
  return db.prepare(sql).get().total;
}

module.exports = { listarUltimasChamadas, listarProximasDaFila, contarAguardando };
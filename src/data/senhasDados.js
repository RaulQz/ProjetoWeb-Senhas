/**
 * senhasDados.js - Consultas SQL de leitura sobre as senhas (camada de dados).
 * É o único lugar com SQL de senhas: os serviços chamam estas funções.
 * Todo valor externo entra por parâmetro (?), nunca concatenado (evita SQL injection).
 */
const db = require('./conexao');

/**
 * Lista a fila de espera de hoje (senhas "aguardando") em ordem de chegada.
 * Usa JOIN para trazer o nome do tipo e do cliente junto com a senha.
 * Não devolve CPF nem telefone: o atendente só precisa do nome para chamar.
 *
 * @param {number} [tipoId] - Se informado, filtra por tipo de atendimento.
 * @returns {Array<{id: number, codigo: string, tipo: string, cliente: string, criada_em: string}>}
 *          Senhas aguardando, da mais antiga para a mais nova (ordem FIFO).
 */
function listarFilaEspera(tipoId) {
  const sql = `
    SELECT s.id,
           t.prefixo || printf('%03d', s.numero) AS codigo,
           t.nome AS tipo,
           u.nome AS cliente,
           s.criada_em
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
      JOIN usuarios u          ON u.id = s.cliente_id
     WHERE s.status = 'aguardando'
       AND s.data_emissao = date('now', 'localtime')
       AND (? IS NULL OR s.tipo_id = ?)
     ORDER BY s.criada_em, s.id`;
  const filtro = tipoId ?? null;
  return db.prepare(sql).all(filtro, filtro);
}

/**
 * Conta as senhas de hoje agrupadas por tipo de atendimento e status.
 * Serve para o painel do atendente ver o movimento do dia (agregação).
 *
 * @returns {Array<{tipo: string, status: string, total: number}>}
 */
function contarPorTipoEStatus() {
  const sql = `
    SELECT t.nome AS tipo, s.status, COUNT(*) AS total
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
     WHERE s.data_emissao = date('now', 'localtime')
     GROUP BY t.nome, s.status
     ORDER BY t.nome, s.status`;
  return db.prepare(sql).all();
}

module.exports = { listarFilaEspera, contarPorTipoEStatus };
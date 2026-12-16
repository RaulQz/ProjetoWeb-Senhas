/**
 * senhasDados.js - Consultas SQL da tabela de senhas (camada de dados).
 * Único lugar com SQL de senhas; os serviços chamam estas funções.
 * Todo valor externo entra por parâmetro (?), nunca concatenado.
 */
const db = require('./conexao');

/**
 * Lista todos os tipos de atendimento.
 *
 * @returns {Array<{id: number, nome: string, prefixo: string}>}
 */
function listarTipos() {
  return db.prepare('SELECT id, nome, prefixo FROM tipos_atendimento ORDER BY id').all();
}

/**
 * Busca um tipo de atendimento pelo id.
 *
 * @param {number} tipoId - Id do tipo.
 * @returns {{id: number, nome: string, prefixo: string} | undefined} O tipo, ou undefined se não existir.
 */
function buscarTipoPorId(tipoId) {
  return db.prepare('SELECT id, nome, prefixo FROM tipos_atendimento WHERE id = ?').get(tipoId);
}

/**
 * Busca a senha ativa do cliente (aguardando, chamada ou em atendimento).
 * Por causa do índice único parcial do banco, existe no máximo uma.
 *
 * @param {number} clienteId - Id do cliente.
 * @returns {{id: number, codigo: string, status: string} | undefined} A senha ativa, ou undefined.
 */
function buscarSenhaAtivaDoCliente(clienteId) {
  const sql = `
    SELECT s.id,
           t.prefixo || printf('%03d', s.numero) AS codigo,
           s.status
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
     WHERE s.cliente_id = ?
       AND s.status IN ('aguardando', 'chamada', 'em_atendimento')`;
  return db.prepare(sql).get(clienteId);
}

/**
 * Insere uma nova senha com o próximo número do dia para o tipo.
 * O número é calculado dentro do próprio INSERT (um único comando atômico),
 * então duas emissões seguidas nunca recebem o mesmo número.
 *
 * @param {number} tipoId - Id do tipo de atendimento.
 * @param {number} clienteId - Id do cliente que receberá a senha.
 * @param {number} emitidaPor - Id do membro da equipe que está emitindo.
 * @returns {number} Id da senha criada.
 * @throws {Error} Erro do SQLite (code SQLITE_CONSTRAINT_*) se uma restrição for violada,
 *         como o índice de uma senha ativa por cliente.
 */
function inserirSenhaDoDia(tipoId, clienteId, emitidaPor) {
  const sql = `
    INSERT INTO senhas (numero, tipo_id, cliente_id, emitida_por)
    SELECT COALESCE(MAX(numero), 0) + 1, ?, ?, ?
      FROM senhas
     WHERE tipo_id = ?
       AND data_emissao = date('now', 'localtime')`;
  const resultado = db.prepare(sql).run(tipoId, clienteId, emitidaPor, tipoId);
  return Number(resultado.lastInsertRowid);
}

/**
 * Busca uma senha pelo id, já com o código e o nome do tipo.
 *
 * @param {number} id - Id da senha.
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string} | undefined}
 */
function buscarSenhaPorId(id) {
  const sql = `
    SELECT s.id,
           t.prefixo || printf('%03d', s.numero) AS codigo,
           t.nome AS tipo,
           s.status,
           s.criada_em
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
     WHERE s.id = ?`;
  return db.prepare(sql).get(id);
}

/**
 * Conta quantas senhas aguardando do mesmo tipo e dia estão na frente de uma senha.
 * A ordem é a mesma da chamada (criada_em e, em empate, id), então a posição
 * informada ao cliente é exatamente a ordem em que ele será chamado.
 *
 * @param {number} senhaId - Id da senha consultada.
 * @returns {number} Quantidade de senhas à frente (0 = é a próxima).
 */
function contarAFrente(senhaId) {
  const sql = `
    SELECT COUNT(*) AS total
      FROM senhas atual
      JOIN senhas outra ON outra.tipo_id = atual.tipo_id
                       AND outra.data_emissao = atual.data_emissao
     WHERE atual.id = ?
       AND outra.status = 'aguardando'
       AND (outra.criada_em < atual.criada_em
            OR (outra.criada_em = atual.criada_em AND outra.id < atual.id))`;
  return db.prepare(sql).get(senhaId).total;
}

module.exports = {
  listarTipos,
  buscarTipoPorId,
  buscarSenhaAtivaDoCliente,
  inserirSenhaDoDia,
  buscarSenhaPorId,
  contarAFrente,
};
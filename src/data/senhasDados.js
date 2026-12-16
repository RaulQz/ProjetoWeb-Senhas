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

/**
 * Busca os campos de uma senha necessários para aplicar as regras de transição.
 *
 * @param {number} id - Id da senha.
 * @returns {{id: number, codigo: string, cliente_id: number, atendente_id: number|null, mesa: string|null, status: string} | undefined}
 */
function buscarSenhaParaRegra(id) {
  const sql = `
    SELECT s.id,
           t.prefixo || printf('%03d', s.numero) AS codigo,
           s.cliente_id,
           s.atendente_id,
           s.mesa,
           s.status
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
     WHERE s.id = ?`;
  return db.prepare(sql).get(id);
}

/**
 * Busca uma senha com os detalhes que a EQUIPE precisa ver: nome do cliente, mesa e
 * quem chamou. Não traz CPF nem telefone: o atendente só precisa do nome para chamar.
 *
 * @param {number} id - Id da senha.
 * @returns {{id: number, codigo: string, tipo: string, cliente: string, status: string,
 *            mesa: string|null, atendente: string|null, criada_em: string, chamada_em: string|null} | undefined}
 */
function buscarSenhaDetalhada(id) {
  const sql = `
    SELECT s.id,
           t.prefixo || printf('%03d', s.numero) AS codigo,
           t.nome AS tipo,
           c.nome AS cliente,
           s.status,
           s.mesa,
           u.nome AS atendente,
           s.criada_em,
           s.chamada_em
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
      JOIN clientes c          ON c.id = s.cliente_id
      LEFT JOIN usuarios u     ON u.id = s.atendente_id
     WHERE s.id = ?`;
  return db.prepare(sql).get(id);
}

/**
 * Chama a próxima senha do tipo: a "aguardando" mais antiga de hoje (ordem FIFO).
 * Escolhe e atualiza em um único comando, então dois atendentes chamando
 * ao mesmo tempo nunca recebem a mesma senha.
 *
 * @param {number} tipoId - Id do tipo de atendimento.
 * @param {number} atendenteId - Id do atendente que está chamando.
 * @param {string} mesa - Mesa para onde o cliente deve ir (já validada).
 * @returns {number | undefined} Id da senha chamada, ou undefined se não há ninguém aguardando.
 */
function chamarProximaDoTipo(tipoId, atendenteId, mesa) {
  const sql = `
    UPDATE senhas
       SET status = 'chamada',
           atendente_id = ?,
           mesa = ?,
           chamada_em = datetime('now', 'localtime')
     WHERE id = (SELECT id
                   FROM senhas
                  WHERE status = 'aguardando'
                    AND tipo_id = ?
                    AND data_emissao = date('now', 'localtime')
                  ORDER BY criada_em, id
                  LIMIT 1)
    RETURNING id`;
  const linha = db.prepare(sql).get(atendenteId, mesa, tipoId);
  return linha ? linha.id : undefined;
}

/**
 * Registra uma nova chamada de uma senha que já está "chamada" (atualiza o horário
 * da chamada, o que faz a TV repetir o aviso). Só age se o status ainda for "chamada".
 *
 * @param {number} id - Id da senha.
 * @returns {boolean} true se a senha estava "chamada" e foi atualizada.
 */
function registrarNovaChamada(id) {
  const sql = `
    UPDATE senhas
       SET chamada_em = datetime('now', 'localtime')
     WHERE id = ? AND status = 'chamada'`;
  return db.prepare(sql).run(id).changes === 1;
}

/**
 * Muda o status de uma senha SOMENTE se ela ainda estiver no status esperado.
 * Essa condição evita sobrescrever uma mudança feita por outra requisição
 * no intervalo entre a leitura e a escrita.
 *
 * @param {number} id - Id da senha.
 * @param {string} statusEsperado - Status que a senha deve ter agora.
 * @param {string} novoStatus - Status para o qual ela passa.
 * @returns {boolean} true se a mudança foi feita; false se o status já era outro.
 */
function atualizarStatus(id, statusEsperado, novoStatus) {
  const sql = `
    UPDATE senhas
       SET status = ?,
           finalizada_em = CASE WHEN ? = 'finalizada'
                                THEN datetime('now', 'localtime')
                                ELSE finalizada_em END
     WHERE id = ? AND status = ?`;
  const resultado = db.prepare(sql).run(novoStatus, novoStatus, id, statusEsperado);
  return resultado.changes === 1;
}

/**
 * Lista a fila de espera de hoje (senhas "aguardando") em ordem de chegada, com o
 * nome do cliente. Não devolve CPF nem telefone.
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
           c.nome AS cliente,
           s.criada_em
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
      JOIN clientes c          ON c.id = s.cliente_id
     WHERE s.status = 'aguardando'
       AND s.data_emissao = date('now', 'localtime')
       AND (? IS NULL OR s.tipo_id = ?)
     ORDER BY s.criada_em, s.id`;
  const filtro = tipoId ?? null;
  return db.prepare(sql).all(filtro, filtro);
}

/**
 * Lista as senhas de hoje que estão sendo atendidas (chamadas ou em atendimento),
 * com cliente, mesa e atendente. A equipe usa esta lista para saber o que falta
 * iniciar ou finalizar.
 *
 * @returns {Array<{id: number, codigo: string, tipo: string, cliente: string, status: string,
 *                  mesa: string, atendente: string, chamada_em: string}>}
 */
function listarEmAndamento() {
  const sql = `
    SELECT s.id,
           t.prefixo || printf('%03d', s.numero) AS codigo,
           t.nome AS tipo,
           c.nome AS cliente,
           s.status,
           s.mesa,
           u.nome AS atendente,
           s.chamada_em
      FROM senhas s
      JOIN tipos_atendimento t ON t.id = s.tipo_id
      JOIN clientes c          ON c.id = s.cliente_id
      JOIN usuarios u          ON u.id = s.atendente_id
     WHERE s.status IN ('chamada', 'em_atendimento')
       AND s.data_emissao = date('now', 'localtime')
     ORDER BY s.chamada_em, s.id`;
  return db.prepare(sql).all();
}

/**
 * Conta as senhas de hoje agrupadas por tipo de atendimento e status (agregação).
 * Serve para o resumo do dia no painel do atendente.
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

module.exports = {
  listarTipos,
  buscarTipoPorId,
  buscarSenhaAtivaDoCliente,
  inserirSenhaDoDia,
  buscarSenhaPorId,
  contarAFrente,
  buscarSenhaParaRegra,
  buscarSenhaDetalhada,
  chamarProximaDoTipo,
  registrarNovaChamada,
  atualizarStatus,
  listarFilaEspera,
  listarEmAndamento,
  contarPorTipoEStatus,
};
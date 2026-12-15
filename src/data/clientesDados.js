/**
 * clientesDados.js - Consultas SQL da tabela de clientes (camada de dados).
 * Único lugar com SQL de clientes; os serviços chamam estas funções.
 * Todo valor externo entra por parâmetro (?), nunca concatenado.
 */
const db = require('./conexao');

/**
 * Busca um cliente pelo CPF (já normalizado, 11 dígitos).
 *
 * @param {string} cpf - CPF com 11 dígitos.
 * @returns {{id: number, nome: string, cpf: string, telefone: string|null} | undefined}
 *          O cliente, ou undefined se o CPF ainda não foi cadastrado.
 */
function buscarPorCpf(cpf) {
  return db.prepare('SELECT id, nome, cpf, telefone FROM clientes WHERE cpf = ?').get(cpf);
}

/**
 * Insere um novo cliente.
 *
 * @param {{nome: string, cpf: string, telefone: string|null}} cliente - Dados já validados.
 * @returns {number} Id do cliente criado.
 * @throws {Error} Erro do SQLite (code SQLITE_CONSTRAINT_UNIQUE) se o CPF já existir.
 */
function inserir({ nome, cpf, telefone }) {
  const resultado = db
    .prepare('INSERT INTO clientes (nome, cpf, telefone) VALUES (?, ?, ?)')
    .run(nome, cpf, telefone);
  return Number(resultado.lastInsertRowid);
}

/**
 * Atualiza nome e telefone de um cliente. O CPF nunca muda: é a identidade da pessoa.
 *
 * @param {number} id - Id do cliente.
 * @param {{nome: string, telefone: string|null}} campos - Novos valores.
 * @returns {boolean} true se o cliente existia e foi atualizado.
 */
function atualizar(id, { nome, telefone }) {
  const resultado = db
    .prepare('UPDATE clientes SET nome = ?, telefone = ? WHERE id = ?')
    .run(nome, telefone, id);
  return resultado.changes === 1;
}

module.exports = { buscarPorCpf, inserir, atualizar };
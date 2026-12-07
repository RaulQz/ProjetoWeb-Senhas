/**
 * usuariosDados.js - Consultas SQL da tabela de usuários (camada de dados).
 * Único lugar com SQL de usuários; os serviços de autenticação chamam estas funções.
 * Todo valor externo entra por parâmetro (?), nunca concatenado.
 */
const db = require('./conexao');

/**
 * Busca um usuário pelo CPF (já normalizado, 11 dígitos).
 * ATENÇÃO: devolve o hash da senha; use apenas para conferir o login
 * e nunca envie este objeto inteiro na resposta da API.
 *
 * @param {string} cpf - CPF com 11 dígitos.
 * @returns {{id: number, nome: string, cpf: string, telefone: string, senha_hash: string, papel: string} | undefined}
 */
function buscarPorCpf(cpf) {
  const sql = `
    SELECT id, nome, cpf, telefone, senha_hash, papel
      FROM usuarios
     WHERE cpf = ?`;
  return db.prepare(sql).get(cpf);
}

/**
 * Insere um novo usuário com papel "cliente".
 * O papel é fixo aqui de propósito: o cadastro público nunca cria atendentes.
 *
 * @param {{nome: string, cpf: string, telefone: string, senhaHash: string}} cliente - Dados já validados.
 * @returns {number} Id do cliente criado.
 * @throws {Error} Erro do SQLite (code SQLITE_CONSTRAINT_UNIQUE) se o CPF já existir.
 */
function inserirCliente({ nome, cpf, telefone, senhaHash }) {
  const sql = `
    INSERT INTO usuarios (nome, cpf, telefone, senha_hash, papel)
    VALUES (?, ?, ?, ?, 'cliente')`;
  const resultado = db.prepare(sql).run(nome, cpf, telefone, senhaHash);
  return Number(resultado.lastInsertRowid);
}

module.exports = { buscarPorCpf, inserirCliente };
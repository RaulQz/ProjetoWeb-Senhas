/**
 * usuariosDados.js - Consultas SQL da tabela de usuários, a equipe do escritório (camada de dados).
 * Único lugar com SQL de usuários; o serviço de autenticação chama estas funções.
 * Todo valor externo entra por parâmetro (?), nunca concatenado.
 */
const db = require('./conexao');

/**
 * Busca um membro da equipe pelo login. A comparação ignora maiúsculas e minúsculas,
 * porque a coluna "login" foi criada com COLLATE NOCASE.
 * ATENÇÃO: devolve o hash da senha; use apenas para conferir o login
 * e nunca envie este objeto inteiro na resposta da API.
 *
 * @param {string} login - Login já validado (minúsculas).
 * @returns {{id: number, nome: string, login: string, senha_hash: string, papel: string} | undefined}
 *          O usuário, ou undefined se o login não existir.
 */
function buscarPorLogin(login) {
  const sql = `
    SELECT id, nome, login, senha_hash, papel
      FROM usuarios
     WHERE login = ?`;
  return db.prepare(sql).get(login);
}

module.exports = { buscarPorLogin };
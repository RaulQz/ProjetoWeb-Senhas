/**
 * erros.js - Erros de regra de negócio da camada de serviços.
 * Cada classe carrega o status HTTP correspondente; o middleware central de
 * erros (Etapa 4) usa esse número para responder, e os serviços não precisam conhecer req/res.
 */

/**
 * Erro base: toda violação de regra conhecida herda dele.
 * @param {string} mensagem - Texto seguro para o cliente ler.
 * @param {number} status - Status HTTP que a rota deve devolver.
 */
class ErroDeRegra extends Error {
  constructor(mensagem, status) {
    super(mensagem);
    this.name = this.constructor.name;
    this.status = status;
  }
}

/** Dados de entrada inválidos (campo faltando, CPF inválido...). HTTP 400. */
class ErroValidacao extends ErroDeRegra {
  constructor(mensagem) { super(mensagem, 400); }
}

/** Credenciais ausentes ou incorretas. HTTP 401. */
class ErroNaoAutenticado extends ErroDeRegra {
  constructor(mensagem = 'Autenticação necessária') { super(mensagem, 401); }
}

/** Usuário autenticado, mas sem permissão para a ação. HTTP 403. */
class ErroProibido extends ErroDeRegra {
  constructor(mensagem = 'Acesso negado') { super(mensagem, 403); }
}

/** Recurso inexistente. HTTP 404. */
class ErroNaoEncontrado extends ErroDeRegra {
  constructor(mensagem = 'Recurso não encontrado') { super(mensagem, 404); }
}

/** Ação conflita com o estado atual (senha ativa existente, transição inválida...). HTTP 409. */
class ErroConflito extends ErroDeRegra {
  constructor(mensagem) { super(mensagem, 409); }
}

module.exports = {
  ErroDeRegra,
  ErroValidacao,
  ErroNaoAutenticado,
  ErroProibido,
  ErroNaoEncontrado,
  ErroConflito,
};
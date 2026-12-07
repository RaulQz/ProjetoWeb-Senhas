/**
 * senhasServico.js - Regras de negócio das senhas de atendimento.
 * Aqui vivem as regras garantidas no servidor; as rotas só repassam dados.
 * Não contém SQL: tudo que toca o banco passa pela camada de dados.
 */
const dados = require('../data/senhasDados');
const {
  ErroValidacao,
  ErroNaoEncontrado,
  ErroProibido,
  ErroConflito,
} = require('./erros');

/**
 * Máquina de estados da senha: de cada status, para quais ele pode ir.
 * Fica em um só lugar para a regra ser fácil de auditar e de explicar.
 * Status finais (finalizada, ausente, cancelada) não têm saída.
 */
const TRANSICOES = {
  aguardando: ['chamada', 'cancelada'],
  chamada: ['em_atendimento', 'ausente'],
  em_atendimento: ['finalizada'],
  finalizada: [],
  ausente: [],
  cancelada: [],
};

/**
 * Valida o tipo de atendimento: inteiro positivo e existente.
 *
 * @param {number} tipoId - Id informado.
 * @throws {ErroValidacao} Se não for um inteiro positivo.
 * @throws {ErroNaoEncontrado} Se o tipo não existir.
 */
function exigirTipoValido(tipoId) {
  if (!Number.isInteger(tipoId) || tipoId <= 0) {
    throw new ErroValidacao('Escolha um tipo de atendimento válido.');
  }
  if (!dados.buscarTipoPorId(tipoId)) {
    throw new ErroNaoEncontrado('Tipo de atendimento não encontrado.');
  }
}

/**
 * Busca a senha para aplicar uma regra, ou falha.
 *
 * @param {number} senhaId - Id da senha.
 * @returns {{id: number, codigo: string, cliente_id: number, atendente_id: number|null, status: string}}
 * @throws {ErroValidacao} Se o id não for um inteiro positivo.
 * @throws {ErroNaoEncontrado} Se a senha não existir.
 */
function exigirSenha(senhaId) {
  if (!Number.isInteger(senhaId) || senhaId <= 0) {
    throw new ErroValidacao('Identificador de senha inválido.');
  }
  const senha = dados.buscarSenhaParaRegra(senhaId);
  if (!senha) {
    throw new ErroNaoEncontrado('Senha não encontrada.');
  }
  return senha;
}

/**
 * Aplica uma transição de status, respeitando a máquina de estados.
 * É o único caminho para mudar o status de uma senha já existente.
 *
 * @param {{id: number, codigo: string, status: string}} senha - Senha no estado atual.
 * @param {string} novoStatus - Status desejado.
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string}} A senha atualizada.
 * @throws {ErroConflito} Se a transição não for permitida ou a senha mudou no meio do caminho.
 */
function aplicarTransicao(senha, novoStatus) {
  if (!TRANSICOES[senha.status].includes(novoStatus)) {
    throw new ErroConflito(
      `A senha ${senha.codigo} está "${senha.status}" e não pode passar para "${novoStatus}".`
    );
  }
  // O banco só muda se o status ainda for o que lemos: protege contra duas
  // requisições alterando a mesma senha ao mesmo tempo.
  if (!dados.atualizarStatus(senha.id, senha.status, novoStatus)) {
    throw new ErroConflito('A senha foi alterada por outra ação. Atualize e tente novamente.');
  }
  return dados.buscarSenhaPorId(senha.id);
}

/**
 * Retira uma senha para o cliente.
 * REGRA PRINCIPAL: um cliente só pode ter uma senha ativa por vez.
 *
 * @param {number} clienteId - Id do cliente (vem do token JWT, nunca do corpo da requisição).
 * @param {number} tipoId - Id do tipo de atendimento escolhido.
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string}}
 *          A senha criada (status "aguardando").
 * @throws {ErroValidacao} Se tipoId não for um inteiro positivo.
 * @throws {ErroNaoEncontrado} Se o tipo de atendimento não existir.
 * @throws {ErroConflito} Se o cliente já tiver uma senha ativa.
 */
function retirarSenha(clienteId, tipoId) {
  exigirTipoValido(tipoId);

  // Verificação no serviço: dá uma mensagem clara dizendo QUAL senha já existe.
  const ativa = dados.buscarSenhaAtivaDoCliente(clienteId);
  if (ativa) {
    throw new ErroConflito(`Você já possui a senha ${ativa.codigo} (${ativa.status}).`);
  }

  try {
    const id = dados.inserirSenhaDoDia(tipoId, clienteId);
    return dados.buscarSenhaPorId(id);
  } catch (erro) {
    // Rede de segurança: se duas requisições passarem pela verificação acima
    // ao mesmo tempo, o índice único parcial do banco recusa a segunda.
    if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ErroConflito('Você já possui uma senha ativa.');
    }
    throw erro;
  }
}

/**
 * Chama a próxima senha do tipo, sempre a mais antiga (ordem de chegada).
 * O atendente não escolhe qual chamar: o servidor impede "furar a fila".
 * Corresponde à transição aguardando -> chamada.
 *
 * @param {number} atendenteId - Id do atendente (vem do token JWT).
 * @param {number} tipoId - Tipo de atendimento a chamar.
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string}} A senha chamada.
 * @throws {ErroValidacao} Se tipoId for inválido.
 * @throws {ErroNaoEncontrado} Se o tipo não existir ou não houver senhas aguardando.
 */
function chamarProxima(atendenteId, tipoId) {
  exigirTipoValido(tipoId);
  const id = dados.chamarProximaDoTipo(tipoId, atendenteId);
  if (id === undefined) {
    throw new ErroNaoEncontrado('Não há senhas aguardando para este tipo.');
  }
  return dados.buscarSenhaPorId(id);
}

/**
 * Inicia o atendimento de uma senha chamada (chamada -> em_atendimento).
 *
 * @param {number} senhaId - Id da senha.
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string}}
 * @throws {ErroNaoEncontrado} Se a senha não existir.
 * @throws {ErroConflito} Se a senha não estiver "chamada".
 */
function iniciarAtendimento(senhaId) {
  return aplicarTransicao(exigirSenha(senhaId), 'em_atendimento');
}

/**
 * Marca como ausente uma senha chamada cujo cliente não compareceu (chamada -> ausente).
 *
 * @param {number} senhaId - Id da senha.
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string}}
 * @throws {ErroNaoEncontrado} Se a senha não existir.
 * @throws {ErroConflito} Se a senha não estiver "chamada".
 */
function marcarAusente(senhaId) {
  return aplicarTransicao(exigirSenha(senhaId), 'ausente');
}

/**
 * Finaliza o atendimento (em_atendimento -> finalizada).
 *
 * @param {number} senhaId - Id da senha.
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string}}
 * @throws {ErroNaoEncontrado} Se a senha não existir.
 * @throws {ErroConflito} Se a senha não estiver "em_atendimento".
 */
function finalizarAtendimento(senhaId) {
  return aplicarTransicao(exigirSenha(senhaId), 'finalizada');
}

/**
 * Cancela a senha do próprio cliente (aguardando -> cancelada).
 * PROTEÇÃO CONTRA IDOR: o dono é conferido no servidor, comparando o dono
 * gravado no banco com o cliente do token; o id da URL sozinho nunca basta.
 *
 * @param {number} clienteId - Id do cliente autenticado (vem do token JWT).
 * @param {number} senhaId - Id da senha a cancelar.
 * @returns {{id: number, codigo: string, tipo: string, status: string, criada_em: string}}
 * @throws {ErroNaoEncontrado} Se a senha não existir.
 * @throws {ErroProibido} Se a senha pertencer a outro cliente.
 * @throws {ErroConflito} Se a senha não estiver mais "aguardando".
 */
function cancelarSenha(clienteId, senhaId) {
  const senha = exigirSenha(senhaId);
  if (senha.cliente_id !== clienteId) {
    throw new ErroProibido('Você só pode cancelar a sua própria senha.');
  }
  return aplicarTransicao(senha, 'cancelada');
}

module.exports = {
  retirarSenha,
  chamarProxima,
  iniciarAtendimento,
  marcarAusente,
  finalizarAtendimento,
  cancelarSenha,
};
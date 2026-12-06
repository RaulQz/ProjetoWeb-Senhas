/**
 * senhasServico.js - Regras de negócio das senhas de atendimento.
 * Aqui vivem as regras garantidas no servidor; as rotas só repassam dados.
 * Não contém SQL: tudo que toca o banco passa pela camada de dados.
 */
const dados = require('../data/senhasDados');
const { ErroValidacao, ErroNaoEncontrado, ErroConflito } = require('./erros');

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
  if (!Number.isInteger(tipoId) || tipoId <= 0) {
    throw new ErroValidacao('Escolha um tipo de atendimento válido.');
  }
  if (!dados.buscarTipoPorId(tipoId)) {
    throw new ErroNaoEncontrado('Tipo de atendimento não encontrado.');
  }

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

module.exports = { retirarSenha };
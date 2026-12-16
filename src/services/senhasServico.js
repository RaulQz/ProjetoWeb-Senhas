/**
 * senhasServico.js - Regras de negócio das senhas de atendimento.
 * Aqui vivem as regras garantidas no servidor; as rotas só repassam dados.
 * Não contém SQL: tudo que toca o banco passa pela camada de dados.
 */
const dados = require('../data/senhasDados');
const { emTransacao } = require('../data/transacao');
const { salvarCliente } = require('./clientesServico');
const { ErroValidacao, ErroNaoEncontrado, ErroConflito } = require('./erros');

/**
 * Descobre o tipo de atendimento da senha.
 * Se o tipo não for informado e existir um só, usa esse (é o caso de hoje). Se houver
 * vários, a recepção precisa escolher. Assim o sistema funciona sem tela de escolha
 * agora e continua correto se novos tipos forem criados no futuro.
 *
 * @param {*} tipoId - Tipo informado, ou undefined/null para usar o único existente.
 * @returns {{id: number, nome: string, prefixo: string}} O tipo escolhido.
 * @throws {ErroValidacao} Se o tipo for inválido ou a escolha for obrigatória e não foi feita.
 * @throws {ErroNaoEncontrado} Se o tipo informado não existir.
 */
function resolverTipo(tipoId) {
  if (tipoId === undefined || tipoId === null) {
    const tipos = dados.listarTipos();
    if (tipos.length !== 1) {
      throw new ErroValidacao('Escolha o tipo de atendimento.');
    }
    return tipos[0];
  }
  if (!Number.isInteger(tipoId) || tipoId <= 0) {
    throw new ErroValidacao('Escolha um tipo de atendimento válido.');
  }
  const tipo = dados.buscarTipoPorId(tipoId);
  if (!tipo) {
    throw new ErroNaoEncontrado('Tipo de atendimento não encontrado.');
  }
  return tipo;
}

/**
 * Emite uma senha para uma pessoa, a pedido da recepção.
 * REGRA PRINCIPAL: uma pessoa (identificada pelo CPF) só pode ter uma senha ativa por vez.
 *
 * Tudo acontece em uma transação: salvar o cliente, conferir a regra e criar a senha.
 * Se a regra for violada, nem as correções de nome e telefone digitadas ficam salvas.
 *
 * @param {number} atendenteId - Id de quem está emitindo (vem do token JWT, nunca do corpo).
 * @param {{nome: *, cpf: *, telefone: *, tipoId: *}} corpo - Dados digitados pela recepção.
 * @returns {{
 *   senha: {id: number, codigo: string, tipo: string, status: string, criada_em: string, posicao: number},
 *   cliente: {nome: string},
 *   clienteNovo: boolean
 * }} A senha emitida (posicao 1 = próxima a ser chamada) e o nome do cliente.
 * @throws {ErroValidacao} Se os dados do cliente ou o tipo forem inválidos.
 * @throws {ErroNaoEncontrado} Se o tipo informado não existir.
 * @throws {ErroConflito} Se a pessoa já tiver uma senha ativa.
 */
function emitirSenha(atendenteId, corpo) {
  const { tipoId } = corpo || {};
  const tipo = resolverTipo(tipoId);

  return emTransacao(() => {
    const { cliente, novo } = salvarCliente(corpo);

    // Verificação no serviço: dá uma mensagem clara dizendo QUAL senha a pessoa já tem.
    const ativa = dados.buscarSenhaAtivaDoCliente(cliente.id);
    if (ativa) {
      throw new ErroConflito(
        `${cliente.nome} já possui a senha ${ativa.codigo} (${ativa.status.replace('_', ' ')}).`
      );
    }

    let id;
    try {
      id = dados.inserirSenhaDoDia(tipo.id, cliente.id, atendenteId);
    } catch (erro) {
      // Rede de segurança: se duas emissões passarem pela verificação acima ao mesmo
      // tempo, o índice único parcial do banco recusa a segunda.
      if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new ErroConflito(
          erro.message.includes('senhas.cliente_id')
            ? `${cliente.nome} já possui uma senha ativa.`
            : 'Outra senha foi emitida ao mesmo tempo. Tente novamente.'
        );
      }
      throw erro;
    }

    const senha = dados.buscarSenhaPorId(id);
    senha.posicao = dados.contarAFrente(id) + 1; // 1 = próxima a ser chamada
    return { senha, cliente: { nome: cliente.nome }, clienteNovo: novo };
  });
}

module.exports = { emitirSenha };
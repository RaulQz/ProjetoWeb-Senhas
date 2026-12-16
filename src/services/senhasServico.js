/**
 * senhasServico.js - Regras de negócio das senhas de atendimento.
 * Aqui vivem as regras garantidas no servidor; as rotas só repassam dados.
 * Não contém SQL: tudo que toca o banco passa pela camada de dados.
 */
const dados = require('../data/senhasDados');
const { emTransacao } = require('../data/transacao');
const { salvarCliente } = require('./clientesServico');
const { validarMesa } = require('./validacao');
const { ErroValidacao, ErroNaoEncontrado, ErroConflito } = require('./erros');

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
 * Texto legível de um status para mensagens (troca o sublinhado por espaço).
 * @param {string} status
 * @returns {string}
 */
function rotulo(status) {
  return status.replace('_', ' ');
}

/**
 * Descobre o tipo de atendimento da senha.
 * Se o tipo não for informado e existir um só, usa esse (é o caso de hoje). Se houver
 * vários, a equipe precisa escolher. Assim o sistema funciona sem tela de escolha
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
 * Busca a senha para aplicar uma regra, ou falha.
 *
 * @param {*} senhaId - Id da senha.
 * @returns {{id: number, codigo: string, cliente_id: number, atendente_id: number|null, mesa: string|null, status: string}}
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
 * @returns {object} A senha atualizada, com os detalhes da equipe (cliente, mesa, atendente).
 * @throws {ErroConflito} Se a transição não for permitida ou a senha mudou no meio do caminho.
 */
function aplicarTransicao(senha, novoStatus) {
  if (!TRANSICOES[senha.status].includes(novoStatus)) {
    throw new ErroConflito(
      `A senha ${senha.codigo} está "${rotulo(senha.status)}" e não pode passar para "${rotulo(novoStatus)}".`
    );
  }
  // O banco só muda se o status ainda for o que lemos: protege contra duas
  // requisições alterando a mesma senha ao mesmo tempo.
  if (!dados.atualizarStatus(senha.id, senha.status, novoStatus)) {
    throw new ErroConflito('A senha foi alterada por outra ação. Atualize e tente novamente.');
  }
  return dados.buscarSenhaDetalhada(senha.id);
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
      throw new ErroConflito(`${cliente.nome} já possui a senha ${ativa.codigo} (${rotulo(ativa.status)}).`);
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

/**
 * Chama a próxima senha do tipo, sempre a mais antiga (ordem de chegada).
 * O atendente não escolhe qual chamar: o servidor impede "furar a fila".
 * Corresponde à transição aguardando -> chamada.
 *
 * @param {number} atendenteId - Id do atendente (vem do token JWT).
 * @param {{tipoId: *, mesa: *}} corpo - Mesa para onde o cliente deve ir e, se houver mais de um tipo, o tipo.
 * @returns {object} A senha chamada, com os detalhes da equipe (cliente, mesa).
 * @throws {ErroValidacao} Se a mesa ou o tipo forem inválidos.
 * @throws {ErroNaoEncontrado} Se o tipo não existir ou não houver senhas aguardando.
 */
function chamarProxima(atendenteId, corpo) {
  const { tipoId, mesa } = corpo || {};
  const mesaValida = validarMesa(mesa);
  const tipo = resolverTipo(tipoId);

  const id = dados.chamarProximaDoTipo(tipo.id, atendenteId, mesaValida);
  if (id === undefined) {
    throw new ErroNaoEncontrado('Não há senhas aguardando.');
  }
  return dados.buscarSenhaDetalhada(id);
}

/**
 * Chama de novo uma senha que já foi chamada e ainda não se apresentou.
 * Atualiza o horário da chamada, o que faz a TV repetir o aviso (útil para quem
 * não ouviu ou não percebeu na primeira vez).
 *
 * @param {number} senhaId - Id da senha.
 * @returns {object} A senha, com os detalhes da equipe.
 * @throws {ErroNaoEncontrado} Se a senha não existir.
 * @throws {ErroConflito} Se a senha não estiver "chamada".
 */
function chamarNovamente(senhaId) {
  const senha = exigirSenha(senhaId);
  if (senha.status !== 'chamada') {
    throw new ErroConflito(
      `A senha ${senha.codigo} está "${rotulo(senha.status)}": só uma senha "chamada" pode ser chamada novamente.`
    );
  }
  if (!dados.registrarNovaChamada(senha.id)) {
    throw new ErroConflito('A senha foi alterada por outra ação. Atualize e tente novamente.');
  }
  return dados.buscarSenhaDetalhada(senha.id);
}

/**
 * Inicia o atendimento de uma senha chamada (chamada -> em_atendimento).
 *
 * @param {number} senhaId - Id da senha.
 * @returns {object} A senha atualizada.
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
 * @returns {object} A senha atualizada.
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
 * @returns {object} A senha atualizada.
 * @throws {ErroNaoEncontrado} Se a senha não existir.
 * @throws {ErroConflito} Se a senha não estiver "em_atendimento".
 */
function finalizarAtendimento(senhaId) {
  return aplicarTransicao(exigirSenha(senhaId), 'finalizada');
}

/**
 * Cancela uma senha que ainda aguarda (aguardando -> cancelada), por exemplo quando
 * o cliente desiste ou a senha foi emitida por engano. Quem já foi chamado e não
 * apareceu deve ser marcado como ausente, não cancelado.
 *
 * @param {number} senhaId - Id da senha.
 * @returns {object} A senha atualizada.
 * @throws {ErroNaoEncontrado} Se a senha não existir.
 * @throws {ErroConflito} Se a senha não estiver mais "aguardando".
 */
function cancelarSenha(senhaId) {
  return aplicarTransicao(exigirSenha(senhaId), 'cancelada');
}

module.exports = {
  emitirSenha,
  chamarProxima,
  chamarNovamente,
  iniciarAtendimento,
  marcarAusente,
  finalizarAtendimento,
  cancelarSenha,
};
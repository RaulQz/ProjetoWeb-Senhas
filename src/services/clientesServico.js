/**
 * clientesServico.js - Regras de negócio do cadastro de clientes feito pela recepção.
 * O CPF identifica a pessoa: quem já veio antes é reconhecido, não duplicado.
 * Não contém SQL: tudo que toca o banco passa pela camada de dados.
 */
const dados = require('../data/clientesDados');
const { normalizarCpf, validarCliente } = require('./validacao');
const { ErroConflito } = require('./erros');

/**
 * Procura um cliente pelo CPF para a recepção preencher os dados de quem retorna.
 * Devolver null (e não um erro) é intencional: "CPF ainda não cadastrado" é uma
 * situação normal, que apenas significa cliente novo.
 *
 * @param {*} cpfBruto - CPF digitado (com ou sem pontuação).
 * @returns {{id: number, nome: string, cpf: string, telefone: string|null} | null}
 *          O cliente cadastrado, ou null se for a primeira visita.
 * @throws {ErroValidacao} Se o CPF for inválido.
 */
function buscarClientePorCpf(cpfBruto) {
  const cpf = normalizarCpf(cpfBruto);
  return dados.buscarPorCpf(cpf) || null;
}

/**
 * Cadastra o cliente se for novo, ou atualiza os dados se o CPF já existir.
 * Assim a recepção corrige um nome ou telefone sem criar um segundo cadastro.
 * Telefone em branco NÃO apaga o que já estava salvo: quem deixa o campo vazio
 * costuma apenas não ter perguntado de novo, e não querer remover o contato.
 *
 * @param {{nome: *, cpf: *, telefone: *}} dadosBrutos - Dados digitados pela recepção.
 * @returns {{cliente: {id: number, nome: string, cpf: string, telefone: string|null}, novo: boolean}}
 *          O cliente salvo e se ele foi criado agora (true) ou já existia (false).
 * @throws {ErroValidacao} Se nome, CPF ou telefone forem inválidos.
 * @throws {ErroConflito} Se outro cadastro do mesmo CPF acontecer ao mesmo tempo.
 */
function salvarCliente(dadosBrutos) {
  const { nome, cpf, telefone } = validarCliente(dadosBrutos);
  const existente = dados.buscarPorCpf(cpf);

  if (!existente) {
    try {
      const id = dados.inserir({ nome, cpf, telefone });
      return { cliente: { id, nome, cpf, telefone }, novo: true };
    } catch (erro) {
      // Dois cadastros do mesmo CPF ao mesmo tempo: o UNIQUE do banco decide.
      if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new ErroConflito('Este CPF acabou de ser cadastrado. Tente novamente.');
      }
      throw erro;
    }
  }

  const telefoneFinal = telefone ?? existente.telefone;
  if (nome !== existente.nome || telefoneFinal !== existente.telefone) {
    dados.atualizar(existente.id, { nome, telefone: telefoneFinal });
  }
  return { cliente: { id: existente.id, nome, cpf, telefone: telefoneFinal }, novo: false };
}

module.exports = { buscarClientePorCpf, salvarCliente };
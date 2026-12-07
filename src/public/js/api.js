/**
 * api.js - Comunicação com a API (fetch) e controle da sessão no navegador.
 * O token JWT fica em sessionStorage: some ao fechar a aba, o que reduz o tempo de exposição.
 * IMPORTANTE: o front end só esconde telas; quem de fato protege os dados é o servidor.
 */
const CHAVE_SESSAO = 'filafacil.sessao';

/** Erro de chamada à API, com o status HTTP para as telas decidirem o que fazer. */
export class ErroApi extends Error {
  constructor(mensagem, status) {
    super(mensagem);
    this.status = status;
  }
}

/**
 * Guarda a sessão após o login.
 * @param {{token: string, usuario: {id: number, nome: string, papel: string}}} sessao
 */
export function salvarSessao(sessao) {
  sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
}

/**
 * Lê a sessão guardada.
 * @returns {{token: string, usuario: {id: number, nome: string, papel: string}} | null}
 */
export function lerSessao() {
  try {
    const sessao = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO));
    return sessao && sessao.token && sessao.usuario ? sessao : null;
  } catch (erro) {
    return null;
  }
}

/** Apaga a sessão do navegador. */
export function encerrarSessao() {
  sessionStorage.removeItem(CHAVE_SESSAO);
}

/** Sai do sistema e volta para a tela de login. */
export function sair() {
  encerrarSessao();
  window.location.replace('/');
}

/**
 * Garante que há um usuário logado com o papel esperado; senão, volta ao login.
 * @param {'cliente'|'atendente'} papel - Papel exigido pela tela.
 * @returns {{token: string, usuario: object} | null} A sessão, ou null (e redireciona).
 */
export function exigirSessao(papel) {
  const sessao = lerSessao();
  if (!sessao || sessao.usuario.papel !== papel) {
    window.location.replace('/');
    return null;
  }
  return sessao;
}

/**
 * Faz uma requisição JSON à API, já com o token quando há sessão.
 *
 * @param {string} metodo - GET, POST, DELETE...
 * @param {string} caminho - Caminho da API (ex.: '/api/tipos').
 * @param {object} [corpo] - Objeto enviado como JSON.
 * @returns {Promise<object|Array|null>} Resposta em JSON, ou null quando o servidor devolve 204.
 * @throws {ErroApi} Falha de rede ou resposta de erro (mensagem pronta para mostrar ao usuário).
 */
export async function requisitar(metodo, caminho, corpo) {
  const sessao = lerSessao();
  const cabecalhos = {};
  if (sessao) cabecalhos.Authorization = `Bearer ${sessao.token}`;
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';

  let resposta;
  try {
    resposta = await fetch(caminho, {
      method: metodo,
      headers: cabecalhos,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch (erro) {
    throw new ErroApi('Não foi possível conectar ao servidor. Verifique sua conexão.', 0);
  }

  if (resposta.status === 204) return null;
  const dados = await resposta.json().catch(() => null);

  if (!resposta.ok) {
    // Token vencido ou inválido numa área protegida: volta ao login.
    if (resposta.status === 401 && sessao) {
      sair();
    }
    throw new ErroApi((dados && dados.erro) || 'Erro inesperado. Tente novamente.', resposta.status);
  }
  return dados;
}
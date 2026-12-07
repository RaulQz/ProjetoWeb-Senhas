/**
 * ui.js - Funções de interface compartilhadas pelas telas do FilaFácil.
 * Regra de segurança: todo dado vindo da API entra na tela por textContent
 * (função "el"), nunca por innerHTML, para impedir injeção de HTML/script (XSS).
 */

/** Atalho para document.getElementById. */
export const $ = (id) => document.getElementById(id);

/**
 * Cria um elemento. O texto é aplicado com textContent (seguro mesmo que contenha "<script>").
 *
 * @param {string} tag - Nome da tag (ex.: 'p', 'button').
 * @param {{texto?: string, classe?: string, [atributo: string]: string}} [opcoes] - Texto, classe e atributos fixos.
 * @param {...(Node|string)} filhos - Elementos ou textos a anexar (strings viram nós de texto).
 * @returns {HTMLElement} O elemento criado.
 */
export function el(tag, opcoes = {}, ...filhos) {
  const { texto, classe, ...atributos } = opcoes;
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  for (const [nome, valor] of Object.entries(atributos)) no.setAttribute(nome, valor);
  no.append(...filhos);
  return no;
}

/**
 * Estado "carregando": avisa que a informação está a caminho.
 * @param {HTMLElement} regiao - Área da tela que será substituída.
 * @param {string} [texto] - Mensagem exibida.
 */
export function mostrarCarregando(regiao, texto = 'Carregando...') {
  regiao.replaceChildren(el('p', { classe: 'estado estado-carregando', role: 'status', texto }));
}

/**
 * Estado "vazio": a consulta deu certo, mas não há nada para mostrar.
 * @param {HTMLElement} regiao - Área da tela.
 * @param {string} texto - Mensagem explicando o vazio.
 */
export function mostrarVazio(regiao, texto) {
  regiao.replaceChildren(el('p', { classe: 'estado estado-vazio', texto }));
}

/**
 * Estado "erro": a operação falhou. role="alert" faz leitores de tela anunciarem.
 * @param {HTMLElement} regiao - Área da tela.
 * @param {string} texto - Mensagem de erro.
 */
export function mostrarErro(regiao, texto) {
  regiao.replaceChildren(el('p', { classe: 'estado estado-erro', role: 'alert', texto }));
}

let temporizadorAviso;

/**
 * Estado "sucesso" (e feedback em geral): mostra um aviso que some sozinho.
 * @param {string} texto - Mensagem.
 * @param {'sucesso'|'erro'|'info'} [tipo] - Define a cor do aviso.
 */
export function avisar(texto, tipo = 'sucesso') {
  const aviso = $('mensagem');
  aviso.className = `aviso aviso-${tipo}`;
  aviso.textContent = texto;
  aviso.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { aviso.hidden = true; }, 6000);
}

let acoesEmAndamento = 0;

/**
 * Proteção contra clique duplo: desabilita o botão enquanto a ação roda.
 * Confere a propriedade "disabled" ANTES de agir, o que também barra um segundo
 * envio feito pela tecla Enter, caso em que o clique no botão nem acontece.
 *
 * @param {HTMLButtonElement} botao - Botão que dispara a ação.
 * @param {() => Promise<*>} acao - Função assíncrona a executar.
 * @returns {Promise<*>} O retorno da ação (ou undefined se já havia uma em andamento).
 */
export async function comTrava(botao, acao) {
  if (botao.disabled) return undefined;
  botao.disabled = true;
  acoesEmAndamento += 1;
  try {
    return await acao();
  } finally {
    acoesEmAndamento -= 1;
    botao.disabled = false;
  }
}

/**
 * Indica se alguma ação do usuário está em andamento. A atualização automática
 * usa isto para não redesenhar a tela (e trocar os botões) no meio de um clique.
 * @returns {boolean}
 */
export const estaOcupado = () => acoesEmAndamento > 0;

/** Textos amigáveis para cada status da senha. */
const ROTULOS_STATUS = {
  aguardando: 'Aguardando',
  chamada: 'Chamada',
  em_atendimento: 'Em atendimento',
  finalizada: 'Finalizada',
  ausente: 'Ausente',
  cancelada: 'Cancelada',
};

/**
 * Cria a etiqueta colorida de status.
 * @param {string} status - Status vindo da API.
 * @returns {HTMLElement}
 */
export function etiquetaStatus(status) {
  return el('span', { classe: `etiqueta etiqueta-${status}`, texto: ROTULOS_STATUS[status] || status });
}
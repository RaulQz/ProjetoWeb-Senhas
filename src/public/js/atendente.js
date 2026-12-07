/**
 * atendente.js - Painel do atendente: chamar a próxima senha, conduzir o atendimento,
 * ver a fila e o resumo do dia. Atualiza sozinho a cada 5 segundos.
 */
import { requisitar, exigirSessao, sair } from './api.js';
import {
  $, el, mostrarCarregando, mostrarVazio, mostrarErro, avisar, comTrava, estaOcupado, etiquetaStatus,
} from './ui.js';

const sessao = exigirSessao('atendente');
if (sessao) iniciar();

function iniciar() {
  $('nome-usuario').textContent = sessao.usuario.nome;
  $('btn-sair').addEventListener('click', sair);
  carregarBotoesDeChamada();
  atualizarPainel(true);
  setInterval(() => atualizarPainel(false), 5000);
}

/** Cria um botão "Chamar ..." para cada tipo de atendimento. */
async function carregarBotoesDeChamada() {
  const regiao = $('regiao-chamar');
  mostrarCarregando(regiao, 'Carregando tipos de atendimento...');
  try {
    const tipos = await requisitar('GET', '/api/tipos');
    if (tipos.length === 0) {
      mostrarVazio(regiao, 'Nenhum tipo de atendimento cadastrado.');
      return;
    }
    const botoes = tipos.map((tipo) => {
      const botao = el('button', { type: 'button', classe: 'botao', texto: `Chamar: ${tipo.nome}` });
      botao.addEventListener('click', () => aoChamar(tipo, botao));
      return botao;
    });
    regiao.replaceChildren(el('div', { classe: 'botoes-chamar' }, ...botoes));
  } catch (erro) {
    mostrarErro(regiao, erro.message);
  }
}

/**
 * Chama a próxima senha do tipo. O servidor escolhe a mais antiga (ordem de chegada).
 * @param {{id: number, nome: string}} tipo
 * @param {HTMLButtonElement} botao
 */
async function aoChamar(tipo, botao) {
  await comTrava(botao, async () => {
    try {
      const senha = await requisitar('POST', '/api/atendimento/chamar', { tipoId: tipo.id });
      avisar(`Chamando a senha ${senha.codigo}.`);
    } catch (erro) {
      // 404 = ninguém aguardando: é informação, não falha.
      avisar(erro.message, erro.status === 404 ? 'info' : 'erro');
    }
    await atualizarPainel(false);
  });
}

/**
 * Recarrega as três áreas do painel.
 * @param {boolean} primeira - true na carga inicial, quando se mostra "carregando".
 */
async function atualizarPainel(primeira) {
  if (!primeira && estaOcupado()) return; // não redesenha no meio de um clique
  await Promise.all([
    carregarRegiao('regiao-andamento', '/api/atendimento/em-andamento',
      'Nenhuma senha em atendimento no momento.', montarAndamento, primeira),
    carregarRegiao('regiao-fila', '/api/atendimento/fila',
      'Fila vazia: ninguém aguardando.', montarFila, primeira),
    carregarRegiao('regiao-resumo', '/api/atendimento/resumo',
      'Nenhuma senha emitida hoje.', montarResumo, primeira),
  ]);
}

/**
 * Carrega uma área do painel tratando os 4 estados (carregando, vazio, erro, sucesso).
 * @param {string} id - Id da região na página.
 * @param {string} url - Rota da API.
 * @param {string} textoVazio - Mensagem do estado vazio.
 * @param {(itens: Array) => HTMLElement} montar - Função que desenha o sucesso.
 * @param {boolean} primeira - Se deve mostrar "carregando".
 */
async function carregarRegiao(id, url, textoVazio, montar, primeira) {
  const regiao = $(id);
  if (primeira) mostrarCarregando(regiao);
  try {
    const itens = await requisitar('GET', url);
    if (itens.length === 0) mostrarVazio(regiao, textoVazio);
    else regiao.replaceChildren(montar(itens));
  } catch (erro) {
    mostrarErro(regiao, erro.message);
  }
}

const RESULTADOS = {
  iniciar: 'atendimento iniciado',
  ausente: 'marcada como ausente',
  finalizar: 'atendimento finalizado',
};

/**
 * Cria um botão que aplica uma transição de status a uma senha.
 * @param {string} rotulo - Texto do botão.
 * @param {{id: number, codigo: string}} senha
 * @param {'iniciar'|'ausente'|'finalizar'} acao - Último trecho da rota.
 * @param {boolean} [secundario] - Estilo discreto para ações negativas.
 * @returns {HTMLButtonElement}
 */
function botaoAcao(rotulo, senha, acao, secundario = false) {
  const botao = el('button', {
    type: 'button', classe: secundario ? 'botao botao-secundario' : 'botao', texto: rotulo,
  });
  botao.addEventListener('click', () => comTrava(botao, async () => {
    try {
      await requisitar('POST', `/api/atendimento/${senha.id}/${acao}`);
      avisar(`Senha ${senha.codigo}: ${RESULTADOS[acao]}.`);
    } catch (erro) {
      avisar(erro.message, 'erro');
    }
    await atualizarPainel(false);
  }));
  return botao;
}

/** @param {Array} itens - Senhas chamadas ou em atendimento. @returns {HTMLElement} */
function montarAndamento(itens) {
  return el('ul', { classe: 'lista' }, ...itens.map((s) => {
    const acoes = el('div', { classe: 'acoes' });
    if (s.status === 'chamada') {
      acoes.append(botaoAcao('Iniciar', s, 'iniciar'), botaoAcao('Ausente', s, 'ausente', true));
    } else {
      acoes.append(botaoAcao('Finalizar', s, 'finalizar'));
    }
    return el('li', { classe: 'item' },
      el('div', {}, el('strong', { texto: s.codigo }), el('span', { texto: ` ${s.tipo} - ${s.cliente}` }), etiquetaStatus(s.status)),
      acoes);
  }));
}

/** @param {Array} itens - Senhas aguardando. @returns {HTMLElement} */
function montarFila(itens) {
  return el('ul', { classe: 'lista' }, ...itens.map((s) => el('li', { classe: 'item' },
    el('div', {}, el('strong', { texto: s.codigo }), el('span', { texto: ` ${s.tipo} - ${s.cliente}` })),
    el('span', { texto: s.criada_em.slice(11, 16) }))));
}

/** @param {Array} itens - Contagens por tipo e status. @returns {HTMLElement} */
function montarResumo(itens) {
  const cabecalho = el('tr', {}, el('th', { texto: 'Tipo' }), el('th', { texto: 'Status' }), el('th', { texto: 'Total' }));
  const linhas = itens.map((i) => el('tr', {},
    el('td', { texto: i.tipo }), el('td', {}, etiquetaStatus(i.status)), el('td', { texto: String(i.total) })));
  return el('table', {}, el('thead', {}, cabecalho), el('tbody', {}, ...linhas));
}
/**
 * cliente.js - Área do cliente: retirar senha, acompanhar a posição e cancelar.
 * A tela consulta a senha ativa a cada 5 segundos para refletir as chamadas do atendente.
 */
import { requisitar, exigirSessao, sair } from './api.js';
import {
  $, el, mostrarCarregando, mostrarVazio, mostrarErro, avisar, comTrava, estaOcupado, etiquetaStatus,
} from './ui.js';

const sessao = exigirSessao('cliente');
if (sessao) iniciar();

function iniciar() {
  $('nome-usuario').textContent = sessao.usuario.nome;
  $('btn-sair').addEventListener('click', sair);
  $('form-retirada').addEventListener('submit', aoRetirar);
  carregarTipos();
  atualizarSenha(true);
  setInterval(() => atualizarSenha(false), 5000);
}

/** Preenche a lista de tipos de atendimento (GET /api/tipos, rota pública). */
async function carregarTipos() {
  const aviso = $('msg-tipos');
  mostrarCarregando(aviso, 'Carregando tipos de atendimento...');
  try {
    const tipos = await requisitar('GET', '/api/tipos');
    if (tipos.length === 0) {
      mostrarVazio(aviso, 'Nenhum tipo de atendimento disponível no momento.');
      return;
    }
    aviso.replaceChildren();
    $('tipo').replaceChildren(
      el('option', { value: '', texto: 'Selecione...' }),
      ...tipos.map((t) => el('option', { value: String(t.id), texto: `${t.nome} (${t.prefixo})` })),
    );
  } catch (erro) {
    mostrarErro(aviso, erro.message);
  }
}

/**
 * Envia o pedido de senha. O servidor decide se pode (ex.: 409 se já houver uma ativa).
 * @param {SubmitEvent} evento
 */
function aoRetirar(evento) {
  evento.preventDefault();
  comTrava($('btn-retirar'), async () => {
    const tipoId = Number($('tipo').value);
    if (!tipoId) {
      avisar('Escolha um tipo de atendimento.', 'erro');
      return;
    }
    try {
      const senha = await requisitar('POST', '/api/senhas', { tipoId });
      avisar(`Senha ${senha.codigo} retirada com sucesso!`);
    } catch (erro) {
      avisar(erro.message, 'erro');
    }
    await atualizarSenha(false);
  });
}

/**
 * Consulta e desenha a senha ativa (ou o estado vazio, que libera o formulário de retirada).
 * @param {boolean} primeira - true na carga inicial, quando se mostra "carregando".
 */
async function atualizarSenha(primeira) {
  if (!primeira && estaOcupado()) return; // não redesenha no meio de um clique
  const regiao = $('regiao-senha');
  if (primeira) mostrarCarregando(regiao, 'Consultando sua senha...');
  try {
    const senha = await requisitar('GET', '/api/senhas/minha');
    if (!senha) {
      mostrarVazio(regiao, 'Você não tem senha ativa no momento.');
      $('painel-retirada').hidden = false;
      return;
    }
    $('painel-retirada').hidden = true;
    regiao.replaceChildren(montarSenha(senha));
  } catch (erro) {
    if (primeira) mostrarErro(regiao, erro.message);
    else avisar(`Não foi possível atualizar: ${erro.message}`, 'erro');
  }
}

/**
 * Monta o cartão da senha conforme o status.
 * @param {{id: number, codigo: string, tipo: string, status: string, posicao?: number}} senha
 * @returns {HTMLElement}
 */
function montarSenha(senha) {
  const cartao = el('div', { classe: 'cartao-senha' },
    el('p', { classe: 'codigo-senha', texto: senha.codigo }),
    el('p', { classe: 'tipo-senha', texto: senha.tipo }),
    etiquetaStatus(senha.status));

  if (senha.status === 'aguardando') {
    const texto = senha.posicao === 1 ? 'Você é o próximo a ser chamado.' : `Posição na fila: ${senha.posicao}º`;
    const cancelar = el('button', { type: 'button', classe: 'botao botao-secundario', texto: 'Cancelar senha' });
    cancelar.addEventListener('click', () => aoCancelar(senha, cancelar));
    cartao.append(el('p', { classe: 'posicao', texto }), cancelar);
  } else if (senha.status === 'chamada') {
    cartao.append(el('p', { classe: 'destaque', texto: 'Sua senha foi chamada! Dirija-se ao atendimento.' }));
  } else if (senha.status === 'em_atendimento') {
    cartao.append(el('p', { classe: 'destaque', texto: 'Você está sendo atendido.' }));
  }
  return cartao;
}

/**
 * Cancela a própria senha (DELETE /api/senhas/:id). O servidor confere que a senha é sua.
 * @param {{id: number, codigo: string}} senha
 * @param {HTMLButtonElement} botao
 */
async function aoCancelar(senha, botao) {
  if (!window.confirm(`Cancelar a senha ${senha.codigo}?`)) return;
  await comTrava(botao, async () => {
    try {
      await requisitar('DELETE', `/api/senhas/${senha.id}`);
      avisar('Senha cancelada.');
    } catch (erro) {
      avisar(erro.message, 'erro');
    }
  });
  await atualizarSenha(false);
}
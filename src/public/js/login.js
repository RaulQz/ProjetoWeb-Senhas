/**
 * login.js - Tela de entrada: alterna entre login e cadastro e redireciona por papel.
 * Os dados dos formulários vão para a API; a validação de verdade é feita no servidor.
 */
import { requisitar, salvarSessao, lerSessao, encerrarSessao } from './api.js';
import { $, mostrarErro, mostrarCarregando, comTrava } from './ui.js';

const DESTINOS = { cliente: '/cliente.html', atendente: '/atendente.html' };

/**
 * Leva o usuário à área do seu papel. Papel desconhecido apaga a sessão
 * (sem isso, redirecionar para "/" criaria um laço de recarregamento).
 * @param {string} papel
 */
function irParaArea(papel) {
  const destino = DESTINOS[papel];
  if (!destino) {
    encerrarSessao();
    return;
  }
  window.location.replace(destino);
}

// Quem já está logado não precisa ver o formulário.
const sessaoAtual = lerSessao();
if (sessaoAtual) irParaArea(sessaoAtual.usuario.papel);

/**
 * Mostra o painel de login ou o de cadastro.
 * @param {'login'|'cadastro'} aba
 */
function alternar(aba) {
  const login = aba === 'login';
  $('painel-login').hidden = !login;
  $('painel-cadastro').hidden = login;
  $('aba-login').setAttribute('aria-selected', String(login));
  $('aba-cadastro').setAttribute('aria-selected', String(!login));
}
$('aba-login').addEventListener('click', () => alternar('login'));
$('aba-cadastro').addEventListener('click', () => alternar('cadastro'));

/**
 * Faz login, guarda a sessão e redireciona.
 * @param {string} cpf
 * @param {string} senha
 */
async function entrar(cpf, senha) {
  const resposta = await requisitar('POST', '/api/auth/login', { cpf, senha });
  salvarSessao(resposta);
  irParaArea(resposta.usuario.papel);
}

$('form-login').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const formulario = evento.currentTarget;
  comTrava($('btn-login'), async () => {
    const campos = new FormData(formulario);
    mostrarCarregando($('msg-login'), 'Entrando...');
    try {
      await entrar(campos.get('cpf'), campos.get('senha'));
    } catch (erro) {
      mostrarErro($('msg-login'), erro.message);
    }
  });
});

$('form-cadastro').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const formulario = evento.currentTarget;
  comTrava($('btn-cadastro'), async () => {
    const campos = Object.fromEntries(new FormData(formulario));
    mostrarCarregando($('msg-cadastro'), 'Criando sua conta...');
    try {
      // Envia só os campos esperados; o papel é decidido pelo servidor, nunca pela tela.
      await requisitar('POST', '/api/auth/cadastro', {
        nome: campos.nome,
        cpf: campos.cpf,
        telefone: campos.telefone,
        senha: campos.senha,
      });
      await entrar(campos.cpf, campos.senha);
    } catch (erro) {
      mostrarErro($('msg-cadastro'), erro.message);
    }
  });
});
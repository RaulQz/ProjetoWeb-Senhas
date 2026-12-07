/**
 * teste-api.js - Roteiro manual de teste da API: percorre cadastro, login,
 * retirada, chamada, cancelamento e os erros esperados (401, 403, 409...).
 * Uso: com o servidor rodando (npm run dev), execute "node scripts/teste-api.js".
 * Rode "npm run seed" ANTES de subir o servidor, para partir dos dados iniciais.
 */
const BASE = `http://localhost:${process.env.PORT || 3000}`;

async function chamar(descricao, metodo, url, { token, corpo } = {}) {
  const cabecalhos = {};
  if (token) cabecalhos.Authorization = `Bearer ${token}`;
  if (corpo) cabecalhos['Content-Type'] = 'application/json';
  const resposta = await fetch(BASE + url, {
    method: metodo,
    headers: cabecalhos,
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await resposta.text();
  console.log(String(resposta.status).padEnd(4), descricao.padEnd(40), texto.slice(0, 100));
  return texto ? JSON.parse(texto) : null;
}

(async () => {
  const maria = await chamar('login cliente', 'POST', '/api/auth/login',
    { corpo: { cpf: '52998224725', senha: 'cliente123' } });
  const atendente = await chamar('login atendente', 'POST', '/api/auth/login',
    { corpo: { cpf: '11144477735', senha: 'atendente123' } });
  const T = maria.token;
  const TA = atendente.token;

  await chamar('tipos (publico)', 'GET', '/api/tipos');
  await chamar('minha senha', 'GET', '/api/senhas/minha', { token: T });
  await chamar('retirar com senha ativa', 'POST', '/api/senhas', { token: T, corpo: { tipoId: 1 } });
  await chamar('sem token', 'GET', '/api/senhas/minha');
  await chamar('token invalido', 'GET', '/api/senhas/minha', { token: 'abc' });
  await chamar('cliente na area do atendente', 'GET', '/api/atendimento/fila', { token: T });
  await chamar('atendente na area do cliente', 'GET', '/api/senhas/minha', { token: TA });
  await chamar('fila de espera', 'GET', '/api/atendimento/fila', { token: TA });
  await chamar('chamar proxima (tipo 1)', 'POST', '/api/atendimento/chamar', { token: TA, corpo: { tipoId: 1 } });
  await chamar('em andamento', 'GET', '/api/atendimento/em-andamento', { token: TA });
  await chamar('iniciar atendimento (id 3)', 'POST', '/api/atendimento/3/iniciar', { token: TA });
  await chamar('finalizar (id 3)', 'POST', '/api/atendimento/3/finalizar', { token: TA });
  await chamar('finalizar de novo', 'POST', '/api/atendimento/3/finalizar', { token: TA });
  await chamar('resumo do dia', 'GET', '/api/atendimento/resumo', { token: TA });
  await chamar('id invalido', 'POST', '/api/atendimento/abc/iniciar', { token: TA });
  await chamar('cancelar senha de OUTRO (IDOR)', 'DELETE', '/api/senhas/2', { token: T });
  await chamar('cancelar a propria (id 4)', 'DELETE', '/api/senhas/4', { token: T });
  await chamar('cancelar de novo', 'DELETE', '/api/senhas/4', { token: T });
  await chamar('minha senha (nenhuma)', 'GET', '/api/senhas/minha', { token: T });
  await chamar('retirar nova senha', 'POST', '/api/senhas', { token: T, corpo: { tipoId: 1 } });
  await chamar('retirar com tipoId texto', 'POST', '/api/senhas', { token: T, corpo: { tipoId: '1' } });
  await chamar('cadastro de cliente', 'POST', '/api/auth/cadastro',
    { corpo: { nome: 'Pedro Alves', cpf: '93541134780', telefone: '(88) 90000-0005', senha: 'minhasenha1' } });
  const falso = await chamar('cadastro tentando virar atendente', 'POST', '/api/auth/cadastro',
    { corpo: { nome: 'Hacker X', cpf: '12345678909', telefone: '(88) 90000-0006', senha: 'minhasenha1', papel: 'atendente' } });
  console.log('     papel gravado:', falso.usuario.papel);
})();
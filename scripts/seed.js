/**
 * seed.js - Recria o banco do zero e popula com dados de teste (versão 2).
 * Executado por "npm run seed". Apaga TODOS os dados: use só em desenvolvimento.
 * Cria a equipe (2 atendentes), o tipo de atendimento, clientes e senhas de exemplo.
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../src/data/conexao');

// ---- Pontos de personalização: troque aqui nomes, logins e a senha de teste ----
const SENHA_EQUIPE = 'atendente123'; // só existe aqui e no README; no banco vai o hash
const EQUIPE = [
  { nome: 'Carlos Atendente', login: 'carlos' },
  { nome: 'Beatriz Atendente', login: 'beatriz' },
];
const TIPO = { nome: 'Atendimento', prefixo: 'A' };
// ------------------------------------------------------------------------------

const CUSTO_HASH = 10; // custo do bcrypt: equilíbrio entre segurança e velocidade

// Apaga na ordem inversa das dependências (senhas depende de todas as outras).
db.exec(`
  DROP TABLE IF EXISTS senhas;
  DROP TABLE IF EXISTS clientes;
  DROP TABLE IF EXISTS tipos_atendimento;
  DROP TABLE IF EXISTS usuarios;
`);
db.exec(fs.readFileSync(path.join(__dirname, '../src/data/schema.sql'), 'utf8'));

const hashEquipe = bcrypt.hashSync(SENHA_EQUIPE, CUSTO_HASH);

// A transação garante "tudo ou nada": se algo falhar, o banco não fica pela metade.
const popular = db.transaction(() => {
  db.prepare('INSERT INTO tipos_atendimento (nome, prefixo) VALUES (?, ?)').run(TIPO.nome, TIPO.prefixo);

  const inserirUsuario = db.prepare(
    "INSERT INTO usuarios (nome, login, senha_hash, papel) VALUES (?, ?, ?, 'atendente')"
  );
  EQUIPE.forEach((u) => inserirUsuario.run(u.nome, u.login, hashEquipe)); // ids 1 e 2

  // CPFs fictícios, mas com dígitos verificadores válidos. João não tem telefone
  // de propósito: o campo é opcional e o sistema precisa funcionar sem ele.
  const inserirCliente = db.prepare('INSERT INTO clientes (nome, cpf, telefone) VALUES (?, ?, ?)');
  inserirCliente.run('Maria Souza', '52998224725', '(88) 90000-0002');  // id 1
  inserirCliente.run('João Lima', '39053344705', null);                  // id 2
  inserirCliente.run('Ana Costa', '16899535009', '(88) 90000-0004');     // id 3
  inserirCliente.run('Pedro Alves', '93541134780', '(88) 90000-0005');   // id 4
  inserirCliente.run('Paulo Mendes', '11144477735', '(88) 90000-0006');  // id 5

  // Senhas de hoje em todos os estágios do ciclo de vida. Os horários são relativos a
  // "agora" para a ordem da fila e das chamadas fazer sentido em qualquer dia.
  // Cada cliente tem no máximo uma senha ATIVA (exigência do índice único parcial).
  const inserirSenha = db.prepare(`
    INSERT INTO senhas (numero, tipo_id, cliente_id, emitida_por, atendente_id, mesa, status,
                        criada_em, chamada_em, finalizada_em)
    VALUES (@numero, 1, @cliente, @emitida, @atendente, @mesa, @status,
            datetime('now', 'localtime', @criada),
            datetime('now', 'localtime', @chamada),
            datetime('now', 'localtime', @finalizada))`);
  const senhas = [
    { numero: 1, cliente: 1, emitida: 1, atendente: 1, mesa: 'Mesa 1', status: 'finalizada',
      criada: '-60 minutes', chamada: '-50 minutes', finalizada: '-30 minutes' },
    { numero: 2, cliente: 2, emitida: 1, atendente: 2, mesa: 'Mesa 2', status: 'em_atendimento',
      criada: '-45 minutes', chamada: '-15 minutes', finalizada: null },
    { numero: 3, cliente: 3, emitida: 2, atendente: 1, mesa: 'Mesa 1', status: 'chamada',
      criada: '-30 minutes', chamada: '-2 minutes', finalizada: null },
    { numero: 4, cliente: 4, emitida: 2, atendente: null, mesa: null, status: 'aguardando',
      criada: '-20 minutes', chamada: null, finalizada: null },
    { numero: 5, cliente: 5, emitida: 1, atendente: null, mesa: null, status: 'aguardando',
      criada: '-10 minutes', chamada: null, finalizada: null },
  ];
  senhas.forEach((s) => inserirSenha.run(s));
});

popular();
console.log('Banco recriado e populado com sucesso.');
EQUIPE.forEach((u) => console.log(`Equipe: login ${u.login} / senha ${SENHA_EQUIPE}`));
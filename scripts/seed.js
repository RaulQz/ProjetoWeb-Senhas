/**
 * seed.js - Recria o banco do zero e popula com dados de teste.
 * Executado por "npm run seed". Apaga TODOS os dados: use só em desenvolvimento.
 * Cria tipos de atendimento, 1 atendente, 3 clientes e senhas de exemplo.
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../src/data/conexao');

// Senhas de teste em texto puro SÓ aqui (e no README); no banco vai o hash.
const SENHA_CLIENTE = 'cliente123';
const SENHA_ATENDENTE = 'atendente123';
const CUSTO_HASH = 10; // custo do bcrypt: equilíbrio entre segurança e velocidade

// Apaga na ordem inversa das dependências (senhas depende das outras duas).
db.exec(`
  DROP TABLE IF EXISTS senhas;
  DROP TABLE IF EXISTS tipos_atendimento;
  DROP TABLE IF EXISTS usuarios;
`);
db.exec(fs.readFileSync(path.join(__dirname, '../src/data/schema.sql'), 'utf8'));

const hashCliente = bcrypt.hashSync(SENHA_CLIENTE, CUSTO_HASH);
const hashAtendente = bcrypt.hashSync(SENHA_ATENDENTE, CUSTO_HASH);

// A transação garante "tudo ou nada": se algo falhar, o banco não fica pela metade.
const popular = db.transaction(() => {
  const inserirTipo = db.prepare('INSERT INTO tipos_atendimento (nome, prefixo) VALUES (?, ?)');
  inserirTipo.run('Atendimento inicial', 'A'); // id 1
  inserirTipo.run('Consultar Processo', 'C');  // id 2
  inserirTipo.run('Pagamento', 'P');           // id 3

  // CPFs fictícios, mas com dígitos verificadores válidos.
  const inserirUsuario = db.prepare(
    'INSERT INTO usuarios (nome, cpf, telefone, senha_hash, papel) VALUES (?, ?, ?, ?, ?)'
  );
  inserirUsuario.run('Carlos Atendente', '11144477735', '(88) 90000-0001', hashAtendente, 'atendente'); // id 1
  inserirUsuario.run('Maria Souza', '52998224725', '(88) 90000-0002', hashCliente, 'cliente');          // id 2
  inserirUsuario.run('João Lima', '39053344705', '(88) 90000-0003', hashCliente, 'cliente');            // id 3
  inserirUsuario.run('Ana Costa', '16899535009', '(88) 90000-0004', hashCliente, 'cliente');            // id 4

  // Senhas de hoje em estados variados, para as consultas terem o que mostrar.
  // Maria tem uma finalizada e uma aguardando: permitido, pois só UMA pode estar ativa.
  const inserirSenha = db.prepare(
    'INSERT INTO senhas (numero, tipo_id, cliente_id, atendente_id, status) VALUES (?, ?, ?, ?, ?)'
  );
  inserirSenha.run(1, 1, 2, 1, 'finalizada');     // A001 - Maria
  inserirSenha.run(1, 2, 3, 1, 'em_atendimento'); // C001 - João
  inserirSenha.run(2, 1, 4, null, 'aguardando');  // A002 - Ana
  inserirSenha.run(1, 3, 2, null, 'aguardando');  // P001 - Maria
});

popular();
console.log('Banco recriado e populado com sucesso.');
console.log(`Atendente: CPF 11144477735 / senha ${SENHA_ATENDENTE}`);
console.log(`Cliente:   CPF 52998224725 / senha ${SENHA_CLIENTE}`);
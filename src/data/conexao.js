/**
 * conexao.js - Abre a conexão única com o banco SQLite do FilaFácil.
 * Centraliza o caminho do arquivo (vem do .env) e liga as chaves estrangeiras.
 * Os outros arquivos da camada de dados importam o "db" daqui.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Caminho relativo à pasta de onde o npm é executado (raiz do projeto).
const caminho = path.resolve(process.env.DB_PATH || './src/data/filafacil.db');

// Garante que a pasta do banco exista antes de o SQLite criar o arquivo.
fs.mkdirSync(path.dirname(caminho), { recursive: true });

const db = new Database(caminho);

// O SQLite ignora chaves estrangeiras por padrão; sem isto, as FKs do
// schema.sql não seriam aplicadas. Precisa ser ligado em CADA conexão.
db.pragma('foreign_keys = ON');

module.exports = db;
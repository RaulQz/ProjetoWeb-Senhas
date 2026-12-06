
/*
 * FilaFácil — Servidor principal
 * Inicializa o Express e configura as proteções básicas da aplicação.
 */

require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares básicos
app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Arquivos públicos do frontend
app.use(express.static(path.join(__dirname, 'public')));

// Rota inicial para verificar o servidor
app.get('/api/status', (req, res) => {
    res.status(200).json({
        sistema: 'FilaFácil',
        status: 'online'
    });
});

// Inicialização
app.listen(PORT, () => {
    console.log(`FilaFácil rodando em http://localhost:${PORT}`);
});

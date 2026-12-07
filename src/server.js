/*
 * FilaFácil - Servidor principal
 * Monta o Express: segurança básica, middlewares, rotas e tratamento de erros.
 * A ORDEM dos app.use importa: o Express executa na sequência em que foram registrados.
 */
require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const path = require('path');

const registroRequisicoes = require('./middlewares/registroRequisicoes');
const { rotaNaoEncontrada, tratarErros } = require('./middlewares/erros');
const rotasStatus = require('./routes/status');
const rotasAuth = require('./routes/auth');
const rotasTipos = require('./routes/tipos');
const rotasSenhas = require('./routes/senhas');
const rotasAtendimento = require('./routes/atendimento');

const app = express();
const PORT = process.env.PORT || 3000;

// 1. Primeiro o log (para registrar tudo) e o helmet (cabeçalhos de segurança).
app.use(registroRequisicoes);
app.use(helmet());

// 2. Leitura do corpo JSON. O limite pequeno barra corpos absurdos (basta para nossos formulários).
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// 3. Arquivos públicos do front end.
app.use(express.static(path.join(__dirname, 'public')));

// 4. Rotas da API (um Router por recurso).
app.use('/api/status', rotasStatus);
app.use('/api/auth', rotasAuth);
app.use('/api/tipos', rotasTipos);
app.use('/api/senhas', rotasSenhas);
app.use('/api/atendimento', rotasAtendimento);

// 5. Por último: rota inexistente e tratador central de erros.
app.use(rotaNaoEncontrada);
app.use(tratarErros);

app.listen(PORT, () => {
  console.log(`FilaFácil rodando em http://localhost:${PORT}`);
});
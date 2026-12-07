# FilaFácil — Sérgio Onofre Advocacia

Sistema web de emissão e gerenciamento de senhas de atendimento, desenvolvido como trabalho da disciplina de Desenvolvimento Web (AP2). Front end em HTML/CSS/JS puro, API em Node.js + Express, banco SQLite.

## 1. Resumo e regra principal

O cliente cria uma conta, escolhe o tipo de atendimento (**Atendimento inicial**, **Consultar Processo** ou **Pagamento**) e retira uma senha (ex.: `A001`, `C001`, `P001`). A recepção chama as senhas **na ordem de chegada** e conduz cada atendimento até o fim.

> **Regra principal: um cliente só pode ter uma senha ativa por vez.**
> ("Ativa" = aguardando, chamada ou em atendimento. Quem tenta retirar outra recebe `409 Conflict`.)

## 2. Atores e casos de uso

| Ator | Casos de uso |
|---|---|
| **Cliente** | UC1 criar conta · UC2 entrar · UC3 retirar senha · UC4 acompanhar a senha e a posição na fila · UC5 cancelar a própria senha |
| **Atendente** | UC6 entrar · UC7 ver fila de espera e resumo do dia · UC8 chamar a próxima senha de um tipo · UC9 iniciar atendimento ou marcar ausente · UC10 finalizar atendimento |

O atendente é criado apenas pelo `seed` (o cadastro público só cria clientes).

## 3. Instalação e execução

Requisito: Node.js 20 ou superior.

```bash
git clone https://github.com/RaulQz/ProjetoWeb-Senhas.git
cd ProjetoWeb-Senhas
npm install
cp .env.example .env
```

Gere um segredo para o JWT e cole no `JWT_SECRET` do arquivo `.env`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Depois:

```bash
npm run seed    # recria o banco e cria os dados de teste (apaga os dados existentes)
npm start       # sobe o servidor em http://localhost:3000
```

- `npm run dev` sobe com reinício automático (nodemon).
- Rode o `seed` com o servidor parado.
- Roteiro manual de teste da API: com o servidor no ar, `node scripts/teste-api.js`.

## 4. Variáveis de ambiente

Modelo em `.env.example`. O arquivo `.env` real **não** vai para o Git.

| Variável | Descrição | Padrão |
|---|---|---|
| `PORT` | Porta do servidor | `3000` |
| `JWT_SECRET` | Segredo que assina os tokens. **Obrigatório**: o servidor não inicia se estiver ausente, com menos de 16 caracteres ou com o valor do modelo | — |
| `JWT_EXPIRES_IN` | Validade do token | `2h` |
| `DB_PATH` | Caminho do arquivo SQLite | `./src/data/filafacil.db` |

## 5. Usuários de teste (criados por `npm run seed`)

| Papel | Nome | CPF | Senha |
|---|---|---|---|
| atendente | Carlos Atendente | `111.444.777-35` | `atendente123` |
| cliente | Maria Souza | `529.982.247-25` | `cliente123` |
| cliente | João Lima | `390.533.447-05` | `cliente123` |
| cliente | Ana Costa | `168.995.350-09` | `cliente123` |

Os CPFs são fictícios, com dígitos verificadores válidos. O seed também cria 4 senhas de exemplo em estados variados.

## 6. Contrato da API

Todas as respostas são JSON. Erros têm sempre o formato `{ "erro": "mensagem" }`. Rotas protegidas exigem o cabeçalho `Authorization: Bearer <token>`.

| Método e rota | Acesso | Corpo | Sucesso | Erros |
|---|---|---|---|---|
| `GET /api/status` | público | — | 200 `{sistema, status}` | — |
| `POST /api/auth/cadastro` | público | `{nome, cpf, telefone, senha}` | 201 `{usuario: {id, nome, papel}}` | 400, 409 |
| `POST /api/auth/login` | público (limitado) | `{cpf, senha}` | 200 `{token, usuario: {id, nome, papel}}` | 401, 429 |
| `GET /api/tipos` | público | — | 200 `[{id, nome, prefixo}]` | — |
| `POST /api/senhas` | cliente | `{tipoId}` (número) | 201 `{id, codigo, tipo, status, criada_em}` | 400, 401, 403, 404, 409 |
| `GET /api/senhas/minha` | cliente | — | 200 senha ativa com `posicao` (se aguardando) · 204 se não há senha ativa | 401, 403 |
| `DELETE /api/senhas/:id` | cliente (dono) | — | 204 | 401, 403, 404, 409 |
| `GET /api/atendimento/fila?tipoId=` | atendente | — | 200 `[{id, codigo, tipo, cliente, criada_em}]` | 400, 401, 403 |
| `GET /api/atendimento/em-andamento` | atendente | — | 200 `[{id, codigo, tipo, cliente, status, chamada_em}]` | 401, 403 |
| `GET /api/atendimento/resumo` | atendente | — | 200 `[{tipo, status, total}]` | 401, 403 |
| `POST /api/atendimento/chamar` | atendente | `{tipoId}` | 200 senha chamada | 400, 401, 403, 404 |
| `POST /api/atendimento/:id/iniciar` | atendente | — | 200 senha | 400, 401, 403, 404, 409 |
| `POST /api/atendimento/:id/ausente` | atendente | — | 200 senha | 400, 401, 403, 404, 409 |
| `POST /api/atendimento/:id/finalizar` | atendente | — | 200 senha | 400, 401, 403, 404, 409 |

Significado dos status: **400** dado inválido · **401** sem login ou token inválido · **403** papel sem permissão ou senha de outro cliente · **404** recurso inexistente (inclui "ninguém aguardando" ao chamar) · **409** conflito com o estado atual (senha ativa duplicada, transição inválida, CPF já cadastrado) · **413** corpo grande demais · **429** limite de tentativas de login · **500** erro interno (mensagem genérica).

Exemplo:

```http
POST /api/senhas
Authorization: Bearer <token>
Content-Type: application/json

{ "tipoId": 1 }
```

```json
{ "id": 7, "codigo": "A003", "tipo": "Atendimento inicial", "status": "aguardando", "criada_em": "2026-12-07 09:15:02" }
```

## 7. Modelo de dados e restrições

Definido em `src/data/schema.sql`.

```
usuarios ──< senhas >── tipos_atendimento
   (cliente_id e atendente_id apontam para usuarios)
```

| Tabela | Colunas principais | Restrições |
|---|---|---|
| `usuarios` | `id` (PK), `nome`, `cpf`, `telefone`, `senha_hash`, `papel`, `criado_em` | `NOT NULL` em todas; `cpf` `UNIQUE` e `CHECK (length = 11)`; `papel` `CHECK IN ('cliente','atendente')` |
| `tipos_atendimento` | `id` (PK), `nome`, `prefixo` | `nome` e `prefixo` `UNIQUE`; `prefixo` `CHECK (length = 1)` |
| `senhas` | `id` (PK), `numero`, `data_emissao`, `tipo_id` (FK), `cliente_id` (FK), `atendente_id` (FK, opcional), `status`, `criada_em`, `chamada_em`, `finalizada_em` | `numero` `CHECK > 0`; `status` `CHECK IN` dos 6 valores do ciclo de vida; `UNIQUE (tipo_id, data_emissao, numero)` |

**Índice único parcial** `idx_uma_senha_ativa_por_cliente` sobre `senhas(cliente_id)` onde o status é `aguardando`, `chamada` ou `em_atendimento`: o próprio banco garante a regra principal.

As chaves estrangeiras são ativadas em cada conexão (`PRAGMA foreign_keys = ON`, em `src/data/conexao.js`).

**Consultas com `JOIN` e agregação** (em `src/data/senhasDados.js`):
- `listarFilaEspera`: `JOIN` de `senhas`, `tipos_atendimento` e `usuarios`.
- `contarPorTipoEStatus`: `COUNT(*)` com `GROUP BY` por tipo e status.
- `contarAFrente`: `COUNT` com auto-`JOIN` para calcular a posição na fila.

## 8. Regras de negócio e arquivos

Todas garantidas no servidor, em `src/services/`, e traduzidas em status HTTP pelo tratador central de erros.

| Regra | Onde está | Resposta ao violar |
|---|---|---|
| **Principal:** uma senha ativa por cliente | `senhasServico.js` (`retirarSenha`) + índice no `schema.sql` | 409 |
| **Transições de status controladas** (aguardando → chamada → em atendimento → finalizada; ausente e cancelada como finais) | `senhasServico.js` (`TRANSICOES`, `aplicarTransicao`) + `UPDATE` condicional em `senhasDados.js` (`atualizarStatus`) | 409 |
| **Ordem de chegada:** o atendente só diz o tipo; o servidor chama a senha mais antiga | `senhasDados.js` (`chamarProximaDoTipo`, `ORDER BY criada_em, id`) | 404 se ninguém aguarda |
| **Só o dono cancela a própria senha**, e só aguardando | `senhasServico.js` (`cancelarSenha`) | 403 / 409 |
| **Numeração por tipo e por dia** (`A001`, `C001`...), sem repetição | `senhasDados.js` (`inserirSenhaDoDia`) + `UNIQUE` no `schema.sql` | — |
| **Validação de entrada** (CPF pelos dígitos verificadores, nome, telefone, senha de 8 a 72 caracteres) | `validacao.js` | 400 |
| **Cadastro público só cria cliente** (o papel nunca vem do corpo da requisição) | `usuariosDados.js` (`inserirCliente`) | — |

Os erros de regra estão em `src/services/erros.js`; cada classe carrega o seu status HTTP.

## 9. Medidas de segurança e arquivos

| Medida | Onde |
|---|---|
| Senhas com hash **bcrypt** (`bcryptjs`, custo 10) | `autenticacaoServico.js`, `scripts/seed.js` |
| **JWT** (HS256, só `id` e `papel` no token, validade configurável); algoritmo fixado na verificação | `autenticacaoServico.js` |
| **Dois papéis** (`cliente`, `atendente`) com rotas protegidas por papel | `middlewares/autenticacao.js`, `routes/senhas.js`, `routes/atendimento.js` |
| **Proteção contra IDOR:** o id do usuário vem sempre do token; o dono da senha é conferido no servidor | `senhasServico.js` (`cancelarSenha`), `routes/senhas.js` |
| **`helmet`** (cabeçalhos de segurança e CSP: só scripts do próprio servidor) | `server.js` |
| **Rate limit no login** (10 tentativas falhas por IP em 15 min) | `middlewares/limitadorLogin.js` |
| SQL **parametrizado** em toda a camada de dados; nenhum SQL nas rotas | `src/data/*.js` |
| Login sem enumeração de usuários (mesma mensagem e mesmo tempo de resposta para CPF inexistente e senha errada) | `autenticacaoServico.js` |
| `JWT_SECRET` fraco ou ausente impede o servidor de iniciar | `autenticacaoServico.js` |
| Erros inesperados devolvem mensagem genérica (detalhes só no log); logs não registram corpo, cabeçalhos nem query string | `middlewares/erros.js`, `middlewares/registroRequisicoes.js` |
| Limite de 10 KB no corpo das requisições | `server.js` |
| Front end: dados da API só via `textContent` (nenhum `innerHTML`); proteção contra clique duplo | `public/js/ui.js` |
| **CORS não habilitado** de propósito: o front end é servido pela mesma origem do Express | `server.js` |
| `.env` e banco fora do Git | `.gitignore` |

## 10. Limitações e fora do escopo

- Sem testes automatizados; há apenas o roteiro manual `scripts/teste-api.js`.
- Hash de senha **síncrono** (`bcryptjs`): bloqueia o servidor por alguns milissegundos a cada login ou cadastro. Em produção, usar a versão assíncrona.
- O limite de login fica **na memória**: reiniciar o servidor zera o contador, e atrás de proxy seria preciso configurar o IP real.
- O token fica em `sessionStorage` e não há revogação no servidor (o "Sair" apenas apaga o token do navegador); não há refresh token.
- O CPF é guardado em texto puro porque é o identificador de login; em produção seria preciso tratar a proteção desse dado pessoal (LGPD).
- Não há cadastro de atendentes pela interface, recuperação de senha, nem edição dos tipos de atendimento (tudo via `seed`).
- Qualquer atendente pode conduzir qualquer senha chamada (não há vínculo "senha–atendente" nas transições).
- As telas atualizam por consulta a cada 5 segundos, sem WebSocket.
- Sem HTTPS: o projeto roda em HTTP local; em produção, usar HTTPS atrás de um proxy.
- Um único servidor e um único arquivo SQLite (sem replicação nem alta disponibilidade).

## Estrutura do projeto

```
src/
  server.js            monta o Express (middlewares, rotas, erros)
  routes/              camada HTTP: um Router por recurso
  services/            regras de negócio e validação (sem SQL)
  data/                SQL parametrizado, conexão e schema.sql
  middlewares/         autenticação, papéis, erros, log, limite de login
  public/              front end (HTML, CSS e JS puro)
scripts/
  seed.js              recria o banco com dados de teste
  teste-api.js         roteiro manual de teste da API
```

**Fluxo Git:** `feature/...` → Pull Request → `develop` → Pull Request → `main`, com commits no padrão Conventional Commits e a tag `ap2-entrega` na entrega.
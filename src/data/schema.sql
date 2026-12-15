-- schema.sql - Estrutura do banco SQLite do FilaFácil (versão 2).
-- Define tabelas, chaves e restrições que protegem as regras de negócio.
-- É executado pelo script de seed (npm run seed) para recriar o banco.

-- O SQLite NÃO aplica chaves estrangeiras por padrão: é preciso ligar
-- esta opção em cada conexão (também será feito no código de conexão).
PRAGMA foreign_keys = ON;

-- Equipe do escritório: só quem trabalha no balcão entra no sistema.
-- Clientes NÃO têm conta; eles ficam na tabela "clientes".
CREATE TABLE IF NOT EXISTS usuarios (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nome        TEXT    NOT NULL,
    -- Nome de usuário para entrar (ex.: "carlos"). NOCASE: "Carlos" e "carlos"
    -- são o mesmo login, o que evita contas parecidas e erros de digitação.
    login       TEXT    NOT NULL UNIQUE COLLATE NOCASE CHECK (length(login) BETWEEN 3 AND 30),
    -- Nunca a senha em texto: apenas o hash gerado pelo bcrypt.
    senha_hash  TEXT    NOT NULL,
    -- "administrador" ainda não é usado; já fica permitido para que criar esse
    -- papel no futuro não exija reconstruir a tabela (o SQLite não altera CHECK).
    papel       TEXT    NOT NULL CHECK (papel IN ('atendente', 'administrador')),
    criado_em   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- Pessoas atendidas, cadastradas pela recepção. É um registro, não uma conta:
-- não há senha nem login. O CPF identifica quem volta ao escritório.
CREATE TABLE IF NOT EXISTS clientes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    nome       TEXT    NOT NULL CHECK (length(nome) BETWEEN 3 AND 100),
    -- Só os 11 dígitos, sem pontos/traço. UNIQUE impede cadastro duplicado.
    cpf        TEXT    NOT NULL UNIQUE CHECK (length(cpf) = 11),
    -- Opcional: nem todo cliente informa telefone no balcão.
    telefone   TEXT,
    criado_em  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- Tipos de atendimento. Hoje existe um só ("Atendimento"), mas a tabela fica para
-- que novos tipos possam ser criados no futuro sem mudar a estrutura do banco.
-- "prefixo" é a letra da senha (ex.: A001).
CREATE TABLE IF NOT EXISTS tipos_atendimento (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    nome     TEXT NOT NULL UNIQUE,
    prefixo  TEXT NOT NULL UNIQUE CHECK (length(prefixo) = 1)
);

-- Cada senha emitida. O ciclo de vida é controlado pelo campo "status".
CREATE TABLE IF NOT EXISTS senhas (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Número sequencial dentro de (tipo, dia): 1, 2, 3... -> A001, A002...
    numero         INTEGER NOT NULL CHECK (numero > 0),
    -- Dia da emissão: permite reiniciar a numeração a cada dia.
    data_emissao   TEXT    NOT NULL DEFAULT (date('now', 'localtime')),
    tipo_id        INTEGER NOT NULL REFERENCES tipos_atendimento(id),
    cliente_id     INTEGER NOT NULL REFERENCES clientes(id),
    -- Quem emitiu a senha no balcão (responsabilidade sobre o cadastro do cliente).
    emitida_por    INTEGER NOT NULL REFERENCES usuarios(id),
    -- Quem chamou e para onde: preenchidos na chamada (NULL antes disso).
    atendente_id   INTEGER REFERENCES usuarios(id),
    mesa           TEXT    CHECK (mesa IS NULL OR length(mesa) BETWEEN 1 AND 20),
    status         TEXT    NOT NULL DEFAULT 'aguardando'
                   CHECK (status IN ('aguardando', 'chamada', 'em_atendimento',
                                     'finalizada', 'ausente', 'cancelada')),
    criada_em      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    chamada_em     TEXT,
    finalizada_em  TEXT,
    -- Impede dois "A001" no mesmo dia.
    UNIQUE (tipo_id, data_emissao, numero),
    -- Coerência: toda senha que já foi chamada precisa dizer quem chamou e em qual mesa.
    -- Só "aguardando" e "cancelada" (cancelada antes de ser chamada) podem não ter.
    CHECK (status IN ('aguardando', 'cancelada')
           OR (atendente_id IS NOT NULL AND mesa IS NOT NULL))
);

-- REGRA PRINCIPAL no banco: uma pessoa só pode ter UMA senha ativa.
-- É um índice único PARCIAL: só vale para linhas com status ativo,
-- então o cliente pode ter várias senhas antigas (finalizadas, etc.).
-- O serviço também verifica (para dar mensagem clara), mas este índice é
-- a garantia final contra cliques simultâneos.
CREATE UNIQUE INDEX IF NOT EXISTS idx_uma_senha_ativa_por_cliente
    ON senhas (cliente_id)
    WHERE status IN ('aguardando', 'chamada', 'em_atendimento');
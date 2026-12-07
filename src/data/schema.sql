-- schema.sql - Estrutura do banco SQLite do FilaFácil.
-- Define tabelas, chaves e restrições que protegem as regras de negócio.
-- É executado pelo script de seed (npm run seed) para recriar o banco.

-- O SQLite NÃO aplica chaves estrangeiras por padrão: é preciso ligar
-- esta opção em cada conexão (também será feito no código de conexão).
PRAGMA foreign_keys = ON;

-- Clientes e atendentes ficam juntos: o campo "papel" diferencia os dois
-- e é ele que o JWT usará para proteger rotas por perfil.
CREATE TABLE IF NOT EXISTS usuarios (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nome        TEXT    NOT NULL,
    -- Só os 11 dígitos, sem pontos/traço. UNIQUE impede cadastro duplicado.
    cpf         TEXT    NOT NULL UNIQUE CHECK (length(cpf) = 11),
    telefone    TEXT    NOT NULL,
    -- Nunca a senha em texto: apenas o hash gerado pelo bcrypt.
    senha_hash  TEXT    NOT NULL,
    papel       TEXT    NOT NULL CHECK (papel IN ('cliente', 'atendente')),
    criado_em   TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- Tabela de apoio: os serviços do escritório. "prefixo" é a letra da senha
-- (ex.: A001), assim o cliente identifica o tipo só de olhar.
CREATE TABLE IF NOT EXISTS tipos_atendimento (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    nome     TEXT NOT NULL UNIQUE,
    prefixo  TEXT NOT NULL UNIQUE CHECK (length(prefixo) = 1)
);

-- Cada senha emitida. O ciclo de vida é controlado pelo campo "status".
CREATE TABLE IF NOT EXISTS senhas (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Número sequencial dentro de (tipo, dia): 1, 2, 3... -> A001, A002...
    numero        INTEGER NOT NULL CHECK (numero > 0),
    -- Dia da emissão: permite reiniciar a numeração a cada dia.
    data_emissao  TEXT    NOT NULL DEFAULT (date('now', 'localtime')),
    tipo_id       INTEGER NOT NULL REFERENCES tipos_atendimento(id),
    cliente_id    INTEGER NOT NULL REFERENCES usuarios(id),
    -- Preenchido quando um atendente chama a senha (NULL antes disso).
    atendente_id  INTEGER REFERENCES usuarios(id),
    status        TEXT    NOT NULL DEFAULT 'aguardando'
                  CHECK (status IN ('aguardando', 'chamada', 'em_atendimento',
                                    'finalizada', 'ausente', 'cancelada')),
    criada_em     TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    chamada_em    TEXT,
    finalizada_em TEXT,
    -- Impede dois "A001" no mesmo dia.
    UNIQUE (tipo_id, data_emissao, numero)
);

-- REGRA PRINCIPAL no banco: um cliente só pode ter UMA senha ativa.
-- É um índice único PARCIAL: só vale para linhas com status ativo,
-- então o cliente pode ter várias senhas antigas (finalizadas, etc.).
-- O serviço também verifica (para dar mensagem clara), mas este índice é
-- a garantia final contra cliques simultâneos.
CREATE UNIQUE INDEX IF NOT EXISTS idx_uma_senha_ativa_por_cliente
    ON senhas (cliente_id)
    WHERE status IN ('aguardando', 'chamada', 'em_atendimento');
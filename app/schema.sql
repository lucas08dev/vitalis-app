-- =========================================================
-- Esquema do banco do Vitalis
-- Todo dado pertence a um profissional, direta ou indiretamente (pelo aluno).
-- =========================================================

-- ---------- Contas ----------
CREATE TABLE IF NOT EXISTS profissionais (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    nome             TEXT    NOT NULL,
    email            TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    senha_hash       TEXT    NOT NULL,          -- scrypt com sal individual
    categoria        TEXT    NOT NULL DEFAULT 'outro'
                     CHECK (categoria IN ('personal', 'fisioterapeuta', 'nutricionista', 'outro')),
    registro         TEXT,                      -- CREF, CREFITO, CRN...
    duracao_padrao   INTEGER NOT NULL DEFAULT 60,
    lembrete_auto    INTEGER NOT NULL DEFAULT 0,
    lembrete_horas   INTEGER NOT NULL DEFAULT 24,
    criado_em        TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- Sessões de login (guarda só o hash do token)
CREATE TABLE IF NOT EXISTS acessos (
    token_hash       TEXT    PRIMARY KEY,
    profissional_id  INTEGER NOT NULL REFERENCES profissionais(id) ON DELETE CASCADE,
    expira_em        TEXT    NOT NULL           -- UTC
);

-- ---------- Alunos / pacientes ----------
CREATE TABLE IF NOT EXISTS alunos (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    profissional_id   INTEGER REFERENCES profissionais(id) ON DELETE CASCADE, -- NULL: dado anterior às contas
    nome              TEXT    NOT NULL,
    email             TEXT,
    telefone          TEXT,
    data_nascimento   TEXT,             -- YYYY-MM-DD
    objetivo          TEXT,
    observacoes       TEXT,
    ativo             INTEGER NOT NULL DEFAULT 1,
    aceita_mensagens  INTEGER NOT NULL DEFAULT 1,
    criado_em         TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (profissional_id, email)
);

-- Horário de atendimento por dia da semana (0 = segunda ... 6 = domingo)
CREATE TABLE IF NOT EXISTS expediente (
    profissional_id  INTEGER REFERENCES profissionais(id) ON DELETE CASCADE,
    dia_semana       INTEGER NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
    inicio           TEXT    NOT NULL,  -- HH:MM
    fim              TEXT    NOT NULL,  -- HH:MM
    UNIQUE (profissional_id, dia_semana),
    CHECK (inicio < fim)
);

-- ---------- Sessões ----------
CREATE TABLE IF NOT EXISTS sessoes (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id       INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
    data           TEXT    NOT NULL,    -- YYYY-MM-DD
    hora_inicio    TEXT    NOT NULL,    -- HH:MM
    hora_fim       TEXT    NOT NULL,    -- HH:MM
    tipo           TEXT    NOT NULL DEFAULT 'treino',
    status         TEXT    NOT NULL DEFAULT 'agendada'
                   CHECK (status IN ('agendada', 'realizada', 'cancelada', 'falta')),
    observacoes    TEXT,
    criado_em      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    status_em      TEXT,                -- quando o status mudou pela última vez
    reagendamentos INTEGER NOT NULL DEFAULT 0,
    CHECK (hora_inicio < hora_fim)
);
CREATE INDEX IF NOT EXISTS idx_sessoes_data ON sessoes (data);
CREATE INDEX IF NOT EXISTS idx_sessoes_aluno ON sessoes (aluno_id);

-- ---------- Evolução ----------
CREATE TABLE IF NOT EXISTS evolucoes (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id      INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
    sessao_id     INTEGER REFERENCES sessoes(id) ON DELETE SET NULL,
    data          TEXT    NOT NULL,
    peso_kg       REAL,
    gordura_pct   REAL,
    descricao     TEXT    NOT NULL,
    observacoes   TEXT,
    criado_em     TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_evolucoes_aluno ON evolucoes (aluno_id, data);

-- Indicadores de avaliação, personalizáveis por profissional
CREATE TABLE IF NOT EXISTS indicadores (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    profissional_id  INTEGER NOT NULL REFERENCES profissionais(id) ON DELETE CASCADE,
    nome             TEXT    NOT NULL,
    unidade          TEXT    NOT NULL DEFAULT '',
    melhor           TEXT    NOT NULL DEFAULT 'neutro' CHECK (melhor IN ('maior', 'menor', 'neutro')),
    ativo            INTEGER NOT NULL DEFAULT 1,
    UNIQUE (profissional_id, nome)
);

CREATE TABLE IF NOT EXISTS avaliacoes (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id     INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
    data         TEXT    NOT NULL,
    observacoes  TEXT,
    criado_em    TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_avaliacoes_aluno ON avaliacoes (aluno_id, data);

CREATE TABLE IF NOT EXISTS avaliacao_valores (
    avaliacao_id  INTEGER NOT NULL REFERENCES avaliacoes(id) ON DELETE CASCADE,
    indicador_id  INTEGER NOT NULL REFERENCES indicadores(id) ON DELETE CASCADE,
    valor         REAL    NOT NULL,
    PRIMARY KEY (avaliacao_id, indicador_id)
);

CREATE TABLE IF NOT EXISTS metas (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id       INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
    descricao      TEXT    NOT NULL,
    indicador      TEXT,                -- 'peso', 'gordura' ou id do indicador; NULL = meta sem medida
    valor_inicial  REAL,
    valor_alvo     REAL,
    prazo          TEXT,
    status         TEXT    NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'concluida', 'cancelada')),
    criado_em      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_metas_aluno ON metas (aluno_id);

-- ---------- Financeiro ----------
CREATE TABLE IF NOT EXISTS lancamentos (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    profissional_id  INTEGER NOT NULL REFERENCES profissionais(id) ON DELETE CASCADE,
    tipo             TEXT    NOT NULL CHECK (tipo IN ('receita', 'despesa')),
    descricao        TEXT    NOT NULL,
    categoria        TEXT    NOT NULL,  -- receita: serviço prestado; despesa: aluguel, equipamento...
    valor_centavos   INTEGER NOT NULL CHECK (valor_centavos > 0),
    vencimento       TEXT    NOT NULL,
    pago_em          TEXT,              -- NULL = pendente
    aluno_id         INTEGER REFERENCES alunos(id) ON DELETE SET NULL,
    sessao_id        INTEGER REFERENCES sessoes(id) ON DELETE SET NULL,
    criado_em        TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_lancamentos_prof ON lancamentos (profissional_id, vencimento);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lancamentos_sessao ON lancamentos (sessao_id) WHERE sessao_id IS NOT NULL;

-- ---------- Mensagens ----------
CREATE TABLE IF NOT EXISTS mensagens (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    profissional_id  INTEGER NOT NULL REFERENCES profissionais(id) ON DELETE CASCADE,
    aluno_id         INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
    sessao_id        INTEGER REFERENCES sessoes(id) ON DELETE SET NULL,
    tipo             TEXT    NOT NULL CHECK (tipo IN ('lembrete', 'cancelamento', 'retencao', 'cobranca')),
    canal            TEXT    NOT NULL CHECK (canal IN ('email', 'whatsapp')),
    texto            TEXT    NOT NULL,
    status           TEXT    NOT NULL CHECK (status IN ('enviando', 'enviada', 'falhou', 'aberta')),
    erro             TEXT,
    chave            TEXT    UNIQUE,    -- impede repetir o mesmo envio automático
    criado_em        TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_mensagens_prof ON mensagens (profissional_id, criado_em);

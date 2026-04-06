CREATE TABLE IF NOT EXISTS indicadores_economicos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  icone TEXT,
  atual TEXT,
  ano TEXT,
  cinco TEXT,
  variacao TEXT,
  grafico TEXT,
  explicacao TEXT,
  impacto TEXT,
  previsao TEXT,
  previsao_detalhada TEXT,
  alerta TEXT,
  fonte_nome TEXT,
  fonte_link TEXT,
  fonte_calculo TEXT,
  fonte_tratamento TEXT,
  detalhe TEXT,
  atualizado_em TEXT
);

CREATE TABLE IF NOT EXISTS parties (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  external_id TEXT,
  acronym TEXT NOT NULL,
  name TEXT,
  source_url TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(source, external_id),
  UNIQUE(source, acronym)
);

CREATE TABLE IF NOT EXISTS politicians (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL,
  external_id TEXT NOT NULL,
  source_house TEXT NOT NULL,
  display_name TEXT NOT NULL,
  full_name TEXT,
  office_title TEXT NOT NULL,
  party_acronym TEXT,
  party_name TEXT,
  state TEXT,
  region TEXT,
  electoral_state TEXT,
  photo_url TEXT,
  email TEXT,
  website TEXT,
  current_status TEXT,
  ideologia_estimada TEXT,
  ideology_basis TEXT,
  score_risco REAL NOT NULL DEFAULT 0,
  nivel_risco TEXT NOT NULL DEFAULT 'baixo',
  resumo TEXT,
  source_url TEXT,
  detail_status TEXT NOT NULL DEFAULT 'partial',
  detail_json TEXT,
  social_profiles_json TEXT,
  latest_news_json TEXT,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(source, external_id)
);

CREATE TABLE IF NOT EXISTS politician_source_catalog (
  source_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_type TEXT NOT NULL,
  category TEXT NOT NULL,
  required INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS politician_field_values (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  politician_slug TEXT NOT NULL,
  field_key TEXT NOT NULL,
  field_label TEXT NOT NULL,
  field_value_json TEXT,
  source_name TEXT NOT NULL,
  source_url TEXT,
  source_type TEXT NOT NULL,
  verification_status TEXT NOT NULL,
  collected_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  value_hash TEXT,
  UNIQUE(politician_slug, field_key, source_name, source_url)
);

CREATE TABLE IF NOT EXISTS politician_field_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  politician_slug TEXT NOT NULL,
  field_key TEXT NOT NULL,
  query_text TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT,
  method TEXT NOT NULL,
  result_status TEXT NOT NULL,
  detail TEXT NOT NULL,
  confidence REAL NOT NULL DEFAULT 0,
  collected_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS elected_offices_current (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  politician_slug TEXT NOT NULL,
  politician_id INTEGER,
  source_house TEXT NOT NULL,
  source TEXT NOT NULL,
  office_code TEXT NOT NULL,
  office_title TEXT NOT NULL,
  office_scope TEXT NOT NULL,
  office_level TEXT NOT NULL,
  jurisdiction_code TEXT,
  jurisdiction_name TEXT,
  state TEXT,
  election_year INTEGER,
  election_status TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  UNIQUE(politician_slug, office_code, jurisdiction_code)
);

CREATE TABLE IF NOT EXISTS elected_office_coverage (
  office_code TEXT PRIMARY KEY,
  office_title TEXT NOT NULL,
  office_scope TEXT NOT NULL,
  office_level TEXT NOT NULL,
  target_total INTEGER NOT NULL,
  covered_total INTEGER NOT NULL DEFAULT 0,
  missing_total INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  source_summary TEXT NOT NULL,
  notes TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_politicians_name ON politicians(display_name);
CREATE INDEX IF NOT EXISTS idx_politicians_party ON politicians(party_acronym);
CREATE INDEX IF NOT EXISTS idx_politicians_state ON politicians(state);
CREATE INDEX IF NOT EXISTS idx_politician_field_values_slug ON politician_field_values(politician_slug);
CREATE INDEX IF NOT EXISTS idx_politician_field_values_field_key ON politician_field_values(field_key);
CREATE INDEX IF NOT EXISTS idx_politician_field_attempts_slug ON politician_field_attempts(politician_slug);
CREATE INDEX IF NOT EXISTS idx_politician_field_attempts_field_key ON politician_field_attempts(field_key);
CREATE INDEX IF NOT EXISTS idx_elected_offices_current_office_code ON elected_offices_current(office_code);
CREATE INDEX IF NOT EXISTS idx_elected_offices_current_scope ON elected_offices_current(office_scope);
CREATE INDEX IF NOT EXISTS idx_elected_offices_current_active ON elected_offices_current(is_active);

CREATE VIRTUAL TABLE IF NOT EXISTS politicians_fts USING fts5(
  slug UNINDEXED,
  display_name,
  full_name,
  office_title,
  party_acronym,
  state
);

-- Engagement Features (Fase 2)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  cpf TEXT UNIQUE,
  birth_date TEXT,
  city TEXT,
  state TEXT,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  target_type TEXT NOT NULL, -- e.g., 'politician', 'vote', 'scandal'
  target_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  target_type TEXT NOT NULL, -- 'politician', 'vote', 'scandal', 'comment'
  target_id TEXT NOT NULL,
  type TEXT NOT NULL, -- 'like' or 'dislike'
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, target_type, target_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_reactions_target ON reactions(target_type, target_id);

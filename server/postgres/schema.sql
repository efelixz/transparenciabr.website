CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS source_catalog (
  id BIGSERIAL PRIMARY KEY,
  source_key TEXT NOT NULL UNIQUE,
  source_name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  base_url TEXT,
  reliability_weight NUMERIC(6,2) DEFAULT 1.0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE source_catalog
  ADD COLUMN IF NOT EXISTS source_tier TEXT DEFAULT 'C',
  ADD COLUMN IF NOT EXISTS is_primary_for_identity BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_primary_for_legal BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_primary_for_news BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_discovery_only BOOLEAN DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS politicians (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL,
  external_id TEXT,
  source_house TEXT,

  display_name TEXT,
  full_name TEXT,
  office_title TEXT,

  party_acronym TEXT,
  party_name TEXT,
  state CHAR(2),
  region TEXT,
  electoral_state CHAR(2),

  photo_url TEXT,
  email TEXT,
  website TEXT,
  current_status TEXT,
  source_url TEXT,
  detail_status TEXT DEFAULT 'partial',

  score_confiabilidade NUMERIC(5,2),
  nivel_confiabilidade TEXT,
  score_risco NUMERIC(5,2),
  nivel_risco TEXT,
  score_final INTEGER,
  score_final_bruto INTEGER,
  coverage_score INTEGER,
  source_quality_score INTEGER,
  evidence_score INTEGER,
  integrity_risk_score INTEGER,
  score_confidence INTEGER,
  score_band TEXT,
  confidence_band TEXT,
  score_label TEXT,
  critical_missing_count INTEGER,
  partial_count INTEGER,
  score_calculation_version TEXT,
  score_calculated_at TIMESTAMPTZ,

  ideologia TEXT,
  resumo TEXT,

  social_profiles_json JSONB DEFAULT '{}'::jsonb,
  latest_news_json JSONB DEFAULT '[]'::jsonb,
  detail_json JSONB DEFAULT '{}'::jsonb,

  enrichment_status TEXT DEFAULT 'pending',
  completeness_percent NUMERIC(5,2) DEFAULT 0,
  profile_status TEXT DEFAULT 'pending',

  search_tsv TSVECTOR GENERATED ALWAYS AS (
    to_tsvector(
      'simple',
      coalesce(display_name, '') || ' ' ||
      coalesce(full_name, '') || ' ' ||
      coalesce(office_title, '') || ' ' ||
      coalesce(party_acronym, '') || ' ' ||
      coalesce(state, '')
    )
  ) STORED,

  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE politicians
  ADD COLUMN IF NOT EXISTS photo_source_page TEXT,
  ADD COLUMN IF NOT EXISTS photo_confidence INTEGER,
  ADD COLUMN IF NOT EXISTS photo_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS photo_search_query TEXT,
  ADD COLUMN IF NOT EXISTS photo_search_status TEXT,
  ADD COLUMN IF NOT EXISTS photo_search_attempted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS politician_photo_search_cache (
  id BIGSERIAL PRIMARY KEY,
  cache_key TEXT NOT NULL UNIQUE,
  politician_id BIGINT REFERENCES politicians(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  image_url TEXT,
  source_page TEXT,
  status TEXT NOT NULL,
  confidence INTEGER NOT NULL DEFAULT 0,
  provider TEXT,
  payload_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS politician_photo_search_logs (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT REFERENCES politicians(id) ON DELETE SET NULL,
  slug TEXT,
  query TEXT,
  request_id TEXT,
  provider TEXT,
  status TEXT NOT NULL,
  image_url TEXT,
  source_page TEXT,
  http_status INTEGER,
  response_time_ms INTEGER,
  error_message TEXT,
  metadata_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS indicadores_economicos (
  id BIGSERIAL PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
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
  atualizado_em TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS parties (
  id BIGSERIAL PRIMARY KEY,
  source TEXT NOT NULL,
  external_id TEXT,
  acronym TEXT NOT NULL,
  name TEXT,
  source_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(source, external_id),
  UNIQUE(source, acronym)
);

CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS politician_required_fields (
  id BIGSERIAL PRIMARY KEY,
  field_key TEXT NOT NULL UNIQUE,
  field_label TEXT NOT NULL,
  field_group TEXT NOT NULL,
  data_type TEXT NOT NULL,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  min_sources INTEGER DEFAULT 1,
  requires_verification BOOLEAN DEFAULT FALSE,
  default_weight NUMERIC(6,2) DEFAULT 1.0,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS politician_field_values (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  field_value_json JSONB NOT NULL,
  value_text TEXT GENERATED ALWAYS AS (field_value_json::text) STORED,

  source_id BIGINT REFERENCES source_catalog(id),
  source_name TEXT,
  source_url TEXT,
  source_type TEXT,
  source_tier TEXT,
  source_weight NUMERIC(6,2),
  source_priority INTEGER DEFAULT 100,
  conflict_status TEXT DEFAULT 'none',

  is_verified BOOLEAN DEFAULT FALSE,
  confidence_score NUMERIC(5,2),
  collected_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),

  value_hash TEXT,
  UNIQUE (politician_id, field_key, source_url)
);

CREATE TABLE IF NOT EXISTS politician_field_attempts (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  attempt_status TEXT NOT NULL,
  source_name TEXT,
  source_url TEXT,
  http_status INTEGER,
  error_code TEXT,
  error_message TEXT,
  payload_excerpt TEXT,
  attempted_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS politician_score_history (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  politician_slug TEXT,
  score_type TEXT NOT NULL,
  score_final INTEGER,
  score_final_bruto INTEGER,
  coverage_score INTEGER,
  source_quality_score INTEGER,
  evidence_score INTEGER,
  integrity_risk_score INTEGER,
  score_confidence INTEGER,
  score_band TEXT,
  confidence_band TEXT,
  score_label TEXT,
  critical_missing_count INTEGER,
  partial_count INTEGER,
  final_score NUMERIC(5,2) NOT NULL,
  level TEXT NOT NULL,
  calculated_at TIMESTAMPTZ DEFAULT now(),
  calculation_version TEXT NOT NULL,
  summary_text TEXT,
  calculation_audit_json TEXT
);

CREATE TABLE IF NOT EXISTS score_calculation_audit (
  id BIGSERIAL PRIMARY KEY,
  politician_slug TEXT NOT NULL,
  execution_id TEXT UNIQUE,
  coverage_score_raw REAL,
  coverage_score_weighted REAL,
  coverage_total_weight REAL,
  coverage_filled_weight INTEGER,
  source_quality_score REAL,
  source_quality_weak_ratio REAL,
  source_quality_penalty_applied INTEGER,
  evidence_score REAL,
  evidence_cross_confirmed_count INTEGER,
  evidence_official_confirmed_count INTEGER,
  integrity_risk_score REAL,
  integrity_alert_count INTEGER,
  integrity_alert_density REAL,
  score_final_bruto REAL,
  score_final INTEGER,
  score_confidence REAL,
  cap_applied INTEGER,
  cap_reason TEXT,
  cap_value INTEGER,
  critical_missing_penalty REAL,
  partial_penalty REAL,
  official_bonus REAL,
  fields_total INTEGER,
  fields_with_data INTEGER,
  calculation_version TEXT,
  calculated_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS politician_score_factors (
  id BIGSERIAL PRIMARY KEY,
  score_history_id BIGINT NOT NULL REFERENCES politician_score_history(id) ON DELETE CASCADE,
  factor_key TEXT NOT NULL,
  factor_label TEXT NOT NULL,
  factor_value NUMERIC(10,2),
  factor_weight NUMERIC(10,2),
  contribution NUMERIC(10,2),
  evidence_json JSONB DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS elected_offices (
  id BIGSERIAL PRIMARY KEY,
  office_code TEXT NOT NULL UNIQUE,
  office_name TEXT NOT NULL,
  scope TEXT
);

CREATE TABLE IF NOT EXISTS politician_offices (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  office_id BIGINT NOT NULL REFERENCES elected_offices(id),
  is_current BOOLEAN DEFAULT FALSE,
  start_date DATE,
  end_date DATE,
  electoral_state CHAR(2),
  source_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Cargos do Executivo/governadores/ex-presidentes/mesas (docs/CARGOS_EXECUTIVO.md):
-- cargo, período e fonte por registro; eleito (TSE) não é em exercício.
ALTER TABLE politician_offices
  ADD COLUMN IF NOT EXISTS office_title TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT,
  ADD COLUMN IF NOT EXISTS jurisdiction_code TEXT,
  ADD COLUMN IF NOT EXISTS jurisdiction_name TEXT,
  ADD COLUMN IF NOT EXISTS election_year INTEGER,
  ADD COLUMN IF NOT EXISTS source_name TEXT,
  ADD COLUMN IF NOT EXISTS source_updated_at DATE,
  ADD COLUMN IF NOT EXISTS collected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS note TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS idx_politician_offices_unique
  ON politician_offices (politician_id, office_id, COALESCE(jurisdiction_code, ''), COALESCE(election_year, 0), COALESCE(source_url, ''));
CREATE INDEX IF NOT EXISTS idx_politician_offices_politician
  ON politician_offices (politician_id, is_current);

CREATE TABLE IF NOT EXISTS elected_offices_current (
  id BIGSERIAL PRIMARY KEY,
  politician_slug TEXT NOT NULL,
  politician_id BIGINT REFERENCES politicians(id) ON DELETE SET NULL,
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS politician_news (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  publisher TEXT,
  published_at TIMESTAMPTZ,
  sentiment TEXT,
  relevance_score NUMERIC(5,2),
  source_type TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS politician_legal_events (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  case_number TEXT,
  court_name TEXT,
  event_type TEXT,
  status TEXT,
  summary TEXT,
  event_date DATE,
  source_url TEXT,
  severity_score NUMERIC(5,2),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS politician_assets (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  asset_year INTEGER,
  declared_total NUMERIC(18,2),
  source_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_source_payloads (
  id BIGSERIAL PRIMARY KEY,
  source_name TEXT NOT NULL,
  source_entity_type TEXT NOT NULL,
  source_entity_id TEXT,
  payload JSONB NOT NULL,
  fetched_at TIMESTAMPTZ DEFAULT now(),
  processed_at TIMESTAMPTZ,
  processing_status TEXT DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS politician_aliases (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  alias_name TEXT NOT NULL,
  alias_type TEXT,
  source_name TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_politician_aliases_unique
  ON politician_aliases (politician_id, lower(alias_name));

CREATE TABLE IF NOT EXISTS enrichment_jobs (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  field_key TEXT,
  job_type TEXT NOT NULL,
  priority INTEGER DEFAULT 100,
  status TEXT DEFAULT 'queued',
  attempts INTEGER DEFAULT 0,
  run_after TIMESTAMPTZ DEFAULT now(),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE MATERIALIZED VIEW IF NOT EXISTS politician_profile_cache AS
SELECT
  p.id,
  p.slug,
  p.display_name,
  p.full_name,
  p.office_title,
  p.party_acronym,
  p.state,
  p.photo_url,
  p.score_confiabilidade,
  p.nivel_confiabilidade,
  p.resumo,
  (
    SELECT COALESCE(jsonb_agg(n ORDER BY n.published_at DESC), '[]'::jsonb)
    FROM (
      SELECT title, url, publisher, published_at
      FROM politician_news pn
      WHERE pn.politician_id = p.id
      ORDER BY pn.published_at DESC NULLS LAST
      LIMIT 10
    ) n
  ) AS latest_news,
  (
    SELECT COALESCE(jsonb_agg(l), '[]'::jsonb)
    FROM (
      SELECT event_type, status, summary, event_date
      FROM politician_legal_events ple
      WHERE ple.politician_id = p.id
      ORDER BY ple.event_date DESC NULLS LAST
      LIMIT 20
    ) l
  ) AS legal_events
FROM politicians p;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profile_cache_slug ON politician_profile_cache(slug);

CREATE INDEX IF NOT EXISTS idx_politicians_slug ON politicians(slug);
CREATE INDEX IF NOT EXISTS idx_politicians_party_state ON politicians(party_acronym, state);
CREATE INDEX IF NOT EXISTS idx_politicians_score ON politicians(score_confiabilidade DESC);
CREATE INDEX IF NOT EXISTS idx_politicians_updated_at ON politicians(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_politicians_search_tsv ON politicians USING GIN(search_tsv);
CREATE INDEX IF NOT EXISTS idx_politicians_score_final ON politicians(score_final DESC);
CREATE INDEX IF NOT EXISTS idx_politicians_source_house ON politicians(source_house);
CREATE INDEX IF NOT EXISTS idx_politicians_photo_search_status ON politicians(photo_search_status);
CREATE INDEX IF NOT EXISTS idx_politicians_photo_updated_at ON politicians(photo_updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_photo_search_cache_politician_id ON politician_photo_search_cache(politician_id);
CREATE INDEX IF NOT EXISTS idx_photo_search_cache_status ON politician_photo_search_cache(status);
CREATE INDEX IF NOT EXISTS idx_photo_search_cache_expires_at ON politician_photo_search_cache(expires_at);
CREATE INDEX IF NOT EXISTS idx_photo_search_logs_politician_id ON politician_photo_search_logs(politician_id);
CREATE INDEX IF NOT EXISTS idx_photo_search_logs_created_at ON politician_photo_search_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_field_values_politician_field ON politician_field_values(politician_id, field_key);
CREATE INDEX IF NOT EXISTS idx_field_values_source_type ON politician_field_values(source_type);
CREATE INDEX IF NOT EXISTS idx_field_values_jsonb ON politician_field_values USING GIN(field_value_json);

CREATE INDEX IF NOT EXISTS idx_news_politician_date ON politician_news(politician_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_legal_politician_date ON politician_legal_events(politician_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_enrichment_jobs_status_priority ON enrichment_jobs(status, priority, run_after);
CREATE INDEX IF NOT EXISTS idx_raw_payloads_status ON raw_source_payloads(processing_status, fetched_at);
CREATE INDEX IF NOT EXISTS idx_elected_offices_current_office_code ON elected_offices_current(office_code);
CREATE INDEX IF NOT EXISTS idx_elected_offices_current_scope ON elected_offices_current(office_scope);
CREATE INDEX IF NOT EXISTS idx_elected_offices_current_active ON elected_offices_current(is_active);
CREATE INDEX IF NOT EXISTS idx_score_history_slug_calculated ON politician_score_history(politician_slug, calculated_at DESC);
CREATE INDEX IF NOT EXISTS idx_score_audit_slug_calculated ON score_calculation_audit(politician_slug, calculated_at DESC);

DROP TRIGGER IF EXISTS trg_politicians_set_updated_at ON politicians;
CREATE TRIGGER trg_politicians_set_updated_at
BEFORE UPDATE ON politicians
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_politician_field_values_set_updated_at ON politician_field_values;
CREATE TRIGGER trg_politician_field_values_set_updated_at
BEFORE UPDATE ON politician_field_values
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

INSERT INTO politician_required_fields (field_key, field_label, field_group, data_type, is_required, min_sources, requires_verification, default_weight)
VALUES
  ('display_name', 'Nome de exibicao', 'identidade', 'text', true, 1, false, 1.0),
  ('full_name', 'Nome completo', 'identidade', 'text', true, 1, true, 1.2),
  ('office_title', 'Cargo principal', 'mandato', 'text', true, 1, false, 1.0),
  ('party_acronym', 'Sigla do partido', 'mandato', 'text', true, 1, true, 1.0),
  ('state', 'UF', 'mandato', 'text', true, 1, true, 1.0),
  ('photo_url', 'Foto oficial', 'perfil', 'text', true, 1, false, 0.8),
  ('resumo', 'Resumo factual', 'perfil', 'text', true, 1, false, 1.0),
  ('score_confiabilidade', 'Score de confiabilidade', 'score', 'number', true, 1, false, 1.5),
  ('nivel_confiabilidade', 'Nivel de confiabilidade', 'score', 'text', true, 1, false, 1.2),
  ('fontes_principais', 'Fontes principais', 'fontes', 'json', true, 2, true, 1.4),
  ('historico_processos', 'Historico de processos', 'integridade', 'json', true, 1, true, 1.5),
  ('noticias_relevantes', 'Noticias relevantes', 'noticias', 'json', true, 1, false, 1.0),
  ('cargos_atuais', 'Cargos atuais', 'mandato', 'json', true, 1, true, 1.1),
  ('patrimonio_declared', 'Patrimonio declarado', 'patrimonio', 'json', true, 1, true, 1.3),
  ('redes_sociais', 'Redes sociais', 'perfil', 'json', true, 1, false, 0.9),
  ('idade', 'Idade', 'identidade', 'text', true, 1, false, 0.8),
  ('naturalidade', 'Naturalidade', 'identidade', 'text', true, 1, false, 0.8),
  ('ideologia', 'Ideologia estimada', 'perfil', 'text', true, 1, false, 0.8),
  ('historico', 'Historico factual', 'perfil', 'json', true, 1, false, 1.0),
  ('cargos_politicos', 'Cargos politicos', 'mandato', 'json', true, 1, true, 1.1),
  ('filiacao', 'Filiacao', 'mandato', 'json', true, 1, true, 1.0),
  ('desempenho_eleitoral', 'Desempenho eleitoral', 'mandato', 'json', true, 1, true, 1.2),
  ('empresas_ligadas', 'Empresas ligadas', 'integridade', 'json', true, 1, true, 1.2),
  ('doacoes_recebidas', 'Doacoes recebidas', 'integridade', 'json', true, 1, true, 1.2),
  ('familiares_ligados', 'Familiares ligados', 'integridade', 'json', true, 1, true, 1.1),
  ('contratos_publicos', 'Contratos publicos', 'integridade', 'json', true, 1, true, 1.3),
  ('licitacoes', 'Licitacoes', 'integridade', 'json', true, 1, true, 1.3),
  ('historico_trabalho', 'Historico de trabalho', 'perfil', 'json', true, 1, false, 1.0),
  ('movimentacoes_financeiras_suspeitas', 'Movimentacoes financeiras suspeitas', 'integridade', 'json', true, 1, true, 1.5),
  ('votacoes_comportamento', 'Votacoes e comportamento', 'mandato', 'json', true, 1, false, 1.1),
  ('historico_processos_investigacoes', 'Historico de processos e investigacoes', 'integridade', 'json', true, 1, true, 1.5),
  ('processos', 'Processos', 'integridade', 'json', true, 1, true, 1.5),
  ('uso_verba_publica', 'Uso de verba publica', 'integridade', 'json', true, 1, true, 1.3),
  ('privilegios_regalias', 'Privilegios e regalias', 'integridade', 'json', true, 1, false, 1.0),
  ('analise_noticias_escandalos', 'Analise de noticias e escandalos', 'noticias', 'json', true, 1, false, 1.0),
  ('ultimas_10_noticias', 'Ultimas 10 noticias', 'noticias', 'json', true, 1, false, 1.0),
  ('fontes_estruturadas', 'Fontes estruturadas', 'fontes', 'json', true, 2, true, 1.4),
  ('score_confiabilidade_publico', 'Score publico consolidado', 'score', 'number', true, 1, false, 1.5)
ON CONFLICT (field_key) DO NOTHING;

INSERT INTO source_catalog (
  source_key,
  source_name,
  source_type,
  base_url,
  reliability_weight,
  source_tier,
  is_primary_for_identity,
  is_primary_for_legal,
  is_primary_for_news,
  is_discovery_only
)
VALUES
  ('tse', 'Tribunal Superior Eleitoral', 'official', 'https://www.tse.jus.br/', 1.00, 'A', true, false, false, false),
  ('camara', 'Camara dos Deputados', 'official', 'https://dadosabertos.camara.leg.br/', 1.00, 'A', true, false, false, false),
  ('senado', 'Senado Federal', 'official', 'https://legis.senado.leg.br/dadosabertos/', 1.00, 'A', true, false, false, false),
  ('stf', 'Supremo Tribunal Federal', 'official', 'https://www.stf.jus.br/', 1.00, 'A', false, true, false, false),
  ('stj', 'Superior Tribunal de Justica', 'official', 'https://www.stj.jus.br/', 1.00, 'A', false, true, false, false),
  ('cgu', 'Controladoria-Geral da Uniao', 'official', 'https://www.gov.br/cgu/', 0.98, 'A', false, true, false, false),
  ('tcu', 'Tribunal de Contas da Uniao', 'official', 'https://portal.tcu.gov.br/', 0.98, 'A', false, true, false, false),
  ('gov_br', 'Gov.br', 'official', 'https://www.gov.br/', 0.95, 'A', true, false, false, false),
  ('prefeitura', 'Portal oficial municipal', 'official', NULL, 0.95, 'A', true, false, false, false),
  ('g1', 'G1', 'news', 'https://g1.globo.com/', 0.82, 'C', false, false, true, false),
  ('folha', 'Folha de S.Paulo', 'news', 'https://www.folha.uol.com.br/', 0.82, 'C', false, false, true, false),
  ('estadao', 'Estadao', 'news', 'https://www.estadao.com.br/', 0.80, 'C', false, false, true, false),
  ('cnn_brasil', 'CNN Brasil', 'news', 'https://www.cnnbrasil.com.br/', 0.76, 'C', false, false, true, false),
  ('sbt_news', 'SBT News', 'news', 'https://sbtnews.sbt.com.br/', 0.74, 'C', false, false, true, false),
  ('band_news', 'Band News', 'news', 'https://www.band.uol.com.br/bandnews-fm', 0.74, 'C', false, false, true, false),
  ('veja', 'Veja', 'news', 'https://veja.abril.com.br/', 0.70, 'C', false, false, true, false),
  ('wikipedia', 'Wikipedia', 'editorial', 'https://pt.wikipedia.org/', 0.35, 'D', false, false, false, false),
  ('google_search', 'Google Search', 'discovery', 'https://www.google.com/', 0.10, 'E', false, false, false, true)
ON CONFLICT (source_key) DO UPDATE SET
  source_name = EXCLUDED.source_name,
  source_type = EXCLUDED.source_type,
  base_url = EXCLUDED.base_url,
  reliability_weight = EXCLUDED.reliability_weight,
  source_tier = EXCLUDED.source_tier,
  is_primary_for_identity = EXCLUDED.is_primary_for_identity,
  is_primary_for_legal = EXCLUDED.is_primary_for_legal,
  is_primary_for_news = EXCLUDED.is_primary_for_news,
  is_discovery_only = EXCLUDED.is_discovery_only,
  is_active = TRUE;

-- Engagement Features (Fase 2)
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  cpf TEXT UNIQUE,
  birth_date TEXT,
  city TEXT,
  state CHAR(2),
  role TEXT DEFAULT 'user', -- 'user', 'admin'
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS cpf_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_cpf_hash_unique ON users(cpf_hash) WHERE cpf_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expiry ON user_sessions(expires_at);

CREATE TABLE IF NOT EXISTS comments (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL, -- 'politician', 'vote', 'scandal'
  target_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reactions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL, -- 'politician', 'vote', 'scandal', 'comment'
  target_id TEXT NOT NULL,
  type TEXT NOT NULL, -- 'like' or 'dislike'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, target_type, target_id)
);

CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_reactions_target ON reactions(target_type, target_id);

-- Integridade e Risco Judicial (Fase 3.3)
CREATE TABLE IF NOT EXISTS politician_legal_events (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  case_number TEXT, -- Numero do processo
  court_name TEXT, -- Tribunal / Instância 
  event_type TEXT NOT NULL, -- 'PROCESSO', 'CONDENACAO', 'ABSOLVICAO', 'FICHA_LIMPA'
  status TEXT, -- Status atual (Transitado em Julgado, Em andamento)
  summary TEXT NOT NULL, -- TL;DR do evento legal
  severity_score DECIMAL(3,2) DEFAULT 0.0, -- Gravidade para cálculo de ranking (0 a 1)
  source_name TEXT, -- SICONFI, DataJud, Portal Transparência
  source_url TEXT,
  metadata_json JSONB DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(politician_id, case_number)
);

CREATE INDEX IF NOT EXISTS idx_legal_events_politician ON politician_legal_events(politician_id);
CREATE INDEX IF NOT EXISTS idx_legal_events_type ON politician_legal_events(event_type);

-- Legislative Matters (Fase 1 - Votações)
ALTER TABLE politician_legal_events ADD COLUMN IF NOT EXISTS source_name TEXT;
ALTER TABLE politician_legal_events ADD COLUMN IF NOT EXISTS metadata_json JSONB DEFAULT '{}'::jsonb;
ALTER TABLE politician_legal_events ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ;
ALTER TABLE politician_legal_events ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE UNIQUE INDEX IF NOT EXISTS idx_legal_events_person_case ON politician_legal_events(politician_id, case_number);

CREATE TABLE IF NOT EXISTS public_contracts (
  pncp_id TEXT PRIMARY KEY,
  organization_cnpj TEXT NOT NULL,
  organization_name TEXT NOT NULL,
  supplier_cnpj TEXT,
  supplier_name TEXT NOT NULL,
  supplier_type TEXT NOT NULL,
  contract_object TEXT NOT NULL,
  initial_value NUMERIC(18,2),
  global_value NUMERIC(18,2),
  state TEXT,
  city TEXT,
  publication_date DATE NOT NULL,
  signing_date DATE,
  start_date DATE,
  end_date DATE,
  source_updated_at TEXT NOT NULL,
  source_url TEXT NOT NULL,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_public_contracts_supplier ON public_contracts(supplier_cnpj);
CREATE INDEX IF NOT EXISTS idx_public_contracts_publication ON public_contracts(publication_date DESC);

-- Legislative Matters (Fase 1 - Votações)
CREATE TABLE IF NOT EXISTS legislative_matters (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  external_id TEXT NOT NULL,
  house TEXT NOT NULL,
  matter_type TEXT NOT NULL,
  matter_number TEXT NOT NULL,
  matter_year TEXT,
  summary TEXT,
  presentation_date TIMESTAMPTZ,
  current_status TEXT,
  current_organ TEXT,
  authors JSONB, -- list of author objects
  source_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(house, external_id)
);

CREATE TABLE IF NOT EXISTS legislative_votes (
  id BIGSERIAL PRIMARY KEY,
  matter_id BIGINT NOT NULL REFERENCES legislative_matters(id) ON DELETE CASCADE,
  politician_id BIGINT REFERENCES politicians(id) ON DELETE SET NULL, -- Se houver match com um politico da base
  voter_name TEXT NOT NULL,
  vote_choice TEXT NOT NULL, -- SIM, NAO, ABSTENCAO, etc
  voted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(matter_id, voter_name)
);

ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS external_vote_id TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS source_url TEXT;
-- Votações nominais: identificação oficial do votante, partido/UF na data do
-- voto, rótulo bruto da fonte, presença apenas quando declarada pela fonte,
-- descrição/resultado/órgão da votação e data da coleta (cobertura).
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS voter_external_id TEXT;
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS party_acronym TEXT;
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS vote_label_raw TEXT;
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS presence TEXT;
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS voting_description TEXT;
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS voting_result TEXT;
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS organ TEXT;
ALTER TABLE legislative_votes ADD COLUMN IF NOT EXISTS collected_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_legislative_votes_politician ON legislative_votes(politician_id, voted_at DESC);
CREATE INDEX IF NOT EXISTS idx_legislative_votes_voted_at ON legislative_votes(voted_at DESC);
CREATE INDEX IF NOT EXISTS idx_legislative_votes_matter_event ON legislative_votes(matter_id, external_vote_id);
ALTER TABLE legislative_votes DROP CONSTRAINT IF EXISTS legislative_votes_matter_id_voter_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_legislative_votes_event_voter ON legislative_votes(matter_id, external_vote_id, voter_name);

DROP TRIGGER IF EXISTS trg_matters_set_updated_at ON legislative_matters;
CREATE TRIGGER trg_matters_set_updated_at
BEFORE UPDATE ON legislative_matters
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_users_set_updated_at ON users;
CREATE TRIGGER trg_users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_comments_set_updated_at ON comments;
CREATE TRIGGER trg_comments_set_updated_at
BEFORE UPDATE ON comments
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- Scandals & CPIs (Fase 4)
CREATE TABLE IF NOT EXISTS scandals (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT,
  status TEXT DEFAULT 'investigacao', -- 'investigacao', 'julgamento', 'encerrado'
  involved_value TEXT,
  involved_orgs TEXT[],
  summary_30s TEXT,
  explanation_simple TEXT,
  explanation_detailed TEXT,
  explanation_technical TEXT,
  confirmed_facts TEXT[],
  under_investigation TEXT[],
  political_narratives TEXT[],
  timeline_json JSONB DEFAULT '[]'::jsonb,
  involved_entities_json JSONB DEFAULT '[]'::jsonb,
  votes_json JSONB DEFAULT '[]'::jsonb,
  documents_json JSONB DEFAULT '[]'::jsonb,
  glossary_json JSONB DEFAULT '{}'::jsonb,
  changes_today TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scandal_ingestion_runs (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL,
  status TEXT NOT NULL,
  search_indexed BOOLEAN NOT NULL DEFAULT false,
  graph_synced BOOLEAN NOT NULL DEFAULT false,
  artifact_stored BOOLEAN NOT NULL DEFAULT false,
  entities_total INTEGER NOT NULL DEFAULT 0,
  documents_total INTEGER NOT NULL DEFAULT 0,
  timeline_total INTEGER NOT NULL DEFAULT 0,
  graph_nodes_total INTEGER NOT NULL DEFAULT 0,
  graph_links_total INTEGER NOT NULL DEFAULT 0,
  money_flow_total INTEGER NOT NULL DEFAULT 0,
  warnings_json JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scandal_ingestion_runs_slug_created_at ON scandal_ingestion_runs(slug, created_at DESC);

CREATE TABLE IF NOT EXISTS scandal_editorial_queue (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  severity TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(slug, item_type, item_id)
);

CREATE INDEX IF NOT EXISTS idx_scandal_editorial_queue_slug ON scandal_editorial_queue(slug);
CREATE INDEX IF NOT EXISTS idx_scandal_editorial_queue_item_type ON scandal_editorial_queue(item_type);

CREATE TABLE IF NOT EXISTS scandal_geo_points (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL,
  flow_id TEXT NOT NULL,
  route_id TEXT NOT NULL,
  role TEXT NOT NULL,
  label TEXT NOT NULL,
  city TEXT,
  state TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  confidence TEXT NOT NULL DEFAULT 'estimated',
  geocoder TEXT NOT NULL DEFAULT 'heuristic',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(slug, route_id)
);

CREATE INDEX IF NOT EXISTS idx_scandal_geo_points_slug_flow ON scandal_geo_points(slug, flow_id);

CREATE TABLE IF NOT EXISTS scandal_learning_progress (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL,
  user_id TEXT NOT NULL,
  track TEXT NOT NULL DEFAULT 'iniciante',
  checkpoints_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  score_best INTEGER NOT NULL DEFAULT 0,
  score_last INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(slug, user_id)
);

CREATE INDEX IF NOT EXISTS idx_scandal_learning_progress_slug_user ON scandal_learning_progress(slug, user_id);

-- Automation and Job Tracking (Fase 1/Admin)
CREATE TABLE IF NOT EXISTS automation_jobs (
  id TEXT PRIMARY KEY, -- ex: 'camara-federal', 'datajud-cnj'
  name TEXT NOT NULL,
  job_type TEXT NOT NULL, -- 'API', 'Scraper', 'IA', 'ETL'
  status TEXT NOT NULL DEFAULT 'idle', -- 'online', 'idle', 'processing', 'error'
  description TEXT,
  last_run_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  success_rate INTEGER DEFAULT 100,
  progress_percent INTEGER DEFAULT 0,
  last_error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Popular dados iniciais dos robôs
INSERT INTO automation_jobs (id, name, job_type, description, status)
VALUES
  ('camara', 'Câmara Federal', 'API', 'Sincronização de mandatos e votações', 'online'),
  ('senado', 'Senado Federal', 'API', 'Dados parlamentares e cargos', 'online'),
  ('regional_economy', 'Radar Economia (SICONFI)', 'API', 'Gastos estaduais do Tesouro Nacional', 'idle'),
  ('tse', 'TSE / Eleições', 'ETL', 'Bases 2022/2024 (Patrimônio/Doações)', 'idle'),
  ('datajud', 'DataJud CNJ', 'Scraper', 'Processos judiciais e varredura de CPF', 'idle'),
  ('news', 'News Monitor IA', 'IA', 'Monitoramento semântico de escândalos', 'online'),
  ('pncp', 'PNCP Contratos', 'API', 'Licitações e contratos assinados', 'error')
ON CONFLICT (id) DO NOTHING;

UPDATE automation_jobs SET description = 'Metadados de processos com vínculo oficial previamente verificado' WHERE id='datajud';
UPDATE automation_jobs SET status='idle',success_rate=NULL WHERE last_run_at IS NULL AND id IN ('camara','senado','news','tse','regional_economy');

DROP TRIGGER IF EXISTS trg_automation_jobs_set_updated_at ON automation_jobs;
CREATE TRIGGER trg_automation_jobs_set_updated_at
BEFORE UPDATE ON automation_jobs
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- System Events/Logs for Admin UI
CREATE TABLE IF NOT EXISTS system_logs (
  id BIGSERIAL PRIMARY KEY,
  level TEXT NOT NULL, -- 'INFO', 'WARN', 'ERROR', 'JOBS', 'IA'
  category TEXT NOT NULL, -- 'DB', 'API', 'AUTH', 'SYNC'
  message TEXT NOT NULL,
  metadata_json JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_system_logs_created_at ON system_logs(created_at DESC);

-- Registros operacionais são gravados por execuções reais, não pela migração.

-- Notificações e Alertas (Fase 6)
CREATE TABLE IF NOT EXISTS alert_subscriptions (
  id BIGSERIAL PRIMARY KEY,
  user_email TEXT NOT NULL,
  target_id TEXT NOT NULL, -- slug do politico ou tag
  target_type TEXT NOT NULL, -- 'politician', 'scandal', 'state'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_email, target_id, target_type)
);

CREATE TABLE IF NOT EXISTS user_alerts (
  id BIGSERIAL PRIMARY KEY,
  subscription_id BIGINT REFERENCES alert_subscriptions(id) ON DELETE CASCADE,
  user_email TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alert_subscriptions_email ON alert_subscriptions(user_email);
CREATE INDEX IF NOT EXISTS idx_user_alerts_email ON user_alerts(user_email);

-- Periodic official snapshots: preserve exact imported coverage and paginate observations.
CREATE TABLE IF NOT EXISTS politician_official_snapshots (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT NOT NULL REFERENCES politicians(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('expenses','attendance','work')),
  period INTEGER NOT NULL,
  source_urls JSONB NOT NULL,
  metadata_json JSONB NOT NULL,
  records_json JSONB NOT NULL,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(politician_id,kind,period)
);

ALTER TABLE indicadores_economicos ADD COLUMN IF NOT EXISTS metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE TABLE IF NOT EXISTS economic_policy_reports (
 id BIGSERIAL PRIMARY KEY,
 report_date DATE NOT NULL,
 method_version TEXT NOT NULL,
 input_hash TEXT NOT NULL,
 inputs_json JSONB NOT NULL,
 report_json JSONB NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(report_date,method_version)
);

CREATE TABLE IF NOT EXISTS remuneration_records (
 id BIGSERIAL PRIMARY KEY,
 period CHAR(7) NOT NULL CHECK (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
 sphere TEXT NOT NULL CHECK (sphere IN ('executivo','legislativo','judiciario','ministerio_publico')),
 organization TEXT NOT NULL,
 person_name TEXT NOT NULL,
 role_title TEXT NOT NULL DEFAULT '',
 gross_cents BIGINT NOT NULL CHECK (gross_cents >= 0),
 indemnity_cents BIGINT NOT NULL DEFAULT 0 CHECK (indemnity_cents >= 0),
 source_url TEXT NOT NULL,
 source_sha256 TEXT NOT NULL,
 collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(period, organization, person_name, role_title)
);
CREATE INDEX IF NOT EXISTS remuneration_records_period_idx ON remuneration_records(period);

CREATE TABLE IF NOT EXISTS dossier_exports (
 id BIGSERIAL PRIMARY KEY,
 title TEXT NOT NULL,
 payload_json JSONB NOT NULL,
 payload_sha256 TEXT NOT NULL,
 pdf_sha256 TEXT NOT NULL,
 pdf_bytes BYTEA NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dossier_dispatches (
 id BIGSERIAL PRIMARY KEY,
 dossier_id BIGINT NOT NULL REFERENCES dossier_exports(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK (channel IN ('email','whatsapp')),
 recipient_masked TEXT NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('enviado','nao_configurado','falhou')),
 detail TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS companies (
 cnpj_basico CHAR(8) PRIMARY KEY,
 legal_name TEXT NOT NULL,
 source_url TEXT NOT NULL,
 source_sha256 TEXT NOT NULL,
 collected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS company_partners (
 id BIGSERIAL PRIMARY KEY,
 cnpj_basico CHAR(8) NOT NULL REFERENCES companies(cnpj_basico) ON DELETE CASCADE,
 partner_name TEXT NOT NULL,
 masked_cpf TEXT NOT NULL DEFAULT '',
 qualification TEXT NOT NULL DEFAULT '',
 entry_date DATE,
 UNIQUE(cnpj_basico, partner_name, masked_cpf, qualification)
);
CREATE INDEX IF NOT EXISTS company_partners_name_idx ON company_partners(partner_name);

-- Apenas correspondências pela regra conservadora (nome + seis dígitos centrais + candidato único).
-- Guarda o hash do CPF do candidato, não o CPF.
CREATE TABLE IF NOT EXISTS politician_company_links (
 id BIGSERIAL PRIMARY KEY,
 candidate_cpf_hash TEXT NOT NULL,
 candidate_name TEXT NOT NULL,
 election_year INTEGER NOT NULL,
 partner_id BIGINT NOT NULL REFERENCES company_partners(id) ON DELETE CASCADE,
 match_status TEXT NOT NULL CHECK (match_status = 'vinculo_provavel'),
 rule TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(candidate_cpf_hash, partner_id)
);
CREATE TABLE IF NOT EXISTS siconfi_rreo_lines (
 ibge_code INTEGER NOT NULL,
 uf CHAR(2) NOT NULL,
 exercicio INTEGER NOT NULL,
 periodo INTEGER NOT NULL CHECK (periodo BETWEEN 1 AND 6),
 anexo TEXT NOT NULL,
 rotulo TEXT NOT NULL DEFAULT '',
 coluna TEXT NOT NULL,
 cod_conta TEXT NOT NULL,
 conta TEXT NOT NULL,
 valor NUMERIC(20,2),
 collected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS siconfi_rreo_lines_key_idx ON siconfi_rreo_lines(ibge_code, exercicio, periodo, anexo);

CREATE TABLE IF NOT EXISTS siconfi_rreo_batches (
 ibge_code INTEGER NOT NULL,
 exercicio INTEGER NOT NULL,
 periodo INTEGER NOT NULL,
 anexo TEXT NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('ok','vazio','erro')),
 line_count INTEGER NOT NULL DEFAULT 0,
 detail TEXT NOT NULL DEFAULT '',
 collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (ibge_code, exercicio, periodo, anexo)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS settings_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at ON password_reset_tokens (expires_at);
-- Gastos com dinheiro público (camada oficial). Categorias nunca somadas entre si;
-- estrutura do órgão (is_structure) nunca é gasto pessoal. Sem fonte oficial, sem número.
CREATE TABLE IF NOT EXISTS politician_public_spending (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT REFERENCES politicians(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('person', 'organization')),
  subject_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'remuneracao', 'cota_parlamentar', 'diarias_viagens',
    'cartao_corporativo', 'estrutura_gabinete', 'eventos_viagens_orgao'
  )),
  is_structure BOOLEAN NOT NULL DEFAULT FALSE,
  amount_cents BIGINT NOT NULL,
  period TEXT NOT NULL CHECK (period ~ '^[0-9]{4}(-[0-9]{2})?$'),
  payer_organization TEXT NOT NULL,
  description TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL CHECK (source_url LIKE 'https://%'),
  limitation TEXT,
  record_count INTEGER NOT NULL DEFAULT 1,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subject_type, subject_name, category, period, payer_organization, source_url)
);
CREATE INDEX IF NOT EXISTS idx_public_spending_politician
  ON politician_public_spending(politician_id, category, period);
CREATE INDEX IF NOT EXISTS idx_public_spending_subject
  ON politician_public_spending(subject_type, subject_name, period);

-- Lacunas honestas: sigilo, sem fonte, chave de API, não aplicável, aguardando importação.
CREATE TABLE IF NOT EXISTS politician_public_spending_gaps (
  id BIGSERIAL PRIMARY KEY,
  politician_id BIGINT REFERENCES politicians(id) ON DELETE CASCADE,
  subject_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'remuneracao', 'cota_parlamentar', 'diarias_viagens',
    'cartao_corporativo', 'estrutura_gabinete', 'eventos_viagens_orgao'
  )),
  reason TEXT NOT NULL CHECK (reason IN (
    'sigilo', 'sem_fonte', 'chave_api', 'nao_aplicavel', 'aguardando_importacao'
  )),
  description TEXT NOT NULL,
  source_name TEXT,
  source_url TEXT CHECK (source_url IS NULL OR source_url LIKE 'https://%'),
  sealed_amount_cents BIGINT,
  sealed_record_count INTEGER,
  period TEXT,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (subject_name, category, reason, period, source_url)
);
CREATE INDEX IF NOT EXISTS idx_public_spending_gaps_politician
  ON politician_public_spending_gaps(politician_id, category);

-- Blog automatizado de notícias: rascunho nasce em revisão; publicação só
-- com gate editorial (revisor + data registrados no JSONB do post).
CREATE TABLE IF NOT EXISTS blog_posts (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('rascunho', 'em_revisao', 'publicado', 'rejeitado')),
  category TEXT NOT NULL CHECK (category IN (
    'politica', 'economia', 'cidade', 'contratos', 'escandalos-monitoramento'
  )),
  source_hash TEXT NOT NULL UNIQUE,
  post JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_blog_posts_status_category
  ON blog_posts(status, category, created_at DESC);

CREATE TABLE IF NOT EXISTS blog_collection_runs (
  id BIGSERIAL PRIMARY KEY,
  report JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Lista 5, item 17: relatório de importação consultável no admin.
-- Cada importador registra linhas lidas/inseridas/atualizadas/rejeitadas,
-- duração e desfecho via withImportReport (server/lista5/rodada4).
-- error_code é código sanitizado, nunca mensagem crua de provedor.
CREATE TABLE IF NOT EXISTS import_reports (
  id BIGSERIAL PRIMARY KEY,
  importer TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ok', 'partial', 'error')),
  rows_read BIGINT NOT NULL DEFAULT 0 CHECK (rows_read >= 0),
  rows_inserted BIGINT NOT NULL DEFAULT 0 CHECK (rows_inserted >= 0),
  rows_updated BIGINT NOT NULL DEFAULT 0 CHECK (rows_updated >= 0),
  rows_rejected BIGINT NOT NULL DEFAULT 0 CHECK (rows_rejected >= 0),
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ NOT NULL,
  duration_ms BIGINT NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  error_code TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (finished_at >= started_at)
);
CREATE INDEX IF NOT EXISTS idx_import_reports_importer_finished
  ON import_reports(importer, finished_at DESC);
CREATE INDEX IF NOT EXISTS idx_import_reports_finished
  ON import_reports(finished_at DESC);

-- Segurança rodada 2 (2026-12-13): verificação de e-mail, 2FA TOTP
-- (desligado por padrão; só liga no setup confirmado do admin) e
-- códigos de recuperação. Tokens/códigos guardados só como SHA-256;
-- segredo TOTP cifrado AES-256-GCM (chave no ambiente, nunca no banco).
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_secret_encrypted TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_expires_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_counter BIGINT NOT NULL DEFAULT -1;

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id
  ON email_verification_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_expires_at
  ON email_verification_tokens (expires_at);

CREATE TABLE IF NOT EXISTS user_recovery_codes (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_recovery_codes_user_id
  ON user_recovery_codes (user_id);

-- Backend completo pré-Coolify (2026-12-13): persistência Postgres das
-- filas que só existiam em memória (alertas internos, correção cidadã,
-- zeladoria, newsletter/outbox) e do tracker de promessas. O payload
-- JSONB guarda o objeto de domínio já validado (trilha append-only
-- incluída); status/slug/usuário são colunas para a fila ser consultável.
-- Nada aqui publica sozinho: toda fila nasce pendente e só muda por
-- decisão de revisor admin registrada na trilha do payload.
-- Nomes rodada3_* são os que a exclusão LGPD (accountSecurity.ts) já
-- apaga; usuario_id é TEXT porque o resolver de sessão devolve string.
CREATE TABLE IF NOT EXISTS rodada3_assinaturas_alerta (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  alvo_tipo TEXT NOT NULL CHECK (alvo_tipo IN ('politico', 'cidade')),
  alvo_ref TEXT NOT NULL,
  alvo_rotulo TEXT NOT NULL,
  canal TEXT NOT NULL DEFAULT 'interno' CHECK (canal = 'interno'),
  status TEXT NOT NULL CHECK (status IN ('ativa', 'pausada', 'cancelada')),
  opt_in_em TIMESTAMPTZ NOT NULL,
  opt_out_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rodada3_assinaturas_usuario
  ON rodada3_assinaturas_alerta (usuario_id, status);
CREATE INDEX IF NOT EXISTS idx_rodada3_assinaturas_alvo
  ON rodada3_assinaturas_alerta (alvo_tipo, alvo_ref) WHERE status = 'ativa';

CREATE TABLE IF NOT EXISTS rodada3_outbox_notificacoes (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  assinatura_id TEXT NOT NULL REFERENCES rodada3_assinaturas_alerta(id) ON DELETE CASCADE,
  evento_id TEXT NOT NULL,
  alvo JSONB NOT NULL,
  titulo TEXT NOT NULL,
  ocorrido_em TIMESTAMPTZ NOT NULL,
  href TEXT,
  status TEXT NOT NULL CHECK (status IN ('pendente-interna', 'lida')),
  envio_externo TEXT NOT NULL DEFAULT 'nenhum' CHECK (envio_externo = 'nenhum'),
  chave_deduplicacao TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rodada3_outbox_usuario
  ON rodada3_outbox_notificacoes (usuario_id, created_at DESC);

CREATE TABLE IF NOT EXISTS citizen_corrections (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN (
    'pendente', 'em_revisao', 'aceita', 'rejeitada', 'precisa_mais_prova'
  )),
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_citizen_corrections_status
  ON citizen_corrections (status, created_at);

CREATE TABLE IF NOT EXISTS zeladoria_reports (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN (
    'pendente', 'em_revisao', 'aprovado_para_encaminhamento',
    'rejeitado', 'precisa_mais_info'
  )),
  codigo_ibge TEXT NOT NULL,
  categoria TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_zeladoria_reports_status
  ON zeladoria_reports (status, created_at);

-- Newsletter: e-mail é dado pessoal e fica só nesta tabela (rotas admin
-- expõem apenas a versão mascarada). Outbox é LOCAL por desenho: canal
-- externo não existe até provedor + double opt-in serem aprovados.
CREATE TABLE IF NOT EXISTS newsletter_subscriptions (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  cidade TEXT NOT NULL,
  cidade_norm TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ativa', 'descadastrada')),
  consentimento JSONB NOT NULL,
  descadastrado_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (email, cidade_norm)
);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscriptions_cidade
  ON newsletter_subscriptions (cidade_norm, status);

CREATE TABLE IF NOT EXISTS newsletter_outbox (
  chave_dedup TEXT PRIMARY KEY,
  edicao_id TEXT NOT NULL,
  assinatura_id TEXT NOT NULL REFERENCES newsletter_subscriptions(id) ON DELETE CASCADE,
  destinatario_mascarado TEXT NOT NULL,
  cidade TEXT NOT NULL,
  canal TEXT NOT NULL DEFAULT 'local' CHECK (canal = 'local'),
  status TEXT NOT NULL DEFAULT 'na_fila_local' CHECK (status = 'na_fila_local'),
  enfileirado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_newsletter_outbox_edicao
  ON newsletter_outbox (edicao_id, enfileirado_em DESC);

CREATE TABLE IF NOT EXISTS politician_promises (
  id TEXT PRIMARY KEY,
  politico_slug TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN (
    'registrada', 'em_andamento', 'cumprida', 'parcialmente_cumprida',
    'nao_cumprida', 'abandonada_declarada', 'sem_evidencia_suficiente'
  )),
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_politician_promises_slug
  ON politician_promises (politico_slug, created_at);

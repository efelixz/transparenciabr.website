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
  source_priority INTEGER DEFAULT 100,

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
  ('redes_sociais', 'Redes sociais', 'perfil', 'json', true, 1, false, 0.9)
ON CONFLICT (field_key) DO NOTHING;

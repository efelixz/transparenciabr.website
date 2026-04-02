/**
 * Migrations e setup do banco para sistema de Score
 * Execute com: npm run migrate:scoring
 */

export const SCORING_SCHEMA_ADDITIONS = `
-- Tabela de histórico de scores (para auditoria)
CREATE TABLE IF NOT EXISTS politician_score_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  politician_slug TEXT NOT NULL,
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
  calculation_version TEXT,
  calculated_at TEXT NOT NULL,
  calculation_audit_json TEXT,
  FOREIGN KEY(politician_slug) REFERENCES politicians(slug)
);

-- Tabela de auditoria detalhada
CREATE TABLE IF NOT EXISTS score_calculation_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  politician_slug TEXT NOT NULL,
  execution_id TEXT UNIQUE,
  
  -- Componentes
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
  
  -- Score final
  score_final_bruto REAL,
  score_final INTEGER,
  score_confidence REAL,
  
  -- Ajustes
  cap_applied INTEGER,
  cap_reason TEXT,
  cap_value INTEGER,
  critical_missing_penalty INTEGER,
  partial_penalty INTEGER,
  official_bonus INTEGER,
  
  -- Metadata
  fields_total INTEGER,
  fields_with_data INTEGER,
  calculation_version TEXT,
  calculated_at TEXT NOT NULL,
  
  FOREIGN KEY(politician_slug) REFERENCES politicians(slug)
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_politician_score_history_slug ON politician_score_history(politician_slug);
CREATE INDEX IF NOT EXISTS idx_politician_score_history_date ON politician_score_history(calculated_at);
CREATE INDEX IF NOT EXISTS idx_score_calculation_audit_slug ON score_calculation_audit(politician_slug);
CREATE INDEX IF NOT EXISTS idx_score_calculation_audit_date ON score_calculation_audit(calculated_at);
`;

const POLITICIAN_SCORE_COLUMNS = [
  ["score_final", "INTEGER DEFAULT NULL"],
  ["score_final_bruto", "INTEGER DEFAULT NULL"],
  ["coverage_score", "INTEGER DEFAULT NULL"],
  ["source_quality_score", "INTEGER DEFAULT NULL"],
  ["evidence_score", "INTEGER DEFAULT NULL"],
  ["integrity_risk_score", "INTEGER DEFAULT NULL"],
  ["score_confidence", "INTEGER DEFAULT NULL"],
  ["score_band", "TEXT DEFAULT 'media'"],
  ["confidence_band", "TEXT DEFAULT 'media'"],
  ["score_label", "TEXT DEFAULT 'parcialmente_confirmada'"],
  ["critical_missing_count", "INTEGER DEFAULT 0"],
  ["partial_count", "INTEGER DEFAULT 0"],
  ["score_calculation_version", "TEXT DEFAULT 'v1.0.0'"],
  ["score_calculated_at", "TEXT DEFAULT NULL"],
] as const;

function getExistingPoliticianColumns(db: any): Set<string> {
  const rows = db.prepare("PRAGMA table_info(politicians)").all() as Array<{ name: string }>;
  return new Set(rows.map((row) => row.name));
}

// Função para aplicar migrations
export function applyScoringSchemaMigrations(db: any): void {
  try {
    const existingColumns = getExistingPoliticianColumns(db);

    for (const [columnName, columnDefinition] of POLITICIAN_SCORE_COLUMNS) {
      if (!existingColumns.has(columnName)) {
        db.exec(`ALTER TABLE politicians ADD COLUMN ${columnName} ${columnDefinition}`);
      }
    }

    db.exec(`
${SCORING_SCHEMA_ADDITIONS}
`);

    console.log("✓ Schema de scoring aplicado com sucesso");
  } catch (error) {
    console.error("Erro ao aplicar schema de scoring:", error);
    throw error;
  }
}

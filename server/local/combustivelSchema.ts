/**
 * Mesma SQL de combustivelSchema.sql, embutida para o importador aplicar o
 * schema sem depender de o arquivo .sql ser copiado para o bundle do servidor.
 * combustivelSchema.spec.ts lê o .sql e falha se os dois textos divergirem —
 * edite o .sql e regenere esta constante (ou edite os dois igual).
 */
export const COMBUSTIVEL_SCHEMA_SQL = `-- Preços de combustíveis ANP (SHPC) agregados por município/semana.
-- Arquivo próprio da camada local: NÃO é aplicado por server/postgres/migrate.ts
-- (que lê só server/postgres/schema.sql). Quem aplica é o importador
-- (garantirSchemaCombustivel em server/local/combustivelRepositorio.ts, que usa
-- a mesma SQL embutida em combustivelSchema.ts; um teste garante que os dois
-- textos não divergem) ou o coordenador, ao integrar em schema.sql.
-- Idempotente: pode rodar quantas vezes for preciso.

CREATE TABLE IF NOT EXISTS anp_combustivel_municipio_semana (
  uf CHAR(2) NOT NULL,
  municipio_ibge_id INTEGER NOT NULL CHECK (municipio_ibge_id BETWEEN 1000000 AND 9999999),
  municipio_nome_ibge TEXT NOT NULL,
  -- Nome IBGE normalizado (sem acento, minúsculas) para a rota casar ?city=
  -- sem depender da extensão unaccent.
  municipio_nome_normalizado TEXT NOT NULL,
  -- Nome como veio no CSV da ANP (maiúsculas, em geral sem acento), p/ auditoria.
  municipio_nome_anp TEXT NOT NULL,
  produto TEXT NOT NULL,
  unidade TEXT NOT NULL,
  -- Segunda-feira da semana de coleta.
  semana_inicio DATE NOT NULL,
  -- Nº de coletas da amostra da ANP naquele município/semana (não é censo).
  coletas INTEGER NOT NULL CHECK (coletas > 0),
  preco_medio NUMERIC(12, 4) NOT NULL CHECK (preco_medio > 0),
  preco_minimo NUMERIC(12, 4) NOT NULL CHECK (preco_minimo > 0),
  preco_maximo NUMERIC(12, 4) NOT NULL CHECK (preco_maximo >= preco_minimo),
  primeira_coleta DATE NOT NULL,
  ultima_coleta DATE NOT NULL,
  arquivo_url TEXT NOT NULL,
  coletado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (municipio_ibge_id, produto, unidade, semana_inicio)
);

CREATE INDEX IF NOT EXISTS anp_combustivel_uf_produto_semana_idx
  ON anp_combustivel_municipio_semana (uf, produto, unidade, semana_inicio DESC);

CREATE INDEX IF NOT EXISTS anp_combustivel_nome_normalizado_idx
  ON anp_combustivel_municipio_semana (uf, municipio_nome_normalizado);

-- Auditoria de cada arquivo importado: hash do bruto, contagens e os
-- municípios que não casaram com o IBGE (vão para relatório, nunca para a UI).
CREATE TABLE IF NOT EXISTS anp_combustivel_importacao (
  id BIGSERIAL PRIMARY KEY,
  arquivo_url TEXT NOT NULL,
  sha256 TEXT,
  bytes BIGINT,
  linhas_lidas INTEGER,
  linhas_descartadas INTEGER,
  agregados INTEGER,
  agregados_casados INTEGER,
  nao_casados JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('ok', 'parcial', 'erro')),
  erro TEXT,
  iniciado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  concluido_em TIMESTAMPTZ
);

-- Aliases revisados manualmente: nome ANP que não casa por normalização
-- (grafia divergente) -> código IBGE. Só entra linha com revisão humana e
-- nota dizendo por quê; o importador nunca cria alias sozinho.
CREATE TABLE IF NOT EXISTS anp_municipio_alias (
  uf CHAR(2) NOT NULL,
  nome_anp_normalizado TEXT NOT NULL,
  municipio_ibge_id INTEGER NOT NULL CHECK (municipio_ibge_id BETWEEN 1000000 AND 9999999),
  municipio_nome_ibge TEXT NOT NULL,
  nota TEXT NOT NULL,
  revisado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (uf, nome_anp_normalizado)
);

-- Alias revisado manualmente (verificado em 2026-12-12 nas duas fontes):
-- ANP grafa "SANTANA DO LIVRAMENTO" (RS); IBGE Localidades grafa
-- "Sant'Ana do Livramento" (4317103). Foi o único nome não casado entre os
-- 4.683 agregados do arquivo gasolina/etanol das últimas 4 semanas.
INSERT INTO anp_municipio_alias (uf, nome_anp_normalizado, municipio_ibge_id, municipio_nome_ibge, nota)
VALUES ('RS', 'santana do livramento', 4317103, 'Sant''Ana do Livramento',
        'ANP: SANTANA DO LIVRAMENTO; IBGE Localidades: Sant''Ana do Livramento (4317103). Verificado em 2026-12-12.')
ON CONFLICT (uf, nome_anp_normalizado) DO NOTHING;`;

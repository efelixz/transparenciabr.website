-- Rodada 3 (itens 11–15) — schema sugerido p/ o coordenador aplicar via
-- migração própria. NÃO executado por esta frente (sem banco de produção).
-- Princípio: fonte oficial e data-base são colunas NOT NULL; lacuna é
-- ausência de linha + estado explícito na API, nunca valor zero inventado.

CREATE TABLE IF NOT EXISTS rodada3_ministros (
  tribunal TEXT NOT NULL CHECK (tribunal IN ('STF', 'STJ')),
  nome TEXT NOT NULL,
  cargo TEXT NOT NULL CHECK (cargo IN ('presidente', 'vice-presidente', 'decano', 'ministro')),
  posse_em DATE,
  fonte_nome TEXT NOT NULL,
  fonte_url TEXT NOT NULL,
  coletado_em DATE NOT NULL,
  PRIMARY KEY (tribunal, nome)
);

CREATE TABLE IF NOT EXISTS rodada3_decisoes_relevantes (
  tribunal TEXT NOT NULL CHECK (tribunal IN ('STF', 'STJ')),
  classe TEXT NOT NULL,
  numero TEXT NOT NULL,
  relator TEXT,
  data_julgamento DATE NOT NULL,
  tema TEXT NOT NULL,
  resultado TEXT,
  criterio_relevancia TEXT NOT NULL,
  criterio_detalhe TEXT,
  fonte_nome TEXT NOT NULL,
  fonte_url TEXT NOT NULL,
  coletado_em DATE NOT NULL,
  PRIMARY KEY (tribunal, classe, numero)
);

-- Custo de ESTRUTURA: sem coluna de pessoa, por desenho (item 11).
CREATE TABLE IF NOT EXISTS rodada3_custo_estrutura_tribunal (
  tribunal TEXT NOT NULL CHECK (tribunal IN ('STF', 'STJ')),
  periodo_inicio DATE NOT NULL,
  periodo_fim DATE NOT NULL,
  periodo_rotulo TEXT NOT NULL,
  valor NUMERIC NOT NULL CHECK (valor >= 0),
  escopo TEXT NOT NULL,
  fonte_nome TEXT NOT NULL,
  fonte_url TEXT NOT NULL,
  coletado_em DATE NOT NULL,
  PRIMARY KEY (tribunal, periodo_inicio, periodo_fim, escopo)
);

CREATE TABLE IF NOT EXISTS rodada3_auditorias (
  id TEXT PRIMARY KEY,
  orgao_auditor TEXT NOT NULL CHECK (orgao_auditor IN ('TCU', 'CGU')),
  numero TEXT NOT NULL,
  titulo TEXT NOT NULL,
  orgao_auditado TEXT NOT NULL,
  gestor_nome TEXT,
  gestor_cargo TEXT,
  gestor_vinculo_no_documento BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN
    ('em-andamento', 'relatorio-publicado', 'recomendacoes-em-monitoramento', 'encerrada', 'julgada')),
  achados_resumo TEXT,
  contraditorio_status TEXT NOT NULL CHECK (contraditorio_status IN
    ('apresentado', 'aguardando', 'nao-localizado')),
  contraditorio_resumo TEXT,
  contraditorio_url TEXT,
  documento_titulo TEXT,
  documento_url TEXT,
  documento_data DATE,
  fonte_nome TEXT NOT NULL,
  fonte_url TEXT NOT NULL,
  coletado_em DATE NOT NULL,
  -- Gestor só com documento primário e vínculo no documento (item 12).
  CHECK (gestor_nome IS NULL OR (documento_url IS NOT NULL AND gestor_vinculo_no_documento)),
  CHECK (status <> 'julgada' OR documento_url IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS rodada3_obras_paradas (
  id_externo TEXT NOT NULL,
  fonte_nome TEXT NOT NULL,
  nome TEXT NOT NULL,
  municipio_nome TEXT NOT NULL,
  uf CHAR(2) NOT NULL,
  orgao_contratante TEXT NOT NULL,
  executor TEXT,
  situacao TEXT NOT NULL CHECK (situacao IN ('paralisada', 'inacabada')),
  data_base DATE NOT NULL,
  data_paralisacao DATE,
  motivo_paralisacao TEXT,
  valor_previsto NUMERIC CHECK (valor_previsto >= 0),
  valor_pago NUMERIC CHECK (valor_pago >= 0),
  percentual_executado NUMERIC CHECK (percentual_executado BETWEEN 0 AND 100),
  -- "Falta" só publicado pela fonte, com fonte própria (item 13).
  valor_falta_publicado NUMERIC CHECK (valor_falta_publicado >= 0),
  valor_falta_fonte_url TEXT,
  fonte_url TEXT NOT NULL,
  coletado_em DATE NOT NULL,
  CHECK (valor_falta_publicado IS NULL OR valor_falta_fonte_url IS NOT NULL),
  PRIMARY KEY (fonte_nome, id_externo, data_base)
);

CREATE TABLE IF NOT EXISTS rodada3_indicadores_cidade (
  codigo_ibge CHAR(7) NOT NULL,
  municipio_nome TEXT NOT NULL,
  uf CHAR(2) NOT NULL,
  area TEXT NOT NULL CHECK (area IN ('saude', 'educacao', 'seguranca')),
  indicador_id TEXT NOT NULL,
  indicador_nome TEXT NOT NULL,
  ano INTEGER NOT NULL,
  valor NUMERIC NOT NULL,
  unidade TEXT NOT NULL,
  definicao TEXT NOT NULL,
  orgao TEXT NOT NULL CHECK (orgao IN ('DataSUS', 'INEP', 'MJ', 'IBGE')),
  fonte_nome TEXT NOT NULL,
  fonte_url TEXT NOT NULL,
  coletado_em DATE NOT NULL,
  PRIMARY KEY (codigo_ibge, indicador_id, ano)
);

-- Item 15: alertas internos. Sem coluna de e-mail/telefone: nenhum envio
-- externo nesta rodada; canal externo futuro exige opt-in próprio.
CREATE TABLE IF NOT EXISTS rodada3_assinaturas_alerta (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  alvo_tipo TEXT NOT NULL CHECK (alvo_tipo IN ('politico', 'cidade')),
  alvo_ref_id TEXT NOT NULL,
  alvo_rotulo TEXT NOT NULL,
  canal TEXT NOT NULL DEFAULT 'interno' CHECK (canal = 'interno'),
  status TEXT NOT NULL CHECK (status IN ('ativa', 'pausada', 'cancelada')),
  opt_in_em TIMESTAMPTZ NOT NULL,
  opt_out_em TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS rodada3_outbox_notificacoes (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  assinatura_id TEXT NOT NULL REFERENCES rodada3_assinaturas_alerta (id),
  evento_id TEXT NOT NULL,
  alvo_tipo TEXT NOT NULL,
  alvo_ref_id TEXT NOT NULL,
  titulo TEXT NOT NULL,
  ocorrido_em TIMESTAMPTZ NOT NULL,
  href TEXT,
  status TEXT NOT NULL CHECK (status IN ('pendente-interna', 'lida')),
  envio_externo TEXT NOT NULL DEFAULT 'nenhum' CHECK (envio_externo = 'nenhum'),
  chave_deduplicacao TEXT NOT NULL UNIQUE,
  criada_em TIMESTAMPTZ NOT NULL
);

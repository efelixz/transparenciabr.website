# Sistema de Enriquecimento Agressivo de Dossiês de Políticos

## Visão Geral

Sistema automático e agressivo que preenche campos de políticos através de múltiplas estratégias de busca, validação e consolidação de dados de fontes públicas e confiáveis.

## Arquitetura

O sistema é dividido em 4 camadas:

### 1. **Fontes de Dados** (`dossier-sources.ts`)
Integração com múltiplas fontes:
- **Oficiais**: Câmara dos Deputados, Senado, TSE, Receita Federal
- **Estruturadas**: Wikidata, Wikipedia
- **Web**: DuckDuckGo, busca em domínios específicos (redes sociais)

### 2. **Resolvedor de Campos** (`dossier-field-resolver.ts`)
Cascata progressiva de 4 estratégias:
1. **Banco Local** - Verifica valor já existente
2. **Aliases** - Busca variações do nome em registros existentes
3. **Fuzzy Match** - Busca registros com nomes similares (Levenshtein distance)
4. **Extração Semântica** - Usa regex para extrair dados de campos textuais

### 3. **Validação e Scoring** (`dossier-validation.ts`)
- **FieldValidator**: Valida cada campo contra regras específicas
- **AnomalyDetector**: Detecta inconsistências nos dados
- **IntegrityScoreCalculator**: Calcula score geral de integridade (0-1)

### 4. **Enriquecedor Principal** (`dossier-enricher.ts`)
Orquestra todo o processo:
- Busca em múltiplas estratégias locais
- Busca em fontes externas
- Valida resultados
- Persiste no banco com log de tentativas

## API Endpoints

### Enriquecer um Político
```bash
POST /api/dossier/enrich/:slug

Exemplo:
POST /api/dossier/enrich/joao-silva-sp-123
```

**Resposta:**
```json
{
  "success": true,
  "data": {
    "slug": "joao-silva-sp-123",
    "fieldsEnriched": 5,
    "fieldsTotal": 12,
    "completionBefore": 0.58,
    "completionAfter": 0.75,
    "integrityScoreBefore": {
      "overallScore": 0.62,
      "integrityLevel": "medio"
    },
    "integrityScoreAfter": {
      "overallScore": 0.78,
      "integrityLevel": "alto"
    },
    "logs": [
      {
        "field": "email",
        "originalValue": null,
        "newValue": "joao@camara.leg.br",
        "confidence": 0.95,
        "method": "api",
        "success": true
      }
    ],
    "duration": 2345
  }
}
```

### Enriquecer em Lote
```bash
POST /api/dossier/enrich-batch

Body:
{
  "slugs": ["slug1", "slug2", "slug3"],
  "concurrent": 3
}
```

**Resposta:**
```json
{
  "success": true,
  "stats": {
    "totalProcessed": 3,
    "enrichedCount": 3,
    "totalFieldsEnriched": 15,
    "averageCompletionGain": 0.18,
    "averageIntegrityGain": 0.15,
    "totalDuration": 7500
  },
  "results": [...]
}
```

### Enriquecer Todos
```bash
POST /api/dossier/enrich-all
```

Inicia processamento em background para todos os políticos.

### Status de Preenchimento
```bash
GET /api/dossier/field-status
```

**Resposta:**
```json
{
  "success": true,
  "data": [
    {
      "field": "email",
      "total": 500,
      "filled": 450,
      "percentage": 90.0
    }
  ],
  "summary": {
    "totalFields": 15,
    "completedFields": 8,
    "averageCompletion": "75.33"
  }
}
```

### Histórico de Tentativas
```bash
GET /api/dossier/attempts/:slug
```

**Resposta:**
```json
{
  "success": true,
  "slug": "joao-silva-sp-123",
  "attempts": [
    {
      "field": "email",
      "query": "email",
      "source": "camara_api",
      "method": "api",
      "result_status": "preenchido",
      "confidence": 0.95
    }
  ],
  "summary": {
    "totalAttempts": 12,
    "successCount": 10,
    "errorCount": 2,
    "averageConfidence": 0.82
  }
}
```

## Campos Obrigatórios para Enriquecimento

```javascript
[
  // Identificação
  'full_name',
  'email',
  'website',

  // Dados pessoais
  'data_nascimento',        // birth date
  'naturalidade_municipio', // birthplace municipality
  'naturalidade_estado',    // birthplace state
  'sexo_genero',           // gender
  'estado_civil',          // marital status

  // Dados públicos
  'id_wikidata',
  'id_camara',
  'id_senado'
]
```

## Campos Adicionais (Buscados se Vazios)

- `instagram_url`
- `facebook_url`
- `x_twitter_url`
- `youtube_url`
- `tiktok_url`
- `biography`

## Validação e Regras

O sistema valida cada campo contra regras específicas:

| Campo | Regra | Confiança |
|-------|-------|-----------|
| email | Formato RFC 5322 | 0.95 |
| telefone | (XX) XXXXX-XXXX ou +55... | 0.90 |
| cpf | Validação de dígito verificador | 0.98 |
| data | DD/MM/YYYY e idade > 18 | 0.95 |
| url | Protocolo https:// válido | 0.90 |
| estado (UF) | 27 UFs brasileiras | 0.98 |
| partido | 2-4 caracteres | 0.85 |

## Detecção de Anomalias

O sistema detecta:
- Discrepância entre data de nascimento e idade
- URLs de foto inválidas
- Sigla de partido sem nome
- Patrimônio muito elevado sem fonte
- Datas em ordem ilógica (início > fim)

## Score de Integridade

**Cálculo:**
```
score = (validação × 0.7) + (taxaAcertos × 0.2) - (anomalias × 0.05)
```

**Níveis:**
- `alto`: score > 0.8
- `medio`: score 0.5-0.8
- `baixo`: score < 0.5

## Exemplo de Uso via cURL

```bash
# Enriquecer um político
curl -X POST http://localhost:5173/api/dossier/enrich/joao-silva-sp-123

# Enriquecer em lote
curl -X POST http://localhost:5173/api/dossier/enrich-batch \
  -H "Content-Type: application/json" \
  -d '{
    "slugs": ["slug1", "slug2", "slug3"],
    "concurrent": 3
  }'

# Ver status de preenchimento
curl http://localhost:5173/api/dossier/field-status

# Ver tentativas
curl http://localhost:5173/api/dossier/attempts/joao-silva-sp-123
```

## Fluxo de Enriquecimento para um Campo

```
1. Verifica banco local
   └─ Encontrado? SIM → Usa com confiança 0.99
   
2. Tenta aliases/variações
   └─ Encontrado? SIM → Usa com confiança 0.65
   
3. Busca fuzzy (Levenshtein)
   └─ Encontrado? SIM → Usa com confiança baseada em distância
   
4. Extração semântica
   └─ Encontrado? SIM → Usa com confiança 0.6

5. Se não encontrou (confiança < 0.7):
   ├─ Busca Câmara API
   ├─ Busca Senado API
   ├─ Busca TSE
   ├─ Busca Wikidata
   ├─ Busca Wikipedia
   └─ Busca redes sociais

6. Valida resultado
   └─ Passa validação? SIM → Persiste no banco

7. Log de tentativas
   └─ Registra em politician_field_attempts
```

## Tabelas de Banco de Dados

### `politician_field_values`
Armazena valores consolidados de campos:
```sql
- politician_slug: Slug do político
- field_key: Nome do campo
- field_label: Label do campo
- field_value_json: Valor em JSON
- source_name: Nome da fonte
- source_url: URL da fonte
- source_type: Tipo de fonte
- verification_status: confirmado | parcial | nao_verificado
- confidence: Score de confiança (0-1)
```

### `politician_field_attempts`
Histórico completo de todas as tentativas:
```sql
- politician_slug: Slug do político
- field_key: Nome do campo
- query_text: Texto da consulta
- source_name: Nome da fonte
- method: Método de busca
- result_status: preenchido | vazio | rejeitado | erro
- detail: Detalhes do resultado
- confidence: Score de confiança
```

## Performance

- **Por político**: ~2-5 segundos (local + externas)
- **Batch concorrente**: 3 políticos simultâneos
- **Todos os políticos**: Processa em background

## Configuração

Nenhuma configuração necessária. O sistema usa funcionamento automático com:
- Timeout de 10s por requisição HTTP
- Cache em memória de resultados
- Retry automático em falhas de rede

## Limitações Conhecidas

1. **TSE API**: Pode não estar disponível para todos os CPFs
2. **Wikidata/Wikipedia**: Apenas em português
3. **Redes Sociais**: Apenas busca por domínio, não validação real
4. **Rate Limiting**: Alguns endpoints podem ter limite de requisições

## Próxarios Passos

- [ ] Integração com Google Custom Search
- [ ] Scraping de páginas oficiais com Puppeteer
- [ ] Machine Learning para detecção de confiança
- [ ] Cache distribuído com Redis
- [ ] WebSocket para progresso em tempo real

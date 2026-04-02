# Guia de Implementação - Sistema de Enriquecimento

## Como Funciona

O sistema usa uma abordagem em cascata para encontrar dados públicos dos políticos:

```
┌─────────────────────────────────────────────────────────────┐
│  Enriquecedor de Dossiês Agressivo                          │
└─────────────────────────────────────────────────────────────┘
              │
              ▼
    ┌─────────────────┐
    │ Campo vazio?    │
    └────┬────────────┘
         │ SIM
         ▼
   ┌───────────────────────────────────────────────────────┐
   │ ESTRATÉGIA 1: Banco Local                            │
   │  └─ Verifica se já existe na base                    │
   │     Confiança: 0.99 ✓                                │
   └────┬──────────────────────────────────────────────────┘
        │ Não encontrado
        ▼
   ┌───────────────────────────────────────────────────────┐
   │ ESTRATÉGIA 2: Aliases                                │
   │  └─ Busca variações do nome                          │
   │     Confiança: 0.65 ✓                                │
   └────┬──────────────────────────────────────────────────┘
        │ Não encontrado
        ▼
   ┌───────────────────────────────────────────────────────┐
   │ ESTRATÉGIA 3: Fuzzy Match                            │
   │  └─ Nomes similares (Levenshtein distance)           │
   │     Confiança: 0.4-0.9 ✓                             │
   └────┬──────────────────────────────────────────────────┘
        │ Não encontrado
        ▼
   ┌───────────────────────────────────────────────────────┐
   │ ESTRATÉGIA 4: Extração Semântica                     │
   │  └─ Regex em campos de texto                         │
   │     Confiança: 0.6 ✓                                 │
   └────┬──────────────────────────────────────────────────┘
        │ Não encontrado OU confiança < 0.7
        ▼
   ┌───────────────────────────────────────────────────────┐
   │ FONTES EXTERNAS (em paralelo)                         │
   ├───────────────────────────────────────────────────────┤
   │ ├─ Câmara dos Deputados API (0.95)                   │
   │ ├─ Senado Brasil API (0.95)                          │
   │ ├─ TSE (Tribunal Superior Eleitoral) (0.98)          │
   │ ├─ Wikidata (0.85)                                   │
   │ ├─ Wikipedia PT (0.70)                               │
   │ └─ Busca Web / Redes Sociais (0.20-0.50)            │
   └────┬──────────────────────────────────────────────────┘
        │ Melhor resultado encontrado
        ▼
   ┌───────────────────────────────────────────────────────┐
   │ VALIDAÇÃO                                             │
   │  ├─ Formato (email, telefone, data)                  │
   │  ├─ Regras de negócio (CPF, UF)                      │
   │  └─ Detecção de anomalias                            │
   └────┬──────────────────────────────────────────────────┘
        │ Válido?
        ▼
   ┌───────────────────────────────────────────────────────┐
   │ PERSISTÊNCIA                                          │
   │  ├─ Atualiza registro principal                       │
   │  └─ Log completo de tentativas                       │
   └───────────────────────────────────────────────────────┘
```

## Campos Enriquecidos por Prioridade

### Priority 1: Identificação (Crítica)
- `full_name` - Nome completo
- `email` - Email de contato
- `website` - Site oficial

### Priority 2: Dados Pessoais (Alta)
- `data_nascimento` - Data de nascimento
- `naturalidade_municipio` - Município de origem
- `naturalidade_estado` - Estado de origem
- `sexo_genero` - Gênero
- `estado_civil` - Estado civil

### Priority 3: Identificadores (Alta)
- `id_wikidata` - ID Wikidata
- `id_camara` - ID Câmara
- `id_senado` - ID Senado

### Priority 4: Relacionamento (Média)
- `instagram_url` - Instagram
- `facebook_url` - Facebook
- `x_twitter_url` - Twitter/X
- `youtube_url` - YouTube
- `tiktok_url` - TikTok

### Priority 5: Contexto (Baixa)
- `biography` - Biografia

## Fonte de Dados por Campo

| Campo | Câmara | Senado | TSE | Wikidata | Wikipedia | Web | 
|-------|--------|--------|-----|----------|-----------|-----|
| email | ✓ | ✓ | - | - | - | - |
| website | ✓ | ✓ | - | - | - | ✓ |
| data_nascimento | - | - | ✓ | ✓ | ✓ | ✓ |
| naturalidade | - | - | ✓ | ✓ | ✓ | ✓ |
| genero | - | ✓ | ✓ | ✓ | ✓ | ✓ |
| instagram_url | - | - | - | - | - | ✓ |
| facebook_url | - | - | - | - | - | ✓ |
| youtube_url | - | - | - | - | - | ✓ |

## Exemplo: Enriquecendo "João Silva"

```javascript
// Entrada
{
  slug: "joao-silva-sp-123",
  display_name: "João Silva",
  full_name: null,
  email: null,
  website: null,
  data_nascimento: null,
  naturalidade_estado: "SP",
  instagram_url: null
}

// Processo

1. full_name
   ├─ Banco local: null
   ├─ Aliases: null
   ├─ Fuzzy: null
   ├─ Semântica: null
   └─ Câmara API: "João da Silva Santos" (conf: 0.95) ✓

2. email
   ├─ Banco local: null
   ├─ Aliases: null
   ├─ Fuzzy: null
   ├─ Semântica: null
   └─ Câmara API: "joao.silva@camara.leg.br" (conf: 0.95) ✓

3. data_nascimento
   ├─ Banco local: null
   ├─ Aliases: null
   ├─ Fuzzy: null
   ├─ Semântica: null
   ├─ TSE: "1968-05-15" (conf: 0.98) ✓
   └─ [não checa outras fontes]

4. instagram_url
   ├─ Banco local: null
   ├─ ... (todas negativas localmente)
   └─ Web Search: "https://instagram.com/joao_silva_sp" (conf: 0.25)
      └─ Validação falha (confiança baixa)

// Saída
{
  ... (anterior),
  full_name: "João da Silva Santos",
  email: "joao.silva@camara.leg.br",
  website: null,
  data_nascimento: "1968-05-15",
  naturalidade_estado: "SP",
  instagram_url: null  // Rejeitado por confiança baixa
}

// Estatísticas
- Campos enriquecidos: 3/6
- Completude: 58% → 83%
- Tempo: 2.4 segundos
```

## Configuração de Threshold de Confiança

```javascript
// dossier-enricher.ts
const CONFIDENCE_THRESHOLDS = {
  email: 0.90,           // Email precisa alta confiança
  phone: 0.85,
  data_nascimento: 0.85,
  social_media: 0.65,    // Redes sociais podem ser menos rigorosas
  default: 0.70
};
```

## Performance e Otimizações

### Cache Estratégico
```javascript
// Resultados de busca são cacheados por 1 hora
sourceCache.set(`${slug}-${field}`, result);
sourceCache.get(`${slug}-${field}`);
```

### Concorrência
```javascript
// Enrichecer lote com 3 políticos simultâneos
enricher.enrichBatch(slugs, /* concurrent */ 3)
```

### Timeout
```javascript
// Cada requisição HTTP tem timeout de 10 segundos
axios.create({ timeout: 10000 })
```

## Monitoramento e Logs

### Tabela `politician_field_attempts`
Registra cada tentativa de busca:
```sql
SELECT 
  politician_slug,
  field_key,
  COUNT(*) as attempts,
  SUM(CASE WHEN result_status = 'preenchido' THEN 1 ELSE 0 END) as successes,
  AVG(confidence) as avg_confidence
FROM politician_field_attempts
GROUP BY politician_slug, field_key
ORDER BY attempts DESC;
```

### Análise de Sucesso
```sql
SELECT 
  field_key,
  method,
  COUNT(*) as total,
  SUM(CASE WHEN result_status = 'preenchido' THEN 1 ELSE 0 END) as successful,
  ROUND(100.0 * SUM(CASE WHEN result_status = 'preenchido' THEN 1 ELSE 0 END) / COUNT(*), 1) as success_rate
FROM politician_field_attempts
GROUP BY field_key, method
ORDER BY success_rate DESC;
```

## Troubleshooting

### Campo não está sendo preenchido

1. **Verificar tentativas:**
   ```bash
   curl http://localhost:5173/api/dossier/attempts/slug
   ```

2. **Validar regra:**
   ```javascript
   const validation = FieldValidator.validate('email', 'test@test.com');
   console.log(validation.isValid); // false se não passa
   ```

3. **Debug semântica:**
   ```javascript
   const patterns = {email: [/[\w\.-]+@[\w\.-]+\.\w+/gi]};
   const match = text.match(patterns.email);
   ```

### Timeout em requisições externas

- Aumentar timeout em `dossier-sources.ts`
- Implementar retry logic
- Usar cache agressivo

### Falsos positivos na validação

- Revisar regras em `dossier-validation.ts`
- Aumentar threshold de confiança
- Adicionar regra de anomalia

## Next Steps

1. **Implementar** Google Custom Search para web mais precisa
2. **Integrar** Puppeteer para scraping de páginas oficiais
3. **Adicionar** Machine Learning para detectar confiança automaticamente
4. **Implementar** WebSocket para progresso em tempo real
5. **Otimizar** com cache distribuído (Redis)

## Checklist de Integração

- [x] Criar todas as 4 camadas do sistema
- [x] Integrar fontes oficiais brasileiras
- [x] Criar validação por tipo de campo
- [x] Criar detecção de anomalias
- [x] Integrar com rotas Express
- [x] Criar documentação completa
- [ ] Criar testes unitários
- [ ] Criar testes de integração
- [ ] Deploy em produção
- [ ] Monitorar qualidade dos dados

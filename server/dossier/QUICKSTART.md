# Quick Start - Enriquecimento de Dossiês

## Instalação e Setup (1 minuto)

O sistema já está integrado! Apenas certifique-se de que o servidor está rodando:

```bash
# Terminal 1: Inicie o servidor
pnpm dev

# O servidor estará em http://localhost:5173
```

## Uso Rápido (5 minutos)

### 1. Verificar Status de Preenchimento

```bash
curl http://localhost:5173/api/dossier/field-status | jq

# Saída mostra percentual de preenchimento por campo
# Exemplo:
# {
#   "field": "email",
#   "total": 500,
#   "filled": 450,
#   "percentage": 90.0
# }
```

### 2. Enriquecer Um Político

```bash
# Primeiro, encontre um slug válido
curl http://localhost:5173/api/politicos?pageSize=1 | jq '.items[0].slug'

# Depois enriqueça
curl -X POST http://localhost:5173/api/dossier/enrich/SLUG_AQUI

# Exemplo:
curl -X POST http://localhost:5173/api/dossier/enrich/joao-silva-sp-123
```

### 3. Enriquecer Lote

```bash
curl -X POST http://localhost:5173/api/dossier/enrich-batch \
  -H "Content-Type: application/json" \
  -d '{
    "slugs": ["slug1", "slug2", "slug3"],
    "concurrent": 2
  }'
```

### 4. Ver Tentativas de Enriquecimento

```bash
curl http://localhost:5173/api/dossier/attempts/SLUG_AQUI | jq
```

### 5. Enriquecer Todos (Background)

```bash
# Inicia processamento em background
curl -X POST http://localhost:5173/api/dossier/enrich-all

# Verifique o status periodicamente
curl http://localhost:5173/api/dossier/field-status
```

## Exemplos Práticos

### JavaScript/Node.js

```javascript
// Fetch um político e enriqueça
const slug = 'joao-silva-sp-123';

const response = await fetch(
  `http://localhost:5173/api/dossier/enrich/${slug}`,
  { method: 'POST' }
);

const result = await response.json();

console.log(`Campos enriquecidos: ${result.data.fieldsEnriched}`);
console.log(`Ganho de completude: ${((result.data.completionAfter - result.data.completionBefore) * 100).toFixed(1)}%`);

// Ver tentativas
const attemptsResponse = await fetch(
  `http://localhost:5173/api/dossier/attempts/${slug}`
);
const attempts = await attemptsResponse.json();
console.log(`Total de tentativas: ${attempts.summary.totalAttempts}`);
```

### Python

```python
import requests
import json

# Enriquecer um político
slug = 'joao-silva-sp-123'
response = requests.post(
    f'http://localhost:5173/api/dossier/enrich/{slug}'
)

data = response.json()
print(f"Sucesso: {data['success']}")
print(f"Campos enriquecidos: {data['data']['fieldsEnriched']}")

# Status dos campos
status_response = requests.get(
    'http://localhost:5173/api/dossier/field-status'
)
fields = status_response.json()['data']

for field in fields[:5]:
    percentage = field.get('percentage', 0)
    print(f"{field['field']}: {percentage}%")
```

### TypeScript/React

```typescript
// Componente React para enriquecer político
import { useState } from 'react';

export function EnrichPolitician({ slug }: { slug: string }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  async function enrich() {
    setLoading(true);
    try {
      const response = await fetch(
        `/api/dossier/enrich/${slug}`,
        { method: 'POST' }
      );
      const data = await response.json();
      setResult(data.data);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button onClick={enrich} disabled={loading}>
        {loading ? 'Enriquecendo...' : 'Enriquecer Dossiê'}
      </button>
      
      {result && (
        <div>
          <h3>Resultado</h3>
          <p>Campos: {result.fieldsEnriched}/{result.fieldsTotal}</p>
          <p>Ganho: {((result.completionAfter - result.completionBefore) * 100).toFixed(1)}%</p>
        </div>
      )}
    </div>
  );
}
```

## Interpretando Resultados

### Score de Confiança (0-1)

```
0.0-0.3   🔴 Rejeitado - Não confiável
0.3-0.5   🟠 Baixa     - Usar com cuidado
0.5-0.7   🟡 Média     - Geralmente confiável
0.7-0.9   🟢 Alta      - Muito confiável
0.9-1.0   ✅ Confirmado - Fonte oficial
```

### Métodos de Obtenção

| Método | Fonte | Confiança | Tempo |
|--------|-------|-----------|-------|
| `banco_local` | Dados já no sistema | 0.99 | <1ms |
| `alias` | Variações de nome | 0.65 | <10ms |
| `fuzzy` | Nomes similares | 0.4-0.9 | <100ms |
| `api` | Câmara, Senado, TSE | 0.95-0.98 | 1-2s |
| `html` | Wikipedia, web | 0.70 | 2-3s |

## Comando linha para Testes

```bash
# Instalar jq para formatar JSON (opcional)
# macOS: brew install jq
# Linux: sudo apt install jq
# Windows: choco install jq

# Ver campos com menor preenchimento
curl -s http://localhost:5173/api/dossier/field-status | \
  jq '.data | sort_by(.percentage) | .[0:5]'

# Ver tentativas mais recentes
curl -s http://localhost:5173/api/dossier/attempts/SLUG | \
  jq '.attempts | sort_by(.collected_at) | reverse | .[0:5]'

# Enriquecer com verbosidade
curl -X POST http://localhost:5173/api/dossier/enrich/SLUG -v
```

## Troubleshooting

### "Político não encontrado"
```bash
# Verifique se o slug existe
curl http://localhost:5173/api/politicos?search=nome
```

### "Erro 500 no enriquecimento"
```bash
# Verifique logs do servidor
# Pode ser schema diferente - add coluna se necessário
```

### Confiança é muito baixa
```bash
# Use web search em vez de API
# Ou aumente threshold em dossier-enricher.ts
```

### Demora muito tempo
```bash
# Reduza concurrent de 3 para 2
# Ou timeout de HTTP de 10 para 5 segundos
```

## Monitoramento

```bash
# Script para monitorar progresso
while true; do
  echo "=== $(date) ==="
  curl -s http://localhost:5173/api/dossier/field-status | \
    jq '.summary.averageCompletion'
  sleep 30
done
```

## Próximos Passos

1. **Validar Qualidade**: Verifique alguns registros enriquecidos manualmente
2. **Ajustar Thresholds**: Aumente/diminua confiança mínima se necessário
3. **Adicionar Campos**: Edite `REQUIRED_FIELDS` em `dossier-enricher.ts`
4. **Otimizar Performance**: Use caching ou processamento paralelo
5. **Integrar com UI**: Adicione um botão no painel de político

## Suporte

Se encontrar problemas:

1. Verifique `/api/dossier/attempts/:slug` para ver todas as tentativas
2. Inspecione `politician_field_attempts` table no SQLite
3. Ative logs adicionais em `dossier-enricher.ts`
4. Teste endpoint específico de fonte em `dossier-sources.ts`

## Dicas Profissionais

✅ **Do's:**
- Usar lotes de 1-5 políticos por vez
- Verificar tentativas antes de confiar em resultado
- Combinar múltiplas fontes para validação
- Logar todos os enriquecimentos para auditoria

❌ **Don'ts:**
- Não usar dados com confiança < 0.5 sem validação
- Não fazer requisições paralelas em excesso (limite a 3)
- Não ignorar anomalias detectadas
- Não atualizar manualmente se sistema puder enriquecer

---

Para documentação completa, veja [README.md](./README.md) e [IMPLEMENTATION_GUIDE.md](./IMPLEMENTATION_GUIDE.md)

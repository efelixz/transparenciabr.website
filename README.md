# TransBrasil

## Rodando em desenvolvimento

Este projeto roda frontend e backend em processos separados no desenvolvimento:

- Frontend (Vite): `http://localhost:8080`
- Backend (Express API): `http://localhost:3001`

O frontend usa proxy para `/api/*`, então os `fetch('/api/...')` continuam funcionando sem mudança no client.

```bash
corepack pnpm install
corepack pnpm dev
```

Depois disso, abra:

```text
http://localhost:8080
```

O backend fica disponível em porta própria, por exemplo:

```text
GET http://localhost:3001/api/ping
```

Endpoints úteis do módulo político:

```text
GET /api/politicos?activeOnly=true
GET /api/politicos/cobertura-exercicio
GET /api/politicos/cargos-em-exercicio?officeCode=vereador
```

## Observações

- O arquivo `client/pages/RadarRegional.tsx` precisa permanecer em UTF-8.
- O `vite.config.ts` usa `optimizeDeps.noDiscovery = true` para evitar travamentos e alto consumo de memória no `vite dev`.
- A cobertura de cargos eletivos em exercício ainda é parcial em volume total, mas já cobre todos os tipos de cargo: Câmara, Senado, TSE 2022 (presidência, governos estaduais, deputado estadual e distrital) e parte do municipal derivado do TSE 2024 já indexado.

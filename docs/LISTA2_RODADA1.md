# Lista 2 · Rodada 1 (itens 1–5) — 2026-12-12

Implementação local isolada, sem commit/push/deploy, sem banco de produção,
sem dado inventado. Código em `server/lista2/rodada1/` e
`client/components/lista2/rodada1/`. Nenhum arquivo compartilhado foi editado
(`server/index.ts`, `client/App.tsx`, `package.json` intactos por esta rodada).

Envelope de todas as rotas (mesmo contrato das rodadas anteriores):
`{ status: "ok"|"parcial"|"lacuna", fonte, fonteUrl, periodo, limitacoes,
lacunas, dados, coletadoEm }`. Sem loader ligado, a rota responde 200 com
`status: "lacuna"` explícita — nunca dado inventado, nunca 500. Parâmetro
inválido = 400; falha de loader/fonte = 502 genérico.

## Como integrar (coordenador)

```ts
// server/index.ts
import { registerLista2Rodada1Routes } from "./lista2/rodada1/routes";
registerLista2Rodada1Routes(app, {
  carregarVotos,               // votos nominais importados (Câmara/Senado)
  carregarContratosLocalidade, // public_contracts/PNCP, resolvendo ambiguidade
  carregarCandidatosTse,       // registro oficial TSE (DivulgaCandContas/dados abertos)
  carregarRreoAnexo02,         // fetchRreo de server/fiscal/siconfi.ts (annex "RREO-Anexo 02")
  carregarFolhaPublicada,      // folha nominal publicada por órgão oficial
  carregarContratos,           // public_contracts por supplier_cnpj
  carregarSancoes,             // CEIS/CNEP (CGU)
  carregarSocios,              // QSA/Receita Federal com fonte oficial
  teto,                        // opcional: { tetoCents, fonte, fonteUrl, vigencia }
});
```

Rotas: `GET /api/lista2/rodada1/pergunta?q=`,
`GET /api/lista2/rodada1/eleicao-2026?uf=SP&municipio=Campinas`,
`GET /api/lista2/rodada1/imposto?ano=&bimestre=&ibge=&esfera=E|M|U&coluna=&ente=`,
`GET /api/lista2/rodada1/folha/supersalarios?orgao=&periodo=AAAA-MM`,
`GET /api/lista2/rodada1/empresa/:cnpj`.

Componentes (apresentação, recebem o envelope): `BuscaNaturalResultado`,
`Eleicao2026`, `ParaOndeVaiImposto`, `Supersalarios`, `PerfilEmpresa` em
`client/components/lista2/rodada1/` (reusam `Lacunas`/`FonteLink`/`moeda` de
`client/components/rodada1/comum.tsx`).

## Item 1 — Busca em linguagem natural determinística
`buscaNatural.ts`: parser de padrões (sem IA) com 5 intenções fechadas —
votação de proposição ("quem votou contra a PEC 26/2026?"), contratos por
localidade ("quanto São Paulo gastou em contratos em 2025?"), imposto por
função, supersalários, empresa por CNPJ. Fora do escopo: lista o que sabe
responder. Localidade ambígua não calcula total; sem voto nominal importado,
lacuna declara que isso não significa ausência de voto. Resposta estruturada
com fonte, período e limitações. Lacuna: loaders de votos/contratos ainda não
ligados a dados importados.

## Item 2 — Modo Eleição 2026
`eleicao2026.ts`: cargos presidente (nacional) e governador/senador/dep.
federal/dep. estadual (por UF; sem UF, só presidente + lacuna). Calendário
oficial da Resolução TSE nº 23.760/2026, consultado na página do TSE em
2026-12-12: convenções 20/07–05/08/2026, registro até 15/08/2026, propaganda
desde 16/08/2026, 1º turno 04/10/2026, eventual 2º turno 25/10/2026. Antes
das convenções o loader nem é chamado e nenhuma lista é exibida. Candidato só
entra com `fonteUrl` do TSE (`.jus.br`), cargo e UF conferidos; pré-candidato
de imprensa é descartado e contado na lacuna. Lacuna: importador TSE 2026 e
resolução cidade→UF são do coordenador; em 2026-12-12 a fase já é
`pos_eleicao`, então o valor imediato é histórico/auditoria do pleito.

## Item 3 — Para onde vai seu imposto
`imposto.ts`: parser do RREO Anexo 02 (SICONFI/Tesouro, reusando
`server/fiscal/siconfi.ts`), despesa por função de governo (Portaria
42/1999). Fórmula exibida: de cada R$ 100, `100 × função ÷ total`, com o
total vindo da linha de total do anexo — nunca da soma das linhas (função +
subfunção duplicaria). Sem total: valores sem percentual. Limitação declarada:
é a despesa do ente na coluna escolhida, não "o imposto" individual; dado
declarado pelo ente. Lacuna: escolher ente/coluna padrão e ligar o fetch com
cache (a API do SICONFI é lenta).

## Item 4 — Folha / supersalários
`folha.ts`: só registro publicado em fonte oficial (host
`.gov.br/.jus.br/.leg.br/.mp.br/.tc.br`), saída construída campo a campo
(nome publicado, órgão, cargo, período, valores) — CPF/endereço do loader
nunca vazam. Teto parametrizado com fonte, reusando
`server/supersalary/ceiling.ts` (R$ 46.366,19, subsídio STF); sem URL/vigência
confirmadas, a lacuna cobra conferência no Diário Oficial. Acima do teto é
alerta de triagem (verbas indenizatórias/exceções decidem). Lacuna: coletor
de folha por órgão não existe ainda; órgão que não publica não aparece.

## Item 5 — Perfil da empresa contratada
`empresa.ts`: total e quebra por órgão a partir de contratos modelados
(PNCP), contrato sem valor fora do total (não é zero), sanções só CEIS/CNEP
com fonte oficial, sócios só com fonte oficial e sem documento. Regra de CNPJ
existente no repo seguida: PJ contratada exibe CNPJ integral
(`companyContracts.ts` exibe `supplier_cnpj`; `pncp.ts` grava null para PF —
CPF nunca exibido); aqui formatado `XX.XXX.XXX/XXXX-XX` e validado por
`normalizeCnpj` (dígitos verificadores). Sanção/sócio não consultados são
lacuna explícita, nunca "sem sanção/sem sócio". Lacuna: loaders PNCP por CNPJ
(cobertura curta conhecida), CEIS/CNEP e QSA a ligar.

## Evidência
- Testes próprios: 7 arquivos, **31 testes passando**
  (`npx vitest --run server/lista2/rodada1 client/components/lista2/rodada1`).
- Typecheck dos arquivos desta rodada (tsc isolado, strict): limpo. O
  `tsc` completo do repo não foi rodado por isolamento (outras rodadas
  editando em paralelo); rodar na integração.
- Pendência pós-deploy: ligar loaders a dados importados, verificar cada rota
  pública, confirmar teto vigente no DO e cobertura PNCP/CEIS antes de
  apresentar qualquer número ao cidadão.

# Quinta lista de 20 melhorias — resumo (2026-12-13, código local)

Rodada delegada por Jefferson ("você escolhe o que é melhor, faça 20
melhorias sem me perguntar"). Prioridade: corrigir os achados reais da
lista 4 e preparar o site para deploy/descoberta. Sem commit/push/deploy
nesta rodada; integração final fica com o coordenador principal. Código
local ≠ cobertura: nada aqui está no ar.

Detalhe por rodada: `LISTA5_RODADA1.md` … `LISTA5_RODADA4.md`.

## Números de bundle (medidos no build, gzip)

| Métrica | Antes | Depois | Orçamento |
|---|---|---|---|
| Carga inicial | 391.023 B | **155.681 B (−60%)** | ≤250.000 ✅ |
| Maior chunk | 160.537 B (graph-vendor) | 91.129 B (Economia, lazy) | ≤150.000 ✅ |
| Precache | 1.865 B | 1.865 B | ≤50.000 ✅ |
| icon-192 / icon-512 | 509.697 B cada (1024×1024) | 13.147 B / 109.949 B (tamanhos reais) | — |

Medição reproduzível: `npm run medir:bundle` após o build (sai com erro
fora do orçamento). Pendência: incluir no CI após o build.

## Rodada 1 — desempenho real (1–5)

1. Lazy-load por rota: só home+NotFound na carga inicial; explorador da
   home lazy com fallback de altura reservada.
2. Code-splitting corrigido (causa raiz: `manualChunks` por substring
   arrastava gráficos para a home) + orçamento medido e testado.
3. Ícones PWA nos tamanhos reais e recomprimidos; imagens com dimensões
   e lazy/async. Lacuna: fotos de políticos sem variante WebP.
4. Fonte Inter era baixada bloqueando a renderização e nunca usada:
   removida, visual idêntico, zero download.
5. Cache HTTP: asset com hash imutável 1 ano, HTML revalidando, API
   `no-store` por padrão.

## Rodada 2 — acessibilidade e mobile (6–10)

6. Contraste AA: `destructive` 3,58:1 → **5,32:1**; 27 pares de tokens
   testados ≥4,5:1 (medidos 4,94–17,74:1); fonte-raiz fixa → percentual.
   Lacuna: bordas <3:1 (decisão de design), cores fora dos tokens.
7. Um `h1` por página principal, testado em 19 páginas (inclui as novas
   ComoTrabalhamos/Cobertura, incluídas na integração).
8. Rótulos visíveis nos formulários sinalizados e foco visível;
   auditoria da lista 4: média 12 → 3 achados (falso positivo confirmado).
9. Alvos de toque ≥44px nas ações principais, verificados em teste.
10. Matriz responsiva: Playwright/Chromium indisponíveis neste ambiente —
    verificação estática automatizada em 7 larguras (320–1440px);
    **nenhum resultado visual afirmado**; última matriz visual válida é
    a de 2026-12-12 (143 combinações), anterior aos rótulos novos.
    WCAG não prometida: sem leitor de tela real.

## Rodada 3 — descoberta e confiança (11–15)

11. SEO por rota (título/descrição/canonical/OG/Twitter), `noindex` em
    conta/admin/dossiês/404. Lacunas: sem imagem OG 1200×630 (usa ícone
    512) e SPA sem SSR.
12. Sitemap com todas as rotas públicas + só posts publicados; robots.txt
    bloqueando conta/admin/dossiês/API (exceção API pública).
13. Schema.org Organization/WebSite/Article/FAQPage sem rating nem
    contato inventado (teste trava).
14. Página `/como-trabalhamos`: metodologia, fontes, gate editorial,
    correções e FAQ. Contato sem inventar — lacuna nomeada (caixas de
    e-mail publicadas não verificadas, domínio divergente).
15. Página `/cobertura` gerada do inventário real (16 módulos ×
    produção/código local/lacuna), com "código local não é cobertura"
    em destaque e data exibida.

## Rodada 4 — operação pós-deploy (16–20)

16. Health profundo: banco/Redis/worker/idade dos dados, degradado ≠
    fora do ar, sem vazar segredo; heartbeat do worker a cada 60s.
17. Relatório de importação: modelo + tabela + rota admin; nenhum
    importador real ligado por desenho.
18. Backup/restore com manifesto sha256 e travas anti-produção.
    **Lacuna honesta: ciclo real não executado** (sem Postgres/Docker
    aqui) — passo de staging documentado.
19. Logs JSON estruturados com request-id, sem dado pessoal, redação de
    credenciais testada.
20. Smoke pós-deploy executável (health, demo 404, auth 401, rotas),
    testado com mock e servidor local; **não rodado contra produção**.

## Validação do conjunto (integração)

- Typecheck limpo no repo inteiro.
- 133 testes passando no conjunto da lista 5 + áreas tocadas
  (12 arquivos), incluindo os novos de contraste/h1, SEO, sitemap,
  health, logs, importações, cache e orçamento de bundle.
- Build cliente+servidor OK; `medir:bundle` dentro do orçamento.
- Matriz responsiva visual não refeita (harness indisponível).

## Pendências

- Incluir `medir:bundle` no CI após o build; imagem OG 1200×630;
  conferência visual responsiva pós-integração; leitor de tela real.
- Deploy: migração (`import_reports`), `WORKER_HEARTBEAT_EXPECTED=true`
  após o 1º deploy com heartbeat, backup→restore real em staging e
  agendamento de backup, smoke contra a URL real, importadores adotando
  `withImportReport`, canal de contato real confirmado por Jefferson.
- Commit → push → deploy pela via combinada (pacote pelo PC de
  Jefferson), com segredos do Coolify/GitHub cadastrados direto por ele.

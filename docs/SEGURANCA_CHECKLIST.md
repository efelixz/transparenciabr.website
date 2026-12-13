# Checklist vivo de segurança — transparenciabr.website

Auditoria do próprio código em 2026-12-13 (4 frentes: auth/conta/admin,
injeção/conteúdo, rede/coletores/headers/PWA, dependências/segredos/config).
Método: cada achado corrigível foi provado com teste ofensivo local, corrigido
e ganhou teste de regressão. O que depende de produção, segredo ou decisão de
Jefferson está como pendente com ação exata — nunca como corrigido.

Status: ✅ corrigido e testado · ⏳ pendente de produção · 🧭 decisão de Jefferson

## Críticos e altos

| Item | Sev. | Status | Evidência / ação |
|---|---|---|---|
| Bypass total do gate admin por caixa alta na URL (`/api/INFRA/...` sem sessão) + IDOR em learning-progress | Crítica | ✅ | `server/security/authAudit.spec.ts`: 23/24 ataques passavam, 24/24 recusados. Case-sensitive routing + gate `/i` + `requireAdmin/requireUser` explícitos |
| Segredo real no histórico git publicado (`.env` de 2026-03/04 com chave Gemini em formato real e senha Postgres local) | Crítica | ⏳🧭 | Varredura dos 1.625 blobs: só esses hits. **Jefferson: revogar/rotacionar a chave no Google AI Studio e cadastrar a nova só no Coolify; trocar a senha se reutilizada; decidir reescrita de histórico (sem rotação, reescrever não resolve)** |
| Envenenamento do link de recuperação via header Host | Alta | ✅ | Base só de origem https configurada; produção não sobe sem `CORS_ORIGINS` https nem com demo data |
| XSS armazenado via `href="javascript:..."` de fonte externa/banco (~55 arquivos) | Alta | ✅ | `shared/safe-url.ts` + spec; link inválido perde o href, texto fica |
| ReDoS em parser RSS (320 KB = 6 s de CPU) + download sem teto | Alta | ✅ | Varredura linear + tetos (2 MB/200 itens) em blog, monitoramento, economia, harvest; regressão com timing |
| SSRF no pipeline de fotos (URL de índice externo buscada crua) | Alta | ✅ | `fetchSafeRemoteImage`; candidato interno recusado com 0 hits no servidor de prova |
| SSRF via `senadoClient.getService` (URL vinda do payload upstream) | Alta | ✅ | Allowlist `https://*.senado.leg.br:443` também em redirect; prova antes retornava o segredo interno, depois 0 hits |
| `officialRequest` seguia redirect para qualquer lugar, corpo sem teto (~10 importadores) | Alta | ✅ | URL e cada redirect validados como https público com DNS público; teto durante a leitura; credenciais removidas em redirect cross-host |
| Restore podia restaurar sobre produção (banco chama `transbrasil`, trava só olhava "prod") + senha em argv | Alta | ✅ | Destino precisa se declarar staging/homolog/test/dev ou loopback; recusa igual à produção; URL via ambiente |
| TLS sem verificação de certificado por padrão (Postgres/Redis) | Alta | ✅ | Default seguro; opt-out explícito e escopado. **Jefferson: se algum provedor usa certificado autoassinado fora do Heroku, definir `=false` explicitamente no Coolify ou a conexão falha fechada** |

## Médios corrigidos

| Item | Status | Evidência |
|---|---|---|
| CSRF: escrita com cookie sem Origin passava; login CSRF | ✅ | Recusa cross-site, Origin fora da allowlist, ou sem Origin com cookie; Bearer servidor-a-servidor segue |
| Recuperação de senha sem cooldown (inundação + invalidação do link legítimo) | ✅ | 1 e-mail/5min por endereço, fail-closed sem Redis em produção, resposta neutra sem latência reveladora |
| Força bruta distribuída sem teto por conta | ✅ | 25 falhas/15min por conta somando IPs (trade-off: trava a vítima 15min — revisável) |
| Cookie de sessão plantável por subdomínio | ✅ | `__Host-` em produção. **Efeito no deploy: sessões atuais caem, login de novo** |
| Injeção SPARQL pelo nome (Wikidata) | ✅ | Escape de literal + teste |
| Correção cidadã/zeladoria: crash por tipo, mass assignment, path traversal em foto | ✅ | Guards de tipo (422), whitelist de campos, referência opaca; `__proto__` não polui |
| CSV: fórmula após quebra/BOM, CPF embutido, coluna pessoal, header injection | ✅ | Prefixo após whitespace, máscara de CPF em qualquer posição, lista sensível ampliada, filename sanitizado |
| Curingas LIKE/ILIKE do usuário (`q=%` casava tudo) | ✅ | `escapeLikePattern` + `ESCAPE` nos 4 pontos |
| DNS rebinding e IPs embutidos (NAT64/Teredo/6to4→metadata) em imagem remota | ✅ | Parser IPv6 completo + DNS pinning + só porta padrão |
| Open redirect por Host forjado; redirect sem headers de segurança | ✅ | Helmet + Permissions-Policy antes do redirect; Location só para host da allowlist |
| RSS/ZIP/download de gastos com redirect cego e teto pós-leitura | ✅ | Validação https público por redirect, teto durante a leitura, timeout e limpeza de `.part` |
| Senha interpolada em URL no compose (senha com `@:/` quebrava) | ✅ | Campos discretos no compose e no client; teste com senha especial |
| Dependência vulnerável dev Windows (`cross-spawn` 7.0.6, GHSA crítica) | ✅ | Override para 7.1.2; OSV reconsultado limpo. Produção: zero CVE conhecido |
| Backup podia ser commitado (`backups/`, `*.dump` fora do gitignore) | ✅ | Ignores nos 3 arquivos, dump 0600 desde a criação, diretório 700 |
| `CPF_HASH_SECRET` curto/placeholder e senha default dentro da URL aceitos | ✅ | Mínimo 32 chars, placeholders recusados, senha default parseada da URL recusada |

## Baixos corrigidos

Identidade forjável em telemetria (só sessão); mass assignment em
register/login (`.strict()`); `birth_date`/`avatar_url` validados; 409 sem
confirmar qual dado colidiu; `trust proxy` configurável; foto remota com
magic bytes; ZIP bomb com guarda de tamanho declarado; ChartStyle sem
injeção; worker de enrichment com trava e log sem objeto cru; PWA recusando
`no-cache`/`Vary: Cookie`; CI com `permissions` mínimas, actions pinadas por
SHA e Dependabot semanal.

## Pendentes — produção e decisão (não fingidos)

| Sev. | Item | Ação exata |
|---|---|---|
| Crítica | Rotação da chave Gemini do histórico | Jefferson revoga no Google AI Studio, cadastra a nova só no Coolify; decide reescrita de histórico |
| Média | Env de produção precisa `CORS_ORIGINS=https://transparenciabr.website`, sem `ENABLE_DEMO_DATA`, `CPF_HASH_SECRET` ≥32 | Conferir no Coolify antes do deploy — senão o servidor recusa subir (de propósito) |
| Média | `TRUST_PROXY_HOPS` conforme topologia real | Confirmar no Coolify; se app exposto direto, `=0` |
| Média | Enumeração no cadastro (409 distingue já cadastrado) e sem verificação de e-mail | Decisão de produto: verificação de e-mail + resposta neutra |
| Média | Coletores de host fixo ainda sem teto/redirect validado (economia, GDELT/Google RSS, SAPL, regionSearch) | Migrar para `officialRequest`/`readTextCapped` — próxima rodada de código |
| Média | Backup sem criptografia e sem cópia fora do servidor | Definir destino externo cifrado e testar restore em staging real |
| Baixa | DNS rebinding residual nos coletores fetch (sem pinning) | Adicionar `undici` com dispatcher pinado se quiser fechar |
| Baixa | Headers no proxy real (CSP/HSTS não removidos pelo Traefik), apertar `img-src`, preload | `curl -sI` pós-deploy; inventariar hosts de foto |
| Baixa | Sem 2FA admin, troca de senha logado, exclusão de conta LGPD, blocklist de senha comum | Roadmap de conta |
| Baixa | Avatar externo como tracking pixel; comentários ignorando `privacyProfilePublic` | Proxy/allowlist de avatar; regra de privacidade |
| Baixa | Spam de comentários só com limite global; token de reset em query string | Rate limit próprio; avaliar fragmento |
| Baixa | `users.role` sem CHECK; e-mail UNIQUE case-sensitive | Migração com CHECK + índice `lower(email)` |
| Baixa | ZIP com tamanho declarado mentiroso | Descompressão em stream com contador nos importadores TSE |
| Baixa | Enrichment habilitado em dois processos | Habilitar em um só ou advisory lock |
| Baixa | Correção/zeladoria sem store/revisor | Abrir escrita pública é decisão + infra; validação já endurecida |
| Baixa | Majors de dependência pendentes (helmet 9, redis 6) sem CVE | Upgrade planejado, não emergência |

## O que já estava certo (verificado)

Senha scrypt com salt e comparação em tempo constante, hash dummy
anti-timing, mensagens neutras, tokens 256-bit guardados como SHA-256, reset
de uso único revogando sessões, teto de sessões, papel lido do banco a cada
requisição, SQL parametrizado em massa, CORS com allowlist e
`credentials:false`, corpo limitado a 100 kb, erro global sem stack,
`/api/demo` fora de produção, blog com gate editorial e escape XML, correção
e zeladoria nascendo pendentes e não montadas sem deps, service worker só
GET/mesma origem e nunca `/api`, health sem segredo, logger com redação,
compose com senhas obrigatórias e `no-new-privileges`, Dockerfile
multi-stage com `USER node`, `.env` fora da árvore e da imagem.

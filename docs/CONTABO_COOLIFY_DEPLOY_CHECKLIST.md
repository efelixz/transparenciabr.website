# Checklist de Deploy Seguro na Contabo Cloud VPS 6 + Coolify — TransparênciaBR

Este guia substitui o deploy no Heroku e cobre a publicação do **TransparênciaBR** na **Contabo Cloud VPS 6 (12 GB RAM, 6 vCPU)** usando **Coolify (Caminho A — recomendado)**, garantindo **isolamento total** entre este backend, seus outros 2 backends e os sites estáticos dos seus clientes.

Legenda:
- `[x]` Concluído e verificado no código
- `[ ]` Ação operacional na VPS / DNS / Coolify

---

## 1. Preparação do Código para Docker / Coolify (Concluído)

- [x] `Dockerfile` multi-stage (`node:22-bookworm-slim`), rodando como usuário não-root `USER node`, com apenas `dist/` e arquivos de runtime (`schema.sql`, `reference-registry.json`, `server/data`)
- [x] `HEALTHCHECK` configurado no `Dockerfile` (`GET /api/ping`) para deploy **zero-downtime** pelo Traefik do Coolify
- [x] `scripts/docker-entrypoint.mjs` com suporte a `RUN_MIGRATIONS_ON_START=true` (aplica `dist/server/migrate.mjs` antes de subir `node-build.mjs`, mantendo `node` como PID 1 para `SIGTERM` gracioso)
- [x] `docker-compose.prod.yml` pronto com **rede Docker isolada** (`transparenciabr_internal`), **sem expor portas de Postgres/Redis na internet**, `no-new-privileges:true`, limites de RAM/CPU (~2,8 GB teto total para `web` + `worker` + `postgres` + `redis`, preservando ~9 GB livres na VPS de 12 GB) e volumes nomeados persistentes
- [x] `server/postgres/client.ts` com auto-detecção inteligente de SSL: **desativado por padrão na rede interna Docker/Coolify** e ativado automaticamente apenas quando `POSTGRES_SSL=true`, `sslmode=require` ou host gerenciado cloud (`.amazonaws.com`, `.neon.tech`, `.supabase.co`, etc.)
- [x] `app.set("trust proxy", 1)` + redirecionamento `HTTP -> HTTPS` via `X-Forwarded-Proto` compatível com Traefik/Coolify
- [x] `strict: true` no TypeScript, guarda SSRF/imagem no proxy de fotos, sanitização de erros `500`, proteção CSRF, `GET /api/auth/me`, `/api/demo` bloqueada em produção, `scripts/verify-prod-bundle.mjs` e `scripts/smoke-prod-server.mjs`
- [x] Fluxo real de recuperação de senha (`password_reset_tokens` + SMTP + `POST /api/auth/forgot-password` e `reset-password` + `RecuperarConta.tsx`)
- [x] Persistência real de Perfil e Configurações no PostgreSQL (`users.settings_json` + `PATCH /api/auth/profile` + `GET/PATCH /api/auth/settings` + `Perfil.tsx` e `Configuracoes.tsx`)
- [x] Moderação real de resumos de IA (`GET/PATCH /api/infra/ai/summaries` + painel interativo em `AdminDashboard.tsx`) e rotas `/api/backfill/*` registradas e protegidas por `requireAdmin` (com sinal real de parada em `BackfillAdmin.tsx`)

---

## 2. Segurança de Segredos e Git (Antes do Push para o GitHub)

- [ ] **Rotacionar imediatamente** todas as chaves que estiveram no `.env` dos commits antigos (`6f4c6b9`, `17cb0cb`):
  - `GOOGLE_GEMINI_API_KEY`
  - Senha do `POSTGRES_URL` antigo
  - `VITE_PUBLIC_BUILDER_KEY` (se ainda usada)
- [ ] (Se o repositório no GitHub for público/compartilhado) Limpar `.env` do histórico com `git filter-repo --path .env --invert-paths` após rotacionar as chaves
- [ ] Enviar os commits atualizados para o GitHub (`git push origin main`) para o Coolify conseguir fazer o build direto do repositório

---

## 3. Hardening Inicial da Contabo VPS (Ubuntu)

Faça isso via SSH (`ssh root@SEU_IP_DA_VPS`) **antes e logo depois** de instalar o Coolify:

- [ ] Atualizar sistema:
  ```bash
  apt update && apt upgrade -y
  ```
- [ ] Instalar **Coolify (Caminho A)**:
  ```bash
  curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash
  ```
- [ ] Configurar **chave SSH** (no seu Windows PowerShell) e desativar login por senha após confirmar o acesso por chave:
  ```powershell
  # No Windows (gera chave se ainda não tiver):
  ssh-keygen -t ed25519 -C "contabo-vps"
  type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@SEU_IP_DA_VPS "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
  ```
- [ ] Ativar **firewall UFW** permitindo apenas SSH, HTTP, HTTPS (e temporariamente porta `8000` até configurar o domínio do painel):
  ```bash
  ufw default deny incoming
  ufw default allow outgoing
  ufw allow 22/tcp
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw allow 8000/tcp
  ufw enable
  ufw status
  ```
- [ ] Instalar atualizações automáticas de segurança e proteção contra força bruta SSH (`fail2ban`):
  ```bash
  apt install -y fail2ban unattended-upgrades
  systemctl enable --now fail2ban
  ```
- [ ] Configurar **domínio HTTPS do painel Coolify** (ex.: `painel.seudominio.com.br` apontando registro `A` para o IPv4 da Contabo):
  - No Coolify: **Settings → Configuration → Instance's Domain** → `https://painel.seudominio.com.br`
  - Depois que `https://painel.seudominio.com.br` abrir com cadeado HTTPS, **feche a porta `8000` pública**:
    ```bash
    ufw delete allow 8000/tcp
    ```

---

## 4. Arquitetura de Isolamento na VPS Compartilhada (12 GB RAM / 6 vCPU)

Para hospedar **TransparênciaBR + 2 outros backends + sites estáticos de clientes** sem que um projeto derrube ou acesse dados do outro:

| Recurso | Estratégia de Isolamento no Coolify |
| :--- | :--- |
| **Projetos no Coolify** | Crie **1 Project separado** por sistema (ex.: `TransparenciaBR`, `Backend-2`, `Backend-3`, `Sites-Clientes`) |
| **Banco de Dados** | **1 PostgreSQL dedicado por backend** em rede Docker privada — **NUNCA** marque "Make it publicly available" nem exponha porta `5432` |
| **Redis** | 1 Redis privado por backend com senha (`--requirepass`) e `--maxmemory 256mb` |
| **Limites de RAM/CPU** | Defina limites por serviço (no `docker-compose.prod.yml` já estão definidos: `web: 1G`, `worker: 512M`, `postgres: 1G`, `redis: 300M` ≈ **2,8 GB máx.**) |
| **Domínios & SSL** | Traefik do Coolify gera Let's Encrypt automático por domínio; aponte registros `A` no DNS (`transparenciabr.seudominio.com.br` → IP da Contabo) |
| **Backups** | No Coolify, configure backup automático diário do volume/PostgreSQL para **S3 / Cloudflare R2 / Backblaze B2** (nunca dependa só do disco da VPS) |

---

## 5. Deploy do TransparênciaBR no Coolify (Passo a Passo)

### Opção 1 (Recomendada — Stack Completa Isolada via `docker-compose.prod.yml`)
1. [ ] No Coolify: **Projects → New Project (`TransparenciaBR`) → Production → + Add New Resource → Git Repository (Private/Public)** conectado ao seu GitHub (`efelixz/transparenciabr.website`, branch `main`).
2. [ ] Em **Build Pack**, selecione **Docker Compose** e informe o arquivo `docker-compose.prod.yml`.
3. [ ] No serviço **`web`**, configure o domínio HTTPS (ex.: `https://transparenciabr.seudominio.com.br:3000` — no Coolify, o `:3000` indica a porta interna do container que o Traefik vai rotear na 443 externa).
4. [ ] Gere segredos fortes no PowerShell (rode 3 vezes, um para cada segredo):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
5. [ ] Em **Environment Variables** no Coolify, configure:
   - `POSTGRES_USER=transbrasil`
   - `POSTGRES_PASSWORD=<SEGREDO_1>`
   - `POSTGRES_DB=transbrasil`
   - `REDIS_PASSWORD=<SEGREDO_2>`
   - `CPF_HASH_SECRET=<SEGREDO_3>`
   - `CORS_ORIGINS=https://transparenciabr.seudominio.com.br`
   - `ECONOMY_WORKER_ENABLED=true` (para o container `worker` atualizar indicadores)
   - `ENRICHMENT_WORKER_ENABLED=false`
   - Variáveis opcionais: `DATAJUD_API_KEY`, `GOOGLE_GEMINI_API_KEY` ou `OPENROUTER_API_KEY`, `SMTP_*`, `WHATSAPP_*`
6. [ ] Clique em **Deploy** e acompanhe os logs:
   - `[entrypoint] executando migrações PostgreSQL...` → `[postgres] schema aplicado com sucesso`
   - `[transparencia-br] servidor em produção escutando na porta 3000`

### Opção 2 (Dockerfile + Banco Gerenciado separado no Coolify)
1. [ ] Crie um serviço **PostgreSQL 17** no mesmo Project do Coolify (deixe **privado**, sem porta pública) e copie a **Internal Postgres URL**.
2. [ ] Crie o recurso da aplicação escolhendo **Build Pack: Dockerfile**, porta `3000`, domínio `https://transparenciabr.seudominio.com.br` e Health Check em `/api/ping`.
3. [ ] Defina nas Environment Variables:
   - `NODE_ENV=production`
   - `DB_PROVIDER=postgres`
   - `RUN_MIGRATIONS_ON_START=true`
   - `DATABASE_URL=<Internal Postgres URL do Coolify>`
   - `POSTGRES_SSL=false`
   - `CPF_HASH_SECRET=<SEGREDO_64_HEX>`
   - `CORS_ORIGINS=https://transparenciabr.seudominio.com.br`
   - `ENABLE_DEMO_DATA=false`
   - `OPENSEARCH_ENABLED=false`
   - `NEO4J_ENABLED=false`
   - `REDIS_ENABLED=false` (ou `true` + `REDIS_URL` se criar um serviço Redis privado no Coolify)
   - `ECONOMY_WORKER_ENABLED=true`

---

## 6. Validação Pós-Deploy (Smoke Tests)

Substitua `transparenciabr.seudominio.com.br` pelo seu domínio real:

```powershell
# 1. Saúde da aplicação + conexão PostgreSQL (esperado: 200 com database="ok")
curl.exe -i https://transparenciabr.seudominio.com.br/api/health

# 2. Ping simples + headers Helmet/CSP sem X-Powered-By (esperado: 200)
curl.exe -i https://transparenciabr.seudominio.com.br/api/ping

# 3. Rota demo desabilitada em produção (esperado: 404)
curl.exe -i https://transparenciabr.seudominio.com.br/api/demo

# 4. Redirecionamento HTTP -> HTTPS (esperado: 301/308 para https://)
curl.exe -i http://transparenciabr.seudominio.com.br/

# 5. Sessão anônima em /api/auth/me (esperado: 401 com Cache-Control: no-store)
curl.exe -i https://transparenciabr.seudominio.com.br/api/auth/me
```

- [ ] Confirmar todos os 5 smoke tests acima passando
- [ ] Testar criação de conta / login no navegador verificando cookie `transparencia_session` com `HttpOnly`, `Secure`, `SameSite=Lax`
- [ ] Configurar backup diário do PostgreSQL no Coolify para storage externo (ex.: Cloudflare R2 / S3)
- [ ] Confirmar que `ufw status` mostra apenas portas `22`, `80` e `443` abertas (porta `8000` fechada após configurar o domínio do painel)

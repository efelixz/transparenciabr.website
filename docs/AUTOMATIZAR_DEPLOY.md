# Automatizar o deploy — TransparênciaBR

Objetivo: push na `main` → CI verde → deploy no Coolify → site saudável,
sem clique manual. O workflow já está em `.github/workflows/deploy.yml`;
faltam dois secrets, que só Jefferson pode criar (valores nunca vão para
chat, commit ou documento).

## Passo 1 — Pegar a URL e o token no Coolify

1. No painel do Coolify, abra o aplicativo do transparenciabr.website.
2. Em **Webhooks** (ou nas configurações de deploy do aplicativo), copie a
   **URL de deploy** do aplicativo.
3. Em **Keys & Tokens / API Tokens** da sua conta no Coolify, crie um token
   com permissão de deploy e copie o valor uma única vez.

Alternativa nativa: se o aplicativo no Coolify tiver a opção **Auto Deploy**
ligada com o repositório GitHub conectado, ele já publica a cada push na
branch configurada e este workflow vira apenas a conferência de saúde.
Confira se a branch configurada é `main`.

## Passo 2 — Cadastrar os secrets no GitHub

No repositório `efelixz/transparenciabr.website`:

`Settings → Secrets and variables → Actions → New repository secret`

- `COOLIFY_WEBHOOK_URL` = URL de deploy copiada no passo 1
- `COOLIFY_TOKEN` = token criado no passo 1

## Passo 3 — Testar

Faça qualquer push na `main` (ou rode o workflow **Deploy** manualmente
após um CI verde) e confira em **Actions**:

1. Job **CI** verde.
2. Job **Deploy** dispara o Coolify e aguarda
   `https://transparenciabr.website/api/health` responder `status: ok`
   por até 10 minutos.

Sem os secrets, o job Deploy falha com mensagem clara e nada é publicado —
comportamento intencional.

## Pré-condições de produção (checklist)

- Variáveis do aplicativo no Coolify conferidas, incluindo a senha do
  Redis: a versão nova recusa iniciar sem Redis em produção.
- `ENABLE_DEMO_DATA=false`.
- Backup do banco com restore testado antes de migrações/importações.
- Depois do primeiro deploy automático: smoke pós-deploy e importações na
  ordem de `docs/CHECKLIST_PUBLICACAO.md`.

## Rollback

No Coolify, volte para o deploy anterior; no GitHub, reverta o commit na
`main` — o próximo CI verde dispara o deploy da versão revertida.

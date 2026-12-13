# Lista 3 · Rodada 1 (itens 1–5) — 2026-12-13

Implementação local isolada, sem commit/push/deploy, sem banco de produção,
sem segredos, sem envio externo e sem dado inventado. Código em
`server/lista3/rodada1/` e `client/components/lista3/rodada1/`. Nenhum arquivo
compartilhado foi editado por esta rodada (`server/index.ts`, `client/App.tsx`,
blog e notícias intactos).

Envelope de todas as leituras JSON (mesmo contrato das listas anteriores):
`{ status: "ok"|"parcial"|"lacuna", fonte, fonteUrl, periodo, limitacoes,
lacunas, dados, coletadoEm }`. Sem loader ligado, a rota responde 200 com
`status: "lacuna"` explícita — nunca número inventado, nunca 500. Parâmetro
inválido = 400; falha de loader = 502 genérico. Estimativa sempre rotulada;
lacuna nunca é zero.

Modelo de entrada de conteúdo (itens 1–3) em `conteudo.ts`: esta rodada não
importa o blog/notícias; o coordenador entrega, via loader, só conteúdo já
aprovado no formato `ConteudoEntrada`. Mesmo assim, aqui só entra
`status: "aprovado"` com título, resumo e fonte (nome + URL https);
rascunho/revisão/rejeitado, sem fonte e duplicado por id são descartados e
contados na lacuna.

## Como integrar (coordenador)

```ts
// server/index.ts
import { registerLista3Rodada1Routes } from "./lista3/rodada1/routes";
registerLista3Rodada1Routes(app, {
  carregarConteudosAprovados, // só aprovados, modelo ConteudoEntrada (cidade/data)
  carregarObrasCidade,        // obras com fonte oficial (modelo ObraEntrada)
  carregarSalariosCargos,     // salários com fonte oficial (modelo RegistroSalarioCargo)
  provedorAudioPodcast,       // opcional: TTS voz sintética genérica (ver item 2)
  linkSite,                   // opcional: URL pública p/ feed RSS
});
```

Rotas: `GET /api/lista3/rodada1/newsletter/edicao?cidade=&data=AAAA-MM-DD`,
`GET /api/lista3/rodada1/podcast/episodio?cidade=&data=&gerarAudio=0|1`,
`GET /api/lista3/rodada1/podcast/feed.xml?cidade=&data=`,
`GET /api/lista3/rodada1/video-curto?cidade=&data=&id=`,
`GET /api/lista3/rodada1/video-curto.svg?...` (SVG; sem notícia aprovada,
JSON de lacuna), `GET /api/lista3/rodada1/obras?cidade=&uf=`,
`GET /api/lista3/rodada1/salarios-cargos?periodo=AAAA-MM&municipio=&regua=`.

Componentes (apresentação, recebem o envelope): `NewsletterCidade`,
`PodcastDiario`, `VideoCurtoDia`, `MapaObrasCidade`,
`ComparadorSalariosCargos` em `client/components/lista3/rodada1/` (reusam
`Lacunas`/`FonteLink`/`moeda` de `client/components/rodada1/comum.tsx`).

## Item 1 — Newsletter da cidade

`newsletter.ts`: assinatura só com opt-in explícito (texto versionado
`newsletter-cidade-v1` + instante + origem); sem isso, recusa em código.
Dedupe por e-mail+cidade. Descadastro imediato/idempotente e **nunca**
reativado em silêncio: voltar exige novo opt-in posterior ao descadastro.
Edição gerada só de conteúdo aprovado daquela cidade (texto + HTML escapado,
fonte por item); sem aprovado, lacuna e nenhuma edição. Fila/outbox **local**
deduplicada (`edicaoId:assinaturaId`), só assinaturas ativas da cidade,
status `na_fila_local` (nunca "enviado"); qualquer canal externo
(e-mail/SMTP/WhatsApp) é recusado em código. E-mail é dado pessoal: outbox e
saídas só expõem versão mascarada + id. Não há rota POST de assinatura nesta
rodada (persistência, double opt-in, anti-abuso e provedor de envio são
integração posterior, com aprovação). Lacuna: loader de aprovados, banco de
assinaturas e provedor de envio não ligados.

## Item 2 — Podcast diário

`podcast.ts`: roteiro (abertura/itens/encerramento) só de posts aprovados,
com a fonte de cada item falada e na descrição. Duração é estimativa rotulada
(palavras ÷ 150 ppm). Áudio só com provedor configurado nas deps **e**
`gerarAudio=1`; sem provedor, episódio carrega lacuna honesta (roteiro
pronto, áudio não) — nenhuma URL/arquivo inventado. Voz apenas sintética
genérica, declarada no roteiro/descrição; provedor de imitação/clonagem de
pessoa real é recusado em código sem nem ser chamado, e retorno sem URL
https/mime de áudio também vira lacuna. Feed RSS 2.0 (+ namespace iTunes)
válido e escapado; `enclosure` só com áudio real e tamanho em bytes
conhecido (bytes não são inventados); sem episódios, canal vazio com a lacuna
na descrição. Lacuna: provedor de TTS/armazenamento do áudio e histórico de
episódios (feed hoje monta o episódio da data pedida) a ligar.

## Item 3 — Vídeo curto do dia

`videoCurto.ts`: roteiro em 3 cenas (0–4s título, 4–24s resumo, 24–30s fonte;
duração rotulada como estimativa do roteiro) + card SVG vertical 1080×1920
animado (CSS, respeita `prefers-reduced-motion`), exportável localmente
(rota `.svg` e botão de download no componente). Fonte visível na tela
(nome + domínio em faixa própria) e no roteiro. Sem título/resumo/fonte ou
sem aprovação: recusa em código (lacuna). Todo texto escapado; SVG sem
script nem referência externa. Lacuna: renderização de vídeo (MP4) e
publicação são etapas posteriores, com aprovação; nada é postado daqui.

## Item 4 — Mapa de obras da cidade

`obras.ts`: obra só entra com fonte oficial (host
`.gov.br/.leg.br/.jus.br/.mp.br/.tc.br`) e identificação; o resto é
descartado e contado. Atraso só calculado de datas oficiais (prazo ×
conclusão oficial, ou prazo × hoje injetado); sem prazo oficial,
`atrasoDias: null` ("não calculável", nunca zero). Valor/percentual/
coordenada ausentes ou inválidos viram `null` + lacuna; nada é geocodificado
nem estimado; total é só a soma dos valores contratados conhecidos. Saída
traz `listaAcessivel` e o componente mostra tabela equivalente ao mapa
(mesma informação; ponto só com coordenada oficial publicada). Sem loader, a
rota declara a lacuna de cobertura ("não significa que não existam obras").
Lacuna: loader real de obras por cidade (portal municipal/PNCP etc.) não
ligado; cobertura e prorrogações dependem do que o órgão publica.

## Item 5 — Comparador de salários de cargos

`salariosCargos.ts`: modelo dos 6 cargos (presidente, ministro, deputado
federal, senador, prefeito, vereador) **sem nenhum valor** — valor só vem de
loader com fonte oficial por cargo. Comparável só com a mesma régua
(`subsidio_bruto_mensal` | `remuneracao_bruta_mensal` |
`remuneracao_liquida_mensal`) e o mesmo período de referência; período/régua
diferente aparece marcado não comparável com o motivo, sem misturar réguas.
Lacuna é `valorMensalCents: null` visível ("não informado, não é zero").
Registros oficiais conflitantes na mesma referência não escolhem valor.
Prefeito/vereador exigem município. **Sem vencedor e sem ranking**: ordem
institucional fixa, valores lado a lado com fonte e período. Lacuna: loader
de salários oficiais por cargo/município não ligado; conferir vigência e o
que cada fonte inclui na régua antes de apresentar ao cidadão.

## Evidência

- Testes próprios: 7 arquivos, **25 testes passando**
  (`./node_modules/.bin/vitest --run server/lista3/rodada1 client/components/lista3/rodada1`:
  20 no servidor + 5 nos componentes).
- `./node_modules/.bin/tsc --noEmit` (repo inteiro): **limpo** nesta rodada.
- Build completo e matriz responsiva não rodados (instrução da rodada).

## Pendências pós-deploy / integração

1. Coordenador: montar `registerLista3Rodada1Routes` e ligar loaders reais
   (aprovados do blog no modelo `ConteudoEntrada`, obras oficiais por cidade,
   salários oficiais por cargo) e os componentes numa página.
2. Newsletter: persistência de assinaturas/outbox, double opt-in, link de
   descadastro assinado e provedor de envio — só com aprovação; até lá,
   nenhum e-mail é coletado nem enviado.
3. Podcast: contratar/configurar TTS de voz sintética genérica + storage do
   áudio; validar o feed num validador RSS/podcast antes de divulgar.
4. Vídeo curto: decidir renderização/publicação (manual, com aprovação).
5. Obras/salários: validar cobertura real por cidade/cargo e a régua de cada
   fonte oficial antes de apresentar qualquer número ao cidadão.

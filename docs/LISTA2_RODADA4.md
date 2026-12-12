# Lista 2 — Rodada 4 (itens 16–20)

Implementação local isolada, sem commit/push/deploy, sem dado inventado.
Código: `server/lista2/rodada4/`, `client/components/lista2/rodada4/`,
`public/sw-lista2.js`, `public/offline.html`. Nenhum arquivo compartilhado
foi editado (`server/index.ts`, `client/App.tsx`, `package.json`,
`index.html`, `public/manifest.json` intactos).

Testes desta rodada: **34 passando em 5 arquivos**
(`npx vitest --run server/lista2/rodada4 client/components/lista2/rodada4`).
Typecheck do projeto: 5 erros, **todos em `server/lista2/rodada3/`**
(rodada paralela, ex.: `combustivelRanking.ts` usa `.at()` com lib ES2020);
nenhum erro em arquivos desta rodada.

Regra de leitura (igual às rodadas anteriores): código local pronto ≠
cobertura em produção. Cada item só conta para o cidadão após deploy +
importação/coleta da fonte oficial + verificação na rota pública.

## 16. Meio ambiente da região

- **Entregue:** catálogo de 6 indicadores com unidade, definição e
  **limitação por indicador** (`server/lista2/rodada4/meioAmbiente.ts`):
  desmatamento PRODES/INPE (km²), alertas DETER/INPE (km², com aviso de que
  alerta ≠ taxa oficial e não soma com PRODES), focos de queimadas/INPE
  (foco ≠ área queimada), qualidade do ar (índice da rede oficial; sem rede
  nacional uniforme — sem estação, é lacuna), autos de infração IBAMA
  (autuação ≠ condenação) e valor de multas IBAMA (aplicado ≠ arrecadado).
- **Parser/loader:** `parseAmbientalCsv()` lê CSV (`;` ou `,`) de exportação
  oficial já coletada, com uma fonte declarada por arquivo; unidade/órgão
  vêm do catálogo, nunca do arquivo; linha inválida é contada como
  rejeitada. Validação reutiliza `server/rodada3/fonte.ts` (fonte oficial
  https `.gov.br` + data de coleta obrigatórias).
- **Agregação:** `agregarAmbiental()` só soma mesmo indicador + mesma
  unidade + mesmo período; conjunto misto é recusado com motivos.
  `montarMeioAmbiente()` filtra por IBGE (7 dígitos) e/ou UF e devolve
  lacuna explícita para cada indicador do catálogo sem coleta — ausência
  nunca vira zero; zero coletado aparece como zero.
- **Componente:** `MeioAmbienteRegiao.tsx` mostra valor, unidade, período
  do fato, definição, limitação, fonte com data de coleta e lacunas.
- **Lacuna:** nenhum dado ambiental foi coletado/importado ainda; sem
  loader ligado, a rota responde só lacunas. Fontes oficiais de partida
  para o coletor (conferir o dataset exato na coleta e registrar a URL
  específica): INPE (https://www.gov.br/inpe), dados abertos do IBAMA
  (https://dadosabertos.ibama.gov.br), MMA (https://www.gov.br/mma).
  Qualidade do ar depende de rede estadual/municipal por cidade — não há
  fonte nacional única para ligar de uma vez.
- **Integração (coordenador):**
  `app.use("/api/lista2/rodada4", createLista2Rodada4Router({ carregarAmbiental }))`
  em `server/index.ts`; montar `MeioAmbienteRegiao` na página de
  município/radar com `GET /api/lista2/rodada4/meio-ambiente?ibge=&uf=`.
- **Pós-deploy:** coletor agendado por fonte (INPE/IBAMA), importação com
  período do fato preservado, verificação na rota pública.

## 17. Glossário sem juridiquês

- **Entregue:** base com **26 termos** neutros e curtos
  (`client/components/lista2/rodada4/glossario.ts`): PEC, emenda
  constitucional, emenda parlamentar, contingenciamento, precatório, CPGF,
  CEAP, LOA/LDO/PPA, relator, votação nominal, quórum, sanção, veto,
  promulgação, CPI, inquérito, denúncia, condenação, improbidade,
  licitação, pregão, PNCP, TSE, alvará judicial. Só significado geral —
  nenhum número, data ou fato específico; referência oficial opcional por
  termo (Câmara/Senado/Planalto/Tesouro/Portal da Transparência/TSE/PNCP).
- **Componente:** `TermoGlossario` é botão de verdade (`aria-expanded`,
  `aria-controls`, região de explicação ligada por id); `title` é só
  reforço visual, nunca a única via. `TextoComGlossario` renderiza um
  texto ligando os termos.
- **Função de ligação:** `ligarTermos()` marca termo e aliases sem
  diferenciar maiúsculas, forma mais longa vence ("emenda constitucional"
  antes de outras), só em fronteira de palavra, primeira ocorrência por
  padrão (`{ todas: true }` para todas) e **preserva o texto original
  exatamente** (junção dos segmentos = texto de entrada; testado).
- **Lacuna:** a base é inicial (26 termos); crescer conforme os textos do
  site pedirem, mantendo neutralidade e revisão humana das definições.
- **Integração:** usar `<TextoComGlossario texto={...} />` onde houver
  texto explicativo (fichas, "como isso te afeta", economia). Nenhuma rota
  nova é necessária.
- **Pós-deploy:** nada de dados; só revisão editorial contínua.

## 18. Modo jovem cidadão

- **Entregue:** trilha de primeiro voto em 8 passos
  (`jovemCidadao.ts` + `JovemCidadao.tsx`, página pronta para montar):
  quem pode votar, quem faz o quê (cidade/estado/país), o que cada cargo
  decide, como conferir candidato, separar fato/notícia/acusação, seguir o
  dinheiro público, dia da votação e cobrança pós-eleição. Checklist
  acessível com progresso (`role="progressbar"`, `aria-live`), termos do
  glossário ligados no texto e links para rotas que já existem
  (`/politicos`, `/votacoes`, `/verificador`, `/radar-regional`,
  `/contratos`, `/economia`).
- **Honestidade:** nenhuma data, prazo ou local de eleição é afirmado
  (muda a cada eleição); os passos avisam para conferir no TSE, com link
  oficial. Idades de voto obrigatório/facultativo são a regra geral
  constitucional, sem promessa sobre a próxima eleição.
- **Lacuna:** sem conteúdo específico de uma eleição (de propósito) e sem
  ilustração/vídeo; progresso do checklist não é salvo (estado local da
  página, nenhum dado pessoal coletado).
- **Integração (coordenador):** rota em `client/App.tsx`, ex.:
  `<Route path="/jovem-cidadao" element={<JovemCidadao />} />` importando de
  `client/components/lista2/rodada4`, e link no menu/rodapé se quiser.
- **Pós-deploy:** revisar a trilha quando o calendário eleitoral oficial
  for publicado, sem embutir data sem fonte.

## 19. PWA leve/offline

- **Entregue:** `public/sw-lista2.js` (service worker novo, sem tocar em
  `index.html`/`manifest.json` existentes — o manifest já é referenciado
  pelo `index.html`) e `public/offline.html` (página offline honesta:
  diz que está sem conexão e que dado velho não é mostrado como atual).
  Política testável em `server/lista2/rodada4/pwa.ts`, espelhada no SW e
  conferida por teste que lê os dois arquivos.
- **Estratégia de cache (segura):** só GET, só mesma origem; **`/api/` e
  rotas de conta/sessão/admin nunca entram em cache**; resposta com
  `Set-Cookie` ou `Cache-Control: private/no-store` nunca é guardada;
  navegação é network-first com reserva `/offline.html`; `/assets/`
  (nome com hash, imutável) é cache-first; estáticos públicos
  (manifest/ícones/offline) são stale-while-revalidate; origem externa
  (ex.: fontes) fica fora do cache. Limpeza de versão apaga só caches com
  o prefixo próprio (`transparenciabr-lista2-`).
- **Orçamento e medição local (2026-12-12):**
  - precache = só `/offline.html` (1.350 bytes) + `/manifest.json`
    (515 bytes) = **1.865 bytes**, orçamento de 50.000 — dentro, com folga;
  - `sw-lista2.js`: 4.458 bytes (gzip 1.692), orçamento 15.000;
  - `offline.html`: 1.350 bytes (gzip 764), orçamento 20.000;
  - **ícones fora do precache de propósito:** `icon-192.png` e
    `icon-512.png` têm **509.697 bytes cada e são o mesmo arquivo**
    (md5 idêntico) — recomprimir/redimensionar é pré-requisito para
    precache de ícone e já melhora a instalação hoje;
  - referência do build existente em `dist/spa` (anterior a esta rodada,
    não reconstruído para não colidir com as rodadas paralelas): assets
    somam ~1,69 MB; maiores: `graph-vendor` 499.477 (gzip 159.560),
    `react-core` 487.573 (gzip 132.470), `index` JS 175.983 (gzip 40.323),
    CSS 101.643 (gzip 17.880). Orçamento sugerido ao coordenador: manter
    precache ≤ 50 KB e tratar qualquer asset inicial novo acima de
    ~50 KB gzip como decisão consciente, não acidente.
- **Lacuna:** offline é só a página honesta + assets já visitados; nenhum
  dado político/econômico fica disponível offline (decisão de segurança e
  de honestidade, não limitação esquecida). Sem prompt de instalação
  customizado.
- **Integração (coordenador):** chamar `registrarPwaLista2()` de
  `client/components/lista2/rodada4/registrarPwa.ts` uma vez na entrada do
  cliente (ex.: `client/main.tsx`); ele só registra em HTTPS/localhost e
  falha sem quebrar o site. Conferir que o servidor serve
  `/sw-lista2.js` e `/offline.html` da raiz (arquivos em `public/`).
- **Pós-deploy:** testar instalação e offline em aparelho real (Android/
  Chrome e iOS/Safari), recomprimir ícones, e só então avaliar precache
  de ícone.

## 20. Ranking de transparência

- **Entregue:** metodologia aberta em código e na tela
  (`server/lista2/rodada4/rankingTransparencia.ts` +
  `RankingTransparencia.tsx`): completude (35), atualização (25),
  reutilização (20), formato (20) = 100, cada critério com "o que avalia"
  e "evidência esperada".
- **Regra central:** pontuação só com **evidência coletada em todos os
  critérios** (descrição do que foi conferido + URL https + data da
  coleta). Sem evidência em qualquer critério, o órgão é **não pontuado**
  (`total: null`, `posicao: null`, exibido como "Não pontuado") — nunca
  zero. Evidência parcial continua visível por critério, sem virar nota.
  Pontos fora da faixa ou evidência incompleta invalidam a pontuação com
  motivos, sem ajuste por chute.
- **Empate:** mesma pontuação divide a mesma posição (1, 1, 3); dentro do
  empate, ordem alfabética só para exibição estável. Não pontuados vão ao
  final, alfabéticos, sem posição.
- **Componente:** tabela acessível (`caption`, `th scope="col"/"row"`),
  link de evidência por critério com data, metodologia completa abaixo da
  tabela e lacuna explícita quando nenhum órgão foi avaliado.
- **Lacuna:** **nenhum órgão foi avaliado ainda** — não há coleta de
  evidências; sem loader, a rota responde lacuna e nenhum ranking é
  estimado. Definir a lista inicial de órgãos/portais e quem coleta/revisa
  a evidência é decisão do coordenador/Jefferson.
- **Integração (coordenador):** mesma montagem do item 16, com
  `carregarOrgaosTransparencia`; montar `RankingTransparencia` com
  `GET /api/lista2/rodada4/ranking-transparencia`.
- **Pós-deploy:** coleta de evidências por órgão com data e revisor,
  republicação periódica com nova coleta (pontuação velha não se renova
  sozinha).

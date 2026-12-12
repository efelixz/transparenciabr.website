# Benchmark — Politicômetro vs. TransparênciaBR

Comparação feita em 2026-12-12 a partir de
https://www.politicometro.org/sobre (página consultada com dados
atualizados em 27/10/2026) contra a nossa cobertura real em
`docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md` e no código/importadores.
Regra: nenhum módulo nosso é dado como coberto sem importação rodando
em staging/produção. Lacuna de dado = pendência pós-deploy, nunca
cobertura fingida.

## Declaração deles (conferida na página "sobre")

- TSE: candidaturas de 2008 a 2026 e bens declarados; todos os eleitos
  de 2022, 2024 e 2026 (presidente, governadores, deputados estaduais/
  distritais, prefeitos, vices e vereadores) com foto e bens.
- Presença: só Câmara (sessões deliberativas encerradas do Plenário,
  2003 em diante, no período em exercício). Senado **não** publica lista
  de presença — para senadores, presença = não disponível; o que o
  Senado publica (como votou/licença/missão/não compareceu) está nos
  votos nominais. Assembleias: só onde há lista publicada.
- Votos nominais Câmara de 2001 em diante (arquivos anuais); CEAP de
  2008; CEAPS de 2008; proposições, discursos e comissões de Câmara e
  Senado em todos os anos publicados.
- Assembleias: RO, AC, AM, PI, PB (SAPL), GO, SP, SC, MS, RN; 931
  câmaras municipais com SAPL aberto; mapa com os 5.569 municípios.
- Não cobrem: presença no Senado, presença/votos nas demais assembleias
  e câmaras (incl. 18 capitais sem SAPL aberto), votos recebidos por
  candidato, eleições anteriores a 2008, STF (sem API pública).
- Privacidade: CPF/título só como hash; endereço residencial e
  descrição de bens não são guardados (só tipo e valor).

## Tabela comparativa honesta (módulo a módulo)

| Módulo | Politicômetro | TransparênciaBR (real hoje) | Gap |
|---|---|---|---|
| Políticos/cargos | 513 deputados + 81 senadores; eleitos 2022/2024/2026 de todos os cargos, incl. presidente e governadores | Federais Câmara/Senado importados; TSE 2024+2026 parcial; **Executivo/governadores/ex-presidentes ausentes da base** (auditoria 10 políticos) | **Alto** — faltam cargos e anos |
| TSE candidaturas/bens | 2008–2026, bens por candidatura de quem está no site | Bens 2024 e parcial 2026 (58.232 bens no relatório 2026-11-19) | **Alto** — histórico pré-2024 ausente |
| Doações TSE | (não declarado na página) | 2024+2026 casadas (65.347); agora separadas por tipo de doador PF/PJ | Médio — anos anteriores faltam |
| Presença | Câmara 2003+ só em exercício; Senado honestamente indisponível | Câmara por ano explícito via `importCamaraActivity`; Senado sem lista (presença só quando declarada no voto) | Médio — profundidade histórica |
| Votos nominais | Câmara 2001+ (arquivos anuais), Senado | Importador novo (2026) Câmara+Senado, janela curta; site mostrava 0/Invalid Date antes da rodada | **Alto** — backfill histórico não rodado |
| Proposições/discursos/comissões | Todos os anos publicados das duas Casas | ~1.500 matérias recentes; discursos/comissões parciais | Médio-alto |
| Gastos de cota | CEAP 2008+, CEAPS 2008+ | CEAP/CEAPS importados parcialmente, sem série longa garantida | Médio |
| Assembleias | 10 assembleias + 931 câmaras SAPL | ALMG (77) e ALEAM (24) | **Alto** |
| Municípios/mapa | 5.569 municípios clicáveis | Piloto São Paulo/SP; município do radar só com dado importado | **Alto** |
| Processos/sanções | Decisões oficiais automáticas + investigações manuais com documento | 0 dossiês confirmados, 99 em monitoramento (fonte Google Notícias) | **Alto** — curadoria editorial |
| Contratos PNCP | Não declarado | 32.067 registros (janela curta) + histórico acumulado em preparação | Nosso diferencial |
| Economia/indicadores | Não declarado | Séries BCB/IBGE completas; IA com fallback rotulado | Nosso diferencial |
| Escândalos/dossiês | Processos com documento oficial | Monitoramento amplo, confirmação zero | Gap de confirmação, não de descoberta |
| Score | Sem ranking/nota (neutralidade explícita) | Índice de completude/confiabilidade v2 rotulado (não é ranking de mérito) | Abordagens compatíveis |
| "Como isso te afeta?" | Não há equivalente declarado | Componente por contrato, EC 143/2026, PL 6155/2026, radar local | Nosso diferencial |

## Maior gap para voto consciente

**Histórico de votação nominal + ficha TSE pré-2024.** Saber como a
pessoa votou ao longo de mandatos anteriores e quais bens/doações
declarou em eleições passadas é o núcleo do voto consciente — e é
exatamente onde o Politicômetro está à frente (votos desde 2001,
candidaturas desde 2008) e nós temos só a janela recente.

Correção preparada localmente (código pronto, dado pendente):
- `importFederalVotes` já aceita `--days`/`--inicio`/`--fim` e blocos
  de 30 dias com idempotência — backfill de legislatura inteira é
  operação pós-deploy em staging, fora do horário de pico.
- `importTseAssets`/`importTseDonations` já são parametrizados por ano
  eleitoral — a pendência é rodar os anos anteriores e o vínculo
  federal↔TSE por ID oficial (hoje deputados/senadores não casam com
  TSE, então patrimônio/doações deles seguem vazios).
- Presença no Senado: **não** vamos calcular a partir de votos
  nominais (mesma regra deles, e correta — sessão sem votação nominal
  não registra nomes). Lacuna permanente enquanto o Senado não
  publicar lista de presença.

## Pendências pós-deploy (sem fingir cobertura)

1. Backfill de votações nominais (legislatura) + validação contra as
   APIs ao vivo em staging.
2. Importação TSE de anos anteriores e vínculo federal↔TSE por ID.
3. Executivos/governadores na base (importador de notáveis/eleitos).
4. Assembleias além de MG/AM e camada municipal além do piloto SP.
5. Revisão editorial de dossiês (quem aprova sair de monitoramento).

Decisão de Jefferson: priorizar o backfill histórico de votos (item 1)
ou a ampliação de cargos/assembleias (itens 3–4) logo após o deploy.

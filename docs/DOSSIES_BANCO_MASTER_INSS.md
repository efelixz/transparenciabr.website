# Dossiês-modelo — Banco Master e INSS (+ históricos mensalão/Lava Jato)

Curadoria local de 12/12/2026. **Nada aqui está em produção**: a semente
(`server/data/curatedScandalDossiers.ts`) não é servida por `/api/scandals`
e nenhum registro é "dossiê confirmado". Produção segue como na auditoria
de `docs/COBERTURA_ESCANDALOS.md`: 0 dossiês confirmados, 99 em
monitoramento (Banco Master 17, INSS 2).

Regras aplicadas a tudo: monitoramento **não é acusação**; ninguém é
acusado sem documento primário; citado ≠ investigado ≠ indiciado ≠
denunciado ≠ réu ≠ condenado; presunção de inocência explícita;
contraditório obrigatório; quem monta não aprova (revisão dupla).

## O que foi implementado (estrutura reutilizável)

- `shared/api.ts`: tipos `CuratedScandalDossier`, `ScandalPrimaryDocument`
  (órgão, tipo, data do fato, URL, data de coleta, o que sustenta e o que
  **não** prova, `primario` true/false), `ScandalCuratedPerson` (status por
  pessoa + `documentIds`), `ScandalContradictory`, `ScandalReviewChecklist`
  e `ScandalDossierReviewStatus`. Campos opcionais equivalentes em
  `ScandalEntity`/`ScandalDocument` para a UI futura.
- `server/dossier/curatedDossierModel.ts`: gate
  `evaluateDossierReadiness` / `assertDossierPublishable`. Bloqueia
  promoção a "dossiê confirmado" se faltar: documento primário oficial com
  URL/datas; vínculo pessoa–documento; documento do **tipo certo** para o
  status (denunciado exige a peça da denúncia — decisão de prisão cautelar
  não prova denúncia; condenado/absolvido/anulado exigem decisão judicial;
  indiciado exige relatório/nota policial); contraditório por pessoa
  acusada; marco de linha do tempo sem documento; presunção de inocência;
  checklist completo e segundo revisor diferente do autor.
- `server/data/curatedScandalDossiers.ts`: semente local com 4 registros
  (Master, INSS, mensalão, Lava Jato), todos `publicavelComoDossie: false`,
  com lacunas explícitas por registro.
- `server/routes/scandals.ts`: sinônimos de busca ampliados
  ("operação compliance zero", "liquidação extrajudicial master",
  "operação sem desconto", "descontos associativos", "CPMI do INSS",
  "Conafer"). Sinônimo só encontra registro existente; não cria caso.
- Testes: `server/dossier/curatedDossierModel.spec.ts` (9) +
  `scandals.coverage.spec.ts` (7). Área: 23/23 (com integration e
  monitoring), `tsc --noEmit` sem erros. UI não mudou, build não exigido.

## Banco Master / Operação Compliance Zero

Estado documentado: **investigação em curso, sem denúncia aceita nem
julgamento localizados** nesta curadoria. Ninguém rotulado condenado.

### Documentos primários encontrados

| Data | Documento | Fonte oficial | Sustenta |
| --- | --- | --- | --- |
| 18/11/2025 | Ato do Presidente do BC nº 1.369 — liquidação extrajudicial do Banco Master S.A. (DOU 19/11/2025 p. 278; atos 1.370 RAET Master Múltiplo, 1.371 e 1.373 na mesma página) | Banco Central / DOU — `pesquisa.in.gov.br/...data=19/11/2025&jornal=515&pagina=278` | Liquidação e liquidante. Não prova crime de pessoa alguma |
| 18/11/2025 | Comunicado ao mercado do FGC sobre pagamento de garantias | FGC (PDF oficial) | Atos 1.369/1.371/1.372/1.373; estimativa de 1,6 mi de credores / ~R$ 41 bi |
| 16/04/2026 | MJSP/PF — 4ª fase da Compliance Zero, com retrospectiva das fases 1–3 | gov.br/mj | Início em 2024 após requisição do MPF; hipótese PF de carteiras sem lastro vendidas ao BRB; 1ª fase 25 buscas/7 prisões/R$ 1,3 bi e afastamento de Paulo Henrique Costa; 4ª fase bloqueio de até R$ 22 bi |
| 04/03/2026 | STF — prisão preventiva de Vorcaro e outros (PET 15.556, rel. André Mendonça) | noticias.stf.jus.br | Cautelares de Vorcaro, Zettel, Marilson Roseno; afastamento de Paulo Sérgio Neves de Souza e Belinne Santana (BC) |
| 20/03/2026 | STF — 2ª Turma mantém prisões preventivas (PET 15.556) | noticias.stf.jus.br | Referendo unânime da cautelar |

URLs completas na semente. Nota do BC sobre a liquidação
(`bcb.gov.br/detalhenoticia/20936/nota`, citada em referências) não teve
texto extraível nesta coleta — o ato no DOU é a fonte primária usada.

### Pessoas/empresas (só o vínculo que o documento sustenta)

- **Daniel Vorcaro** — investigado; prisão preventiva STF 04/03/2026,
  mantida 20/03/2026. Contraditório: defesa nega fraude e contesta a
  prisão (via imprensa, nov/2026).
- **Fabiano Zettel, Marilson Roseno da Silva** — investigados, prisão
  preventiva STF 04/03/2026. Contraditório não levantado.
- **Paulo Sérgio Neves de Souza, Belinne Santana** (BC) — investigados,
  cautelares/afastamento STF 04/03/2026. Contraditório não levantado.
- **Paulo Henrique Costa** (ex-presidente do BRB) — investigado/afastado
  na 1ª fase segundo MJSP/PF. Prisão em abr/2026 só via imprensa.
- **Banco Master S.A.** — em liquidação extrajudicial (ato BC).
- **BRB** — citado como comprador das carteiras sob investigação; declarou-se
  instituição afetada/potencialmente lesada (via imprensa). Não é "acusado".
- Autoridades/ministros citados em manchetes e mensagens vazadas **não**
  entraram como envolvidos: sem documento primário de vínculo/status,
  citação não vira envolvimento.

### O que falta para virar dossiê confirmado

1. Nota oficial da PF da 1ª fase e das fases 5+ (retrospectiva MJSP cobre
   até a 4ª fase).
2. Documento do indeferimento pelo BC da aquisição pelo BRB (03/09/2025) —
   hoje só imprensa; fora da linha do tempo até obter.
3. Indiciamento de 15 pessoas (28/10/2026, via imprensa): obter nota/
   relatório da PF antes de promover qualquer status a "indiciado".
4. Decisão de devolução da relatoria a Mendonça (10/12/2026, via imprensa):
   obter íntegra STF (PET 16.704/15.556).
5. Contraditório de Zettel, Marilson, servidores do BC e Paulo Henrique Costa.
6. Revisão dupla assinada (segundo revisor — decisão de Jefferson).

## INSS — descontos associativos / Operação Sem Desconto

Estado documentado: operação PF/CGU, ressarcimento administrativo em
curso, prisões preventivas, CPMI encerrada sem relatório final aprovado e
primeira denúncia da PGR **noticiada** em 04/12/2026 (íntegra pendente).
Denúncia não é condenação e depende de recebimento pelo STF.

### Documentos primários encontrados

| Data | Documento | Fonte oficial | Sustenta |
| --- | --- | --- | --- |
| 23/04/2025 | PF/CGU — Operação Sem Desconto | gov.br/pf | 211 buscas, 6 prisões temporárias, sequestro >R$ 1 bi, 6 servidores afastados; estimativa PF de R$ 6,3 bi cobrados por entidades (2019–2024) |
| 23/04/2025 | CGU — relatório da auditoria | gov.br/cgu | 1.273 entrevistados; 97,6% não autorizaram o desconto |
| 25/04/2025 | INSS suspende ACTs e anuncia devolução | gov.br/inss | Suspensão administrativa dos acordos |
| 03/07/2025 | STF homologa acordo de ressarcimento (AGU/INSS/MPF/DPU/CFOAB) | gov.br/inss | Devolução administrativa dos descontos de mar/2020–mar/2025 |
| 13/11/2025 | STF — prisões preventivas (PET 14.716/14.788) | noticias.stf.jus.br | Prisão de Stefanutto e outros 9; Antunes e Lopes (Conafer) entre alvos; tornozeleira de José Carlos de Oliveira; monitoramento de Euclydes Petterson rejeitado; Conafer >R$ 708 mi segundo a PF |
| dez/2026 | AGU — balanço do ressarcimento | gov.br/agu | >5 mi de adesões, R$ 3,67 bi devolvidos (balanço AGU) |

### Pessoas/empresas

- **Alessandro Stefanutto** (ex-presidente do INSS) — prisão preventiva
  STF nov/2025; **denunciado** segundo imprensa (04/12/2026), mas o gate
  bloqueia até a peça da PGR entrar. Defesa: inocência, único ato seria
  parecer de 2017, sem ato como presidente em favor da Conafer (via imprensa).
- **Antônio Carlos Camilo Antunes** — investigado (STF/PF); contraditório
  não levantado.
- **Carlos Roberto Ferreira Lopes** (Conafer), **José Carlos de Oliveira**
  (ex-presidente do INSS/ex-ministro), **Euclydes Pettersen** (deputado;
  grafia Petterson no STF) — denunciados via imprensa, gate bloqueando;
  Pettersen afirmou inocência em nota (via imprensa).
- **Conafer** — entidade investigada; valores segundo a PF citada pelo STF.
- Pedidos de indiciamento do relatório **rejeitado** da CPMI não viraram
  status de ninguém.

### O que falta para virar dossiê confirmado

1. Íntegra da denúncia da PGR (20 pessoas) em fonte oficial — sem ela,
   "denunciado" não passa no gate.
2. Relatórios finais/indiciamentos da PF (Conafer, Contag) em documento
   oficial.
3. Ato oficial de instalação/encerramento da CPMI do INSS (20/08/2025–
   28/03/2026, relatório rejeitado 19x12 via imprensa) e destino do material.
4. Separar por entidade: desconto indevido reconhecido (ressarcimento) ×
   fraude penal imputada a pessoas.
5. Contraditório de Antunes, Lopes, José Carlos de Oliveira e Conafer.
6. Revisão dupla assinada.

## Históricos (registro mínimo, sem inventar vínculo)

- **Mensalão (AP 470)**: STF concluiu o julgamento em 17/12/2012 (53
  sessões) e publica cronologia oficial (INQ 2.245 → AP 470 em
  12/11/2007). Semente traz 1 pessoa exemplar (José Dirceu) cujo status
  "condenado" o gate bloqueia até vincular acórdão + embargos de 2014 por
  imputação. Falta a tabela completa por réu (condenado/absolvido/
  prescrito/extinto) — não publicar lista parcial como o caso inteiro.
- **Lava Jato/Petrolão**: não é caso único. Exemplo documentado: STF
  anulou em 08/03/2021 as condenações de Lula nas ações de Curitiba por
  incompetência do juízo (HC 193.726), confirmado pelo Plenário em
  14/04/2021 (8x3) — status "anulado", restrito àquelas ações. Falta
  balanço oficial MPF/PF e tabela por pessoa/processo separando mantidos,
  anulados, absolvidos, arquivados e prescritos.

## Checklist de revisão dupla (sair de monitoramento)

Para cada dossiê, antes de qualquer publicação como confirmado:

- [ ] Documento primário oficial conferido na fonte (URL, data do fato,
      data de coleta, o que sustenta/não prova)
- [ ] Vínculo pessoa–documento conferido trecho a trecho
- [ ] Status por pessoa conferido (citado/investigado/indiciado/
      denunciado/réu/condenado/absolvido/anulado/arquivado)
- [ ] Contraditório registrado para cada pessoa acusada (resposta ou
      tentativa de contato datada)
- [ ] Presunção de inocência visível na página
- [ ] Rótulos sem acusação indevida (monitoramento ≠ acusação)
- [ ] Autor assina e data; **segundo revisor** (diferente do autor)
      assina e data — `evaluateDossierReadiness` precisa retornar
      `ready: true` e a promoção editorial precisa ser registrada

## Pendências pós-deploy / decisões de Jefferson

1. **Quem faz a segunda revisão?** Sem segundo revisor, os 4 registros
   ficam em curadoria/monitoramento — recomendado não publicar como
   dossiê confirmado antes disso.
2. Prioridade de fechamento: obter íntegra da denúncia do INSS e nota de
   indiciamento do Master (destrava status), ou históricos primeiro?
3. Publicar a página como monitoramento rotulado (0 dossiês) até a
   primeira curadoria completa — mantida a recomendação anterior.
4. Pós-deploy: importar a semente para o banco só após revisão dupla;
   ligar `assertDossierPublishable` ao fluxo de aprovação em
   `server/routes/scandalReview.ts` (hoje aprovar na fila cria registro
   "investigacao" sem esse gate — fora da área exclusiva desta frente,
   não editado); busca da plataforma (`platform.ts`) ainda não usa os
   sinônimos.
5. Demo data: `server/data/scandalsFallback.ts` (só com
   `ENABLE_DEMO_DATA=true`) contém casos fictícios/imprecisos de Lava
   Jato/rachadinha — nunca habilitar em produção; substituir pela
   curadoria documentada quando houver revisão.

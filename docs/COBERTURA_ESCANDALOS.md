# Cobertura de escândalos e dossiês

Auditoria de 12/12/2026 (somente GET em produção) e plano de curadoria.
Regras que valem para tudo abaixo: **nunca inventar caso, não acusar ninguém,
monitoramento é descoberta aguardando confirmação (não é acusação), separar
notícia / monitoramento / investigação / condenação e preservar a presunção
de inocência**. Ser citado, monitorado ou investigado não significa culpa;
só há condenação quando uma decisão judicial assim o declarar, e decisões
podem ser revistas ou anuladas.

## Evidência coletada (contagens reais)

| Endpoint (GET) | Resultado |
| --- | --- |
| `/api/scandals` | HTTP 200, lista vazia: **0 dossiês** com vínculo documentado |
| `/api/escandalos/monitoramento` | HTTP 200, **99 itens**, todos `caseStatus: monitoramento` e `evidenceLevel: notícia não confirmada`; coleta em `2026-12-12T05:43:28Z`; payload de ~2,1 MB |
| `/api/platform/search/scandals?q=…` | HTTP 200, **total 0** para INSS, mensalão, Banco Master, Lava Jato, orçamento secreto, rachadinha, joias, 8 de janeiro, Americanas e corrupção |

> Nota de contrato (Frente A, 13/12/2026): `GET /api/scandals` deixou de
> responder array puro e passou a responder `{ items, cobertura }`, com
> `cobertura.estado` distinguindo `base_vazia` (sem coleta/curadoria),
> `filtro_sem_resultado`, `coleta_indisponivel` e `coleta_parcial` — a UI
> não mostra mais contador zerado como dado. O monitoramento ganhou o
> mesmo campo `cobertura` ao lado do `status` de coleta, e o Explorar
> (`GET /api/explore`) também. Contrato em `shared/estado-base.ts`.

Qualidade dos 99 itens de monitoramento:

- **Fonte citada:** o campo `source` é "Google Notícias" em 99/99 — o veículo
  original só aparece como sufixo do título. A matéria original está no link,
  mas a atribuição estruturada é fraca.
- **Documento oficial vinculado:** `investigationLinks` vazio em **99/99**.
  Cada item traz 6 `officialSearches` (PF, MPF, STF, CVM, TCU, CGU), que são
  *buscas sugeridas*, não evidência.
- **Pessoas vinculadas com documento:** nenhuma. `politicianLinks` (correspondência
  exata de nome no texto, sem documento) aparece em 9/99; `entities` em 51/99
  (ocorrências: cargo 36, órgão 24, empresa 4). Menção em notícia não é vínculo
  documentado.
- **Duplicações:** nenhuma exata por link, título, `candidateId` ou `storyKey`.
  Há duplicação semântica não agrupada (mesmo fato com manchetes diferentes,
  ex.: duas matérias sobre a devolução de uma investigação do caso Banco
  Master), e `relatedSources` tem 1 fonte em 99/99 — o agrupamento por
  história não está juntando coberturas do mesmo fato.
- **Peso:** 81/99 itens carregam timeline com 50 eventos de coleta, o que
  explica o payload de ~2,1 MB para uma listagem. Correção está em
  `server/routes/scandalMonitoring.ts`, fora da área desta frente.

## Matriz de cobertura por tema

Contagem no monitoramento por sinônimos no título/fonte/entidades
(método reproduzível; sinônimos no código, ver abaixo). "Dossiê" = item em
`/api/scandals`. Nenhum tema tem dossiê confirmado hoje.

| Tema | Dossiê confirmado | Em monitoramento | Fontes citadas | Pessoa com documento | Lacuna principal |
| --- | --- | --- | --- | --- | --- |
| INSS — fraude nos descontos de aposentados | 0 | 2 | Só notícia (Google Notícias); 0 link oficial | Nenhuma | Sem documento PF/CGU/INSS vinculado; uma das 2 matérias mistura INSS e Banco Master |
| Mensalão | 0 | 0 | — | — | Tema histórico ausente por completo; exige decisões judiciais e status por pessoa |
| Banco Master | 0 | 17 | Só notícia; 0 link oficial | Nenhuma | Maior volume e maior risco de duplicação semântica; falta documento BC/CVM/PF/STF e agrupar coberturas |
| Lava Jato / Petrolão | 0 | 0 | — | — | Histórico ausente; exige separar condenações, anulações e arquivamentos por pessoa |
| Orçamento secreto | 0 | 0 | — | — | Ausente; exige decisão STF/TCU e dados de emendas do Congresso |
| Rachadinhas | 0 | 0 | — | — | Ausente; não é um caso único — cada apuração é um registro próprio, com foro próprio |
| Joias | 0 | 0 | — | — | Ausente; verificar na fonte oficial o estado atual (investigação, arquivamento ou decisão) antes de rotular |
| 8 de janeiro | 0 | 0 | — | — | Ausente; exige separar, por pessoa, investigação, denúncia, julgamento e condenação |
| Americanas | 0 | 0 | — | — | Ausente; tema empresarial — só entra se houver vínculo político documentado (regra atual da listagem) |

Leitura honesta: hoje a página é uma **fila de descoberta jornalística**,
não uma cobertura de casos. Isso é melhor do que dossiê inventado, mas não
cumpre a promessa de "casos com documento, status e defesa" da matriz em
`docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md` (linha "Escândalos e dossiês":
0 confirmados, 99 em monitoramento — confirmado nesta auditoria).

## O que falta para cada tema sair de monitoramento

Critério único de saída (vale para todos): documento oficial primário
vinculado + vínculo pessoa–documento com trecho identificável + status
processual por pessoa com data + contraditório (defesa/posição do citado,
ou registro de que foi procurado) + revisão dupla. Sem isso, continua
monitoramento, por mais manchetes que existam.

- **INSS:** nota/operação da PF e relatório da CGU ou do INSS como documento
  primário; separar o que é fraude apurada, o que é desconto indevido
  reconhecido administrativamente e quem responde a quê. Desambiguar da
  cobertura do Banco Master.
- **Mensalão:** acórdão e decisões posteriores do STF; status final por
  pessoa (condenação, prescrição, extinção), sem rotular o caso inteiro
  como "condenado".
- **Banco Master:** documentos do Banco Central, CVM, PF e STF; agrupar as
  17 matérias por fato antes de curar; separar apuração sobre o banco,
  sobre agentes públicos e sobre ministros citados em notícias — citação
  em manchete não vira vínculo.
- **Lava Jato/Petrolão:** decisões finais e anulações do STF por pessoa;
  deixar explícito o que foi anulado e por quê, sem reapresentar acusação
  anulada como fato.
- **Orçamento secreto:** decisão do STF, dados de emendas de relator do
  Congresso/TCU e o estado atual do mecanismo; vínculo é institucional
  antes de ser pessoal.
- **Rachadinhas:** um registro por apuração (MP estadual ou federal conforme
  o foro), nunca um dossiê genérico do tema; pessoa só entra com documento
  da apuração dela.
- **Joias:** documento da PF/TCU/STF com o estado processual atual; se houve
  arquivamento, o dossiê diz arquivado — não fica "em investigação" eterno.
- **8 de janeiro:** decisões do STF por pessoa, separando organizadores,
  executores e citados; condenação só onde a decisão disser.
- **Americanas:** documentos da CVM/MPF; decisão editorial prévia sobre se
  entra sem vínculo político documentado (ver decisões abaixo).

## Plano de importação e curadoria

1. **Descoberta (automática, já existe):** GDELT/Google Notícias alimentam a
   fila de monitoramento. Melhorias pendentes fora desta área: veículo
   original estruturado, agrupamento semântico por fato, timeline de coleta
   fora do payload público.
2. **Triagem editorial:** editor escolhe o tema e abre a ficha; manchete
   sozinha nunca promove item.
3. **Documento primário:** buscar na fonte oficial competente (PF, MPF, STF,
   CGU, TCU, CVM, Banco Central, Congresso/CPI, INSS conforme o tema) e
   anexar link, data do fato, data de coleta e trecho que sustenta cada
   afirmação. Notícia entra como descoberta e repercussão, rotulada.
4. **Vínculo pessoa–documento:** pessoa só aparece como envolvida se o
   documento a citar naquele papel; correspondência de nome em notícia
   (hoje 9/99) não basta. Status é por pessoa, nunca só do caso.
5. **Contraditório:** registrar defesa/posição pública do citado ou a
   tentativa de contato, com data, antes de publicar.
6. **Revisão dupla:** quem monta não aprova; segundo revisor confere
   documento, status, rótulos (notícia/monitoramento/investigação/
   condenação) e presunção de inocência visível na página.
7. **Publicação e manutenção:** dossiê sai com fonte, datas e limitações;
   mudança de status (denúncia, julgamento, condenação, anulação,
   arquivamento) atualiza o registro com histórico, e correção segue a
   página de correções do site.
8. **Métrica de cobertura:** acompanhar por tema — dossiês confirmados,
   itens em monitoramento, % com documento oficial, % com contraditório —
   em vez de contar manchetes.

## Melhorias de código entregues nesta frente

- `server/routes/scandals.ts`: busca por sinônimos dos 9 temas
  (`SCANDAL_THEME_SYNONYMS`, `matchesScandalSearch`, `GET /api/scandals?q=`);
  deduplicação por id **e título normalizado** ao mesclar fontes;
  defaults honestos — campo ausente não vira órgão "CGU", data de hoje,
  "dossiê oficial", status "investigado", fonte "oficial" nem envolvidos
  citados em documento que não os cita; links de grafo marcados como
  "citado", não "confirmado".
- `client/pages/Escandalos.tsx`: mesma busca por sinônimos (dossiês e
  monitoramento, incluindo entidades e nomes relacionados), rótulos de
  status com ressalva ("em investigação — sem conclusão", "denúncia
  apresentada — sem julgamento", "condenação registrada na fonte"),
  "citado sem confirmação" no lugar de "suspeito", status desconhecido sem
  quebrar a página e estado vazio honesto do monitoramento ao buscar.
- `client/pages/Dossies.tsx`: gerar PDF agora exige fontes registradas pelo
  revisor (antes enviava `sources: []` fixo); minuta rotulada como não
  sendo, por si só, dossiê confirmado nem acusação.
- `server/routes/scandals.coverage.spec.ts`: 6 testes (sinônimos dos temas,
  deduplicação, defaults honestos). Área: 13/13 testes passando
  (coverage + integration + monitoring) e `tsc --noEmit` sem erros.

Pendências fora da área exclusiva (não editadas): status desconhecido vira
"investigacao" em `server/postgres/scandalAdapter.ts`; veículo/agrupamento/
payload em `server/routes/scandalMonitoring.ts`; busca da plataforma
(`/api/platform/search/scandals`, `server/routes/platform.ts`) não usa os
sinônimos e só enxerga dossiês — por isso retorna 0 para todos os temas.

## Atualização 12/12/2026 — dossiês-modelo Banco Master/INSS

Curadoria local documentada em `docs/DOSSIES_BANCO_MASTER_INSS.md`, com
semente em `server/data/curatedScandalDossiers.ts` (**não servida em
produção**, nenhum registro confirmado) e gate de revisão dupla em
`server/dossier/curatedDossierModel.ts`. Resumo: Master tem documentos
primários BC/DOU, FGC, MJSP/PF e STF (investigação, prisões preventivas;
indiciamento de out/2026 só via imprensa); INSS tem PF, CGU, INSS, STF e
AGU (operação, auditoria, ressarcimento, prisões; denúncia da PGR de
04/12/2026 só via imprensa, íntegra pendente). Mensalão e Lava Jato
registrados como históricos mínimos com fontes STF. Todos bloqueados no
gate até contraditório completo, documentos faltantes e segundo revisor.

## Decisões editoriais para Jefferson

1. **Prioridade:** curar primeiro os temas atuais com volume (Banco Master,
   INSS) ou os históricos que dão contexto ao voto (mensalão, Lava Jato,
   orçamento secreto, 8 de janeiro)?
2. **Americanas** entra sem vínculo político documentado, como caso
   empresarial de interesse público, ou fica fora do escopo?
3. **Revisão dupla** exige uma segunda pessoa: quem revisa, ou o dossiê
   espera até haver revisor?
4. Aceitar publicamente **0 dossiês confirmados** até a primeira curadoria
   completa, mantendo a página como monitoramento rotulado — recomendado —
   em vez de promover manchete a dossiê?

# Radar 15/12/2026 — sessão conjunta adiada para 17/12 e Focus 14/12

Atualização local em 15/12/2026 (terça-feira). Sem commit/push/deploy nesta
rodada. Regra mantida: **nenhum placar de plenário antes da votação**;
número sem fonte primária aberta fica rotulado como a verificar.

## O que mudou desde o radar de 14/12

### Sessão conjunta adiada: 15/12 10h → 17/12 12h

A sessão conjunta prevista para terça-feira, 15/12/2026, às 10h, com LDO
2027 e vetos na pauta, foi **adiada para quinta-feira, 17/12/2026, às 12h**.

Conferência feita em 15/12/2026:

- **Agenda oficial do Congresso Nacional**
  (`congressonacional.leg.br`, agenda de 17/12/2026 e home do exercício):
  lista sessão conjunta às 12h no Plenário da Câmara dos Deputados,
  destinada à deliberação dos vetos por número e dos PLNs nºs 2 (PLDO 2027),
  5, 9, 21, 24 (PLOA 2027), 31, 32 e 34 de 2026, além dos PRNs nºs 1/2024 e
  1/2026. É a fonte primária usada nas fichas para pauta e horário.
- O sinal do adiamento veio da cobertura da **Agência Senado de 14/12/2026,
  21h59**, reproduzida por veículos consultados em 15/12/2026. A página da
  agência (domínio `senado.leg.br`) **não abriu por bloqueio de leitura**
  nesta conferência — lacuna registrada, sem fingir conferência direta.
  A agenda oficial acima é quem sustenta o horário exibido.
- Dias da semana conferidos: 15/12/2026 = terça-feira;
  16/12/2026 = quarta-feira; 17/12/2026 = quinta-feira.

### LDO 2027 — PLN 2/2026

- Ficha atualizada: sessão prevista agora é quinta-feira, 17/12/2026, às 12h
  (sessão conjunta adiada de terça-feira, 15/12, 10h).
- Relator na CMO (Eduardo Gomes, PL-TO), aprovação na comissão em 09/12 e
  números da meta seguem como estavam no radar de 14/12: reprodução de
  agência, **a verificar no relatório final** antes de tratar como fato.
- Nenhum placar exibido. Contagem nominal só após a votação, separada por
  Casa, nos Dados Abertos.

### LOA 2027 — PLN 24/2026

- Ficha atualizada: relatório-geral do senador Eduardo Braga (MDB-AM)
  previsto para a CMO em quarta-feira, 16/12/2026 (a verificar no texto
  oficial da CMO); plenário na mesma sessão conjunta de quinta-feira,
  17/12/2026, às 12h, conforme a agenda oficial conferida.
- Nenhum valor de receita/despesa exibido antes do relatório-geral
  publicado em fonte oficial.

### Vetos presidenciais — contagem atualizada

- Pauta anterior (radar de 14/12): 34 vetos (29 parciais + 5 totais).
  **Essa contagem foi removida das fichas visíveis.**
- Pauta atual de 17/12: **36 vetos (30 parciais + 6 totais)**, conforme a
  atualização da Agência Senado reproduzida em 15/12/2026.
- Conferência cruzada na agenda oficial de 17/12/2026: a lista por número
  (2 de 2023; 6 de 2024; 15 de 2025; 13 de 2026) soma 36 vetos — o total
  fecha com a fonte primária. A divisão parciais/totais (30+6) vem da
  reprodução da agência e segue **a verificar item a item** na sessão.
- Registro estruturado atualizado em `client/lib/pautasDez2026.ts`:
  `PAUTA_VETOS_17_12_2026` (o nome antigo `PAUTA_VETOS_15_12_2026` ficou
  como alias de compatibilidade, sem contagem antiga).
- A contagem antiga de 34 permanece apenas no histórico de
  `docs/RADAR_2026-12-14_PAUTAS.md`, marcada como superada.

## Focus 14/12/2026 — só documentação, sem exibição nova

Valores do Boletim Focus divulgado na segunda-feira, 14/12/2026, segundo
reproduções consultadas em 15/12/2026 (B3/Bora Investir, Safras, Agência
Brasil via veículos):

- IPCA 2026: mediana de **5,18% → 5,20%** (quarta alta semanal seguida).
- IPCA 2027: **mantido em 5,32%**.
- PIB 2027: **0,71% → 0,70%** (nona revisão para baixo seguida).
- São medianas das expectativas das instituições consultadas — não são
  projeção oficial do BCB nem inflação realizada.

**Decisão de exibição:** o módulo de indicadores do site
(`server/economy/sources.ts`) coleta IBGE/SIDRA (IPCA realizado, PIB
realizado) e séries SGS do BCB (Selic, câmbio), mas **não tem coletor
Focus** (nem série, nem data de referência das medianas). Sem fonte
automatizada com data, os valores ficam **só neste documento** — nenhum
número do Focus foi digitado em código ou exibido como indicador.
Se um dia entrar coletor Focus, ele precisa gravar: indicador, ano-alvo,
mediana, mediana anterior, data de referência da pesquisa e data de
publicação, rotulando como expectativa de mercado.

## Lacunas nomeadas (15/12)

1. Página da Agência Senado de 14/12 21h59 não abriu (bloqueio de leitura);
   o adiamento é sustentado pela agenda oficial do Congresso de 17/12.
2. Classificação dos 36 vetos em parciais/totais (30+6) e ordem efetiva de
   deliberação: a verificar item a item na sessão.
3. Relatório-geral da LOA (16/12, CMO) e valores por órgão/área: só após o
   texto oficial publicado.
4. Números da LDO 2027: conferir no relatório final do PLN 2/2026.
5. Focus 14/12 sem coletor no módulo de indicadores: documentado, não
   exibido.

## Checklist pós-sessão de 17/12 (próxima ação)

- [ ] Abrir a pauta/ata oficial da sessão conjunta de 17/12 e confirmar
      ordem dos itens, destaques e quais vetos foram de fato deliberados.
- [ ] Vetos: conferir item a item a classificação parcial/total contra a
      lista oficial; registrar mantido/derrubado só com o resultado
      oficial de cada Casa (maioria absoluta: 257 deputados e 41 senadores).
- [ ] LDO (PLN 2/2026): conferir relatório final (meta, tolerância,
      estatais, limite de despesas) e corrigir a ficha se divergir.
- [ ] LOA (PLN 24/2026): conferir relatório-geral da CMO de 16/12 (valores
      por órgão/área) antes de exibir qualquer número.
- [ ] Após cada votação: importar o placar nominal dos Dados Abertos
      (Câmara e Senado separados), conferir a soma contra o placar
      oficial e só então exibir placar nas fichas.
- [ ] Se houver destaque ou mudança de mérito entre as Casas, registrar o
      retorno à outra Casa em vez de anunciar aprovação final.
- [ ] Economia: confirmar na coleta regular `ipcaMonth` = 0,36% e
      `ipca12` = 4,82% (nov/2026). Focus só entra se houver coletor com
      data — sem digitar número à mão.
- [ ] Atualizar `confirmacaoPrimaria` das fichas somente com a fonte
      primária aberta e arquivada nesta documentação.

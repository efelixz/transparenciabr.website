# Radar 14/12/2026 — pautas legislativas da semana (fichas honestas)

> **SUPERADO em 15/12/2026** — ver `docs/RADAR_2026-12-15_ATUALIZACAO.md`.
> A sessão conjunta de terça-feira, 15/12, às 10h foi adiada para
> quinta-feira, 17/12/2026, às 12h, e a pauta de vetos passou de 34 para
> 36 (30 parciais + 6 totais). As contagens e horários abaixo ficam apenas
> como histórico da conferência de 14/12; as fichas visíveis já refletem
> a atualização de 15/12.

Conferência em 14/12/2026 (segunda-feira). Regra aplicada: fato só com fonte
primária oficial aberta e conferida; reprodução de texto de agência oficial
em veículo de imprensa é indício forte, mas fica rotulada como
**reprodução — página primária a verificar** e nunca vira placar nem número
fechado na ficha pública. Nenhuma votação de plenário tinha ocorrido na
conferência: **nenhum placar de plenário é exibido antes da votação**.

Implementação local: `client/lib/pautasDez2026.ts` (fichas + matcher),
ligada à página de votação existente (`client/pages/Votacao.tsx`, ao lado de
`ajusteFiscal2026`), testes em `client/lib/pautasDez2026.spec.ts`. Sem loader
novo, sem endpoint novo. Local ≠ publicado: nada foi commitado/enviado.

## Sinal

Semana decisiva antes do recesso (encerramento dos trabalhos em 22/12):
sessão conjunta de terça (15/12) com LDO 2027 e 34 vetos presidenciais na
pauta reproduzida; relatório-geral da LOA 2027 previsto para quarta (16/12)
na CMO e plenário na quinta (17/12); PEC da maioridade penal aprovada na
comissão especial em 08/12 e à espera de pauta de líderes. Dias da semana
conferidos: 15/12/2026 = terça, 16/12 = quarta, 17/12 = quinta,
08/12 = terça, 09/12 = quarta, 11/12 = sexta.

## Fichas

### 1. LDO 2027 — PLN 2/2026

- **Status:** aguardando votação em sessão conjunta; sessão prevista para
  terça-feira, 15/12/2026, às 10h (previsto, pode mudar).
- **Relator na CMO:** senador Eduardo Gomes (PL-TO) — reproduções da
  Agência Câmara/Senado; **a verificar na fonte primária**.
- **CMO:** relatório final aprovado em 09/12/2026 (reprodução Agência
  Câmara) e encaminhado ao Plenário do Congresso.
- **Números do texto aprovado na comissão (a verificar no relatório final
  antes de tratar como fato):** meta de superávit primário de
  R$ 73,22 bilhões (0,5% do PIB), tolerância de R$ 36,61 bilhões,
  déficit primário de R$ 7,56 bilhões para estatais federais e limite de
  despesas primárias de R$ 2,56 trilhões.
- **Link oficial:** página primária da pauta da sessão de 15/12 não foi
  localizada aberta nesta conferência — lacuna nomeada, sem URL chutada.
- **Como isso te afeta:** ficha `impactoLdo2027()` com premissas rotuladas;
  nenhum impacto em reais estimado.

### 2. LOA 2027 — PLN 24/2026

- **Status:** aguardando relatório-geral na CMO (previsto para
  quarta-feira, 16/12/2026) e votação em sessão conjunta (prevista para
  quinta-feira, 17/12/2026), segundo o calendário da CMO reproduzido pela
  imprensa — **a verificar no calendário oficial da CMO**.
- **Relator-geral:** senador Eduardo Braga (MDB-AM) — a verificar.
- **Valores:** nenhum total de receita/despesa exibido. Sem relatório-geral
  publicado em fonte oficial, qualquer número seria cópia de imprensa.
- **Link oficial:** a verificar (página da CMO/calendário oficial).

### 3. Vetos presidenciais — pauta de terça-feira (15/12/2026)

- **Total anunciado:** 34 vetos (29 parciais + 5 totais), além de projetos
  de abertura de crédito e de resolução — reprodução do texto da Agência
  Senado; lista completa e ordem **a verificar na pauta primária**.
- **Destaques nomeados nas reproduções:** parciais VET 14/2023 (Lei Geral
  do Esporte), VET 32/2025 (Estatuto Digital da Criança e do Adolescente),
  VET 30/2026 (transporte público coletivo urbano); totais VET 24/2024
  (vale-cultura para esporte) e VET 1/2026 (idades máximas em polícias
  militares/bombeiros).
- **Registro estruturado:** `PAUTA_VETOS_15_12_2026` em
  `client/lib/pautasDez2026.ts`, com `confirmacaoPrimaria: "pendente"`.
  Item a item só entra na ficha pública depois da pauta oficial conferida.

### 4. PEC da maioridade penal (18 → 16 anos)

- **Status:** aprovada na comissão especial da Câmara em terça-feira,
  08/12/2026, por 22 votos a 7 (reproduções do texto da Agência Câmara);
  aguarda inclusão na pauta do Plenário, que depende do presidente da Casa
  e de acordo entre líderes — sem data confirmada em fonte primária.
- **Texto:** reúne PECs 32/2015, 8/2026 e 9/2026; relator Mendonça Filho
  (PL-PE); redução para todos os crimes, com tratamento diferenciado e
  cumprimento em estabelecimentos separados dos adultos (detalhamento por
  lei posterior, a verificar no texto primário).
- **Página primária localizada por citação:** notícia da Agência Câmara de
  08/12/2026 sobre a aprovação na comissão (URL citada em referência
  bibliográfica consultada). A página não abriu nesta conferência
  (destino indisponível na leitura), portanto placar da comissão e texto
  seguem **a verificar na fonte primária** — não exibidos como fato
  confirmado.
- **Quórum (art. 60 da CF):** 308 votos em dois turnos na Câmara; 49 em
  dois turnos no Senado. **Nada em vigor:** maioridade penal segue aos 18
  anos (art. 228 da CF).

## IPCA novembro/2026 — IBGE (fonte primária conferida)

Release oficial do IBGE (Agência de Notícias), conferido em 14/12/2026:
https://agenciadenoticias.ibge.gov.br/agencia-sala-de-imprensa/2013-agencia-de-noticias/releases/49019-ipca-fica-em-0-36-em-novembro

- IPCA novembro/2026: **0,36%** no mês (outubro: 0,14%).
- Acumulado no ano: **4,47%**. Acumulado em 12 meses: **4,82%**
  (12 meses anteriores: 4,63%).
- Maior pressão: Alimentação e bebidas (+1,70%, impacto de 0,36 p.p.);
  tomate +43,36% no mês. INPC no mesmo release: 0,41% no mês, 4,89% em
  12 meses.
- **Exibição:** o módulo de indicadores existente (Economia, séries
  `ipca12`/`ipcaMonth` do IBGE/SIDRA 1737, `server/economy/sources.ts`)
  coleta a série oficial automaticamente — o dado de novembro entra pela
  coleta regular com fonte e período, sem valor digitado à mão. A meta de
  inflação (3% ± 1,5 p.p., CMN) **não** foi conferida em fonte primária
  nesta rodada: não é exibida como fato aqui.

## Lacunas nomeadas

1. Pauta primária da sessão conjunta de 15/12 (horário, ordem, destaques):
   não localizada aberta — LDO, vetos e créditos ficam "a verificar".
2. Números da LDO 2027: só em reproduções de agência; conferir no
   relatório final do PLN 2/2026.
3. Calendário da LOA (16/12 CMO, 17/12 plenário) e relator-geral: só em
   reproduções; conferir na CMO. Nenhum valor da LOA exibido.
4. PEC da maioridade: notícia primária localizada por citação, mas a
   página não abriu; placar 22x7 da comissão e texto a verificar.
5. Meta de inflação do CMN e data do próximo IPCA: não conferidas em
   fonte primária nesta rodada.

## Checklist de conferência pós-votação (próxima ação)

- [ ] Abrir a pauta oficial da sessão conjunta de 15/12 (Senado/Câmara) e
      confirmar ordem dos itens, destaques e vetos item a item.
- [ ] Conferir no relatório final do PLN 2/2026: meta, tolerância,
      estatais e limite de despesas; corrigir a ficha se divergir.
- [ ] Após cada votação: importar o placar nominal dos Dados Abertos
      (Câmara e Senado separados), conferir soma contra o placar oficial
      e só então exibir placar na ficha.
- [ ] Se houver destaque ou mudança de mérito entre as Casas, registrar o
      retorno à outra Casa em vez de anunciar aprovação final.
- [ ] LOA: conferir relatório-geral na CMO em 16/12 (relator, valores por
      órgão/área) antes de exibir qualquer número; plenário em 17/12 idem.
- [ ] PEC maioridade: verificar a notícia primária da Agência Câmara de
      08/12 (placar da comissão e texto) e monitorar a pauta do Plenário;
      não anunciar data sem confirmação primária.
- [ ] Economia: confirmar na próxima coleta que `ipcaMonth` = 0,36% e
      `ipca12` = 4,82% (nov/2026) no módulo de indicadores.
- [ ] Atualizar status das fichas (`confirmacaoPrimaria`) somente com a
      fonte primária aberta e arquivada na doc.

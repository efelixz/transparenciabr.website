# Dataset Legis no Hugging Face — avaliação de uso

Avaliação feita em 13/12/2026, somente leitura. Dataset:
`Marco12collav/legis-votacoes` (Hugging Face, licença declarada CC BY 4.0
para a organização dos dados; registros oficiais seguem os termos de cada
casa). Atualizado em 08/12/2026. Amostra inspecionada localmente:
`parlamentares.parquet`, `votacoes.parquet` e votos de Câmara, Senado e
Assembleia do Acre. Nenhum arquivo do dataset entrou no repositório.

## O que a fonte declara (e o que a amostra confirma)

| Tabela | Linhas declaradas | Amostra |
|---|---|---|
| `votacoes` | 2.542 | 2.542 ✓ |
| `votos` | 501.564 | Câmara 464.476 + Senado 16.038 + AC 709 (amostras) |
| `parlamentares` | 865 | 865 ✓ |

- Cobertura declarada: Câmara 1.147 votações (14/03/2023–03/12/2026),
  Senado 438 (08/02/2023–18/11/2026), assembleias AC, CE, PB, PI, RN e RO.
  As outras 21 casas estão mapeadas na fonte com o motivo (página/PDF não
  lido, leitura automática proibida/exigindo credencial, ou voto nominal
  não localizado/não verificável).
- Chave declarada e presente: `casa` + `uf` + `votacao_id`; votos ligam a
  votações por esse trio. `parlamentar_id` é o código da casa na fonte.
- Proveniência declarada por casa, com `url_fonte`, `url_materia` e
  `lido_em` por votação. Câmara: arquivos anuais dos Dados Abertos.
  Senado: dados abertos do Senado, com leitura interrompida em 01/12/2026
  por regra de robots.txt — frescor do Senado no dataset é 18/11/2026.
- Votações secretas (313) entram só com placar, sem votos individuais;
  o gerador recusa publicar se uma secreta tiver voto individual.
- Limpeza de dado pessoal declarada sobre textos livres (ementa, objeto,
  resultado): CPF/RG/telefone/e-mail/data de nascimento viram rótulo de
  omissão; 77 ementas saem omitidas por inteiro, com link da fonte.

## Evidências da amostra (13/12/2026)

- Esquemas conferidos nos Parquet: `votacoes` (26 colunas, incluindo
  placar, `placar_origem`, `secreta`, `sem_votos_individuais`, URLs),
  `votos` (casa, uf, votacao_id, data, parlamentar_id, nome_na_fonte,
  voto, partido_na_data), `parlamentares` (865 linhas).
- Varredura por padrões de CPF, e-mail e telefone nos textos de
  `votacoes`: **0 ocorrências**. Isso é evidência de amostra, não prova
  de ausência total — a própria fonte declara que a regra pode deixar
  passar forma que não conhece.
- Consistência interna: nas 1.145 votações da Câmara presentes em
  `votos`, a contagem de Sim/Não por voto individual bate com o placar
  `oficial` em 100% dos casos, sem votante duplicado. Senado: placar é
  soma dos votos publicados (`placar_origem` = soma), então a conferência
  é tautológica; só 198 das 438 votações do Senado têm votos individuais
  (as demais são secretas ou sem lista).
- Conferência contra a fonte primária oficial **não foi possível neste
  ambiente**: as APIs dos Dados Abertos da Câmara e do Senado não
  responderam daqui (bloqueio já conhecido do ambiente, 403/vazio).
  Nenhuma divergência foi observada — mas também nenhuma conferência
  externa foi concluída. Tratar como pendência do teste em staging.

## Dado pessoal

- `votos` traz apenas voto público de parlamentar, nome parlamentar/
  nome na fonte, partido na data e código da casa. Sem CPF, e-mail,
  telefone ou endereço nas colunas estruturadas.
- O risco residual está no texto livre (ementa/objeto) das assembleias,
  onde a limpeza é por regra de termos. Uso restrito exige repetir essa
  varredura no importador e nunca exibir ementa omitida como texto.

## Onde preencheria lacunas nossas

- **Histórico federal 2023–2026:** Câmara completa no período com votos
  individuais (464 mil linhas) e Senado parcial (abertas). Serviria para
  acelerar o backfill histórico já planejado — como **fonte secundária de
  conferência**, não como substituta da importação oficial.
- **Assembleias:** AC, CE, PB, PI, RN e RO com voto nominal. Hoje só MG e
  AM estão integradas entre as assembleias; nenhuma das seis novas está.
  O mapa de lacunas das outras 21 (com motivo por casa) é útil como
  backlog honesto, inclusive registrando que MG e AM não estão neste
  dataset — ou seja, ele não substitui nossas integrações atuais.

## Veredito: USO RESTRITO (fonte secundária conferível)

Pode ser usado como fonte secundária para descoberta, conferência e
planejamento de importação. **Não pode virar fato exibido ao cidadão sem
conferência na fonte primária oficial** da casa correspondente. Motivos:
proveniência declarada é boa e a amostra é internamente consistente, mas
(1) a conferência externa não foi concluída neste ambiente, (2) a limpeza
de texto livre é baseada em regras e pode falhar em formas novas, (3) o
Senado parou em 18/11/2026 por decisão de leitura da fonte, e (4) CC BY
cobre a organização dos dados — os registros seguem os termos de cada
casa, que precisam ser respeitados na exibição.

## Teste mínimo de importação em staging (antes de qualquer uso)

1. Amostra de 30 votações (10 Câmara, 10 Senado, 10 assembleias de pelo
   menos 2 UFs novas), importada para tabela de staging isolada com a
   proveniência (`url_fonte`, `lido_em`, hash do arquivo) preservada.
2. Conferência automática contra a API/arquivo oficial da casa: placar,
   total de votantes e voto por parlamentar_id. Critério de aceitação:
   100% de placares iguais e ≥99% dos votos individuais iguais, com toda
   divergência listada e explicada; divergência não explicada reprova a
   casa inteira no teste.
3. Varredura de dado pessoal nos textos importados (CPF, RG, e-mail,
   telefone, data de nascimento) com tolerância zero para exibição:
   texto com achado fica fora da camada pública até revisão.
4. Teste de chave: nenhuma colisão de `votacao_id` fora do trio
   casa+uf; voto secreto sem linhas em `votos`.
5. Só depois: decisão de promover casa a casa para a importação oficial
   de produção (que continua sendo a fonte primária exibida).

## Pendências e decisões de Jefferson

- Autorizar o teste de staging acima (requer ambiente com acesso às APIs
  oficiais das casas).
- Atribuição CC BY na UI caso qualquer dado derivado seja exibido.
- Se o teste reprovar uma casa, ela fica fora; se aprovar, o dataset
  continua secundário — a fonte exibida ao cidadão segue a oficial.

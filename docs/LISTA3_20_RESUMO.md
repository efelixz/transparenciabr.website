# Terceira lista de 20 melhorias — resumo

Implementada localmente em 4 rodadas paralelas (2026-12-13), sem
commit/push/deploy, sem banco de produção/segredos e sem dado inventado.
Rotas montadas em `server/index.ts` **sem loaders ligados**: leituras
respondem lacuna explícita, cálculo/simulação puros funcionam, nenhum
envio externo existe e não há escrita pública de newsletter/zeladoria.
Código local sem loader não é cobertura em produção.

Detalhe por rodada: `LISTA3_RODADA1.md` … `LISTA3_RODADA4.md`.

## Rodada 1 (itens 1–5)
1. Newsletter da cidade — opt-in explícito, edição só de conteúdo
   aprovado, outbox local deduplicada, canal externo recusado em código,
   descadastro sem reativação silenciosa; sem rota de assinatura ainda.
2. Podcast diário — roteiro só de aprovados com fonte falada, RSS válido,
   áudio só com provedor configurado, imitação de voz real recusada.
3. Vídeo curto do dia — roteiro em 3 cenas + SVG 1080×1920 animado
   exportável, fonte na tela, recusa sem título/fonte/aprovação.
4. Mapa de obras — fonte oficial obrigatória, atraso só de datas
   oficiais, lista acessível equivalente, sem geocodificação inventada.
5. Comparador de salários de cargos — mesma régua/período/fonte,
   lacuna ≠ zero, não comparável marcado, sem vencedor.

## Rodada 2 (itens 6–10)
6. Carga de impostos — faixa rotulada estimativa, alíquota sempre com
   origem visível.
7. Financiamento da casa — Price × SAC × aluguel, premissas visíveis,
   sem promessa de banco.
8. Aluguel/imóvel por bairro — só pesquisa identificada com metodologia;
   bairro sem dado = lacuna, cidade só como contexto rotulado.
9. Trânsito/deslocamento — tempo estimado com premissas editáveis;
   dado/promessa só com fonte oficial.
10. Qualidade do ar — índice só da fonte oficial por estação com
    data/hora; sem dado atual = desatualizado/sem-estação, nunca zero.

## Rodada 3 (itens 11–15)
11. Alertas chuva/enchente — fonte oficial `.gov.br`, validade
    obrigatória para afirmar vigente, vencido rotulado, sem envio externo.
12. Calendário eleitoral — só Justiça Eleitoral `.jus.br`; recusa
    título de eleitor/CPF, orienta TSE/e-Título/TRE.
13. Processo em linguagem simples — CNJ validado, segredo de justiça =
    lacuna total, CPF mascarado, parte particular só com iniciais,
    tradução ao lado do texto oficial.
14. Benefícios sociais — regra oficial citada + link oficial, triagem
    sem gravar e sem decidir elegibilidade.
15. Concursos — edital oficial com link, expirado rotulado e oculto por
    padrão, filtro cidade/escolaridade.

## Rodada 4 (itens 16–20)
16. Cursos gratuitos — fonte oficial, gratuidade declarada, expirado
    rotulado sem link.
17. Farmácia Popular — estoque só com apuração datada e fonte; sem
    apuração, disponibilidade desconhecida.
18. Vacinação — calendário/campanhas oficiais, idade sem regra = lacuna,
    aviso de não substituir profissional de saúde.
19. Coleta de lixo/reciclagem — filtro por IBGE exato, horário de outra
    cidade nunca aparece, lacuna por município sem fonte da prefeitura.
20. Zeladoria cidadã — nasce pendente, moderação com trilha, privacidade
    de quem reporta, público só agregado; nenhuma rota de escrita montada.

## Pendências pós-deploy (geral)
Ligar loaders/coletores oficiais por item e verificar cada rota pública
antes de qualquer número chegar ao cidadão; persistência e provedor de
envio da newsletter só com aprovação; TTS genérico + storage do podcast;
MP4 do vídeo curto; store Postgres + revisor + storage de fotos da
zeladoria; ampliar allowlist de domínios oficiais (`.edu.br`, prefeituras
fora de `.gov.br`) só com revisão explícita.

## Decisões registradas (2026-12-13)

Jefferson delegou a escolha ("você escolhe o que é melhor"). Fica assim:

- **Revisor único inicial: Jefferson** — zeladoria, blog e o conteúdo
  aprovado que alimenta newsletter, podcast e vídeo passam pela mesma
  aprovação registrada. Segundo revisor entra depois, sem mudar o gate.
- **Newsletter: sem provedor por enquanto.** A fila local já existe;
  provedor de envio só depois do deploy e de existir lista real com
  opt-in, para não pagar nem coletar e-mail antes da hora. Quando
  entrar, será provedor com descadastro e reputação própria, chave
  cadastrada por Jefferson direto no ambiente.
- **Podcast: TTS genérico configurável**, nunca imitação de voz real;
  sem provedor configurado, sai o roteiro e o RSS sem áudio, com a
  lacuna nomeada.
- **Cidades prioritárias: São Paulo primeiro** (piloto já existente de
  transporte, combustível e contratos), depois as capitais por ordem de
  população conforme as fontes oficiais de cada uma responderem.
- Commit local feito (blog + lista 3); push e deploy pela via combinada
  do pacote pelo PC de Jefferson, com os segredos do Coolify/GitHub
  cadastrados direto por ele.

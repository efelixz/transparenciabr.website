# Lista 3 — Rodada 4 (itens 16–20)

Implementação local isolada, sem commit/push/deploy, sem dado inventado.
Código: `server/lista3/rodada4/`, `client/components/lista3/rodada4/`.
Nenhum arquivo compartilhado foi editado (`server/index.ts`,
`client/App.tsx` intactos; `server/blog/` e `shared/blog.ts` da frente
paralela não foram tocados).

Testes desta rodada: **37 passando em 7 arquivos**
(`npx vitest --run server/lista3/rodada4 client/components/lista3/rodada4`:
29 no servidor + 8 no cliente). Typecheck do projeto (`npx tsc --noEmit`):
**limpo, exit 0** no momento desta rodada.

Regra de leitura (igual às rodadas anteriores): código local pronto ≠
cobertura em produção. Cada item só conta para o cidadão após deploy +
coleta/importação da fonte oficial + verificação na rota pública.

## Integração (coordenador)

```ts
import { createLista3Rodada4Router } from "./lista3/rodada4";
app.use("/api/lista3/rodada4", createLista3Rodada4Router({
  carregarCursos, carregarFarmaciaPopular, carregarVacinacao,
  carregarColeta, carregarResumoZeladoria,
}));
```

Rotas de leitura: `GET /cursos-gratuitos?modalidade=&area=`,
`GET /farmacia-popular?ibge=&uf=`, `GET /vacinacao?idade_meses=&ibge=&uf=`,
`GET /coleta-lixo?ibge=&municipio=`, `GET /zeladoria/resumo`.
Sem loaders, todas respondem lacuna explícita. Componentes em
`client/components/lista3/rodada4/` (exportados pelo `index.ts`).

## 16. Cursos gratuitos do governo

- **Entregue:** modelo + validação + parser CSV + montagem
  (`server/lista3/rodada4/cursosGratuitos.ts`) e componente
  `CursosGratuitos.tsx`. Curso só entra com fonte oficial (reusa
  `server/rodada3/fonte.ts`), gratuidade declarada na coleta e link de
  inscrição https em domínio oficial (link de agregador/terceiro é
  rejeitado — risco de golpe). Carga horária e certificado só aparecem
  se a fonte declarou; certificado ausente vira "não informado na
  fonte". Prazo vencido ⇒ seção **Expirados** rotulada, sem link de
  inscrição; sem prazo na fonte ⇒ seção própria, nunca "inscrições
  abertas" presumido.
- **Lacuna:** nenhum curso foi coletado ainda; sem loader a rota
  responde lacuna. Fontes oficiais de partida para o coletor (conferir
  o catálogo exato e registrar a URL específica na coleta): Escola
  Virtual de Governo/Enap e páginas de cursos do gov.br/MEC. Limitação
  conhecida: instituições em domínio `.edu.br` (institutos/universidades
  federais) não passam na allowlist atual de domínios oficiais
  (`.gov.br/.jus.br/.leg.br/.mp.br/.def.br`) — ampliar exige revisão
  explícita da allowlist, não chute.
- **Pós-deploy:** coletor agendado por fonte com prazo de inscrição
  preservado, expiração automática pela data, verificação na rota.

## 17. Farmácia Popular

- **Entregue:** unidades credenciadas, medicamentos do programa e
  apurações de estoque (`farmaciaPopular.ts`) + componente
  `FarmaciaPopular.tsx`. Tudo só com fonte oficial. **Estoque só é
  exibido com data de apuração (`apuradoEm`) e fonte**; sem apuração, a
  unidade mostra "disponibilidade desconhecida aqui — nunca presumida".
  Apuração com mais de 7 dias é rotulada **desatualizada**. Cidade sem
  unidade coletada é lacuna ("não significa que não exista unidade").
  Parsers CSV de unidades, medicamentos e estoque (estoque sem
  `apurado_em` é rejeitado).
- **Lacuna:** nenhuma unidade/medicamento/estoque coletado ainda. Fonte
  oficial de partida: Ministério da Saúde/gov.br (página do programa e
  listas oficiais). Estoque em tempo real por unidade depende de fonte
  oficial datada que talvez não exista para todas as unidades — onde
  não existir, a lacuna permanece, sem promessa de disponibilidade.
- **Pós-deploy:** coletor das listas oficiais; estoque só ligar onde
  houver apuração datada com fonte; verificação na rota pública.

## 18. Vacinação

- **Entregue:** regras de calendário por faixa etária em meses,
  campanhas com período e postos (`vacinacao.ts`) + componente
  `Vacinacao.tsx`. Idade consultada sem regra oficial coletada que a
  cubra ⇒ lacuna ("não significa que não haja vacina devida"). Campanhas
  vigentes/futuras/encerradas separadas pela data. Posto só com fonte
  oficial; sem posto coletado, lacuna (nunca posto de outra cidade).
  Aviso fixo: não substitui profissional de saúde nem a caderneta.
  Parsers CSV de regras e campanhas.
- **Lacuna:** calendário/campanhas/postos ainda não coletados. Fonte
  oficial de partida: Ministério da Saúde/PNI (calendário nacional e
  campanhas) e secretarias municipais/estaduais para postos.
- **Pós-deploy:** coletor do calendário e das campanhas com vigência;
  revisão humana a cada mudança oficial do calendário; verificação na
  rota pública.

## 19. Coleta de lixo e reciclagem

- **Entregue:** registros por município (domiciliar, seletiva, ecoponto,
  volumosos) com dias/horários/endereço só da fonte oficial da
  prefeitura (`coletaLixo.ts`) + componente `ColetaLixo.tsx`. A montagem
  exige IBGE e filtra por **igualdade exata**: horário de outra cidade
  nunca aparece; sem município, nenhum horário é exibido. Cidade sem
  coleta oficial ⇒ lacuna nomeada. Ecoponto exige endereço publicado.
  Horário ausente na fonte ⇒ só os dias, com lacuna de horário. Parser
  CSV por prefeitura.
- **Lacuna:** nenhuma cidade coletada ainda; cobertura é municipal e
  cresce cidade a cidade (não há fonte nacional única). Prefeituras em
  domínio fora da allowlist oficial (ex.: `.org.br`/domínio próprio sem
  `.gov.br`) serão rejeitadas até revisão explícita da allowlist.
- **Pós-deploy:** coletor por prefeitura priorizando cidades com mais
  acesso, com data de coleta e revalidação periódica (rota muda).

## 20. Zeladoria cidadã

- **Entregue:** modelo + validação + fila de moderação
  (`zeladoria.ts`, padrão de `server/rodada4/correction.ts`) e componente
  `ZeladoriaCidada.tsx` (formulário acessível + resumo agregado).
  Reporte com categoria, descrição, município/bairro/endereço,
  localização opcional (validada dentro do Brasil) e foto como
  metadado de referência interna (tipo/tamanho validados; link público
  e base64 recusados). Nasce **pendente**; decisão de revisor exige
  justificativa e segue transições válidas com trilha append-only;
  aprovar não publica nem encaminha sozinho. Anti-spam: honeypot, tempo
  mínimo, rate-limit (reusa `SlidingWindowRateLimiter`), limites,
  link na descrição recusado e sinalização de possível duplicado ao
  revisor. **Privacidade:** nome/contato opcionais, internos, com
  consentimento para retorno; a única visão pública é o resumo
  **agregado** (contagens) — testado que nome/contato/descrição/foto/
  coordenada não vazam nele.
- **Lacuna registrada (proposital):** **nenhuma rota pública de escrita
  foi montada** — só `GET /zeladoria/resumo` (agregado ou lacuna). Sem
  `onEnviar`, o formulário aparece desabilitado com a lacuna, sem fingir
  envio. Abrir o reporte exige, antes: store persistente (Postgres),
  revisor responsável pela fila, storage moderado de fotos (com remoção
  de metadados EXIF), política de retenção/privacidade publicada e
  canal de encaminhamento à prefeitura (sem nome/contato de quem
  reportou).
- **Pós-deploy:** só abrir escrita após os itens acima + teste de spam/
  moderação em staging; publicar só o resumo agregado.

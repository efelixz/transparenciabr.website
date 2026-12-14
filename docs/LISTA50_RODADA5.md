# Lista 50 — Rodada 5 (itens 41–50, confiança pública)

Implementação local isolada sobre HEAD `61999cf`, sem commit/push/deploy,
sem dado inventado, sem envio externo. Código somente em
`server/lista50/rodada5/`, `client/components/lista50/rodada5/` e este
documento. Nenhum arquivo compartilhado foi editado.

Validação: **29 testes passando** (19 domínio + 4 rotas + 6 cliente,
`npx vitest --run server/lista50/rodada5 client/components/lista50/rodada5`).
Typecheck do projeto (`npx tsc --noEmit`): nenhum erro em
`lista50/rodada5` (erros restantes são das rodadas 3/4 paralelas, fora
desta frente). Nenhum build foi rodado nesta
rodada (medição sobre o `dist/` existente, build de 2026-12-13 23:50 UTC,
para não conflitar com as frentes paralelas).

Regra de leitura: código local pronto ≠ cobertura em produção. Cada item
só conta para o cidadão após integração + deploy + fonte ligada +
verificação na rota pública.

## Fiação (coordenador)

Servidor, em `server/index.ts`:

```ts
import { createLista50Rodada5Router } from "./lista50/rodada5";
app.use("/api/lista50/rodada5", createLista50Rodada5Router({
  provedoresExportacao: { politico: carregarFichaPolitico, municipio: carregarFichaMunicipio, contrato: carregarFichaContrato, votacao: carregarFichaVotacao },
  carregarFilasModeracao, // () => { correcoes, zeladoria } das filas PG existentes
  carregarMedicaoBundle,  // () => MedicaoBundle do dist publicado
}));
```

Rotas só de leitura: `GET /cobertura`, `GET /metodologia`,
`GET /moderacao/resumo`, `GET /exportar/:tipo/:id.csv|.html`,
`GET /auditorias/limites`, `GET /desempenho`, `GET /seo/plano-prerender`.
Sem loader, lacuna nomeada. Escrita pública de correção/zeladoria continua
em `server/routes/filas.ts` atrás de flag (decisão de Jefferson + revisor
nomeado); alertas são locais no aparelho, sem rota.

Cliente (`client/components/lista50/rodada5/`): `CoberturaAtualizada` em
`/cobertura`, `ComoTrabalhamosCompleto` em `/como-trabalhamos`,
`ResumoModeracaoPublico` onde o agregado for publicado,
`AlertasLocaisFila` na página da cidade com estado persistido via
`serializarEstadoLocal`/`restaurarEstadoLocal` (localStorage),
`ExportarFichaLigada` em ficha com fonte, `MatrizResponsivaUi`/
`OrcamentoDesempenhoUi` em página de transparência técnica, se criada.

## Tabela item / status / evidência / lacuna

| Item | Status | Evidência medida | Lacuna nomeada |
|---|---|---|---|
| 41 Cobertura pública atualizada | Inventário real + frescor executável | 16 módulos, 16 completos (3 estados), verificado 2026-12-12, idade 1 dia em 2026-12-13, 1 módulo sem nada publicado (blog); validade 30 dias com alerta de vencido; sem percentual (sem denominador honesto) | Reverificação no site público é manual/periódica; inventário envelhece se ninguém atualizar `shared/cobertura.ts` + doc-fonte |
| 42 Como trabalhamos completo | Página existente auditada por contrato | 9/9 seções obrigatórias presentes na página real + FAQ; 0 contato não publicado; contato permitido = `contato@transparenciabr.com.br` (Termos) | Telefone/endereço postal não confirmados — seguem não exibidos, por decisão, não por esquecimento |
| 43 Correção cidadã com moderação | Domínio+filas já fiados; visão pública nova | Nasce `pendente`, sem prova recusada, trilha `recebida→em_revisao` sem vazar e-mail/nota/texto na visão pública (teste) | Flag `CORRECOES_PUBLICAS_ENABLED` desligada por padrão; abrir exige revisor nomeado |
| 44 Zeladoria com moderação | Domínio+filas já fiados; agregado público com varredura | Reporte nasce `pendente`; agregado sem nome/contato/coordenada/foto/descrição (teste com dado secreto); chave pessoal no objeto público = erro, não limpeza silenciosa | Flag `ZELADORIA_PUBLICA_ENABLED` desligada; storage de foto moderado e encaminhamento à prefeitura inexistentes |
| 45 Alertas opt-in sem envio externo | Fila local persistível deduplicada | Dedupe entre atualizações (2ª vez: 0 novos); restauração descarta 3 itens adulterados (canal e-mail, aviso "enviado", chave duplicada); envio externo recusado em código | Persistência no aparelho ainda não ligada na página da cidade; canal externo não existe (exigiria decisão/provedor/base legal) |
| 46 Exportação CSV/PDF ligada | Camada de ligação por provedor pronta | CSV anti-fórmula (`'=2+2`), rodapé fonte+data nos 2 formatos, teto 5.000 linhas sem truncamento silencioso, sem provedor = 404 com lacuna | Nenhum provedor real ligado ainda (rota atual da Lista 4 segue sem loader = 404); PDF é HTML imprimível, não PDF binário |
| 47 Acessibilidade leitor de tela e foco | Auditoria executável estendida | 31 páginas reais: **0 alta, 24 média, 221 baixa** (ocorrências): campo-sem-rótulo 22, salto de título 2, text-xs 215, h1-múltiplo 6; regras novas: tabindex positivo, focável em aria-hidden, skip-link sem alvo, label órfão | **Sem leitor de tela real** (NVDA/VoiceOver/TalkBack), sem teclado na página montada, sem teste com pessoas — conformidade WCAG não prometida; campo-sem-rótulo é heurística (confirmar label associado fora da tag) |
| 48 Responsivo visual documentado | Matriz estática 7 larguras consolidada | Script real: **173 arquivos .tsx, 0 achados** em 320/360/390/768/1024/1280/1440 (contagem de arquivos varia com frentes paralelas) | **Limite visual**: estático não renderiza; matriz visual com navegador pendente; 0 achado estático ≠ responsivo verificado |
| 49 Desempenho orçamento travado | Gate que lança + CLI que sai 1 | Dist existente: carga inicial **141.759 B gzip / 250.000** (folga 108.241), maior chunk Economia 91.160/150.000, precache 1.865/50.000 — dentro; CLI sai 1 com dist estourado e 0 dentro (teste) | Medição sobre dist de 2026-12-13 23:50 UTC, sem rebuild nesta rodada; sem medição de campo (Lighthouse/Web Vitals em aparelho real); gate ainda não está no CI/build |
| 50 SEO entidade + pré-render dinâmico avaliado | Auditoria + gerador de meta + plano | Títulos por entidade já fiados em 4 páginas dinâmicas (político, votação, caso, município); pré-render estático gera 17 rotas no dist; meta de entidade escapa injeção e troca canonical (teste); plano com 1 opção recomendada (meta sob demanda com cache) | Rota dinâmica sem JS ainda serve meta genérica até ligar o gerador no fallback; SSR completo é decisão arquitetural própria; **nenhuma posição em buscador prometida** |

## Detalhes por item

### 41. Cobertura pública atualizada
Reaproveita `shared/cobertura.ts` (16 módulos, transcrição de
`docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md`, já exibido em `/cobertura`) e
acrescenta `avaliarInventario()`: completude dos três estados
(produção verificada / código local / lacuna), idade e vencimento
(30 dias), duplicado/campo vazio como problema nomeado. Código local
nunca entra na conta; percentual de cobertura é recusado por construção
(não há denominador honesto).

### 42. Como trabalhamos completo
A página da Lista 5 já tinha metodologia/fontes/gate/correções/contato
sem inventar. Novo: `auditarMetodologia()` transforma as 9 seções em
contrato testável sobre o arquivo real e aponta e-mail/telefone que não
seja o canal publicado nos Termos (`contato@transparenciabr.com.br`) como
contato inventado.

### 43–44. Correção e zeladoria com moderação
Domínio e filas PG já existiam e estão fiados atrás de flag
(`server/routes/filas.ts`). Novo: fronteira pública por whitelist —
correção expõe só id/status/datas/ações da trilha; zeladoria expõe só o
agregado da Lista 3, com varredura estrutural que lança erro se chave
pessoal/coordenada vazar. Abrir as flags continua decisão de Jefferson
com revisor nomeado; nada aqui abre escrita pública.

### 45. Alertas opt-in sem envio externo
Domínio da Lista 4 (opt-in explícito, canal ≠ local recusado, dedupe
assinatura+contrato) + persistência versionada para o aparelho com
restauração defensiva: estado adulterado (canal externo, aviso marcado
enviado, duplicado) é descartado na leitura. `tentarEnvioExterno` e
`canalExternoDisponivel` recusam sempre — nenhum envio externo existe.

### 46. Exportação CSV/PDF ligada
Motor da Lista 4 (RFC 4180, anti-fórmula, coluna sensível recusa tudo,
rodapé fonte+data, HTML imprimível) estava montado **sem loader**
(404 na prática). Novo: registro de provedores por tipo
(político/município/contrato/votação) injetável, teto de 5.000 linhas
com recusa explícita e filename saneado. Falta o coordenador ligar as
consultas reais com fonte+data de coleta.

### 47. Acessibilidade leitor de tela e foco
Auditoria da Lista 4 + regras de ordem de foco/leitor: tabindex
positivo, focável dentro de `aria-hidden`, skip-link sem alvo, salto de
nível de título, `label htmlFor` órfão. Medido nas 31 páginas reais:
0 alta / 24 média / 221 baixa (detalhe na tabela). **Limite declarado:**
sem leitor de tela real e sem teclado na página montada, conformidade
WCAG não é prometida.

### 48. Responsivo visual documentado
`consolidarMatrizResponsiva()` consolida a auditoria estática existente
nas 7 larguras (320–1440) por largura/tipo, com estado honesto
("sem-achado-estatico" ≠ verificado). Medido: 173 arquivos .tsx,
0 achados. **Limite visual declarado:** não renderiza; confirmar na
matriz visual (`scripts/responsive-check.mjs`) com navegador.

### 49. Desempenho orçamento travado
Avaliação única (carga inicial + maior chunk incl. lazy + precache) com
folga em bytes e `exigirOrcamento()` que lança fora do orçamento para
CI/build falharem; o CLI `scripts/medir-bundle.mjs` já sai 1 fora do
orçamento (provado em teste com dist falso estourado e enxuto). Dist
existente dentro: 141.759/250.000 B gzip, folga de 108.241 B. Sem
medição injetada, a rota responde lacuna — nunca "dentro do orçamento".

### 50. SEO entidade e pré-render dinâmico avaliado
Títulos por entidade (`shared/seo.ts`) já aplicados em político,
votação, caso e município — mas só após JS+dado. Pré-render de meta
estático já roda no build (17 rotas no dist). Novo: auditoria de títulos
(nome presente, unicidade, tamanho, canonical indexável),
`gerarMetaEntidadeHtml()` (mesma técnica do build, escapada, para rota
dinâmica sob demanda com cache) e plano avaliado de 3 opções com
evidência/custo — recomendada: meta sob demanda com cache; top-N no
deploy exige métrica de acesso inexistente; SSR completo é decisão
arquitetural. Sem promessa de posição.

## Arquivos criados

- `server/lista50/rodada5/cobertura.ts`, `metodologia.ts`,
  `moderacao.ts`, `alertas.ts`, `exportacaoLigada.ts`,
  `acessibilidade.ts`, `responsivo.ts`, `desempenho.ts`,
  `seoEntidade.ts`, `index.ts`, `rodada5.spec.ts` (19 testes),
  `rotas.spec.ts` (4 testes)
- `client/components/lista50/rodada5/Componentes.tsx`, `index.ts`,
  `rodada5.spec.tsx` (6 testes)
- `docs/LISTA50_RODADA5.md` (este documento)

Nota: cliente espelha tipos do servidor (não importa código de servidor),
mesmo precedente das listas anteriores.

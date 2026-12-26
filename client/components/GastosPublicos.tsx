import { safeHref } from "@shared/safe-url";
import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { formatDateBR } from "@/lib/format";
import { publicSourceUrl } from "@shared/profile-evidence";
import {
  PRESS_CLAIM_LABELS,
  PUBLIC_SPENDING_CATEGORY_LABELS,
  STRUCTURE_CATEGORIES,
  type PressClaimType,
  type PressLayerItem,
  type PublicSpendingCategory,
  type PublicSpendingGap,
  type PublicSpendingProfile,
  type PublicSpendingRecord,
} from "@shared/public-spending";

/**
 * "Quanto custou ao dinheiro público" + "O que a imprensa noticiou".
 *
 * Duas camadas que nunca se misturam (ver shared/public-spending.ts):
 * - Oficial: só número com fonte primária oficial. Categorias ficam em cards
 *   separados e NUNCA são somadas entre si (nem com estrutura do órgão, que
 *   não é gasto pessoal). Nenhuma comparação é calculada no cliente:
 *   comparação só entra se vier pronta do backend, na mesma categoria/período
 *   (o contrato atual não traz campo de comparação, então nada é exibido).
 * - Imprensa: alegação noticiada, com selo de fonte não oficial, depois da
 *   camada oficial. Valores alegados nunca são somados — nem ao oficial,
 *   nem entre matérias.
 */

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUM = new Intl.NumberFormat("pt-BR");

function formatCents(cents: number): string {
  return BRL.format(cents / 100);
}

/** "2025-01" → "janeiro de 2025"; "2025" → "2025"; outro formato vai como veio da fonte. */
function formatPeriod(period: string): string {
  const month = /^(\d{4})-(\d{2})$/.exec(period.trim());
  if (month) {
    const date = new Date(Number(month[1]), Number(month[2]) - 1, 1);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    }
  }
  return period;
}

const GAP_REASON_LABELS: Record<PublicSpendingGap["reason"], string> = {
  sigilo: "Sob sigilo",
  sem_fonte: "Sem fonte oficial localizada",
  chave_api: "Fonte oficial exige chave de acesso",
  nao_aplicavel: "Não se aplica a este cargo/pessoa",
  aguardando_importacao: "Aguardando importação",
};

const CATEGORY_ORDER: PublicSpendingCategory[] = [
  "remuneracao",
  "cota_parlamentar",
  "diarias_viagens",
  "cartao_corporativo",
  "estrutura_gabinete",
  "eventos_viagens_orgao",
];

function isStructureRecord(record: PublicSpendingRecord): boolean {
  return record.isStructure || STRUCTURE_CATEGORIES.has(record.category);
}

/** Sem fonte primária verificável, o número não é exibido — vira lacuna. */
function hasOfficialSource(record: PublicSpendingRecord): boolean {
  return Boolean(record.sourceName?.trim()) && publicSourceUrl(record.sourceUrl) !== null;
}

function SourceLine({
  sourceName,
  sourceUrl,
  collectedAt,
}: {
  sourceName: string | null;
  sourceUrl: string | null;
  collectedAt?: string | null;
}) {
  const url = publicSourceUrl(sourceUrl);
  if (!sourceName && !url) return null;
  return (
    <span className="block text-xs leading-5 text-muted-foreground">
      Fonte oficial:{" "}
      {url ? (
        <a className="text-primary underline" href={safeHref(url)} target="_blank" rel="noreferrer">
          {sourceName || url}
        </a>
      ) : (
        sourceName
      )}
      {collectedAt ? ` · coletado em ${formatDateBR(collectedAt)}` : ""}
    </span>
  );
}

function OfficialRecordItem({ record }: { record: PublicSpendingRecord }) {
  if (!hasOfficialSource(record)) {
    return (
      <li className="rounded-lg border border-dashed border-border/70 p-3 text-sm leading-6 text-muted-foreground">
        Registro de {formatPeriod(record.period)} sem fonte primária oficial verificável: o valor
        não é exibido até a fonte ser publicada.
      </li>
    );
  }
  return (
    <li className="rounded-lg border border-border/60 bg-card/70 p-3">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm leading-6">
        <strong className="text-base">{formatCents(record.amountCents)}</strong>
        <span>em {formatPeriod(record.period)}</span>
        {isStructureRecord(record) ? (
          <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-semibold">
            Estrutura do órgão — não é gasto pessoal
          </span>
        ) : null}
      </p>
      <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">{record.description}</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        Órgão pagador: {record.payerOrganization}
        {record.recordCount > 0
          ? ` · ${NUM.format(record.recordCount)} ${record.recordCount === 1 ? "registro" : "registros"} na fonte`
          : ""}
      </p>
      <SourceLine sourceName={record.sourceName} sourceUrl={record.sourceUrl} collectedAt={record.collectedAt} />
      {record.limitation ? (
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          <strong>Limitação:</strong> {record.limitation}
        </p>
      ) : null}
    </li>
  );
}

function OfficialGapItem({ gap }: { gap: PublicSpendingGap }) {
  return (
    <li className="rounded-lg border border-dashed border-border/70 p-3 text-sm leading-6">
      <span className="rounded bg-secondary px-1.5 py-0.5 text-xs font-semibold">
        Lacuna · {GAP_REASON_LABELS[gap.reason] ?? gap.reason}
      </span>
      <p className="mt-2 break-words text-muted-foreground">{gap.description}</p>
      {gap.sealedAmountCents !== null ? (
        <p className="mt-1">
          Valor agregado sob sigilo publicado pela própria fonte:{" "}
          <strong>{formatCents(gap.sealedAmountCents)}</strong>
          {gap.period ? ` em ${formatPeriod(gap.period)}` : ""}
          {gap.sealedRecordCount !== null
            ? ` (${NUM.format(gap.sealedRecordCount)} ${gap.sealedRecordCount === 1 ? "registro sigiloso" : "registros sigilosos"})`
            : ""}
          . O detalhe não é público, então nada além deste agregado é afirmado aqui.
        </p>
      ) : null}
      <SourceLine sourceName={gap.sourceName} sourceUrl={gap.sourceUrl} />
    </li>
  );
}

function OfficialLayer({ profile }: { profile: PublicSpendingProfile }) {
  const categories = CATEGORY_ORDER.filter(
    (category) =>
      profile.records.some((record) => record.category === category) ||
      profile.gaps.some((gap) => gap.category === category),
  );

  return (
    <Card className="border-primary/20 bg-primary/5 p-5 md:p-6" aria-label="Quanto custou ao dinheiro público">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-bold">Quanto custou ao dinheiro público</h3>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">
          Somente fonte oficial
        </span>
        {profile.collectedAt ? (
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">
            Coletado em {formatDateBR(profile.collectedAt)}
          </span>
        ) : null}
      </div>

      {profile.roleNote ? (
        <p className="mt-3 rounded-lg border border-border/60 bg-card/70 p-3 text-sm leading-6">
          <strong>Contexto do cargo:</strong> {profile.roleNote}
        </p>
      ) : null}

      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Cada categoria fica separada, com seu período e órgão pagador, porque naturezas diferentes
        não se somam: remuneração, cota, diárias, cartão e estrutura do órgão não formam um total
        único. Custo de estrutura/gabinete é custo do órgão — <strong>não é gasto pessoal</strong>{" "}
        de {profile.personName}.
      </p>

      {categories.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border/70 p-4 text-sm leading-6 text-muted-foreground">
          Ainda não há gasto oficial importado para este perfil, nem lacuna registrada por categoria.
          Isso é ausência de coleta, não prova de custo zero.
        </p>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {categories.map((category) => {
            const records = profile.records
              .filter((record) => record.category === category)
              .slice()
              .sort((a, b) => b.period.localeCompare(a.period));
            const gaps = profile.gaps.filter((gap) => gap.category === category);
            const structure = STRUCTURE_CATEGORIES.has(category) || records.some(isStructureRecord);
            return (
              <section
                key={category}
                aria-label={PUBLIC_SPENDING_CATEGORY_LABELS[category]}
                className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4"
              >
                <h4 className="font-semibold">{PUBLIC_SPENDING_CATEGORY_LABELS[category]}</h4>
                {structure ? (
                  <p className="mt-1 text-xs font-semibold text-muted-foreground">
                    Custo da estrutura do órgão — não é gasto pessoal e não entra em nenhum total
                    pessoal.
                  </p>
                ) : null}
                <ul className="mt-3 space-y-3">
                  {records.map((record, index) => (
                    <OfficialRecordItem
                      key={`${record.period}-${record.payerOrganization}-${index}`}
                      record={record}
                    />
                  ))}
                  {gaps.map((gap, index) => (
                    <OfficialGapItem key={`gap-${gap.reason}-${index}`} gap={gap} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <div className="mt-4 text-sm leading-6 text-muted-foreground">
        <h4 className="font-semibold text-foreground">Metodologia</h4>
        <p className="mt-1 break-words">{profile.methodologyNote}</p>
        <p className="mt-1">
          Nenhuma soma entre categorias e nenhuma comparação são calculadas nesta tela. Comparação
          só aparece quando calculada na mesma categoria e no mesmo período; períodos ou órgãos
          diferentes não são comparados.
        </p>
      </div>
    </Card>
  );
}

/* ---------------- Camada 2: imprensa ---------------- */

type PressFilter = "todos" | "custo" | "investigacao" | "processo";

const PRESS_FILTERS: { id: PressFilter; label: string; types: PressClaimType[] | null }[] = [
  { id: "todos", label: "Todos", types: null },
  { id: "custo", label: "Custo alegado", types: ["custo_alegado"] },
  { id: "investigacao", label: "Investigação", types: ["investigacao"] },
  // Denúncia e decisão são marcos do mesmo eixo processual; ficam neste filtro.
  { id: "processo", label: "Processo", types: ["processo", "denuncia", "decisao"] },
];

function PressItem({ item }: { item: PressLayerItem }) {
  const url = publicSourceUrl(item.url);
  return (
    <li className="rounded-lg border border-amber-500/30 bg-card/70 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold">
          {PRESS_CLAIM_LABELS[item.claimType] ?? "Notícia"}
        </span>
        <span className="text-xs text-muted-foreground">
          {item.publisher || "veículo não informado"} ·{" "}
          {item.publishedAt ? formatDateBR(item.publishedAt) : "data não informada"}
        </span>
      </div>
      <p className="mt-2 break-words font-semibold leading-6">
        {url ? (
          <a className="text-primary underline" href={safeHref(url)} target="_blank" rel="noreferrer">
            {item.title}
          </a>
        ) : (
          item.title
        )}
      </p>
      {item.summary ? (
        <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">{item.summary}</p>
      ) : null}
      {item.allegedAmountCents !== null ? (
        <p className="mt-2 text-sm leading-6">
          Valor alegado na matéria (não confirmado):{" "}
          <strong>{formatCents(item.allegedAmountCents)}</strong>
          {" · período alegado: "}
          {item.allegedPeriod ? formatPeriod(item.allegedPeriod) : "não informado na matéria"}
          {" · cobertura alegada: "}
          {item.allegedCoverage || "não informada na matéria"}
        </p>
      ) : null}
      {item.proceduralStatus ? (
        <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">
          <strong>Status processual noticiado:</strong> {item.proceduralStatus}
        </p>
      ) : null}
      {item.responseNote ? (
        <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">
          <strong>Contraditório / posição do citado:</strong> {item.responseNote}
        </p>
      ) : null}
      {item.divergenceNote ? (
        <p className="mt-1 break-words text-sm leading-6 text-muted-foreground">
          <strong>Divergência:</strong> {item.divergenceNote}
        </p>
      ) : null}
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {item.republicationCount > 0
          ? `${NUM.format(item.republicationCount)} ${item.republicationCount === 1 ? "republicação registrada" : "republicações registradas"} desta origem (republicação não é confirmação independente).`
          : "Sem republicação registrada desta origem."}
        {!url ? " Link da matéria não disponível neste registro." : ""}
      </p>
    </li>
  );
}

function PressLayer({ profile }: { profile: PublicSpendingProfile }) {
  const [filter, setFilter] = useState<PressFilter>("todos");
  const [order, setOrder] = useState<"recentes" | "antigas">("recentes");

  const items = useMemo(() => {
    const types = PRESS_FILTERS.find((entry) => entry.id === filter)?.types ?? null;
    const filtered = types
      ? profile.press.filter((item) => types.includes(item.claimType))
      : profile.press.slice();
    const time = (item: PressLayerItem) => {
      const parsed = item.publishedAt ? Date.parse(item.publishedAt) : NaN;
      return Number.isNaN(parsed) ? null : parsed;
    };
    return filtered.sort((a, b) => {
      const ta = time(a);
      const tb = time(b);
      if (ta === null && tb === null) return 0;
      if (ta === null) return 1; // sem data vai para o fim, nas duas ordens
      if (tb === null) return -1;
      return order === "recentes" ? tb - ta : ta - tb;
    });
  }, [profile.press, filter, order]);

  return (
    <Card
      className="border-amber-500/30 bg-amber-500/5 p-5 md:p-6"
      aria-label="O que a imprensa noticiou"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-bold">O que a imprensa noticiou</h3>
        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-bold">
          Fonte não oficial — alegação, não fato confirmado
        </span>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Esta camada é separada dos dados oficiais acima e não entra em nenhuma soma. Valor alegado é
        o que a matéria afirma, com o período e a cobertura que ela declara — não é valor
        confirmado, e valores de matérias diferentes nunca são somados entre si. Vale a presunção
        de inocência: investigação, denúncia ou processo noticiado não é condenação.
      </p>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Origens independentes nesta camada:{" "}
        <strong>{NUM.format(profile.pressIndependentOrigins)}</strong> (após deduplicação de
        republicações e sindicações; republicar a mesma apuração não cria uma fonte nova).
      </p>

      {profile.press.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border/70 p-4 text-sm leading-6 text-muted-foreground">
          Nenhuma matéria vinculada a este perfil nesta camada ainda. Isso pode ser cobertura
          incompleta da coleta, não prova de que nada foi noticiado.
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar notícias por tipo">
              {PRESS_FILTERS.map((entry) => {
                const count = entry.types
                  ? profile.press.filter((item) => entry.types!.includes(item.claimType)).length
                  : profile.press.length;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={filter === entry.id}
                    onClick={() => setFilter(entry.id)}
                    className={`inline-flex min-h-11 items-center rounded-full border px-3.5 py-2 text-sm transition-colors ${
                      filter === entry.id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card/70 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {entry.label} ({NUM.format(count)})
                  </button>
                );
              })}
            </div>
            <label className="flex w-full flex-wrap items-center gap-2 text-sm text-muted-foreground sm:ml-auto sm:w-auto">
              Ordenar por data
              <select
                value={order}
                onChange={(event) => setOrder(event.target.value as "recentes" | "antigas")}
                aria-label="Ordenar notícias por data"
                className="h-11 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground sm:w-auto"
              >
                <option value="recentes">Mais recentes primeiro</option>
                <option value="antigas">Mais antigas primeiro</option>
              </select>
            </label>
          </div>

          {items.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-border/70 p-4 text-sm leading-6 text-muted-foreground">
              Nenhuma matéria deste tipo vinculada a este perfil nesta camada.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {items.map((item, index) => (
                <PressItem key={`${item.originKey}-${item.url}-${index}`} item={item} />
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

export function GastosPublicosView({ profile }: { profile: PublicSpendingProfile }) {
  return (
    <div className="space-y-8">
      <OfficialLayer profile={profile} />
      <PressLayer profile={profile} />
    </div>
  );
}

type LoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ok"; profile: PublicSpendingProfile };

function isPublicSpendingProfile(data: unknown): data is PublicSpendingProfile {
  if (!data || typeof data !== "object") return false;
  const candidate = data as Partial<PublicSpendingProfile>;
  return (
    Array.isArray(candidate.records) &&
    Array.isArray(candidate.gaps) &&
    Array.isArray(candidate.press) &&
    typeof candidate.methodologyNote === "string"
  );
}

/**
 * Busca GET /api/politicos/:slug/gastos-publicos. Se o endpoint ainda não
 * existir ou falhar, mostra a lacuna honestamente — nunca número inventado
 * nem "custo zero". `profile` pode ser injetado (testes/pré-carga).
 */
export default function GastosPublicos({
  slug,
  profile: injectedProfile,
}: {
  slug: string;
  profile?: PublicSpendingProfile;
}) {
  const [state, setState] = useState<LoadState>(
    injectedProfile ? { status: "ok", profile: injectedProfile } : { status: "loading" },
  );

  useEffect(() => {
    if (injectedProfile) {
      setState({ status: "ok", profile: injectedProfile });
      return;
    }
    const controller = new AbortController();
    setState({ status: "loading" });
    void (async () => {
      try {
        const response = await fetch(`/api/politicos/${encodeURIComponent(slug)}/gastos-publicos`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        });
        if (!response.ok) throw new Error("Consulta indisponível");
        const data: unknown = await response.json();
        if (!isPublicSpendingProfile(data)) throw new Error("Resposta inválida");
        if (!controller.signal.aborted) setState({ status: "ok", profile: data });
      } catch {
        if (!controller.signal.aborted) setState({ status: "error" });
      }
    })();
    return () => controller.abort();
  }, [slug, injectedProfile]);

  if (state.status === "ok") return <GastosPublicosView profile={state.profile} />;

  return (
    <div className="space-y-8">
      <Card className="border-primary/20 bg-primary/5 p-5 md:p-6" aria-label="Quanto custou ao dinheiro público">
        <h3 className="text-lg font-bold">Quanto custou ao dinheiro público</h3>
        {state.status === "loading" ? (
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Consultando gastos oficiais por categoria…
          </p>
        ) : (
          <p role="alert" className="mt-3 text-sm leading-6 text-muted-foreground">
            A consulta de gastos públicos falhou ou ainda não está disponível para este perfil. Sem
            fonte oficial carregada, nenhum valor é exibido — isso não significa custo zero.
          </p>
        )}
      </Card>
      <Card className="border-amber-500/30 bg-amber-500/5 p-5 md:p-6" aria-label="O que a imprensa noticiou">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-bold">O que a imprensa noticiou</h3>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-bold">
            Fonte não oficial — alegação, não fato confirmado
          </span>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {state.status === "loading"
            ? "Consultando matérias vinculadas…"
            : "A camada de imprensa também não pôde ser carregada nesta consulta, então nenhuma alegação é exibida aqui."}
        </p>
      </Card>
    </div>
  );
}

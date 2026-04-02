import Header from "@/components/Header";
import ScoringCard from "@/components/ScoringCard";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { AlertCircle, ExternalLink, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { fetchPoliticianDetail, prefetchPoliticianPhoto } from "@/lib/politicians-client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PoliticianDetailResponse, PoliticianFieldAttempt, PoliticianSection } from "@shared/api";

type TabType = "visao-geral" | "relacoes" | "integridade" | "noticias" | "coleta";

type SectionItem = PoliticianSection["itens"][number];
type AttemptEntry = {
  fieldKey: string;
  attempts: PoliticianFieldAttempt[];
  latest: PoliticianFieldAttempt;
};

function politicianImageSrc(slug: string | undefined, fotoUrl: string | null) {
  return fotoUrl ?? (slug ? `/api/politicos/${slug}/foto` : null);
}

function sectionLooksSparse(section: PoliticianSection | undefined) {
  if (!section || !Array.isArray(section.itens) || section.itens.length === 0) {
    return true;
  }

  return section.itens.every((item) => typeof item === "string");
}

function politicianPlaceholder(name: string) {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" rx="24" fill="#334155"/><text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="64" font-weight="700">${name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase()}</text></svg>`,
  )}`;
}

function renderSectionItem(item: SectionItem, key: string, dense = false) {
  if (typeof item === "string") {
    return (
      <div key={key} className={`rounded-lg border border-border/40 p-3 ${dense ? "" : "p-4"}`}>
        <p className="text-sm leading-7 text-foreground">{item}</p>
      </div>
    );
  }

  const content = (
    <div className={`rounded-lg border border-border/40 p-3 transition hover:border-primary/40 ${dense ? "" : "p-4"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{item.label}</p>
          {item.descricao ? (
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{item.descricao}</p>
          ) : null}
          {item.origemDados || item.confiabilidade ? (
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Origem: {item.origemDados ?? "nao informada"} • Confiabilidade: {item.confiabilidade ?? "nao informada"}
            </p>
          ) : null}
        </div>
        {item.value ? <span className="text-sm font-semibold text-foreground">{item.value}</span> : null}
      </div>
      {item.url ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-primary">
          <ExternalLink className="h-4 w-4" />
          <span>Abrir fonte oficial</span>
        </div>
      ) : null}
    </div>
  );

  return item.url ? (
    <a key={key} href={item.url} target="_blank" rel="noreferrer" className="block">
      {content}
    </a>
  ) : (
    <div key={key}>{content}</div>
  );
}

function SectionCard({
  title,
  data,
}: {
  title: string;
  data: PoliticianSection;
}) {
  const [open, setOpen] = useState(false);
  const previewItems = data.itens.slice(0, 3);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full text-left">
        <Card className="h-full p-5 transition hover:border-primary/40 hover:bg-secondary/20">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h4 className="text-lg font-semibold">{title}</h4>
            <Badge variant={data.status === "available" ? "secondary" : "outline"}>
              {data.status}
            </Badge>
          </div>
          <p className="text-sm leading-7 text-muted-foreground">{data.resumo}</p>
          {previewItems.length > 0 ? (
            <div className="mt-4 space-y-2">
              {previewItems.map((item, index) => renderSectionItem(item, `${title}-${index}`, true))}
            </div>
          ) : null}
          <p className="mt-4 text-xs uppercase tracking-wide text-primary">
            Clique para abrir detalhes
          </p>
        </Card>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{data.resumo}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {data.itens.length > 0 ? (
              data.itens.map((item, index) => renderSectionItem(item, `${title}-modal-${index}`))
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum item detalhado nesta leitura.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function riskTheme(level: string) {
  const normalized = level.toLowerCase();
  if (normalized === "baixa" || normalized === "baixo") {
    return {
      panel: "border-rose-500/40 bg-rose-950/30",
      circle: "border-rose-400 text-rose-200",
    };
  }
  if (normalized === "media" || normalized === "medio" || normalized === "moderado") {
    return {
      panel: "border-amber-500/40 bg-amber-950/25",
      circle: "border-amber-400 text-amber-200",
    };
  }
  return {
    panel: "border-emerald-500/40 bg-emerald-950/25",
    circle: "border-emerald-400 text-emerald-200",
  };
}

function riskLegend(level: string) {
  const normalized = level.toLowerCase();
  if (normalized === "baixa" || normalized === "baixo") {
    return "Baixa confiabilidade significa que o cruzamento de fontes encontrou mais sinais publicos de alerta e o perfil pede leitura bem cuidadosa.";
  }
  if (normalized === "media" || normalized === "medio" || normalized === "moderado") {
    return "Confiabilidade media significa que ha alertas ou lacunas relevantes, mas sem densidade suficiente para derrubar o perfil para baixa confiabilidade.";
  }
  return "Alta confiabilidade significa que, nesta leitura, houve menos sinais publicos negativos relevantes nas bases oficiais e nas fontes jornalisticas filtradas.";
}

function shouldRequestFullEnrichment(data: PoliticianDetailResponse) {
  const attemptGroups = data.detalhe.dossieMeta?.tentativasPorCampo ?? {};
  if (Object.keys(attemptGroups).length === 0) {
    return true;
  }

  const detail = data.detalhe;
  if (
    !detail.dataNascimento ||
    !detail.estadoNascimento ||
    !detail.naturalidade ||
    !detail.cpf ||
    !detail.identificadoresPublicos?.idNoTse ||
    detail.identificadoresPublicos?.situacaoEleitoral === "N/D"
  ) {
    return true;
  }

  return [
    detail.patrimonioDeclarado,
    detail.historicoDeTrabalho,
    detail.familiaresLigados,
    detail.contratosPublicos,
    detail.licitacoes,
    detail.movimentacoesSuspeitas,
    detail.historicoProcessosEInvestigacoes,
    detail.processos,
    detail.usoDeVerbaPublica,
    detail.privilegiosERegalias,
    detail.presencaPlenario,
    detail.deteccaoProxyEmpresaFachada,
    detail.analiseNoticiasEscandalos,
  ].some(sectionLooksSparse);
}

function humanizeFieldKey(fieldKey: string) {
  return fieldKey
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function attemptBadgeVariant(result: PoliticianFieldAttempt["resultado"]): "secondary" | "outline" {
  return result === "preenchido" ? "secondary" : "outline";
}

function attemptMethodLabel(method: PoliticianFieldAttempt["metodo"]) {
  return method.replace(/_/g, " ");
}

function FieldAttemptCard({ entry }: { entry: AttemptEntry }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full text-left">
        <Card className="h-full p-5 transition hover:border-primary/40 hover:bg-secondary/20">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h4 className="text-base font-semibold">{humanizeFieldKey(entry.fieldKey)}</h4>
              <p className="mt-1 text-sm text-muted-foreground">{entry.latest.fonteNome}</p>
            </div>
            <Badge variant={attemptBadgeVariant(entry.latest.resultado)}>{entry.latest.resultado}</Badge>
          </div>
          <p className="text-sm leading-6 text-muted-foreground">{entry.latest.detalhe}</p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">{entry.attempts.length} tentativa(s)</Badge>
            <Badge variant="outline">{attemptMethodLabel(entry.latest.metodo)}</Badge>
            <Badge variant="outline">Conf. {Math.round(entry.latest.confidence * 100)}%</Badge>
          </div>
        </Card>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{humanizeFieldKey(entry.fieldKey)}</DialogTitle>
            <DialogDescription>
              Historico completo de tentativas para este campo.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {entry.attempts.map((attempt, index) => (
              <div
                key={`${entry.fieldKey}-${attempt.coletadoEm}-${index}`}
                className="rounded-lg border border-border/40 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={attemptBadgeVariant(attempt.resultado)}>{attempt.resultado}</Badge>
                  <Badge variant="outline">{attemptMethodLabel(attempt.metodo)}</Badge>
                  <Badge variant="outline">Conf. {Math.round(attempt.confidence * 100)}%</Badge>
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">{attempt.fonteNome}</p>
                <p className="mt-1 text-sm text-muted-foreground">{attempt.consulta}</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{attempt.detalhe}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Coletado em {new Date(attempt.coletadoEm).toLocaleString("pt-BR")}
                </p>
                {attempt.fonteUrl ? (
                  <a
                    href={attempt.fonteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-2 text-sm text-primary"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Abrir fonte
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function PoliticoProfile() {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState<TabType>("visao-geral");
  const [politician, setPolitician] = useState<PoliticianDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [enriching, setEnriching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        setLoading(true);
        const timeout = window.setTimeout(() => controller.abort(), 20000);
        let data: PoliticianDetailResponse;
        try {
          data = await fetchPoliticianDetail(id!, {
            signal: controller.signal,
            enrich: "default",
          });
        } catch (error) {
          if (controller.signal.aborted) {
            throw error;
          }
          await new Promise((resolve) => window.setTimeout(resolve, 400));
          data = await fetchPoliticianDetail(id!, {
            signal: controller.signal,
            enrich: "default",
          });
        }
        window.clearTimeout(timeout);
        if (active) {
          setPolitician(data);
          setError(null);
        }

        if (active && shouldRequestFullEnrichment(data)) {
          setEnriching(true);
          try {
            const enrichedData = await fetchPoliticianDetail(id!, {
              signal: controller.signal,
              enrich: "full",
            });
            if (active) {
              setPolitician(enrichedData);
            }
          } catch (_error) {
            // keep the fast dossier on screen if aggressive enrichment fails or times out
          } finally {
            if (active) {
              setEnriching(false);
            }
          }
        } else if (active) {
          setEnriching(false);
        }
      } catch (_error) {
        if (active && !controller.signal.aborted) {
          setPolitician(null);
          setError("Nao foi possivel carregar este politico.");
          setEnriching(false);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    if (id) {
      void load();
    }

    return () => {
      active = false;
      controller.abort();
    };
  }, [id]);

  useEffect(() => {
    if (!politician) {
      return;
    }

    prefetchPoliticianPhoto(politician.slug, politician.fotoUrl);
  }, [politician]);

  const tabs = useMemo(
    () => [
      { id: "visao-geral" as const, label: "Visao geral" },
      { id: "relacoes" as const, label: "Relacoes" },
      { id: "integridade" as const, label: "Integridade" },
      { id: "noticias" as const, label: "Noticias" },
      { id: "coleta" as const, label: "Coleta" },
    ],
    [],
  );

  const riskUi = politician ? riskTheme(politician.nivelRisco) : riskTheme("baixo");
  const integratedSources = useMemo(() => {
    const entries = politician?.detalhe.camposEstruturados ?? [];
    const seen = new Set<string>();
    return entries
      .filter((item) => {
        const key = `${item.fonteNome}|${item.fonteTipo}|${item.fonteUrl ?? ""}`;
        if (!item.fonteNome || seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      })
      .slice(0, 10);
  }, [politician]);
  const attemptEntries = useMemo(() => {
    const groups = politician?.detalhe.dossieMeta?.tentativasPorCampo ?? {};
    return Object.entries(groups)
      .map(([fieldKey, attempts]) => ({
        fieldKey,
        attempts,
        latest: attempts[attempts.length - 1],
      }))
      .filter((entry) => Boolean(entry.latest))
      .sort((left, right) => {
        const leftMissing = left.latest.resultado === "preenchido" ? 1 : 0;
        const rightMissing = right.latest.resultado === "preenchido" ? 1 : 0;
        if (leftMissing !== rightMissing) {
          return leftMissing - rightMissing;
        }
        return left.fieldKey.localeCompare(right.fieldKey, "pt-BR");
      });
  }, [politician]);
  const unresolvedAttemptEntries = useMemo(
    () => attemptEntries.filter((entry) => entry.latest.resultado !== "preenchido"),
    [attemptEntries],
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="pt-24 md:pt-28">
        {loading ? (
          <div className="mx-auto max-w-7xl px-4 py-16 md:px-6">Carregando dossie...</div>
        ) : null}

        {error ? (
          <div className="mx-auto max-w-7xl px-4 py-16 md:px-6">
            <Card className="border-destructive/40 p-6 text-destructive">{error}</Card>
          </div>
        ) : null}

        {enriching && politician ? (
          <div className="mx-auto max-w-7xl px-4 pt-4 md:px-6">
            <Card className="border-primary/30 bg-primary/5 p-4 text-sm text-muted-foreground">
              Enriquecendo campos faltantes em segundo plano com fontes externas confiaveis.
            </Card>
          </div>
        ) : null}

        {politician ? (
          <>
            <section className="border-b border-border/30 bg-gradient-to-b from-secondary/40 to-background py-12 md:py-16">
              <div className="mx-auto grid max-w-7xl gap-8 px-4 md:grid-cols-3 md:px-6">
                <div className="flex flex-col items-center md:items-start">
                  {politicianImageSrc(politician.slug, politician.fotoUrl) ? (
                    <img
                      src={politicianImageSrc(politician.slug, politician.fotoUrl) ?? undefined}
                      alt={politician.nome}
                      className="mb-6 h-48 w-48 rounded-lg object-cover shadow-lg md:h-56 md:w-56"
                      onError={(event) => {
                        const target = event.currentTarget;
                        if (target.dataset.failed === "1") {
                          target.src = politicianPlaceholder(politician.nome);
                          return;
                        }
                        target.dataset.failed = "1";
                        target.src = `/api/politicos/${politician.slug}/foto`;
                      }}
                    />
                  ) : (
                    <div className="mb-6 flex h-48 w-48 items-center justify-center rounded-lg bg-gradient-to-br from-slate-700 via-slate-600 to-slate-700 text-6xl shadow-lg md:h-56 md:w-56">
                      PF
                    </div>
                  )}
                  <p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">
                    Dossie ativo
                  </p>
                  <h1 className="mb-2 text-center text-3xl font-bold md:text-left md:text-4xl">
                    {politician.nome}
                  </h1>
                  <p className="mb-4 text-center text-muted-foreground md:text-left">
                    {politician.cargo} • {politician.partido ?? "Sem partido identificado"} •{" "}
                    {politician.casa}
                  </p>

                  <div className="flex flex-wrap gap-3">
                    <Button variant="outline" className="flex items-center gap-2">
                      <Share2 className="h-4 w-4" />
                      Compartilhar
                    </Button>
                    {politician.fonteUrl ? (
                      <Button asChild>
                        <a
                          href={politician.fonteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-2"
                        >
                          <ExternalLink className="h-4 w-4" />
                          Fonte oficial
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="md:col-span-2">
                  <div className={`mb-8 rounded-lg border p-6 ${riskUi.panel}`}>
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
                      <div
                        className={`flex h-28 w-28 flex-shrink-0 items-center justify-center rounded-full border-8 text-3xl font-bold ${riskUi.circle}`}
                      >
                        {politician.scoreRisco}
                      </div>
                      <div className="space-y-3">
                        <div>
                          <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                            Score de confiabilidade
                          </p>
                          <p className="text-xl font-bold uppercase">{politician.nivelRisco}</p>
                        </div>
                        <p className="text-sm leading-7 text-muted-foreground">
                          {politician.detalhe.scoreDeRisco.explicacao}
                        </p>
                        <p className="rounded-lg border border-white/10 bg-black/10 px-3 py-2 text-sm text-foreground/90">
                          {riskLegend(politician.nivelRisco)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <Card className="mb-8 p-5">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Fontes desta leitura
                        </p>
                        <p className="mt-1 text-lg font-semibold text-foreground">
                          Bases realmente usadas neste perfil
                        </p>
                      </div>
                      <Badge variant="outline">{integratedSources.length} fontes</Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {integratedSources.length > 0 ? (
                        integratedSources.map((source) =>
                          source.fonteUrl ? (
                            <a
                              key={`${source.fonteNome}-${source.fonteTipo}-${source.fonteUrl ?? ""}`}
                              href={source.fonteUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex"
                            >
                              <Badge variant={source.fonteTipo === "oficial" ? "secondary" : "outline"}>
                                {source.fonteNome}
                              </Badge>
                            </a>
                          ) : (
                            <Badge
                              key={`${source.fonteNome}-${source.fonteTipo}-${source.fonteUrl ?? ""}`}
                              variant={source.fonteTipo === "oficial" ? "secondary" : "outline"}
                            >
                              {source.fonteNome}
                            </Badge>
                          ),
                        )
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Nenhuma fonte estruturada foi identificada nesta leitura.
                        </p>
                      )}
                    </div>
                    <p className="mt-3 text-sm leading-6 text-muted-foreground">
                      Ao abrir um card vazio ou parcial, o sistema agora informa as fontes realmente
                      consultadas para aquele bloco, em vez de parecer que tudo veio de uma base só.
                    </p>
                  </Card>

                  <Card className="mb-8 p-5">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Auditoria de coleta
                        </p>
                        <p className="mt-1 text-lg font-semibold text-foreground">
                          Campos auditados e lacunas restantes
                        </p>
                      </div>
                      <Badge variant="outline">{attemptEntries.length} campos</Badge>
                    </div>
                    <div className="grid gap-4 md:grid-cols-4">
                      <div className="rounded-lg border border-border/40 p-4">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Completude
                        </p>
                        <p className="mt-2 text-2xl font-bold">
                          {politician.detalhe.dossieMeta?.completudePercentual ?? 0}%
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/40 p-4">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Preenchidos
                        </p>
                        <p className="mt-2 text-2xl font-bold">
                          {politician.detalhe.dossieMeta?.camposPreenchidos ?? 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/40 p-4">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Faltantes
                        </p>
                        <p className="mt-2 text-2xl font-bold">
                          {politician.detalhe.dossieMeta?.camposFaltantes ?? 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/40 p-4">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Em aberto
                        </p>
                        <p className="mt-2 text-2xl font-bold">{unresolvedAttemptEntries.length}</p>
                      </div>
                    </div>
                    <p className="mt-4 text-sm leading-6 text-muted-foreground">
                      Cada campo passa por banco local, aliases, busca aproximada e fontes externas
                      antes de permanecer vazio. O historico completo fica na aba Coleta.
                    </p>
                  </Card>

                  <ScoringCard slug={politician.slug} />

                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <Card className="p-4">
                      <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                        Idade
                      </p>
                      <p className="text-2xl font-bold">{politician.detalhe.idade ?? "N/D"}</p>
                    </Card>
                    <Card className="p-4">
                      <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                        Naturalidade
                      </p>
                      <p className="text-lg font-bold">
                        {politician.detalhe.naturalidade ?? "N/D"}
                      </p>
                    </Card>
                    <Card className="p-4">
                      <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                        Estado
                      </p>
                      <p className="text-lg font-bold">{politician.estado ?? "N/D"}</p>
                    </Card>
                    <Card className="p-4">
                      <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                        Ideologia estimada
                      </p>
                      <p className="text-lg font-bold">{politician.ideologiaEstimada}</p>
                    </Card>
                  </div>
                </div>
              </div>
            </section>

            <section className="sticky top-24 z-40 border-b border-border/30 bg-background py-4 md:top-28">
              <div className="mx-auto max-w-7xl px-4 md:px-6">
                <div className="flex items-center gap-6 overflow-x-auto pb-2">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative whitespace-nowrap px-4 py-2 text-sm font-medium transition-colors ${
                        activeTab === tab.id
                          ? "text-primary"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab.label}
                      {activeTab === tab.id ? (
                        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="py-12 md:py-16">
              <div className="mx-auto max-w-7xl px-4 md:px-6">
                {activeTab === "visao-geral" ? (
                  <div className="grid gap-8 lg:grid-cols-3">
                    <div className="space-y-8 lg:col-span-2">
                      <Card className="border border-blue-500/30 bg-blue-900/20 p-6">
                        <h3 className="mb-4 text-lg font-bold">Sumario de Inteligencia (IA)</h3>
                        <p className="leading-7 text-muted-foreground">
                          {politician.detalhe.sumarioIA}
                        </p>
                      </Card>

                      <Card className="p-6">
                        <h3 className="mb-4 text-lg font-bold">Dados pessoais e publicos</h3>
                        <div className="grid gap-4 md:grid-cols-2">
                          <p>
                            <strong>Nome completo:</strong>{" "}
                            {politician.nomeCompleto ?? politician.nome}
                          </p>
                          <p>
                            <strong>Data de nascimento:</strong>{" "}
                            {politician.detalhe.dataNascimento ?? "N/D"}
                          </p>
                          <p>
                            <strong>Estado de nascimento:</strong>{" "}
                            {politician.detalhe.estadoNascimento ?? "N/D"}
                          </p>
                          <p>
                            <strong>Naturalidade:</strong>{" "}
                            {politician.detalhe.naturalidade ?? "N/D"}
                          </p>
                          <p>
                            <strong>CPF:</strong> {politician.detalhe.cpf ?? "N/D"}
                          </p>
                          <p>
                            <strong>ID do TSE:</strong>{" "}
                            {politician.detalhe.identificadoresPublicos.idNoTse ?? "Nao integrado"}
                          </p>
                          <p>
                            <strong>Numero de candidatura:</strong>{" "}
                            {politician.detalhe.identificadoresPublicos.numeroCandidatura ??
                              "Nao integrado"}
                          </p>
                          <p>
                            <strong>Situacao eleitoral:</strong>{" "}
                            {politician.detalhe.identificadoresPublicos.situacaoEleitoral ?? "N/D"}
                          </p>
                          <p>
                            <strong>ID publico:</strong>{" "}
                            {politician.detalhe.identificadoresPublicos.idPublico ?? "N/D"}
                          </p>
                          <p>
                            <strong>Regiao:</strong> {politician.regiao ?? "N/D"}
                          </p>
                          <p>
                            <strong>Base eleitoral:</strong> {politician.detalhe.baseEleitoral}
                          </p>
                          <p>
                            <strong>Atualizado em:</strong>{" "}
                            {new Date(politician.atualizadoEm).toLocaleString("pt-BR")}
                          </p>
                        </div>

                        <div className="mt-4">
                          <strong>Referencias de situacao:</strong>{" "}
                          {politician.detalhe.identificadoresPublicos.referenciasSituacao.join(
                            " | ",
                          )}
                        </div>
                      </Card>

                      <Card className="p-6">
                        <h3 className="mb-4 text-lg font-bold">Mandatos</h3>
                        <div className="space-y-3">
                          {politician.detalhe.mandatos.map((mandato) => (
                            <div
                              key={`${mandato.titulo}-${mandato.casa}-${mandato.inicio}-${mandato.fim}`}
                              className="rounded-lg border border-border/40 p-4"
                            >
                              <p className="font-semibold">{mandato.titulo}</p>
                              <p className="text-sm text-muted-foreground">
                                {mandato.casa} {mandato.estado ? `• ${mandato.estado}` : ""}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {mandato.inicio ?? "N/D"} ate {mandato.fim ?? "atual"} •{" "}
                                {mandato.status}
                              </p>
                            </div>
                          ))}
                        </div>
                      </Card>

                      <SectionCard
                        title="Patrimonio declarado ao TSE"
                        data={politician.detalhe.patrimonioDeclarado}
                      />
                      <SectionCard title="Historico" data={politician.detalhe.historico} />
                      <SectionCard
                        title="Cargos politicos"
                        data={politician.detalhe.cargosPoliticos}
                      />
                      <SectionCard title="Filiacao" data={politician.detalhe.filiacao} />
                      <SectionCard
                        title="Presenca em plenario"
                        data={politician.detalhe.presencaPlenario}
                      />
                      <SectionCard
                        title="Desempenho eleitoral"
                        data={politician.detalhe.desempenhoEleitoral}
                      />
                      <SectionCard
                        title="Agendas economicas"
                        data={politician.detalhe.agendasEconomicas}
                      />
                    </div>

                    <div className="space-y-6">
                      <Card className="p-6">
                        <h4 className="mb-4 flex items-center gap-2 text-lg font-bold">
                          <AlertCircle className="h-5 w-5" />
                          Leituras complementares
                        </h4>
                        <div className="space-y-3 text-sm">
                          <p>
                            <strong>Carreira politica:</strong>{" "}
                            {politician.detalhe.carreiraPolitica}
                          </p>
                          <p>
                            <strong>Ideologia estimada:</strong>{" "}
                            {politician.detalhe.ideologiaEstimada.classificacao}
                          </p>
                          <p>
                            <strong>Baseado em partido:</strong>{" "}
                            {politician.detalhe.ideologiaEstimada.baseadoEmPartido}
                          </p>
                          <p>
                            <strong>Baseado em votacoes:</strong>{" "}
                            {politician.detalhe.ideologiaEstimada.baseadoEmVotacoes}
                          </p>
                          <p>
                            <strong>Baseado em discursos:</strong>{" "}
                            {politician.detalhe.ideologiaEstimada.baseadoEmDiscursos}
                          </p>
                        </div>
                      </Card>

                      <Card className="p-6">
                        <h4 className="mb-4 text-lg font-bold">Redes sociais</h4>
                        <div className="space-y-2">
                          {politician.detalhe.redesSociais.length > 0 ? (
                            politician.detalhe.redesSociais.map((profile) => (
                              <a
                                key={profile.url}
                                href={profile.url}
                                target="_blank"
                                rel="noreferrer"
                                className="block text-sm text-primary underline"
                              >
                                {profile.label}
                              </a>
                            ))
                          ) : (
                            <p className="text-sm text-muted-foreground">
                              Nenhuma rede social publica integrada.
                            </p>
                          )}
                        </div>
                      </Card>
                    </div>
                  </div>
                ) : null}

                {activeTab === "relacoes" ? (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <SectionCard
                      title="Empresas ligadas"
                      data={politician.detalhe.empresasLigadas}
                    />
                    <SectionCard
                      title="Doacoes recebidas"
                      data={politician.detalhe.doacoesRecebidas}
                    />
                    <SectionCard
                      title="Familiares ligados"
                      data={politician.detalhe.familiaresLigados}
                    />
                    <SectionCard
                      title="Contratos publicos"
                      data={politician.detalhe.contratosPublicos}
                    />
                    <SectionCard title="Licitacoes" data={politician.detalhe.licitacoes} />
                    <SectionCard
                      title="Historico de trabalho"
                      data={politician.detalhe.historicoDeTrabalho}
                    />
                  </div>
                ) : null}

                {activeTab === "integridade" ? (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <SectionCard
                      title="Movimentacoes financeiras suspeitas"
                      data={politician.detalhe.movimentacoesSuspeitas}
                    />
                    <SectionCard
                      title="Votacoes e comportamento politico"
                      data={politician.detalhe.votacoesEComportamento}
                    />
                    <SectionCard
                      title="Historico de processos e investigacoes"
                      data={politician.detalhe.historicoProcessosEInvestigacoes}
                    />
                    <SectionCard title="Processos" data={politician.detalhe.processos} />
                    <SectionCard
                      title="Uso de verba publica"
                      data={politician.detalhe.usoDeVerbaPublica}
                    />
                    <SectionCard
                      title="Privilegios e regalias politicas"
                      data={politician.detalhe.privilegiosERegalias}
                    />
                    <SectionCard
                      title="Deteccao proxy de empresa de fachada"
                      data={politician.detalhe.deteccaoProxyEmpresaFachada}
                    />
                  </div>
                ) : null}

                {activeTab === "noticias" ? (
                  <div className="space-y-6">
                    <SectionCard
                      title="Analise de noticias e escandalos"
                      data={politician.detalhe.analiseNoticiasEscandalos}
                    />
                    <Card className="p-6">
                      <h3 className="mb-4 text-lg font-bold">Ultimas 10 noticias</h3>
                      {politician.detalhe.ultimasNoticias.length > 0 ? (
                        <div className="space-y-4">
                          {politician.detalhe.ultimasNoticias.map((news) => (
                            <a
                              key={`${news.link}-${news.title}`}
                              href={news.link}
                              target="_blank"
                              rel="noreferrer"
                              className="block rounded-lg border border-border/40 p-4 transition hover:border-primary/40"
                            >
                              <p className="font-semibold">{news.title}</p>
                              <p className="mt-1 text-sm text-muted-foreground">
                                {news.source}
                                {news.publishedAt
                                  ? ` • ${new Date(news.publishedAt).toLocaleString("pt-BR")}`
                                  : ""}
                              </p>
                            </a>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Nao foi possivel carregar noticias recentes nesta consulta.
                        </p>
                      )}
                    </Card>
                  </div>
                ) : null}

                {activeTab === "coleta" ? (
                  <div className="space-y-6">
                    <Card className="p-6">
                      <h3 className="mb-3 text-lg font-bold">Rastro de coleta por campo</h3>
                      <p className="text-sm leading-6 text-muted-foreground">
                        Esta trilha mostra o que o sistema tentou em cada campo, qual consulta foi
                        usada, qual fonte respondeu e por que o valor foi aceito, rejeitado ou
                        permaneceu vazio.
                      </p>
                    </Card>

                    {attemptEntries.length > 0 ? (
                      <div className="grid gap-6 lg:grid-cols-2">
                        {attemptEntries.map((entry) => (
                          <FieldAttemptCard key={entry.fieldKey} entry={entry} />
                        ))}
                      </div>
                    ) : (
                      <Card className="p-6 text-sm text-muted-foreground">
                        Nenhuma tentativa por campo foi registrada neste dossie ainda.
                      </Card>
                    )}
                  </div>
                ) : null}
              </div>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}

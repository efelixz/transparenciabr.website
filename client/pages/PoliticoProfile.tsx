import { safeHref } from "@shared/safe-url";
import { formatDateTimeBR, formatDateBR, humanizeLabel, labelCasa } from "@/lib/format";
import OfficialActivityPanel from "@/components/OfficialActivityPanel";
import GastosPublicos from "@/components/GastosPublicos";
import ProfileEvidenceReview from "@/components/ProfileEvidenceReview";
import { maskedCpf, publicSourceUrl } from "@shared/profile-evidence";
import Header from "@/components/Header";
import ScoringCard from "@/components/ScoringCard";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Info, LogOut, CheckCircle, ExternalLink, Calendar, MapPin, Share2, AlertCircle, Network } from "lucide-react";
import { EngagementPanel } from "@/components/EngagementPanel";
import { ConnectionGraph } from "@/components/ConnectionGraph";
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
import { seoFichaPolitico } from "@shared/seo";
import { aplicarSeo } from "@/lib/seo";

type TabType = "visao-geral" | "relacoes" | "integridade" | "votacoes" | "noticias" | "coleta";

const SHOW_PUBLIC_LEGITIMACY_INDEX = false;
const SHOW_PUBLIC_COLLECTION_AUDIT = false;
const SHOW_PUBLIC_COLLECTION_TAB = false;

type SectionItem = PoliticianSection["itens"][number];
type AttemptEntry = {
  fieldKey: string;
  attempts: PoliticianFieldAttempt[];
  latest: PoliticianFieldAttempt;
};

function politicianImageSrc(slug: string | undefined, fotoUrl: string | null, updatedAt: string | null) {
  return slug ? `/api/politicos/${slug}/foto${updatedAt ? `?v=${encodeURIComponent(updatedAt)}` : ""}` : null;
}

function preloadImage(url: string) {
  return new Promise<void>((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = url;
  });
}

async function warmPoliticianPhoto(data: PoliticianDetailResponse) {
  const src = politicianImageSrc(data.slug, data.fotoUrl, data.updatedAt ?? null);
  if (!src) return;
  await preloadImage(src);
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

export function isPendingValue(v: string | null | undefined) {
  if (!v) return true;
  // A API mistura placeholders com e sem acento ("Nao informado na base
  // integrada", "Não divulgado..."); normalizar antes de comparar para não
  // exibir placeholder como se fosse dado real.
  const normalized = v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  return (
    normalized === "pendente" ||
    normalized === "vinculado" ||
    normalized === "nao ha" ||
    normalized.startsWith("nao informad") ||
    normalized.startsWith("nao divulgad") ||
    normalized.startsWith("nao integrad") ||
    normalized.startsWith("dados nao disponiveis") ||
    normalized.startsWith("em triagem") ||
    normalized.startsWith("em coleta")
  );
}

/** Região fixa por UF (geografia, não inferência): usada só quando a API não traz `regiao`. */
const REGION_BY_UF: Record<string, string> = {
  AC: "Norte", AP: "Norte", AM: "Norte", PA: "Norte", RO: "Norte", RR: "Norte", TO: "Norte",
  AL: "Nordeste", BA: "Nordeste", CE: "Nordeste", MA: "Nordeste", PB: "Nordeste",
  PE: "Nordeste", PI: "Nordeste", RN: "Nordeste", SE: "Nordeste",
  DF: "Centro-Oeste", GO: "Centro-Oeste", MT: "Centro-Oeste", MS: "Centro-Oeste",
  ES: "Sudeste", MG: "Sudeste", RJ: "Sudeste", SP: "Sudeste",
  PR: "Sul", RS: "Sul", SC: "Sul",
};

export function regionFromUf(uf: string | null | undefined): string | null {
  if (!uf) return null;
  return REGION_BY_UF[uf.trim().toUpperCase()] ?? null;
}

/** Idade derivada da data de nascimento quando a API não traz `idade`. */
export function deriveAge(
  idade: number | null | undefined,
  dataNascimento: string | null | undefined,
  hoje = new Date(),
): number | null {
  if (typeof idade === "number" && Number.isFinite(idade)) return idade;
  if (!dataNascimento) return null;
  const nascimento = new Date(`${String(dataNascimento).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(nascimento.getTime())) return null;
  let anos = hoje.getFullYear() - nascimento.getFullYear();
  const aniversarioPassou =
    hoje.getMonth() > nascimento.getMonth() ||
    (hoje.getMonth() === nascimento.getMonth() && hoje.getDate() >= nascimento.getDate());
  if (!aniversarioPassou) anos -= 1;
  return anos >= 0 && anos <= 130 ? anos : null;
}

/**
 * A API preenche `redesSociais` com e-mail (mailto:) e ficha oficial
 * (dados abertos da Câmara/Senado), que não são redes sociais. Só URL
 * http(s) fora dos domínios oficiais conta como rede social.
 */
export function isSocialProfileUrl(url: string | null | undefined): boolean {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return !(
      host.endsWith("camara.leg.br") ||
      host.endsWith("senado.leg.br") ||
      host.endsWith("tse.jus.br") ||
      host.endsWith("gov.br")
    );
  } catch {
    return false;
  }
}

/** Valor de item de seção para exibição: códigos crus viram rótulo legível. */
export function displaySectionValue(value: string): string {
  return /^[a-z]+(_[a-z]+)+$/.test(value.trim()) ? humanizeLabel(value) : value;
}

function confiabilidadeColor(level: string | null | undefined) {
  if (level === "alta") return "text-emerald-400";
  if (level === "media") return "text-amber-400";
  if (level === "baixa") return "text-rose-400";
  return "text-muted-foreground";
}

function renderSectionItem(item: SectionItem, key: string, dense = false) {
  if (typeof item === "string") {
    return (
      <div key={key} className={`rounded-lg border border-border/40 ${dense ? "p-3" : "p-4"}`}>
        <p className="text-sm leading-7 text-foreground">{item}</p>
      </div>
    );
  }

  const hasRealValue =
    item.value !== null &&
    item.value !== undefined &&
    !isPendingValue(String(item.value));
  // Item só com descrição real (ex.: filiação, histórico) é dado coletado,
  // não pendência — antes ele era escondido como "em triagem".
  const hasRealDescription = Boolean(item.descricao) && !isPendingValue(item.descricao);
  const isPending = !hasRealValue && !hasRealDescription;

  const inner = (
    <div
      className={`rounded-lg border transition ${dense ? "p-3" : "p-4"} ${
        isPending
          ? "border-border/20 bg-secondary/10"
          : "border-border/40 hover:border-primary/40"
      }`}
    >
      <p className={`font-medium ${isPending ? "text-muted-foreground/70" : "text-foreground"}`}>
        {item.label}
      </p>

      {hasRealValue ? (
        <p className="mt-1.5 text-xl font-semibold text-foreground">{displaySectionValue(String(item.value))}</p>
      ) : null}

      {item.descricao ? (
        <p
          className={`mt-1.5 text-sm leading-6 ${
            hasRealValue ? "text-muted-foreground" : "text-muted-foreground/50 italic"
          }`}
        >
          {item.descricao}
        </p>
      ) : null}

      {(item.origemDados || item.confiabilidade) && !isPending ? (
        <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground/60">
          <span>Fonte: {item.origemDados ?? "não informada"}</span>
          {item.confiabilidade ? (
            <span className={`font-medium ${confiabilidadeColor(item.confiabilidade)}`}>
              • {item.confiabilidade}
            </span>
          ) : null}
        </p>
      ) : null}

    </div>
  );

  return <div key={key}>{inner}</div>;
}

export function isSectionInTriagem(data: PoliticianSection) {
  // Seção sem itens é lacuna, não card clicável com "clique para detalhes".
  if (!Array.isArray(data?.itens) || data.itens.length === 0) return true;
  return data.itens.every((item) => {
    if (typeof item === "string") return isPendingValue(item);
    const hasValue = item.value !== null && item.value !== undefined && !isPendingValue(String(item.value));
    const hasDescription = Boolean(item.descricao) && !isPendingValue(item.descricao);
    return !hasValue && !hasDescription;
  });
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
  const inTriagem = isSectionInTriagem(data);

  if (inTriagem) {
    // Card vazio não é clicável: sem dado, sem diálogo vazio atrás do clique.
    return (
      <Card className="h-full border-dashed border-border/30 bg-secondary/5 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <h4 className="min-w-0 text-lg font-semibold text-muted-foreground">{title}</h4>
          <Badge variant="outline" className="opacity-70">Não coletado ainda</Badge>
        </div>
        <p className="text-sm leading-7 text-muted-foreground">
          Sem dado integrado nesta base para este bloco. A ausência é da coleta, não prova de que não exista.
        </p>
      </Card>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full text-left" aria-label={`Abrir detalhes de ${title}`}>
        <Card className="h-full border-primary/20 p-4 sm:p-5 transition hover:border-primary/40 hover:bg-secondary/20">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <h4 className="min-w-0 text-lg font-semibold">{title}</h4>
            <Badge variant={data.status === "available" ? "secondary" : "outline"}>
              {data.status === "available" ? "Com dados" : data.status === "partial" ? "Parcial" : "Com dados"}
            </Badge>
          </div>
          <p className="text-sm leading-7 text-muted-foreground">{data.resumo}</p>
          {previewItems.length > 0 ? (
            <div className="mt-4 space-y-2">
              {previewItems.map((item, index) =>
                renderSectionItem(item, `${title}-${index}`, true),
              )}
            </div>
          ) : null}
          <p className="mt-4 text-xs uppercase tracking-wide text-primary">
            Clique para abrir detalhes
          </p>
        </Card>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{data.resumo}</DialogDescription>
          </DialogHeader>
          <p className="text-sm leading-7 text-muted-foreground">O estado “disponível” descreve o cadastro. Verifique a fonte, o período e a relação com esta pessoa; o rótulo não certifica a afirmação.</p>
          <div className="space-y-3">
            {data.itens.length > 0 ? (
              data.itens.map((item, index) =>
                renderSectionItem(item, `${title}-modal-${index}`),
              )
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum item detalhado nesta leitura.</p>
            )}
          </div>
          <div className="space-y-3 border-t border-border pt-4"><h4 className="font-semibold">Documentos dos itens</h4>{data.itens.flatMap((item,index) => typeof item !== "string" && publicSourceUrl(item.url) ? [<a key={index} href={publicSourceUrl(item.url)!} target="_blank" rel="noopener noreferrer" className="block break-all text-primary underline">{item.origemDados || item.label} · consultar fonte</a>] : [])}</div>
        </DialogContent>
      </Dialog>
    </>
  );
}
export interface ProfileSectionEntry {
  title: string;
  data: PoliticianSection;
}

/** Separa blocos com dado real das lacunas de coleta, preservando a ordem. */
export function partitionSections(sections: ProfileSectionEntry[]) {
  const comDados: ProfileSectionEntry[] = [];
  const lacunas: ProfileSectionEntry[] = [];
  for (const section of sections) {
    (isSectionInTriagem(section.data) ? lacunas : comDados).push(section);
  }
  return { comDados, lacunas };
}

/**
 * Blocos com dado primeiro, em destaque e clicáveis; lacunas agrupadas numa
 * única seção honesta e não clicável — em vez de 10+ cards vazios repetindo
 * "Não integrado / Dados não disponíveis / clique para abrir detalhes".
 */
export function SectionGroup({
  sections,
  layout = "grid",
}: {
  sections: ProfileSectionEntry[];
  layout?: "grid" | "stack";
}) {
  const { comDados, lacunas } = partitionSections(sections);
  return (
    <div className="space-y-6">
      {comDados.length > 0 ? (
        <div className={layout === "grid" ? "grid gap-6 lg:grid-cols-2" : "space-y-8"}>
          {comDados.map((section) => (
            <SectionCard key={section.title} title={section.title} data={section.data} />
          ))}
        </div>
      ) : (
        <p role="status" className="rounded-xl border border-dashed border-border/40 p-5 text-sm leading-6 text-muted-foreground">
          Nenhum bloco desta aba tem dado coletado para este perfil ainda. Isso é lacuna da coleta, não prova de ausência na vida pública da pessoa.
        </p>
      )}
      {lacunas.length > 0 ? (
        <Card className="border-dashed border-border/30 bg-secondary/5 p-5" aria-label="Lacunas de coleta deste perfil">
          <h4 className="text-base font-semibold text-muted-foreground">
            O que ainda não foi coletado neste perfil ({lacunas.length}{" "}
            {lacunas.length === 1 ? "bloco" : "blocos"})
          </h4>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Estes temas ainda não têm dado integrado nesta base para esta pessoa — a coleta/curadoria está pendente.
            Ausência aqui não é zero nem prova de que não exista; é o que falta coletar.
          </p>
          <ul className="mt-4 space-y-2">
            {lacunas.map((section) => (
              <li
                key={section.title}
                className="flex flex-wrap items-baseline gap-x-2 rounded-lg border border-border/20 px-3 py-2 text-sm"
              >
                <span className="font-medium text-muted-foreground">{section.title}</span>
                <span className="text-muted-foreground/70">
                  — {isPendingValue(section.data.resumo) ? "sem dado integrado nesta base; coleta pendente" : section.data.resumo}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function riskTheme(level: string) {
  const normalized = level.toLowerCase();
  if (normalized === "indefinido" || normalized === "nao_calculado" || normalized === "n/d") {
    return {
      panel: "border-slate-500/40 bg-slate-900/25",
      circle: "border-slate-400 text-slate-200",
    };
  }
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
  if (normalized === "indefinido" || normalized === "nao_calculado" || normalized === "n/d") {
    return "Confiabilidade ainda não calculada para este perfil. Execute o recálculo para gerar uma leitura consolidada.";
  }
  if (normalized === "baixa" || normalized === "baixo") {
    return "Baixa confiabilidade significa que o cruzamento de fontes encontrou mais sinais públicos de alerta e o perfil pede leitura bem cuidadosa.";
  }
  if (normalized === "media" || normalized === "medio" || normalized === "moderado") {
    return "Confiabilidade média significa que há alertas ou lacunas relevantes, mas sem densidade suficiente para derrubar o perfil para baixa confiabilidade.";
  }
  return "Alta confiabilidade significa que, nesta leitura, houve menos sinais públicos negativos relevantes nas bases oficiais e nas fontes jornalísticas filtradas.";
}

function shouldRequestFullEnrichment(data: PoliticianDetailResponse) {
  const detail = data.detalhe;
  const structuredFields = detail.camposEstruturados ?? [];
  const attemptGroups = detail.dossieMeta?.tentativasPorCampo ?? {};

  if (structuredFields.length === 0 && Object.keys(attemptGroups).length === 0) {
    return true;
  }

  return structuredFields.length === 0 && [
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
        <Card className="h-full p-4 sm:p-5 transition hover:border-primary/40 hover:bg-secondary/20">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2 sm:gap-3">
            <div className="min-w-0">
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
        <DialogContent className="max-h-[85dvh] max-w-4xl overflow-y-auto">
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
                  Coletado em {formatDateTimeBR(attempt.coletadoEm)}
                </p>
                {attempt.fonteUrl ? (
                  <a
                    href={safeHref(attempt.fonteUrl)}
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
  const navigate = useNavigate();
  const profileImageRef = useRef<HTMLImageElement | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>("visao-geral");
  const [politician, setPolitician] = useState<PoliticianDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [enriching, setEnriching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [votes, setVotes] = useState<any[]>([]);
  const [loadingVotes, setLoadingVotes] = useState(false);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [votesError, setVotesError] = useState(false);
  const [voteChoiceFilter, setVoteChoiceFilter] = useState("");
  const [voteSearch, setVoteSearch] = useState("");
  const [alertsError, setAlertsError] = useState(false);
  const [newsReloading, setNewsReloading] = useState(false);
  const [newsReloadError, setNewsReloadError] = useState(false);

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
          if (id && data.slug && data.slug !== id) {
            navigate(`/politicos/${data.slug}`, { replace: true });
          }
          setPolitician(data);
          setError(null);
          void warmPoliticianPhoto(data);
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
              void warmPoliticianPhoto(enrichedData);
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
          setError("Não foi possível carregar este político.");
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
      setVotes([]); setAlerts([]); setVotesError(false); setAlertsError(false);
      setLoadingVotes(true); setLoadingAlerts(true);
      const loadArray = async (suffix: string) => {
        const response = await fetch(`/api/politicos/${encodeURIComponent(id)}/${suffix}`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]) });
        if (!response.ok) throw new Error("Consulta indisponível");
        const data = await response.json(); if (!Array.isArray(data)) throw new Error("Resposta inválida"); return data;
      };
      void loadArray("votos").then((data) => { if (active) setVotes(data); }).catch(() => { if (active) setVotesError(true); }).finally(() => { if (active) setLoadingVotes(false); });
      void loadArray("alertas").then((data) => { if (active) setAlerts(data); }).catch(() => { if (active) setAlertsError(true); }).finally(() => { if (active) setLoadingAlerts(false); });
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

    prefetchPoliticianPhoto(politician.slug, politician.fotoUrl, politician.updatedAt);
    // Título/meta da entidade (check-up SEO rodada 2): placeholder da API
    // não vira cargo/partido no título.
    const real = (v: string | null | undefined) => (v && !isPendingValue(v) ? v : null);
    aplicarSeo(`/politicos/${politician.slug ?? id}`, {
      ...seoFichaPolitico({
        nome: politician.nome,
        cargo: real(politician.cargo),
        partido: real(politician.partido),
        uf: real(politician.estado),
      }),
      nomeFolha: politician.nome,
    });
  }, [politician, id]);

  useEffect(() => {
    if (!profileImageRef.current) {
      return;
    }

    profileImageRef.current.setAttribute("fetchpriority", "high");
  }, [politician?.slug, politician?.updatedAt]);

  const tabs = useMemo(() => {
    const defaultTabs = [
      { id: "visao-geral" as const, label: "Visão geral" },
      { id: "votacoes" as const, label: "Votações em Plenário" },
      { id: "relacoes" as const, label: "Relações" },
      { id: "integridade" as const, label: "Integridade" },
      { id: "noticias" as const, label: "Notícias" },
      ...(SHOW_PUBLIC_COLLECTION_TAB ? [{ id: "coleta" as const, label: "Coleta" }] : []),
    ] satisfies Array<{ id: TabType; label: string }>;
    
    return defaultTabs;
  }, []);

  const riskUi = politician ? riskTheme(politician.nivelRisco) : riskTheme("baixo");
  const riskExplanation =
    politician?.detalhe?.scoreDeRisco?.explicacao ??
    "A explicação do score de risco não está disponível nesta leitura.";
  const publicIdentifiers = politician?.detalhe?.identificadoresPublicos ?? {
    idNoTse: null,
    numeroCandidatura: null,
    situacaoEleitoral: null,
    referenciasSituacao: [],
    idPublico: null,
  };
  const integratedSources = useMemo(() => {
    const entries = politician?.detalhe.camposEstruturados ?? [];
    const seen = new Set<string>();
    return entries
      .filter((item) => {
        const key = `${item.fonteNome}|${item.fonteTipo}|${item.fonteUrl ?? ""}`;
        if (!item.fonteNome || !publicSourceUrl(item.fonteUrl) || item.valor === null || seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      })
      ;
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

  const refreshScoreSnapshot = async () => {
    if (!id || !politician) {
      return;
    }

    try {
      const refreshed = await fetchPoliticianDetail(id, { enrich: "default" });
      setPolitician((current) => {
        if (!current) {
          return refreshed;
        }

        return {
          ...current,
          scoreRisco: refreshed.scoreRisco,
          nivelRisco: refreshed.nivelRisco,
          atualizadoEm: refreshed.atualizadoEm,
          detalhe: {
            ...current.detalhe,
            scoreDeRisco: refreshed.detalhe?.scoreDeRisco ?? current.detalhe.scoreDeRisco,
          },
        };
      });
    } catch {
      // mantém os dados atuais em caso de falha no refresh
    }
  };
  const hasDossierAudit =
    Boolean(politician?.detalhe?.dossieMeta) ||
    attemptEntries.length > 0;

  // Notícias vêm no payload do perfil; lista vazia é "nenhuma indexada",
  // não falha de carga. O retry reconsulta de verdade (sem cache local,
  // com timeout) e só vira erro se essa reconsulta falhar.
  const reloadNews = async () => {
    if (!id || newsReloading) return;
    setNewsReloading(true);
    setNewsReloadError(false);
    try {
      const refreshed = await fetchPoliticianDetail(id, {
        enrich: "default",
        force: true,
        signal: AbortSignal.timeout(15000),
      });
      setPolitician((current) =>
        current
          ? {
              ...current,
              detalhe: {
                ...current.detalhe,
                ultimasNoticias: refreshed.detalhe?.ultimasNoticias ?? current.detalhe.ultimasNoticias,
                analiseNoticiasEscandalos:
                  refreshed.detalhe?.analiseNoticiasEscandalos ?? current.detalhe.analiseNoticiasEscandalos,
              },
            }
          : refreshed,
      );
    } catch {
      setNewsReloadError(true);
    } finally {
      setNewsReloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main id="main-content" className="politician-profile pt-24 md:pt-28">
        {loading ? (
          <div className="mx-auto max-w-7xl px-4 py-16 md:px-6">Carregando dossiê…</div>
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
                  {politicianImageSrc(politician.slug, politician.fotoUrl, politician.updatedAt ?? null) ? (
                    <img
                      ref={profileImageRef}
                      src={politicianImageSrc(politician.slug, politician.fotoUrl, politician.updatedAt ?? null) ?? undefined}
                      alt={politician.nome}
                      width={224}
                      height={224}
                      loading="eager"
                      decoding="async"
                      className="mb-6 h-48 w-48 rounded-lg object-cover shadow-lg md:h-56 md:w-56"
                      onError={(event) => {
                        const target = event.currentTarget;
                        if (target.dataset.failed === "1") {
                          target.src = politicianPlaceholder(politician.nome);
                          return;
                        }
                        target.dataset.failed = "1";
                        target.src = `/api/politicos/${politician.slug}/foto?v=${encodeURIComponent(politician.updatedAt ?? "")}`;
                      }}
                    />
                  ) : (
                    <div className="mb-6 flex h-48 w-48 items-center justify-center rounded-lg bg-gradient-to-br from-slate-700 via-slate-600 to-slate-700 text-6xl shadow-lg md:h-56 md:w-56">
                      PF
                    </div>
                  )}
                  <p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">
                    {politician.statusAtual ? humanizeLabel(politician.statusAtual) : "Situação não informada"}
                  </p>
                  <h1 className="mb-2 text-center text-3xl font-bold md:text-left md:text-4xl">
                    {politician.nome}
                  </h1>
                  <p className="mb-4 text-center text-muted-foreground md:text-left">
                    {politician.cargo} • {politician.partido ?? "Sem partido identificado"} •{" "}
                    {labelCasa(politician.casa)}
                  </p>
                  {politician.cargosAtuais && politician.cargosAtuais.length > 0 ? (
                    <div className="mb-4 flex flex-wrap justify-center gap-2 md:justify-start">
                      {politician.cargosAtuais.map((cargoAtual) => (
                        <Badge key={cargoAtual} variant="secondary">
                          Atual: {cargoAtual}
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap justify-center gap-3 md:justify-start">
                    <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); } catch { window.prompt("Copie o link do perfil", window.location.href); } }} className="flex items-center gap-2">
                      <Share2 className="h-4 w-4" />
                      Compartilhar
                    </Button>
                    <Button variant="outline" className="flex items-center gap-2" asChild>
                      <a href={`mailto:contato@transbrasil.org?subject=${encodeURIComponent(`Sugestão ou Correção: Perfil de ${politician.nome}`)}&body=${encodeURIComponent(`Gostaria de informar um erro ou sugestão no perfil de ${politician.nome}:\r\n\r\n[Descreva aqui o erro ou sugestão referente a foto, histórico, etc]\r\n\r\nLink: ${window.location.href}`)}`}>
                        <AlertCircle className="h-4 w-4 text-rose-500" />
                        Reportar Erro / Sugestão
                      </a>
                    </Button>
                    {politician.fonteUrl ? (
                      <Button asChild>
                        <a
                          href={safeHref(politician.fonteUrl)}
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
                  <ProfileEvidenceReview profile={politician} votes={votes} judicial={alerts} />

                  <Card className="mb-8 p-4 sm:p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          Fontes desta leitura
                        </p>
                        <p className="mt-1 text-lg font-semibold text-foreground">
                          Fontes associadas aos campos estruturados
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
                              href={safeHref(source.fonteUrl)}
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
                    {integratedSources.length > 0 ? (
                      <p className="mt-3 text-sm leading-6 text-muted-foreground">
                        Ao abrir um card vazio ou parcial, o sistema agora informa as fontes realmente
                        consultadas para aquele bloco, em vez de parecer que tudo veio de uma base só.
                      </p>
                    ) : (
                      <p className="mt-3 text-sm leading-6 text-muted-foreground">
                        Este perfil ainda nao possui fontes estruturadas suficientes para exibir trilha
                        de coleta nesta seção.
                      </p>
                    )}
                  </Card>

                  {SHOW_PUBLIC_COLLECTION_AUDIT ? (
                    <Card className="mb-8 p-4 sm:p-5">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                        <div className="min-w-0">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">
                            Auditoria de coleta
                          </p>
                          <p className="mt-1 text-lg font-semibold text-foreground">
                            Campos auditados e lacunas restantes
                          </p>
                        </div>
                        <Badge variant="outline">
                          {hasDossierAudit ? `${attemptEntries.length} campos` : "Sem dados"}
                        </Badge>
                      </div>
                      {hasDossierAudit ? (
                        <>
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
                        </>
                      ) : (
                        <p className="rounded-lg border border-border/40 bg-secondary/20 p-4 text-sm leading-6 text-muted-foreground">
                          Auditoria de coleta ainda nao disponivel para este perfil. Os dados de score
                          foram calculados, mas o historico detalhado de tentativas sera exibido assim que
                          o enriquecimento de dossie for executado para este politico.
                        </p>
                      )}
                    </Card>
                  ) : null}

                  {SHOW_PUBLIC_LEGITIMACY_INDEX ? (
                    <ScoringCard slug={politician.slug} onRefresh={refreshScoreSnapshot} />
                  ) : null}

                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <Card className="p-4">
                      <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">
                        Idade
                      </p>
                      <p className="text-2xl font-bold">{deriveAge(politician.detalhe.idade, politician.detalhe.dataNascimento) ?? "N/D"}</p>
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
                        Ideologia · interpretação
                      </p>
                      <p className="text-lg font-bold">Não aferida individualmente</p>
                    </Card>
                  </div>
                </div>
              </div>
            </section>

            <section className="sticky top-20 z-40 border-b border-border/30 bg-background/95 py-2 backdrop-blur">
              <div className="mx-auto max-w-7xl px-4 md:px-6">
                <div className="flex items-center gap-2 overflow-x-auto sm:gap-6">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative min-h-11 whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${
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
                        <h3 className="mb-4 text-lg font-bold">Resumo automatizado · exige conferência</h3>
                        <p className="leading-7 text-muted-foreground">
                          {`Síntese do cadastro: ${politician.nome}. Cargo informado: ${politician.cargo}. Origem: ${labelCasa(politician.casa)}. Partido no cadastro: ${politician.partido || "não informado"}. UF no cadastro: ${politician.estado || "não informada"}. Dados históricos e eleitorais não comprovam exercício atual.`}
                          <span className="mt-3 block text-sm">Esta síntese não é uma fonte independente e pode conter inferências. Confira os documentos e a auditoria por tópico antes de usá-la.</span>
                        </p>
                      </Card>

                      <Card className="p-6">
                        <h3 className="mb-4 text-lg font-bold">Dados pessoais e públicos</h3>
                        <div className="mb-4 rounded-lg border border-border/40 bg-secondary/20 p-3 text-sm text-muted-foreground">
                          Foto oficial priorizada por identificadores publicos e contexto da fonte
                          (TSE/Camara/Senado). Chave de consulta: <strong>{politician.cargo}</strong> +{" "}
                          <strong>{politician.nomeCompleto ?? politician.nome}</strong>.
                        </div>
                        <div className="grid gap-4 md:grid-cols-2">
                          <p>
                            <strong>Nome completo:</strong>{" "}
                            {politician.nomeCompleto && politician.nomeCompleto !== politician.nome
                              ? politician.nomeCompleto
                              : `${politician.nome} (nome parlamentar; nome civil não integrado)`}
                          </p>
                          <p>
                            <strong>Data de nascimento:</strong>{" "}
                            {politician.detalhe.dataNascimento ? formatDateBR(politician.detalhe.dataNascimento) : "N/D"}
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
                            <strong>CPF:</strong> {maskedCpf(politician.detalhe.cpf)}
                          </p>
                          <p>
                            <strong>ID do TSE:</strong>{" "}
                            {publicIdentifiers.idNoTse ?? "Não integrado"}
                          </p>
                          <p>
                            <strong>Número de candidatura:</strong>{" "}
                            {publicIdentifiers.numeroCandidatura ?? "Não integrado"}
                          </p>
                          <p>
                            <strong>Situação eleitoral:</strong>{" "}
                            {publicIdentifiers.situacaoEleitoral ? humanizeLabel(publicIdentifiers.situacaoEleitoral) : "N/D"}
                          </p>
                          <p>
                            <strong>ID público:</strong>{" "}
                            {publicIdentifiers.idPublico ?? "N/D"}
                          </p>
                          <p>
                            <strong>Região:</strong> {politician.regiao ?? politician.detalhe.regiao ?? regionFromUf(politician.estado) ?? "N/D"}
                          </p>
                          <p>
                            <strong>Base eleitoral:</strong> {politician.detalhe.baseEleitoral}
                          </p>
                          <p>
                            <strong>Atualizado em:</strong>{" "}
                            {formatDateTimeBR(politician.atualizadoEm)}
                          </p>
                        </div>

                        <div className="mt-4">
                          <strong>Referências de situação:</strong>{" "}
                          {publicIdentifiers.referenciasSituacao.length > 0
                            ? publicIdentifiers.referenciasSituacao.join(" | ")
                            : "N/D"}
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
                                {labelCasa(mandato.casa)} {mandato.estado ? `• ${mandato.estado}` : ""}
                              </p>
                              <p className="text-sm text-muted-foreground">
                                {mandato.inicio || mandato.fim
                                  ? `${mandato.inicio ? formatDateBR(mandato.inicio) : "início não informado"} até ${mandato.fim ? formatDateBR(mandato.fim) : "atual"}`
                                  : "Período não informado"}{" "}
                                • {humanizeLabel(mandato.status)}
                              </p>
                              {mandato.observacao ? (
                                <p className="mt-1 text-sm text-muted-foreground">{mandato.observacao}</p>
                              ) : null}
                              {mandato.fonteUrl ? (
                                <p className="mt-1 text-sm">
                                  <a className="underline" href={safeHref(mandato.fonteUrl)} target="_blank" rel="noreferrer">
                                    Fonte: {mandato.fonteNome || "fonte oficial"}
                                  </a>
                                  {mandato.coletadoEm ? ` · coletado em ${formatDateBR(mandato.coletadoEm)}` : ""}
                                </p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </Card>

                      <SectionGroup
                        layout="stack"
                        sections={[
                          { title: "Patrimônio declarado ao TSE", data: politician.detalhe.patrimonioDeclarado },
                          { title: "Histórico", data: politician.detalhe.historico },
                          { title: "Cargos políticos", data: politician.detalhe.cargosPoliticos },
                          { title: "Filiação", data: politician.detalhe.filiacao },
                          { title: "Presença em plenário", data: politician.detalhe.presencaPlenario },
                          { title: "Desempenho eleitoral", data: politician.detalhe.desempenhoEleitoral },
                          { title: "Agendas econômicas", data: politician.detalhe.agendasEconomicas },
                        ]}
                      />
                      
                      <OfficialActivityPanel slug={politician.slug} />

                      {/* Camada oficial por categoria (sem total somado) + imprensa
                          separada depois. "Uso de verba pública" continua na aba
                          Integridade; esta seção não a substitui. */}
                      <GastosPublicos slug={politician.slug} />

                      <EngagementPanel targetType="politician" targetId={politician.slug} />
                      
                    </div>

                    <div className="space-y-6">
                      <Card className="p-6">
                        <h4 className="mb-4 flex items-center gap-2 text-lg font-bold">
                          <AlertCircle className="h-5 w-5" />
                          Leituras complementares
                        </h4>
                        <div className="space-y-3 text-sm">
                          <p>
                            <strong>Carreira política:</strong>{" "}
                            {politician.detalhe.carreiraPolitica.replace(/em_exercicio/g, "em exercício").replace(/fora_de_exercicio/g, "fora de exercício")}
                          </p>
                          <p>
                            <strong>Ideologia · interpretação:</strong>{" "}
                            Não aferida individualmente
                          </p>
                          <p>
                            <strong>Baseado em partido:</strong>{" "}
                            Filiação isolada não estabelece ideologia individual.
                          </p>
                          <p>
                            <strong>Baseado em votações:</strong>{" "}
                            Não há metodologia individual validada para este perfil.
                          </p>
                          <p>
                            <strong>Baseado em discursos:</strong>{" "}
                            Não há corpus auditado de discursos para esta classificação.
                          </p>
                        </div>
                      </Card>

                      <Card className="p-6">
                        <h4 className="mb-4 text-lg font-bold">Redes sociais</h4>
                        {politician.detalhe.redesSociais.some((profile) => isSocialProfileUrl(profile.url)) ? (
                          <div className="space-y-3">
                            {politician.detalhe.redesSociais.filter((profile) => isSocialProfileUrl(profile.url)).map((profile) => {
                              const handle = profile.url
                                ? profile.url.replace(/\/$/, "").split("/").pop() ?? profile.url
                                : null;
                              const domain = profile.url
                                ? (() => { try { return new URL(profile.url).hostname.replace("www.", ""); } catch { return null; } })()
                                : null;
                              return (
                                <a
                                  key={profile.url ?? profile.label}
                                  href={safeHref(profile.url)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block rounded-lg border border-border/40 p-3 transition hover:border-primary/40"
                                >
                                  <p className="font-medium text-foreground">{profile.label}</p>
                                  {handle && handle !== profile.url ? (
                                    <p className="mt-0.5 text-sm text-muted-foreground">@{handle}</p>
                                  ) : null}
                                  {domain ? (
                                    <p className="mt-1 text-xs text-muted-foreground/60">{domain}</p>
                                  ) : null}
                                </a>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            Nenhuma rede social pública integrada.
                          </p>
                        )}
                      </Card>
                    </div>
                  </div>
                ) : null}

                {activeTab === "relacoes" ? (
                  <div className="space-y-8">
                    {/* Relatório de Conexões IA */}
                    {politician.detalhe.ai_connections_report && (
                      <Card className="border border-amber-500/30 bg-amber-950/20 p-6">
                        <div className="mb-4 flex items-center gap-2">
                          <Network className="h-5 w-5 text-amber-400" />
                          <h3 className="text-lg font-bold text-amber-100">Análise de Conexões (IA)</h3>
                        </div>
                        <p className="leading-7 text-amber-50/80">
                          {politician.detalhe.ai_connections_report}
                          <span className="mt-3 block text-sm">Texto automatizado não equivale a vínculo verificado. Confira as referências dos itens e a auditoria de relações.</span>
                        </p>
                      </Card>
                    )}

                    {/* Grafo de Conexões */}
                    <Card className="p-4 sm:p-6">
                      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-lg font-bold">Relações documentadas · cobertura do grafo</h3>
                          <p className="text-sm text-muted-foreground">Somente relações com fonte explícita podem integrar uma rede.</p>
                        </div>
                        <Badge variant="outline" className="border-primary/30 text-primary">Beta</Badge>
                      </div>
                      
                      <div className="rounded-xl border border-dashed border-border p-6 leading-7 text-muted-foreground">Ainda não há um conjunto auditado de relações com identidade, tipo de vínculo, período e documento para desenhar esta rede. Um tribunal citado em um processo não representa influência ou conexão pessoal. Consulte os vínculos documentados nos blocos abaixo.</div>

                    </Card>

                    <SectionGroup
                      sections={[
                        { title: "Empresas ligadas", data: politician.detalhe.empresasLigadas },
                        { title: "Doações recebidas", data: politician.detalhe.doacoesRecebidas },
                        { title: "Familiares ligados", data: politician.detalhe.familiaresLigados },
                        { title: "Contratos públicos", data: politician.detalhe.contratosPublicos },
                        { title: "Licitações", data: politician.detalhe.licitacoes },
                        { title: "Histórico de trabalho", data: politician.detalhe.historicoDeTrabalho },
                      ]}
                    />
                  </div>
                ) : null}

                {activeTab === "integridade" ? (
                  <div className="space-y-6">
                    <SectionGroup
                      sections={[
                        { title: "Registros financeiros sinalizados por fontes", data: politician.detalhe.movimentacoesSuspeitas },
                        { title: "Votações e comportamento político", data: politician.detalhe.votacoesEComportamento },
                        { title: "Histórico de processos e investigações", data: politician.detalhe.historicoProcessosEInvestigacoes },
                        { title: "Processos", data: politician.detalhe.processos },
                        { title: "Uso de verba pública", data: politician.detalhe.usoDeVerbaPublica },
                        { title: "Privilégios e regalias políticas", data: politician.detalhe.privilegiosERegalias },
                        { title: "Indicadores societários pendentes de revisão", data: politician.detalhe.deteccaoProxyEmpresaFachada },
                      ]}
                    />

                    <Card className="p-6">
                      <h3 className="mb-4 flex items-center gap-2 text-lg font-bold">
                        <AlertCircle className="h-5 w-5 text-rose-500" />
                         Registros judiciais na base · consulte evidências
                      </h3>
                      {loadingAlerts ? (
                         <p className="py-4 text-center text-sm text-muted-foreground">Consultando registros judiciais verificados...</p>
                      ) : alertsError ? <p role="alert">A consulta judicial falhou. Não é possível concluir ausência de registros.</p> : alerts.length > 0 ? (
                        <div className="space-y-4">
                          {alerts.map((alert, i) => (
                            <div key={i} className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-4 sm:flex-row sm:gap-4">
                              <div className="flex-shrink-0">
                                <Badge variant="outline" className="uppercase">{alert.status}</Badge>
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold">{humanizeLabel(alert.tipo, 'Registro')}</p>
                                <p className="mt-1 text-sm leading-6 text-muted-foreground">{alert.resumo}</p>
                                <div className="mt-2 flex flex-wrap items-center gap-3">
                                  <span className="text-xs text-muted-foreground">{formatDateBR(alert.data)}</span>
                                  {publicSourceUrl(alert.url) && (
                                    <a href={safeHref(alert.url)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs text-primary hover:underline">
                                      <ExternalLink className="h-3 w-3" /> Ver fonte
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="py-8 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                          Nenhum alerta de integridade ou processo estruturado foi vinculado a este perfil nas fontes integradas.
                        </div>
                      )}
                    </Card>
                  </div>
                ) : null}

                {activeTab === "votacoes" ? (
                  <div className="space-y-6">
                    <Card className="p-6">
                      <h3 className="mb-4 text-lg font-bold">Como votou em plenário</h3>
                      <p className="mb-4 text-sm text-muted-foreground">
                        Votos nominais importados da fonte oficial da casa (até 100 mais recentes).
                        A cobertura pode ser parcial: matéria fora desta lista não prova ausência,
                        e ausência/abstenção só aparecem quando a fonte as registra.
                        {votes.length > 0 ? (
                          <> Período importado neste perfil: {formatDateBR(votes[votes.length - 1]?.data)} a {formatDateBR(votes[0]?.data)}.</>
                        ) : null}
                      </p>
                      {votes.length > 0 ? (
                        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
                          <label className="block text-sm font-medium" htmlFor="perfil-busca-voto">Buscar votação
                            <input id="perfil-busca-voto" value={voteSearch} onChange={(e) => setVoteSearch(e.target.value)} placeholder="Buscar por matéria ou ementa" className="mt-1 block h-11 w-full rounded-md border border-input bg-background px-3 text-sm" />
                          </label>
                          <label className="block text-sm font-medium" htmlFor="perfil-filtro-voto">Filtrar por voto
                            <select id="perfil-filtro-voto" value={voteChoiceFilter} onChange={(e) => setVoteChoiceFilter(e.target.value)} className="mt-1 block h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
                            <option value="">Todos os votos</option>
                            <option value="SIM">Sim</option>
                            <option value="NAO">Não</option>
                            <option value="ABSTENCAO">Abstenção</option>
                            <option value="OBSTRUCAO">Obstrução</option>
                            <option value="AUSENTE">Ausente (declarado pela fonte)</option>
                              <option value="PRESIDENTE">Presidindo a sessão</option>
                            </select>
                          </label>
                        </div>
                      ) : null}
                      {loadingVotes ? (
                         <div className="py-8 text-center text-sm text-muted-foreground">Carregando votações...</div>
                      ) : votesError ? <p role="alert">A consulta de votos falhou. Recarregue o perfil para tentar novamente.</p> : votes.length > 0 ? (
                        <div className="space-y-4">
                          {votes
                            .filter((v) => (!voteChoiceFilter || v.escolhaCodigo === voteChoiceFilter) &&
                              (!voteSearch.trim() || `${v.materia} ${v.ementa ?? ""} ${v.descricaoVotacao ?? ""}`.toLowerCase().includes(voteSearch.trim().toLowerCase())))
                            .map((v, i) => (
                            <div key={`${v.votacaoId ?? i}-${i}`} className="flex flex-col md:flex-row gap-4 p-4 rounded-lg border border-border/40 hover:bg-secondary/10 transition">
                              <div className="w-full flex-shrink-0 md:w-28">
                                <Badge variant={v.escolhaCodigo === "SIM" ? "default" : v.escolhaCodigo === "NAO" ? "destructive" : "secondary"} className="w-full justify-center">
                                  {v.escolha}
                                </Badge>
                                <p className="mt-2 text-xs text-left md:text-center text-muted-foreground">{formatDateTimeBR(v.data)}</p>
                                {v.partido || v.uf ? (
                                  <p className="mt-1 text-xs text-left md:text-center text-muted-foreground">{v.partido ?? ""}{v.uf ? `/${v.uf}` : ""} na data</p>
                                ) : null}
                              </div>
                              <div className="min-w-0 flex-grow">
                                <Link to={`/votacoes/${v.materiaId}`} className="font-semibold text-primary hover:underline">{v.materia}</Link>
                                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                                  {v.ementa || "Sem ementa disponível."}
                                </p>
                                {v.descricaoVotacao ? (
                                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{v.descricaoVotacao}</p>
                                ) : null}
                                <p className="mt-2 text-xs text-muted-foreground">
                                  Resultado: {v.resultado || "não informado pela fonte"}
                                  {publicSourceUrl(v.fonteUrl) ? (
                                    <> • <a href={safeHref(v.fonteUrl)} target="_blank" rel="noreferrer" className="text-primary hover:underline">fonte oficial</a></>
                                  ) : null}
                                  {v.coletadoEm ? <> • coletado em {formatDateBR(v.coletadoEm)}</> : null}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                         <div className="py-8 text-center text-sm text-muted-foreground border rounded-lg border-dashed">Nenhum voto nominal importado e vinculado a este parlamentar ainda. Isso pode ser cobertura parcial da coleta, não prova de que ele não votou.</div>
                      )}
                    </Card>
                  </div>
                ) : null}

                {activeTab === "noticias" ? (
                  <div className="space-y-6">
                    <SectionGroup
                      layout="stack"
                      sections={[
                        { title: "Análise de notícias e escândalos", data: politician.detalhe.analiseNoticiasEscandalos },
                      ]}
                    />
                    <Card className="p-6">
                      <h3 className="mb-4 text-lg font-bold">Até 10 notícias indexadas</h3><p className="mb-4 text-sm leading-7 text-muted-foreground">A cobertura pode estar incompleta. Data não informada impede confirmar a atualidade. Notícias não comprovam acusações.</p>
                      {politician.detalhe.ultimasNoticias.length > 0 ? (
                        <div className="space-y-4">
                          {politician.detalhe.ultimasNoticias.filter((news) => publicSourceUrl(news.link)).sort((a,b) => (Date.parse(b.publishedAt || "") || 0) - (Date.parse(a.publishedAt || "") || 0)).slice(0,10).map((news) => (
                            <a
                              key={`${news.link}-${news.title}`}
                              href={safeHref(news.link)}
                              target="_blank"
                              rel="noreferrer"
                              className="block rounded-lg border border-border/40 p-4 transition hover:border-primary/40"
                            >
                              <p className="font-semibold">{news.title}</p>
                              <p className="mt-1 text-sm text-muted-foreground">
                                {news.source}
                                {news.publishedAt
                                  ? ` • ${formatDateTimeBR(news.publishedAt)}`
                                  : ""}
                              </p>
                            </a>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <p className="text-sm text-muted-foreground">
                            {newsReloadError
                              ? "Não foi possível reconsultar as notícias agora. Isso é falha de consulta, não prova de que não existam notícias."
                              : "Nenhuma notícia indexada para este perfil na base integrada até agora. A coleta de notícias pode ainda não ter passado por este perfil — ausência aqui não significa que não existam notícias."}
                          </p>
                          <Button type="button" variant="outline" disabled={newsReloading} onClick={() => void reloadNews()}>
                            {newsReloading ? "Consultando…" : "Tentar novamente"}
                          </Button>
                        </div>
                      )}
                    </Card>
                  </div>
                ) : null}

                {SHOW_PUBLIC_COLLECTION_TAB && activeTab === "coleta" ? (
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

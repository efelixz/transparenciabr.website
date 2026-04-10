import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeInfo,
  Bell,
  Building2,
  ChevronRight,
  Clock3,
  DollarSign,
  ExternalLink,
  Filter,
  GitCompareArrows,
  LayoutGrid,
  Layers3,
  MapPinned,
  Network,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Table2,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

type ScandalStatus = "investigacao" | "denunciado" | "julgamento" | "condenado" | "anulado" | "encerrado" | "arquivado" | string;

type ScandalEntityType = "pessoa" | "empresa" | "orgao" | "operador" | "familiar" | "intermediario" | "testemunha" | string;

interface ScandalTimelineEvent {
  data: string;
  titulo: string;
  descricao: string;
  tipo: string;
  iaExplica: string;
}

interface ScandalEntity {
  nome: string;
  tipo: ScandalEntityType;
  papel: string;
  nivelEvidencia: "confirmado" | "investigado" | "suspeito" | string;
  fonte: string;
}

interface ScandalVote {
  nome: string;
  partido: string;
  uf: string;
  voto: "sim" | "nao" | "abstencao" | "ausente" | string;
  descricaoVoto?: string;
}

interface ScandalDocument {
  titulo: string;
  tipo: string;
  data: string;
  resumoIA: string;
  url?: string;
}

interface ScandalItem {
  id: string;
  titulo: string;
  subtitulo: string;
  status: ScandalStatus;
  ultimaAtualizacao: string;
  valorEnvolvido: string;
  orgaosEnvolvidos: string[];
  resumo30s: string;
  explicacaoSimples: string;
  explicacaoDetalhada: string;
  explicacaoTecnica: string;
  fatosConfirmados: string[];
  emInvestigacao: string[];
  narrativasPoliticas: string[];
  timeline: ScandalTimelineEvent[];
  envolvidos: ScandalEntity[];
  votos: ScandalVote[];
  documentos: ScandalDocument[];
  glossario: Record<string, string>;
  mudancasHoje: string[];
  apelidoOperacao?: string | null;
  cidade?: string | null;
  estado?: string | null;
  tipoFraude?: string | null;
  faseProcessual?: string | null;
}

type ViewMode = "cards" | "table";
type SortMode = "recentes" | "valor" | "envolvidos" | "documentos" | "eventos" | "complexidade" | "temperatura";

type FilterState = {
  status: string;
  esfera: string;
  tema: string;
  orgao: string;
  periodo: string;
  valor: string;
  envolvidos: string;
  entidade: string;
  confirmacao: string;
};

const DEFAULT_FILTERS: FilterState = {
  status: "all",
  esfera: "all",
  tema: "all",
  orgao: "all",
  periodo: "all",
  valor: "all",
  envolvidos: "all",
  entidade: "all",
  confirmacao: "all",
};

const QUICK_SEARCHES = ["Petrobras", "INSS", "rachadinha", "lavagem", "empreiteira", "STF", "RJ", "campanha", "delação"];

const VALUE_OPTIONS = [
  { value: "all", label: "Qualquer valor" },
  { value: "gte_5000000000", label: "Acima de R$ 5 bi" },
  { value: "gte_1000000000", label: "Acima de R$ 1 bi" },
  { value: "gte_100000000", label: "Acima de R$ 100 mi" },
  { value: "gte_10000000", label: "Acima de R$ 10 mi" },
  { value: "lt_10000000", label: "Até R$ 10 mi" },
];

const ENTITY_OPTIONS = [
  { value: "all", label: "Todas" },
  { value: "pessoa", label: "Pessoa" },
  { value: "empresa", label: "Empresa" },
  { value: "orgao", label: "Órgão" },
  { value: "operador", label: "Operador" },
  { value: "familiar", label: "Familiar" },
  { value: "intermediario", label: "Intermediário" },
  { value: "testemunha", label: "Testemunha" },
];

const CONFIRMATION_OPTIONS = [
  { value: "all", label: "Todos" },
  { value: "confirmado", label: "Confirmado" },
  { value: "investigado", label: "Investigado" },
  { value: "citado", label: "Citado" },
  { value: "contestado", label: "Contestado" },
];

const PERIOD_OPTIONS = [
  { value: "all", label: "Todo o período" },
  { value: "2024_plus", label: "2024+" },
  { value: "2021_2023", label: "2021-2023" },
  { value: "2018_2020", label: "2018-2020" },
  { value: "pre_2018", label: "Antes de 2018" },
];

const REQUIRED_THEME_OPTIONS = [
  "corrupção",
  "lavagem",
  "fraude previdenciária",
  "cartel",
  "licitação",
  "desvio",
  "tráfico de influência",
  "improbidade",
  "organização criminosa",
];

const SORT_OPTIONS: Array<{ value: SortMode; label: string }> = [
  { value: "recentes", label: "Mais recentes" },
  { value: "valor", label: "Maior valor" },
  { value: "envolvidos", label: "Mais envolvidos" },
  { value: "documentos", label: "Mais documentos" },
  { value: "eventos", label: "Mais eventos" },
  { value: "complexidade", label: "Maior complexidade" },
  { value: "temperatura", label: "Mais críticos" },
];

function cleanText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function tokenizeQuery(query: string) {
  return cleanText(query)
    .split(/[\s,;]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function parseMoneyValue(value: string) {
  const normalized = cleanText(value);
  const numeric = Number((normalized.match(/[\d.,]+/) || ["0"])[0].replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(numeric) || numeric === 0) return 0;
  if (normalized.includes("bilhao") || normalized.includes("bilhoes") || normalized.includes("bi")) return numeric * 1_000_000_000;
  if (normalized.includes("milhao") || normalized.includes("milhoes")) return numeric * 1_000_000;
  if (normalized.includes("mil")) return numeric * 1_000;
  return numeric;
}

function formatValue(value: string) {
  return value || "Não informado";
}

function extractYears(value: string) {
  const matches = value.match(/\b(19|20)\d{2}\b/g);
  return matches ? matches.map((item) => Number(item)) : [];
}

function inferSphere(caseItem: ScandalItem) {
  const orgs = cleanText(caseItem.orgaosEnvolvidos.join(" "));
  if (/(municipal|prefeitura|camara municipal|vereador)/.test(orgs)) return "municipal";
  if (/(internacional|onu|ocde|interpol|uniao europeia|oea)/.test(orgs)) return "internacional";
  if (/(mprj|mpsp|mpmg|mpe|policia civil|tj|tce|tc|estadual|rj|sp|mg|rs|pr|sc|ba|go|ce|pe|am|pa|mt|ms|se|al|to|ro|rr|ap|pi|pb|rn|es)/.test(orgs)) return "estadual";
  return "federal";
}

function inferTheme(caseItem: ScandalItem) {
  const text = cleanText([
    caseItem.titulo,
    caseItem.subtitulo,
    caseItem.resumo30s,
    caseItem.explicacaoSimples,
    caseItem.explicacaoDetalhada,
    caseItem.explicacaoTecnica,
    ...caseItem.fatosConfirmados,
    ...caseItem.emInvestigacao,
    ...caseItem.narrativasPoliticas,
    ...caseItem.timeline.map((event) => `${event.titulo} ${event.descricao} ${event.iaExplica}`),
    ...caseItem.documentos.map((doc) => `${doc.titulo} ${doc.tipo} ${doc.resumoIA}`),
  ].join(" "));

  if (text.includes("inss") || text.includes("previd") || text.includes("beneficio")) return "fraude previdenciária";
  if (text.includes("rachadinha")) return "rachadinha";
  if (text.includes("lavagem") || text.includes("coaf") || text.includes("ocultacao patrimonial") || text.includes("banco")) return "lavagem";
  if (text.includes("cartel")) return "cartel";
  if (text.includes("licitacao") || text.includes("empreiteira") || text.includes("obra")) return "licitação";
  if (text.includes("desvio") || text.includes("superfaturamento")) return "desvio";
  if (text.includes("trafico de influencia") || text.includes("influencia")) return "tráfico de influência";
  if (text.includes("improbidade")) return "improbidade";
  if (text.includes("organizacao criminosa") || text.includes("rede")) return "organização criminosa";
  return "corrupção";
}

function getConfirmationProfile(caseItem: ScandalItem) {
  const confirmed = caseItem.envolvidos.filter((item) => cleanText(item.nivelEvidencia) === "confirmado").length;
  const investigated = caseItem.envolvidos.filter((item) => cleanText(item.nivelEvidencia) === "investigado").length;
  const suspected = caseItem.envolvidos.filter((item) => cleanText(item.nivelEvidencia) === "suspeito").length;
  const contested = caseItem.narrativasPoliticas.length;

  if (confirmed > 0) return "confirmado";
  if (investigated > 0) return "investigado";
  if (suspected > 0) return "citado";
  if (contested > 0) return "contestado";
  return "citado";
}

function getComplexityScore(caseItem: ScandalItem) {
  return (
    caseItem.envolvidos.length * 3 +
    caseItem.documentos.length * 2 +
    caseItem.timeline.length * 2 +
    caseItem.orgaosEnvolvidos.length * 2 +
    caseItem.votos.length +
    caseItem.mudancasHoje.length
  );
}

function getComplexityLabel(score: number) {
  if (score >= 30) return "Extrema";
  if (score >= 20) return "Alta";
  if (score >= 12) return "Média";
  return "Baixa";
}

function getTemperature(caseItem: ScandalItem) {
  const value = parseMoneyValue(caseItem.valorEnvolvido);
  const totalSignals = caseItem.timeline.length + caseItem.documentos.length + caseItem.mudancasHoje.length;

  if (caseItem.status === "condenado" || caseItem.status === "julgamento" || value >= 1_000_000_000 || totalSignals >= 8) {
    return { label: "Crítico", color: "text-rose-300 bg-rose-500/10 border-rose-500/30" };
  }
  if (caseItem.status === "investigacao" || totalSignals >= 4 || value >= 10_000_000) {
    return { label: "Ativo", color: "text-amber-300 bg-amber-500/10 border-amber-500/30" };
  }
  return { label: "Morno", color: "text-sky-300 bg-sky-500/10 border-sky-500/30" };
}

function getStatusMeta(status: string) {
  const meta: Record<string, { label: string; className: string; dot: string }> = {
    investigacao: { label: "Em investigação", className: "border-amber-500/30 bg-amber-500/10 text-amber-200", dot: "bg-amber-400" },
    denunciado: { label: "Denunciado", className: "border-orange-500/30 bg-orange-500/10 text-orange-200", dot: "bg-orange-400" },
    julgamento: { label: "Em julgamento", className: "border-sky-500/30 bg-sky-500/10 text-sky-200", dot: "bg-sky-400" },
    condenado: { label: "Condenado", className: "border-rose-500/30 bg-rose-500/10 text-rose-200", dot: "bg-rose-400" },
    anulado: { label: "Anulado", className: "border-indigo-500/30 bg-indigo-500/10 text-indigo-200", dot: "bg-indigo-300" },
    encerrado: { label: "Encerrado", className: "border-slate-500/30 bg-slate-500/10 text-slate-200", dot: "bg-slate-300" },
    arquivado: { label: "Arquivado", className: "border-violet-500/30 bg-violet-500/10 text-violet-200", dot: "bg-violet-300" },
  };

  return meta[status] || { label: status || "Sem status", className: "border-border bg-secondary/60 text-foreground", dot: "bg-primary" };
}

function getEntityLabel(type: string) {
  switch (cleanText(type)) {
    case "empresa":
      return "Empresa";
    case "orgao":
      return "Órgão";
    case "operador":
      return "Operador";
    case "familiar":
      return "Familiar";
    case "intermediario":
      return "Intermediário";
    case "testemunha":
      return "Testemunha";
    default:
      return "Pessoa";
  }
}

function getSearchBlob(caseItem: ScandalItem) {
  return cleanText([
    caseItem.id,
    caseItem.titulo,
    caseItem.subtitulo,
    caseItem.status,
    caseItem.apelidoOperacao || "",
    caseItem.cidade || "",
    caseItem.estado || "",
    caseItem.tipoFraude || "",
    caseItem.faseProcessual || "",
    caseItem.ultimaAtualizacao,
    caseItem.valorEnvolvido,
    caseItem.orgaosEnvolvidos.join(" "),
    caseItem.resumo30s,
    caseItem.explicacaoSimples,
    caseItem.explicacaoDetalhada,
    caseItem.explicacaoTecnica,
    caseItem.fatosConfirmados.join(" "),
    caseItem.emInvestigacao.join(" "),
    caseItem.narrativasPoliticas.join(" "),
    caseItem.timeline.map((event) => `${event.data} ${event.titulo} ${event.descricao} ${event.tipo} ${event.iaExplica}`).join(" "),
    caseItem.envolvidos.map((entity) => `${entity.nome} ${entity.tipo} ${entity.papel} ${entity.nivelEvidencia} ${entity.fonte}`).join(" "),
    caseItem.votos.map((vote) => `${vote.nome} ${vote.partido} ${vote.uf} ${vote.voto} ${vote.descricaoVoto || ""}`).join(" "),
    caseItem.documentos.map((doc) => `${doc.titulo} ${doc.tipo} ${doc.data} ${doc.resumoIA} ${doc.url || ""}`).join(" "),
    Object.entries(caseItem.glossario).flatMap(([key, value]) => [key, value]).join(" "),
    caseItem.mudancasHoje.join(" "),
  ].join(" "));
}

function matchesRange(value: number, range: string) {
  if (range === "all") return true;
  if (range === "gte_5000000000") return value >= 5_000_000_000;
  if (range === "gte_1000000000") return value >= 1_000_000_000;
  if (range === "gte_100000000") return value >= 100_000_000;
  if (range === "gte_10000000") return value >= 10_000_000;
  if (range === "lt_10000000") return value < 10_000_000;
  return true;
}

function matchesPeriod(caseItem: ScandalItem, period: string) {
  if (period === "all") return true;
  const years = [Number(caseItem.ultimaAtualizacao.slice(-4)), ...caseItem.timeline.flatMap((event) => extractYears(event.data))].filter((year) => Number.isFinite(year));
  const referenceYear = years.length > 0 ? Math.min(...years) : new Date().getFullYear();
  if (period === "2024_plus") return referenceYear >= 2024;
  if (period === "2021_2023") return referenceYear >= 2021 && referenceYear <= 2023;
  if (period === "2018_2020") return referenceYear >= 2018 && referenceYear <= 2020;
  if (period === "pre_2018") return referenceYear < 2018;
  return true;
}

function CaseCard({
  caseItem,
  compareIds,
  followedIds,
  onToggleCompare,
  onToggleFollow,
}: {
  caseItem: ScandalItem;
  compareIds: string[];
  followedIds: string[];
  onToggleCompare: (id: string) => void;
  onToggleFollow: (id: string) => void;
}) {
  const statusMeta = getStatusMeta(caseItem.status);
  const temperature = getTemperature(caseItem);
  const complexity = getComplexityScore(caseItem);
  const theme = inferTheme(caseItem);
  const sphere = inferSphere(caseItem);
  const confirmedProfile = getConfirmationProfile(caseItem);
  const personCount = caseItem.envolvidos.filter((entity) => cleanText(entity.tipo) === "pessoa").length;
  const companyCount = caseItem.envolvidos.filter((entity) => cleanText(entity.tipo) === "empresa").length;
  const organCount = caseItem.envolvidos.filter((entity) => cleanText(entity.tipo) === "orgao").length;
  const isCompared = compareIds.includes(caseItem.id);
  const isFollowed = followedIds.includes(caseItem.id);

  return (
    <Card className="group border-border/60 bg-card/80 p-5 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl hover:shadow-primary/10">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className={cn("border px-2.5 py-1 text-xs font-semibold", statusMeta.className)}>
            <span className={cn("mr-2 inline-block h-1.5 w-1.5 rounded-full", statusMeta.dot)} aria-hidden />
            {statusMeta.label}
          </Badge>
          <Badge variant="outline" className="border-border/60 bg-secondary/50 text-xs font-medium text-muted-foreground">
            {temperature.label}
          </Badge>
          <Badge variant="outline" className="border-border/60 bg-secondary/50 text-xs font-medium text-muted-foreground">
            Complexidade {getComplexityLabel(complexity)}
          </Badge>
        </div>
        <span className="text-xs text-muted-foreground">{caseItem.ultimaAtualizacao}</span>
      </div>

      <div className="mb-4 space-y-2">
        <h3 className="text-xl font-bold tracking-tight transition-colors group-hover:text-primary">{caseItem.titulo}</h3>
        <p className="text-sm text-muted-foreground">{caseItem.subtitulo}</p>
      </div>

      <p className="line-clamp-2 text-sm leading-6 text-muted-foreground">{caseItem.resumo30s}</p>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <DollarSign className="h-3.5 w-3.5 text-amber-400" aria-hidden />
            Valor estimado
          </div>
          <div className="mt-2 text-sm font-semibold">{formatValue(caseItem.valorEnvolvido)}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Users className="h-3.5 w-3.5 text-sky-400" aria-hidden />
            Pessoas
          </div>
          <div className="mt-2 text-sm font-semibold">{personCount}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Building2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
            Empresas
          </div>
          <div className="mt-2 text-sm font-semibold">{companyCount}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock3 className="h-3.5 w-3.5 text-violet-400" aria-hidden />
            Documentos
          </div>
          <div className="mt-2 text-sm font-semibold">{caseItem.documentos.length}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Network className="h-3.5 w-3.5 text-primary" aria-hidden />
            Eventos
          </div>
          <div className="mt-2 text-sm font-semibold">{caseItem.timeline.length}</div>
        </div>
        <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Layers3 className="h-3.5 w-3.5 text-orange-400" aria-hidden />
            Órgãos
          </div>
          <div className="mt-2 text-sm font-semibold">{organCount}</div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary" className="rounded-full px-3 py-1">
          {sphere}
        </Badge>
        <Badge variant="secondary" className="rounded-full px-3 py-1">
          {theme}
        </Badge>
        <Badge variant="secondary" className="rounded-full px-3 py-1">
          {confirmedProfile}
        </Badge>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button asChild size="sm" className="gap-2">
          <Link to={`/escandalos/${caseItem.id}`}>
            Ver dossiê <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="gap-2">
          <Link to={`/escandalos/${caseItem.id}`}>
            Abrir rede <Network className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <Button
          size="sm"
          variant={isCompared ? "default" : "outline"}
          className="gap-2"
          onClick={() => onToggleCompare(caseItem.id)}
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden />
          {isCompared ? "Comparando" : "Comparar"}
        </Button>
        <Button
          size="sm"
          variant={isFollowed ? "secondary" : "outline"}
          className="gap-2"
          onClick={() => onToggleFollow(caseItem.id)}
        >
          <Bell className="h-4 w-4" aria-hidden />
          {isFollowed ? "Seguindo" : "Seguir atualizações"}
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
        {caseItem.orgaosEnvolvidos.slice(0, 3).map((orgao) => (
          <span key={orgao} className="rounded-full border border-border/50 bg-secondary/20 px-2.5 py-1">
            {orgao}
          </span>
        ))}
        {caseItem.orgaosEnvolvidos.length > 3 ? (
          <span className="rounded-full border border-border/50 bg-secondary/20 px-2.5 py-1">
            +{caseItem.orgaosEnvolvidos.length - 3}
          </span>
        ) : null}
      </div>
    </Card>
  );
}

function FilterField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">{label}</div>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-11 border-border/70 bg-background/80">
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function ScandalHomeExplorer() {
  const [scandals, setScandals] = useState<ScandalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [sortMode, setSortMode] = useState<SortMode>("recentes");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [followedIds, setFollowedIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("home-followed-scandals");
      if (raw) setFollowedIds(JSON.parse(raw));
    } catch {
      // no-op
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("home-followed-scandals", JSON.stringify(followedIds));
    } catch {
      // no-op
    }
  }, [followedIds]);

  useEffect(() => {
    let active = true;
    fetch("/api/scandals")
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        setScandals(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        console.error("Falha ao carregar escândalos da home:", error);
        if (active) setScandals([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const allOrgans = Array.from(new Set(scandals.flatMap((item) => item.orgaosEnvolvidos))).sort((left, right) => left.localeCompare(right, "pt-BR"));
  const allThemes = Array.from(new Set([...REQUIRED_THEME_OPTIONS, ...scandals.map((item) => inferTheme(item))])).sort((left, right) => left.localeCompare(right, "pt-BR"));
  const allSpheres = Array.from(new Set(scandals.map((item) => inferSphere(item)))).sort((left, right) => left.localeCompare(right, "pt-BR"));

  const totals = {
    cases: scandals.length,
    docs: scandals.reduce((sum, item) => sum + item.documentos.length, 0),
    people: scandals.reduce((sum, item) => sum + item.envolvidos.filter((entity) => cleanText(entity.tipo) === "pessoa").length, 0),
    companies: scandals.reduce((sum, item) => sum + item.envolvidos.filter((entity) => cleanText(entity.tipo) === "empresa").length, 0),
    organs: scandals.reduce((sum, item) => sum + item.envolvidos.filter((entity) => cleanText(entity.tipo) === "orgao").length, 0),
    money: scandals.reduce((sum, item) => sum + parseMoneyValue(item.valorEnvolvido), 0),
  };

  const queryTokens = tokenizeQuery(query);

  const filtered = scandals.filter((item) => {
    const searchBlob = getSearchBlob(item);
    const matchesQuery = queryTokens.length === 0 || queryTokens.every((token) => searchBlob.includes(token));
    const matchesStatus = filters.status === "all" || cleanText(item.status) === cleanText(filters.status);
    const matchesSphere = filters.esfera === "all" || inferSphere(item) === filters.esfera;
    const matchesTheme = filters.tema === "all" || inferTheme(item) === filters.tema;
    const matchesOrg = filters.orgao === "all" || item.orgaosEnvolvidos.some((orgao) => cleanText(orgao) === cleanText(filters.orgao) || cleanText(orgao).includes(cleanText(filters.orgao)));
    const matchesValue = matchesRange(parseMoneyValue(item.valorEnvolvido), filters.valor);
    const matchesInvolvedRange =
      filters.envolvidos === "all" ||
      (filters.envolvidos === "1_5" && item.envolvidos.length <= 5) ||
      (filters.envolvidos === "6_10" && item.envolvidos.length >= 6 && item.envolvidos.length <= 10) ||
      (filters.envolvidos === "11_plus" && item.envolvidos.length >= 11);
    const matchesEntity =
      filters.entidade === "all" ||
      item.envolvidos.some((entity) => cleanText(entity.tipo) === cleanText(filters.entidade));
    const confirmationProfile = getConfirmationProfile(item);
    const matchesConfirmation = filters.confirmacao === "all" || confirmationProfile === filters.confirmacao;
    const matchesPeriodFilter = matchesPeriod(item, filters.periodo);

    return (
      matchesQuery &&
      matchesStatus &&
      matchesSphere &&
      matchesTheme &&
      matchesOrg &&
      matchesValue &&
      matchesInvolvedRange &&
      matchesEntity &&
      matchesConfirmation &&
      matchesPeriodFilter
    );
  });

  const sorted = [...filtered].sort((left, right) => {
    const leftValue = parseMoneyValue(left.valorEnvolvido);
    const rightValue = parseMoneyValue(right.valorEnvolvido);
    const leftComplexity = getComplexityScore(left);
    const rightComplexity = getComplexityScore(right);

    if (sortMode === "valor") return rightValue - leftValue;
    if (sortMode === "envolvidos") return right.envolvidos.length - left.envolvidos.length;
    if (sortMode === "documentos") return right.documentos.length - left.documentos.length;
    if (sortMode === "eventos") return right.timeline.length - left.timeline.length;
    if (sortMode === "complexidade") return rightComplexity - leftComplexity;
    if (sortMode === "temperatura") return (getTemperature(right).label === "Crítico" ? 2 : getTemperature(right).label === "Ativo" ? 1 : 0) - (getTemperature(left).label === "Crítico" ? 2 : getTemperature(left).label === "Ativo" ? 1 : 0);
    return new Date(right.ultimaAtualizacao.split("/").reverse().join("-")).getTime() - new Date(left.ultimaAtualizacao.split("/").reverse().join("-")).getTime();
  });

  const statusCounts = scandals.reduce<Record<string, number>>((accumulator, item) => {
    accumulator[item.status] = (accumulator[item.status] || 0) + 1;
    return accumulator;
  }, {});

  const topFeed = [...scandals]
    .sort((left, right) => parseMoneyValue(right.valorEnvolvido) - parseMoneyValue(left.valorEnvolvido))
    .slice(0, 4);

  const compareCases = compareIds.map((id) => scandals.find((item) => item.id === id)).filter(Boolean) as ScandalItem[];

  function updateFilter(key: keyof FilterState, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function toggleCompare(id: string) {
    setCompareIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 2) return [current[1], id];
      return [...current, id];
    });
  }

  function toggleFollow(id: string) {
    setFollowedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function clearFilters() {
    setQuery("");
    setFilters(DEFAULT_FILTERS);
    setSortMode("recentes");
    setViewMode("cards");
  }

  const filterPanel = (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border/70 bg-card/80 p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Filter className="h-4 w-4 text-primary" aria-hidden />
          Filtros obrigatórios
        </div>
        <div className="mt-4 space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Status</div>
            <div className="grid grid-cols-1 gap-2">
              {[
                { value: "all", label: "Todos" },
                { value: "investigacao", label: "Em investigação" },
                { value: "denunciado", label: "Denunciado" },
                { value: "julgamento", label: "Em julgamento" },
                { value: "condenado", label: "Condenado" },
                { value: "anulado", label: "Anulado" },
                { value: "encerrado", label: "Encerrado" },
                { value: "arquivado", label: "Arquivado" },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => updateFilter("status", option.value)}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-3 py-2 text-left text-sm transition",
                    filters.status === option.value
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border/70 bg-background/50 text-muted-foreground hover:border-primary/20 hover:text-foreground",
                  )}
                >
                  <span>{option.label}</span>
                  {filters.status === option.value ? <BadgeInfo className="h-4 w-4" aria-hidden /> : null}
                </button>
              ))}
            </div>
          </div>

          <FilterField label="Esfera" value={filters.esfera} onChange={(value) => updateFilter("esfera", value)} options={[{ value: "all", label: "Todas" }, ...allSpheres.map((item) => ({ value: item, label: item }))]} />
          <FilterField label="Tema" value={filters.tema} onChange={(value) => updateFilter("tema", value)} options={[{ value: "all", label: "Todos" }, ...allThemes.map((item) => ({ value: item, label: item }))]} />
          <FilterField label="Órgão" value={filters.orgao} onChange={(value) => updateFilter("orgao", value)} options={[{ value: "all", label: "Todos" }, ...allOrgans.map((item) => ({ value: item, label: item }))]} />
          <FilterField label="Período" value={filters.periodo} onChange={(value) => updateFilter("periodo", value)} options={PERIOD_OPTIONS} />
          <FilterField label="Valor estimado" value={filters.valor} onChange={(value) => updateFilter("valor", value)} options={VALUE_OPTIONS} />
          <FilterField label="Quantidade de envolvidos" value={filters.envolvidos} onChange={(value) => updateFilter("envolvidos", value)} options={[{ value: "all", label: "Todas" }, { value: "1_5", label: "1 a 5" }, { value: "6_10", label: "6 a 10" }, { value: "11_plus", label: "11 ou mais" }]} />
          <FilterField label="Tipo de entidade" value={filters.entidade} onChange={(value) => updateFilter("entidade", value)} options={ENTITY_OPTIONS} />
          <FilterField label="Nível de confirmação" value={filters.confirmacao} onChange={(value) => updateFilter("confirmacao", value)} options={CONFIRMATION_OPTIONS} />
        </div>
      </div>

      <div className="rounded-2xl border border-border/70 bg-card/80 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Busca rápida</div>
            <p className="mt-1 text-sm text-muted-foreground">Termos, apelidos, órgãos, processo, data, valor, fase e documentos.</p>
          </div>
          <Sparkles className="h-5 w-5 text-primary" aria-hidden />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {QUICK_SEARCHES.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className="rounded-full border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-primary"
            >
              {term}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <section className="border-b border-border/40 bg-background" aria-labelledby="home-scandals-heading">
      <div className="relative overflow-hidden border-b border-white/5 bg-gradient-to-b from-rose-950/20 via-background to-background py-16 lg:py-24">
        <div className="absolute -left-24 top-0 h-72 w-72 rounded-full bg-rose-500/10 blur-3xl" />
        <div className="absolute -right-20 top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 md:px-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.8fr)] lg:items-end">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/20 bg-rose-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.26em] text-rose-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-300" aria-hidden />
              Investigação em tempo real
            </div>
            <div className="space-y-4">
              <h1 id="home-scandals-heading" className="max-w-4xl text-4xl font-black tracking-tight text-foreground sm:text-5xl lg:text-7xl">
                Dossiês inteligentes de interesse público
              </h1>
              <p className="max-w-3xl text-base leading-7 text-muted-foreground sm:text-lg lg:text-xl">
                Entenda cada caso com resumo, linha do tempo, conexões, documentos, atores, órgãos, fluxo financeiro e explicações por IA.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl border border-border/60 bg-card/70 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Casos monitorados</div>
                <div className="mt-2 text-2xl font-black">{totals.cases}</div>
                <div className="mt-1 text-xs text-muted-foreground">Cobertura consolidada por escândalo</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/70 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Documentos indexados</div>
                <div className="mt-2 text-2xl font-black">{totals.docs}</div>
                <div className="mt-1 text-xs text-muted-foreground">Com origem e resumo por IA</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/70 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Pessoas mapeadas</div>
                <div className="mt-2 text-2xl font-black">{totals.people}</div>
                <div className="mt-1 text-xs text-muted-foreground">Com papéis e fontes declaradas</div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-card/70 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Fluxo financeiro</div>
                <div className="mt-2 text-2xl font-black">{totals.money > 0 ? `R$ ${new Intl.NumberFormat("pt-BR").format(totals.money)}` : "—"}</div>
                <div className="mt-1 text-xs text-muted-foreground">Soma estimada dos casos listados</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild size="lg" className="h-12 gap-2 px-6">
                <a href="#explorer">
                  Explorar dossiês <ArrowRight className="h-4 w-4" aria-hidden />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 gap-2 px-6">
                <Link to="/escandalos">
                  Abrir página de casos <ExternalLink className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
              <Button size="lg" variant="ghost" className="h-12 gap-2 px-6" onClick={() => setFiltersOpen(true)}>
                <Filter className="h-4 w-4" aria-hidden />
                Filtros avançados
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setQuery(term)}
                  className="rounded-full border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-primary"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-[1.75rem] border border-border/70 bg-card/80 p-5 shadow-2xl shadow-rose-950/20 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Radar vivo</div>
                <div className="mt-1 text-lg font-semibold">Casos quentes e atualizações</div>
              </div>
              <div className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-200">
                {loading ? "carregando" : `${sorted.length} visíveis`}
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {topFeed.map((item) => {
                const temperature = getTemperature(item);
                const statusMeta = getStatusMeta(item.status);
                const latestChange = item.mudancasHoje[0] || item.timeline[0]?.titulo || "Atualização disponível";

                return (
                  <Link
                    key={item.id}
                    to={`/escandalos/${item.id}`}
                    className="group block rounded-2xl border border-border/60 bg-background/60 p-4 transition hover:border-primary/30 hover:bg-secondary/20"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={cn("h-2 w-2 rounded-full", statusMeta.dot)} aria-hidden />
                          <span className="text-xs uppercase tracking-[0.22em] text-muted-foreground">{statusMeta.label}</span>
                        </div>
                        <div className="mt-2 text-sm font-semibold text-foreground group-hover:text-primary">{item.titulo}</div>
                      </div>
                      <Badge variant="outline" className={cn("shrink-0 text-xs", temperature.color)}>
                        {temperature.label}
                      </Badge>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-muted-foreground line-clamp-2">{latestChange}</p>
                    <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{item.ultimaAtualizacao}</span>
                      <span className="inline-flex items-center gap-1 text-primary">
                        Ver dossiê <ChevronRight className="h-3 w-3" aria-hidden />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div id="explorer" className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Busca de verdade</div>
            <h2 className="mt-2 text-2xl font-bold md:text-3xl">Filtre por nome, órgão, valor, processo, documento, data ou narrativa</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
              A busca considera nome do caso, apelidos, órgão, político, empresa, operação, cidade, estado, tipo de fraude, valor estimado, fase processual, documento, processo e data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-secondary/30 px-3 py-2 text-xs text-muted-foreground">
              <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden />
              {Object.entries(statusCounts).map(([status, count]) => `${getStatusMeta(status).label}: ${count}`).join(" · ") || "Sem casos carregados"}
            </div>
            <Button variant="outline" size="sm" onClick={clearFilters} className="gap-2">
              <RefreshCw className="h-4 w-4" aria-hidden />
              Limpar filtros
            </Button>
          </div>
        </div>

        <div className="mb-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Ex.: Petrobras, INSS, rachadinha, lavagem, empreiteira, STF, RJ, campanha, delação'
              className="h-14 w-full rounded-2xl border border-border/70 bg-card/80 pl-11 pr-4 text-sm shadow-sm outline-none transition focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
              aria-label="Buscar dossiês"
            />
          </div>

          <Button variant="outline" size="lg" className="h-14 gap-2 px-5 lg:hidden" onClick={() => setFiltersOpen(true)}>
            <Filter className="h-4 w-4" aria-hidden />
            Filtros
          </Button>

          <div className="flex items-center gap-2 rounded-2xl border border-border/70 bg-card/80 p-1 shadow-sm">
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setSortMode(option.value)}
                className={cn(
                  "rounded-xl px-3 py-2 text-xs font-semibold transition",
                  sortMode === option.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary/40 hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <Tabs value={viewMode} onValueChange={(value) => setViewMode(value as ViewMode)} className="justify-self-start lg:justify-self-end">
            <TabsList className="h-12 rounded-2xl border border-border/70 bg-card/80 p-1">
              <TabsTrigger value="cards" className="gap-2 rounded-xl px-4 text-xs sm:text-sm">
                <LayoutGrid className="h-4 w-4" aria-hidden />
                Cards
              </TabsTrigger>
              <TabsTrigger value="table" className="gap-2 rounded-xl px-4 text-xs sm:text-sm">
                <Table2 className="h-4 w-4" aria-hidden />
                Tabela
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(300px,340px)_minmax(0,1fr)]">
          <aside className="hidden lg:block">{filterPanel}</aside>

          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="border-border/60 bg-card/80 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Resultados</div>
                <div className="mt-2 text-2xl font-black">{sorted.length}</div>
                <div className="mt-1 text-xs text-muted-foreground">Casos que atendem aos critérios</div>
              </Card>
              <Card className="border-border/60 bg-card/80 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Órgãos cobertos</div>
                <div className="mt-2 text-2xl font-black">{allOrgans.length}</div>
                <div className="mt-1 text-xs text-muted-foreground">PF, MPF, STF, COAF e mais</div>
              </Card>
              <Card className="border-border/60 bg-card/80 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Pontos de conexão</div>
                <div className="mt-2 text-2xl font-black">{totals.people + totals.companies + totals.organs}</div>
                <div className="mt-1 text-xs text-muted-foreground">Entidades para grafo e rede</div>
              </Card>
              <Card className="border-border/60 bg-card/80 p-4">
                <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Status dominantes</div>
                <div className="mt-2 text-2xl font-black">{Object.keys(statusCounts).length}</div>
                <div className="mt-1 text-xs text-muted-foreground">Ciclo processual e investigativo</div>
              </Card>
            </div>

            {viewMode === "cards" ? (
              <div className="grid gap-5 xl:grid-cols-2">
                {loading ? (
                  Array.from({ length: 4 }).map((_, index) => (
                    <Card key={index} className="h-96 animate-pulse border-border/60 bg-card/70" />
                  ))
                ) : sorted.length > 0 ? (
                  sorted.map((caseItem) => (
                    <CaseCard
                      key={caseItem.id}
                      caseItem={caseItem}
                      compareIds={compareIds}
                      followedIds={followedIds}
                      onToggleCompare={toggleCompare}
                      onToggleFollow={toggleFollow}
                    />
                  ))
                ) : (
                  <Card className="border-dashed border-border/60 bg-card/70 p-8 text-center text-sm text-muted-foreground xl:col-span-2">
                    Nenhum caso encontrado com os filtros atuais.
                  </Card>
                )}
              </div>
            ) : (
              <Card className="border-border/60 bg-card/80">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Status</TableHead>
                      <TableHead>Caso</TableHead>
                      <TableHead>Valor</TableHead>
                      <TableHead>Envolvidos</TableHead>
                      <TableHead>Docs</TableHead>
                      <TableHead>Eventos</TableHead>
                      <TableHead>Complexidade</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                          Carregando dossiês...
                        </TableCell>
                      </TableRow>
                    ) : sorted.length > 0 ? (
                      sorted.map((caseItem) => {
                        const statusMeta = getStatusMeta(caseItem.status);
                        const temperature = getTemperature(caseItem);
                        const complexity = getComplexityLabel(getComplexityScore(caseItem));

                        return (
                          <TableRow key={caseItem.id}>
                            <TableCell>
                              <Badge variant="outline" className={cn("border px-2.5 py-1 text-xs", statusMeta.className)}>
                                <span className={cn("mr-2 inline-block h-1.5 w-1.5 rounded-full", statusMeta.dot)} aria-hidden />
                                {statusMeta.label}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <div className="font-semibold">{caseItem.titulo}</div>
                                <div className="max-w-md text-xs text-muted-foreground">{caseItem.subtitulo}</div>
                              </div>
                            </TableCell>
                            <TableCell>{formatValue(caseItem.valorEnvolvido)}</TableCell>
                            <TableCell>{caseItem.envolvidos.length}</TableCell>
                            <TableCell>{caseItem.documentos.length}</TableCell>
                            <TableCell>{caseItem.timeline.length}</TableCell>
                            <TableCell>
                              <div className="space-y-1 text-sm">
                                <div>{complexity}</div>
                                <div className={cn("inline-flex rounded-full border px-2 py-0.5 text-xs", temperature.color)}>{temperature.label}</div>
                              </div>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex flex-wrap justify-end gap-2">
                                <Button asChild size="sm" variant="outline">
                                  <Link to={`/escandalos/${caseItem.id}`}>Dossiê</Link>
                                </Button>
                                <Button size="sm" variant={compareIds.includes(caseItem.id) ? "default" : "outline"} onClick={() => toggleCompare(caseItem.id)}>
                                  Comparar
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow>
                        <TableCell colSpan={8} className="py-12 text-center text-muted-foreground">
                          Nenhum caso encontrado com os filtros atuais.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </Card>
            )}

            {compareCases.length > 0 ? (
              <Card className="border-border/60 bg-card/80 p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Comparação rápida</div>
                    <h3 className="mt-1 text-xl font-bold">{compareCases.length === 2 ? "Dois casos lado a lado" : "Caso selecionado para comparação"}</h3>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setCompareIds([])}>
                    Limpar comparação
                  </Button>
                </div>
                <div className={cn("mt-5 grid gap-4", compareCases.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-1") }>
                  {compareCases.map((item) => {
                    const temperature = getTemperature(item);
                    return (
                      <div key={item.id} className="rounded-2xl border border-border/60 bg-background/50 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold">{item.titulo}</div>
                            <div className="text-xs text-muted-foreground">{item.subtitulo}</div>
                          </div>
                          <Badge variant="outline" className={cn("text-xs", temperature.color)}>
                            {temperature.label}
                          </Badge>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                          <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
                            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Valor</div>
                            <div className="mt-1 font-semibold">{formatValue(item.valorEnvolvido)}</div>
                          </div>
                          <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
                            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Envolvidos</div>
                            <div className="mt-1 font-semibold">{item.envolvidos.length}</div>
                          </div>
                          <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
                            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Documentos</div>
                            <div className="mt-1 font-semibold">{item.documentos.length}</div>
                          </div>
                          <div className="rounded-xl border border-border/60 bg-secondary/20 p-3">
                            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Eventos</div>
                            <div className="mt-1 font-semibold">{item.timeline.length}</div>
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button asChild size="sm">
                            <Link to={`/escandalos/${item.id}`}>Abrir dossiê</Link>
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => toggleFollow(item.id)}>
                            {followedIds.includes(item.id) ? "Seguindo" : "Seguir"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ) : null}

            <Card className="border-border/60 bg-card/80 p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Atualizações ao vivo</div>
                  <h3 className="mt-1 text-xl font-bold">Mudanças recentes e pontos em movimento</h3>
                </div>
                <MapPinned className="h-5 w-5 text-primary" aria-hidden />
              </div>
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                {scandals.slice(0, 4).map((item) => (
                  <div key={item.id} className="rounded-2xl border border-border/60 bg-background/50 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-semibold">{item.titulo}</div>
                      <Badge variant="outline" className="text-xs">
                        {item.ultimaAtualizacao}
                      </Badge>
                    </div>
                    <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                      {item.mudancasHoje[0] || item.timeline[0]?.iaExplica || item.resumo30s}
                    </p>
                    <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{item.orgaosEnvolvidos.slice(0, 2).join(" · ")}</span>
                      <Link className="inline-flex items-center gap-1 text-primary" to={`/escandalos/${item.id}`}>
                        Abrir dossiê <ChevronRight className="h-3 w-3" aria-hidden />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Filtros avançados</SheetTitle>
            <SheetDescription>
              Afine a busca por status, esfera, tema, órgão, período, valor, envolvidos, tipo de entidade e nível de confirmação.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-6">{filterPanel}</div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
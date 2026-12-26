import { safeHref } from "@shared/safe-url";
import { useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Filter,
  Gavel,
  GraduationCap,
  Map as MapIcon,
  MessageSquare,
  Network,
  PanelRightOpen,
  Pause,
  Play,
  Search,
  Shield,
  Sparkles,
  Table2,
  Timer,
  TrendingUp,
  Users,
  WandSparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConnectionGraph } from "@/components/ConnectionGraph";
import { cn } from "@/lib/utils";
import type {
  ScandalCaseDetail,
  ScandalDocument,
  ScandalEntity,
  ScandalEvidenceItem,
  ScandalGraphLink,
  ScandalGraphNode,
  ScandalLiveUpdate,
  ScandalMoneyFlowStep,
  ScandalPublicContextItem,
  ScandalSectionsResponse,
  ScandalTimelineEvent,
} from "@shared/api";

interface ScandalDossierProps {
  caseItem: ScandalCaseDetail;
}

type TimelineFilter = string;
type MoneyView = "sankey" | "tabela" | "mapa" | "trilha";
type GraphView = "all" | "confirmed" | "confirmed_investigated" | "orgs" | "companies" | "temporal";
type SemanticKind = "pessoa" | "valor" | "data" | "processo" | "orgao" | "tipo_penal";
type LearningTrack = "iniciante" | "investigativo" | "juridico";

interface SemanticHit {
  kind: SemanticKind;
  value: string;
}

interface ReplayStep {
  label: string;
  timestamp: number;
}

interface LearningQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface LearningProgressSnapshot {
  userId: string;
  track: LearningTrack;
  checkpoints: {
    overview: boolean;
    evidence: boolean;
    graph: boolean;
  };
  attempts: number;
  bestScore: number;
  lastScore: number;
  updatedAt: string;
}

const TIMELINE_LABELS = new Set([
  "decisao",
  "denuncia",
  "prisao",
  "busca",
  "delacao",
  "recurso",
  "votacao",
  "relatorio",
  "bloqueio",
  "soltura",
  "anulacao",
  "condenacao",
  "audiencia",
  "documento",
]);

function parseFlexibleDate(value: string | null | undefined) {
  if (!value) return Number.NaN;
  const normalized = value.trim();
  if (!normalized) return Number.NaN;

  const dmy = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    const year = Number(dmy[3]);
    return new Date(year, month, day).getTime();
  }

  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? Number.NaN : parsed;
}

function toReplaySteps(timeline: ScandalTimelineEvent[], links: ScandalGraphLink[]) {
  const dateLabels = [
    ...timeline.map((event) => event.data),
    ...links.map((link) => link.temporalidade || ""),
  ].filter(Boolean);

  const unique = Array.from(new Set(dateLabels));
  const steps = unique
    .map((label) => ({ label, timestamp: parseFlexibleDate(label) }))
    .filter((item) => Number.isFinite(item.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp);

  return steps.length > 0 ? steps : [{ label: "Panorama completo", timestamp: Date.now() }];
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readAuthUserId() {
  try {
    const raw = localStorage.getItem("authUser");
    if (!raw) return "anon";
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return String(parsed.id || parsed.slug || parsed.email || parsed.nome || "anon");
  } catch {
    return "anon";
  }
}

function progressStorageKey(caseId: string, userId: string) {
  return `dossier-learning:${caseId}:${userId}`;
}

function readLearningProgress(caseId: string, userId: string): LearningProgressSnapshot | null {
  try {
    const raw = localStorage.getItem(progressStorageKey(caseId, userId));
    return raw ? (JSON.parse(raw) as LearningProgressSnapshot) : null;
  } catch {
    return null;
  }
}

function writeLearningProgress(caseId: string, snapshot: LearningProgressSnapshot) {
  try {
    localStorage.setItem(progressStorageKey(caseId, snapshot.userId), JSON.stringify(snapshot));
  } catch {
    // no-op
  }
}

function buildGeoMarker(label: string, role: "origem" | "intermediario" | "destino") {
  const normalized = normalizeText(label);
  const known: Array<{ key: string; place: string; region: string }> = [
    { key: "sao paulo", place: "Sao Paulo", region: "SP" },
    { key: "rio de janeiro", place: "Rio de Janeiro", region: "RJ" },
    { key: "brasilia", place: "Brasilia", region: "DF" },
    { key: "curitiba", place: "Curitiba", region: "PR" },
    { key: "salvador", place: "Salvador", region: "BA" },
    { key: "fortaleza", place: "Fortaleza", region: "CE" },
  ];

  const hit = known.find((item) => normalized.includes(item.key));
  if (hit) {
    return {
      role,
      label,
      place: hit.place,
      region: hit.region,
      confidence: "alta" as const,
      source: "toponimo explicito",
    };
  }

  return {
    role,
    label,
    place: "A definir",
    region: "BR",
    confidence: "estimada" as const,
    source: "heuristica local",
  };
}

function buildLearningQuestions(caseItem: ScandalCaseDetail): LearningQuestion[] {
  const actor = caseItem.envolvidos[0]?.nome || "ator principal";
  const org = caseItem.orgaosEnvolvidos[0] || "órgão de controle";
  return [
    {
      id: "q1",
      question: "Qual elemento separa fato confirmado de narrativa política neste dossiê?",
      options: [
        "A quantidade de curtidas nas redes sociais",
        "A presença de evidência/documento rastreável",
        "A opinião do comentarista de TV",
      ],
      correctIndex: 1,
      explanation: "A plataforma exige rastreabilidade documental para classificar algo como confirmado.",
    },
    {
      id: "q2",
      question: `Qual ator aparece como central neste caso?`,
      options: [actor, org, "Nenhum ator identificado"],
      correctIndex: 0,
      explanation: "O ator central foi identificado na malha de envolvidos e no resumo executivo.",
    },
    {
      id: "q3",
      question: "No replay temporal, qual leitura é mais segura?",
      options: [
        "Concluir culpa apenas por conexão visual",
        "Usar o tempo para entender sequência de eventos e documentos",
        "Ignorar a cronologia e olhar só o valor financeiro",
      ],
      correctIndex: 1,
      explanation: "O replay temporal serve para contexto e sequência, não para inferência automática de culpa.",
    },
    {
      id: "q4",
      question: "Qual ação melhora a confiança de leitura do dossiê?",
      options: [
        "Checar documento de origem e trechos-chave",
        "Ler apenas o título da matéria",
        "Pular os alertas jurídicos",
      ],
      correctIndex: 0,
      explanation: "A consulta aos documentos originais e aos trechos-chave reduz ruído interpretativo.",
    },
  ];
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeTimelineItem(event: any, index: number, caseItem: ScandalCaseDetail): ScandalTimelineEvent {
  const tipo = TIMELINE_LABELS.has(event.tipo) ? event.tipo : "outro";
  return {
    data: event.data || caseItem.ultimaAtualizacao,
    tipo,
    titulo: event.titulo || `Marco ${index + 1}`,
    descricao: event.descricao || "Evento consolidado a partir do dossiê disponível.",
    envolvidosRelacionados: Array.isArray(event.envolvidosRelacionados) ? event.envolvidosRelacionados : caseItem.envolvidos.slice(0, 4).map((item) => item.nome),
    documentoAssociado: event.documentoAssociado || caseItem.documentos[0]?.titulo || null,
    orgaoRelacionado: event.orgaoRelacionado || caseItem.orgaosEnvolvidos[0] || null,
    impacto: event.impacto || "Impacto processual e reputacional em acompanhamento.",
    iaExplica: event.iaExplica || "Resumo assistido da relação entre o evento e a evolução do caso.",
  };
}

function normalizeEntity(entity: any, index: number): ScandalEntity {
  return {
    id: entity.id || slugify(entity.nome || `entidade-${index + 1}`),
    nome: entity.nome || `Entidade ${index + 1}`,
    aliases: Array.isArray(entity.aliases) ? entity.aliases : [entity.nome || `Entidade ${index + 1}`],
    tipo: entity.tipo || "pessoa",
    subtipo: entity.subtipo || null,
    cargo: entity.cargo || null,
    organizacao: entity.organizacao || null,
    papel: entity.papel || "Papel em consolidação.",
    statusJuridico: entity.statusJuridico || entity.nivelEvidencia || "investigado",
    grauCentralidade: Number(entity.grauCentralidade ?? Math.max(1, 100 - index * 7)),
    relacoesPrincipais: Array.isArray(entity.relacoesPrincipais) ? entity.relacoesPrincipais : [entity.papel || "Relacionado ao caso"],
    documentosCitados: Array.isArray(entity.documentosCitados) ? entity.documentosCitados : [],
    eventosRelacionados: Array.isArray(entity.eventosRelacionados) ? entity.eventosRelacionados : [],
    fontes: Array.isArray(entity.fontes) ? entity.fontes : [entity.fonte || "Base do dossiê"],
    miniBio: entity.miniBio || null,
    fatosConfirmados: Array.isArray(entity.fatosConfirmados) ? entity.fatosConfirmados : [],
    pontosEmDisputa: Array.isArray(entity.pontosEmDisputa) ? entity.pontosEmDisputa : [],
    observacaoJuridica: entity.observacaoJuridica || null,
  };
}

function normalizeDocument(document: any, index: number, caseItem: ScandalCaseDetail): ScandalDocument {
  return {
    id: document.id || slugify(document.titulo || `documento-${index + 1}`),
    titulo: document.titulo || `Documento ${index + 1}`,
    tipo: document.tipo || "Documento",
    subtipo: document.subtipo || null,
    numeroProcesso: document.numeroProcesso || null,
    data: document.data || caseItem.ultimaAtualizacao,
    orgaoFonte: document.orgaoFonte || caseItem.orgaosEnvolvidos[0] || "Fonte oficial",
    resumoIA: document.resumoIA || "Resumo gerado automaticamente a partir do conteúdo disponível.",
    trechosChave: Array.isArray(document.trechosChave) ? document.trechosChave : [document.resumoIA || "Trecho principal indisponível."],
    envolvidosCitados: Array.isArray(document.envolvidosCitados) ? document.envolvidosCitados : caseItem.envolvidos.slice(0, 4).map((item) => item.nome),
    grauRelevancia: document.grauRelevancia || "media",
    linkOrigem: document.linkOrigem || document.url || null,
    confiabilidade: document.confiabilidade || "media",
    textoOriginal: document.textoOriginal || null,
    textoExplicado: document.textoExplicado || document.resumoIA || null,
    versaoOriginal: document.versaoOriginal || null,
    versaoExplicada: document.versaoExplicada || null,
  };
}

function buildFallbackSections(caseItem: ScandalCaseDetail): ScandalSectionsResponse {
  const entities = (caseItem.envolvidos || []).map((entity, index) => normalizeEntity(entity, index));
  const timeline = (caseItem.timeline || []).map((event, index) => normalizeTimelineItem(event, index, caseItem));
  const documents = (caseItem.documentos || []).map((document, index) => normalizeDocument(document, index, caseItem));
  const moneyFlow: ScandalMoneyFlowStep[] = Array.isArray(caseItem.fluxoFinanceiro) ? caseItem.fluxoFinanceiro : [];

  const graphNodes: ScandalGraphNode[] = [
    { id: `case:${caseItem.id}`, label: caseItem.titulo, kind: "case", group: "caso", size: 22, status: caseItem.status },
    ...entities.map((entity) => ({
      id: `entity:${entity.id}`,
      label: entity.nome,
      kind: entity.tipo,
      group: entity.tipo,
      size: Math.max(8, Math.min(18, entity.grauCentralidade / 8)),
      status: entity.statusJuridico,
    })),
    ...documents.slice(0, 8).map((document) => ({
      id: `doc:${document.id}`,
      label: document.titulo,
      kind: "evento" as const,
      group: "documento",
      size: document.grauRelevancia === "alta" ? 12 : 9,
      status: document.confiabilidade,
    })),
    ...timeline.slice(0, 8).map((event, index) => ({
      id: `event:${index}`,
      label: event.titulo,
      kind: "evento" as const,
      group: event.tipo,
      size: 7,
      status: event.tipo,
    })),
    ...moneyFlow.map((step, index) => ({
      id: `flow:${index}`,
      label: step.destino,
      kind: "conta" as const,
      group: step.tipo,
      size: 8,
      status: step.tipo,
    })),
  ];

  const graphLinks: ScandalGraphLink[] = [
    ...entities.map<ScandalGraphLink>((entity) => ({
      source: `case:${caseItem.id}`,
      target: `entity:${entity.id}`,
      relation: "ligado a",
      label: entity.papel,
      kind: entity.tipo === "empresa" ? "financa" as const : "institucional" as const,
      confirmacao: entity.statusJuridico === "confirmado" ? "confirmado" as const : entity.statusJuridico === "contestado" ? "contestado" as const : "investigado" as const,
      temporalidade: caseItem.ultimaAtualizacao,
    })),
    ...documents.slice(0, 8).map((document) => ({
      source: `entity:${slugify(document.envolvidosCitados[0] || caseItem.titulo)}`,
      target: `doc:${document.id}`,
      relation: "citado em",
      label: document.tipo,
      kind: "juridico" as const,
      confirmacao: "confirmado" as const,
      temporalidade: document.data,
    })),
    ...timeline.slice(0, 8).map((event, index) => ({
      source: `case:${caseItem.id}`,
      target: `event:${index}`,
      relation: "gerou",
      label: event.tipo,
      kind: "temporal" as const,
      confirmacao: "confirmado" as const,
      temporalidade: event.data,
    })),
    ...moneyFlow.map((step, index) => ({
      source: `case:${caseItem.id}`,
      target: `flow:${index}`,
      relation: step.tipo,
      label: step.tipo,
      kind: "financa" as const,
      confirmacao: "investigado" as const,
      temporalidade: step.data || caseItem.ultimaAtualizacao,
    })),
  ];

  const publicContext: ScandalPublicContextItem[] = (caseItem.reacoesPublicas && caseItem.reacoesPublicas.length > 0
    ? caseItem.reacoesPublicas
    : caseItem.narrativasPoliticas.map((texto, index) => ({
        tipo: index % 2 === 0 ? "manifestacao" : "repercussao",
        fonte: "Cobertura pública",
        data: caseItem.ultimaAtualizacao,
        texto,
      }))) as ScandalPublicContextItem[];

  const updates: ScandalLiveUpdate[] = (caseItem.mudancasHoje || []).map((texto, index) => ({
    tipo: index === 0 ? "status" : index === 1 ? "documento" : "editorial",
    data: caseItem.ultimaAtualizacao,
    texto,
  }));

  const confirmed = (caseItem.fatosConfirmados || []).map((item) => ({
    frase: item,
    nivelEvidencia: "confirmado" as const,
    fonte: "Fonte oficial / dossiê",
    data: caseItem.ultimaAtualizacao,
    observacaoLegal: "Fato confirmado por material disponível.",
    categoria: "fato_confirmado" as const,
  }));

  const disputed = (caseItem.emInvestigacao || []).map((item) => ({
    frase: item,
    nivelEvidencia: "investigado" as const,
    fonte: "Pontos em análise",
    data: caseItem.ultimaAtualizacao,
    observacaoLegal: "Ainda depende de consolidação probatória.",
    categoria: "investigacao" as const,
  }));

  const narratives = (caseItem.narrativasPoliticas || []).map((item) => ({
    frase: item,
    nivelEvidencia: "contestado" as const,
    fonte: "Narrativa pública",
    data: caseItem.ultimaAtualizacao,
    observacaoLegal: "Repercussão / posição política separada de prova documental.",
    categoria: "narrativa" as const,
  }));

  return {
    overview: {
      status: caseItem.status,
      quickSummary: caseItem.resumo30s,
      blocks: [
        { title: "O que é o caso", value: caseItem.titulo, description: caseItem.subtitulo },
        { title: "Por que importa", value: caseItem.valorEnvolvido, description: "Impacto financeiro e institucional estimado." },
        { title: "Estágio atual", value: caseItem.status, description: caseItem.faseProcessual || "Fase processual em consolidação." },
        { title: "Principais atores", value: String(entities.length), description: "Entidades centrais presentes no caso." },
      ],
      principalActors: entities.slice(0, 6).map((entity) => entity.nome),
      criticalPoints: [...(caseItem.fatosConfirmados || []).slice(0, 3), ...(caseItem.emInvestigacao || []).slice(0, 2)],
      legalAlerts: [
        "Investigação não implica condenação.",
        "Alegações e narrativas são separadas dos fatos confirmados.",
        "Decisões podem ser revistas por recurso ou anulação processual.",
      ],
    },
    timeline: {
      items: timeline,
      filters: ["decisao", "denuncia", "prisao", "busca", "delacao", "recurso", "votacao", "relatorio", "bloqueio", "soltura", "anulacao", "condenacao"],
    },
    entities: {
      items: entities,
      visibleCount: Math.min(entities.length, 12),
      totalCount: entities.length,
    },
    graph: {
      nodes: graphNodes,
      links: graphLinks,
    },
    documents: {
      items: documents,
      documentTypes: Array.from(new Set(documents.map((item) => item.tipo))).sort(),
    },
    moneyFlow: {
      items: moneyFlow,
      mapLegend: ["Origem", "Intermediário", "Destino", "Ativo", "Lavagem"],
    },
    evidence: {
      confirmed,
      disputed,
      narratives,
    },
    ai: {
      summary: caseItem.explicacaoDetalhada,
      prompts: [
        "Explique em linguagem simples",
        "Explique como jurista",
        "Explique como jornalista",
        "Explique como se eu tivesse 12 anos",
        "Quem são os principais atores?",
        "Qual foi o suposto mecanismo?",
        "O que já foi confirmado?",
        "O que ainda está em disputa?",
        "Por que esse caso é importante?",
      ],
      compareHints: ["valor estimado", "envolvidos", "órgãos", "documentos", "tempo de caso", "complexidade"],
    },
    publicContext: {
      items: publicContext,
    },
    updates: {
      items: updates,
    },
  };
}

export default function ScandalDossier({ caseItem }: ScandalDossierProps) {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState("overview");
  useEffect(() => {
    const tab = searchParams.get("aba");
    if (tab === "graph") setActiveTab("graph");
  }, [searchParams]);
  const [sections, setSections] = useState<ScandalSectionsResponse>(() => buildFallbackSections(caseItem));
  const [loading, setLoading] = useState(true);
  const [timelineFilters, setTimelineFilters] = useState<string[]>([]);
  const [entityQuery, setEntityQuery] = useState("");
  const [entityType, setEntityType] = useState("all");
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [documentQuery, setDocumentQuery] = useState("");
  const [documentType, setDocumentType] = useState("all");
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [graphView, setGraphView] = useState<GraphView>("all");
  const [graphDepth, setGraphDepth] = useState<1 | 2 | 3>(2);
  const [hideNoise, setHideNoise] = useState(false);
  const [highlightFinance, setHighlightFinance] = useState(false);
  const [focusNodeId, setFocusNodeId] = useState<string>("case");
  const [replayMode, setReplayMode] = useState(false);
  const [replayStepIndex, setReplayStepIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [moneyView, setMoneyView] = useState<MoneyView>("sankey");
  const [geoLayer, setGeoLayer] = useState<"municipios" | "estados" | "rotas" | "calor">("rotas");
  const [geoPointsFromApi, setGeoPointsFromApi] = useState<Array<any>>([]);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResponse, setAiResponse] = useState(caseItem.resumo30s);
  const [publicQuery, setPublicQuery] = useState("");
  const [expandedEvidence, setExpandedEvidence] = useState<"confirmed" | "disputed" | "narratives">("confirmed");
  const [semanticSelection, setSemanticSelection] = useState<SemanticHit | null>(null);
  const [learningTrack, setLearningTrack] = useState<LearningTrack>("iniciante");
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [learningUserId, setLearningUserId] = useState("anon");
  const [checkpointOverview, setCheckpointOverview] = useState(false);
  const [checkpointEvidence, setCheckpointEvidence] = useState(false);
  const [checkpointGraph, setCheckpointGraph] = useState(false);
  const [learningAttempts, setLearningAttempts] = useState(0);
  const [learningBestScore, setLearningBestScore] = useState(0);
  const [learningLastScore, setLearningLastScore] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    authenticatedFetch(`/api/scandals/${caseItem.id}/sections`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("falha ao carregar seções"))))
      .then((data: ScandalSectionsResponse) => {
        if (!active) return;
        setSections(data);
      })
      .catch(() => {
        if (active) {
          setSections(buildFallbackSections(caseItem));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [caseItem]);

  useEffect(() => {
    let active = true;
    authenticatedFetch(`/api/scandals/${caseItem.id}/geography`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("geography unavailable"))))
      .then((payload) => {
        if (!active) return;
        setGeoPointsFromApi(Array.isArray(payload?.points) ? payload.points : []);
      })
      .catch(() => {
        if (active) setGeoPointsFromApi([]);
      });

    return () => {
      active = false;
    };
  }, [caseItem.id]);

  useEffect(() => {
    const userId = readAuthUserId();
    setLearningUserId(userId);

    const snapshot = readLearningProgress(caseItem.id, userId);
    if (snapshot) {
      setLearningTrack(snapshot.track);
      setCheckpointOverview(snapshot.checkpoints.overview);
      setCheckpointEvidence(snapshot.checkpoints.evidence);
      setCheckpointGraph(snapshot.checkpoints.graph);
      setLearningAttempts(snapshot.attempts);
      setLearningBestScore(snapshot.bestScore);
      setLearningLastScore(snapshot.lastScore);
    } else {
      setCheckpointOverview(false);
      setCheckpointEvidence(false);
      setCheckpointGraph(false);
      setLearningAttempts(0);
      setLearningBestScore(0);
      setLearningLastScore(0);
    }

    setSections(buildFallbackSections(caseItem));
    setAiResponse(caseItem.resumo30s);
    setReplayStepIndex(0);
    setReplayPlaying(false);
    setSemanticSelection(null);
    setQuizAnswers({});
    setQuizSubmitted(false);

    authenticatedFetch(`/api/scandals/${caseItem.id}/learning-progress?userId=${encodeURIComponent(userId)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("no progress"))))
      .then((payload) => {
        if (!payload) return;
        if (typeof payload.track === "string") setLearningTrack(payload.track as LearningTrack);
        if (payload.checkpoints && typeof payload.checkpoints === "object") {
          setCheckpointOverview(Boolean(payload.checkpoints.overview));
          setCheckpointEvidence(Boolean(payload.checkpoints.evidence));
          setCheckpointGraph(Boolean(payload.checkpoints.graph));
        }
        setLearningAttempts(Number(payload.attempts || 0));
        setLearningBestScore(Number(payload.scoreBest || 0));
        setLearningLastScore(Number(payload.scoreLast || 0));
      })
      .catch(() => {
        // sem progresso remoto
      });
  }, [caseItem]);

  useEffect(() => {
    if (!learningUserId) return;
    writeLearningProgress(caseItem.id, {
      userId: learningUserId,
      track: learningTrack,
      checkpoints: {
        overview: checkpointOverview,
        evidence: checkpointEvidence,
        graph: checkpointGraph,
      },
      attempts: learningAttempts,
      bestScore: learningBestScore,
      lastScore: learningLastScore,
      updatedAt: new Date().toISOString(),
    });

    authenticatedFetch(`/api/scandals/${caseItem.id}/learning-progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: learningUserId,
        track: learningTrack,
        checkpoints: {
          overview: checkpointOverview,
          evidence: checkpointEvidence,
          graph: checkpointGraph,
        },
        scoreBest: learningBestScore,
        scoreLast: learningLastScore,
        attempts: learningAttempts,
      }),
    }).catch(() => {
      // no-op
    });
  }, [caseItem.id, learningUserId, learningTrack, checkpointOverview, checkpointEvidence, checkpointGraph, learningAttempts, learningBestScore, learningLastScore]);

  useEffect(() => {
    if (activeTab === "overview") setCheckpointOverview(true);
    if (activeTab === "evidence") setCheckpointEvidence(true);
    if (activeTab === "graph") setCheckpointGraph(true);
  }, [activeTab]);

  const replaySteps = useMemo(() => toReplaySteps(sections.timeline.items, sections.graph.links), [sections.timeline.items, sections.graph.links]);

  function trackFeatureEvent(feature: "replay" | "semantic" | "learning", action: string) {
    const userId = learningUserId || "anon";
    authenticatedFetch(`/api/scandals/${caseItem.id}/feature-events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": userId,
      },
      body: JSON.stringify({
        feature,
        action,
        userId,
      }),
    }).catch(() => {
      // no-op
    });
  }

  useEffect(() => {
    if (!replayMode || !replayPlaying || replaySteps.length <= 1) {
      return;
    }

    const interval = window.setInterval(() => {
      setReplayStepIndex((current) => {
        if (current >= replaySteps.length - 1) {
          setReplayPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 1500);

    return () => window.clearInterval(interval);
  }, [replayMode, replayPlaying, replaySteps]);

  const selectedEntity = useMemo(
    () => sections.entities.items.find((entity) => entity.id === selectedEntityId) || null,
    [sections.entities.items, selectedEntityId],
  );

  const selectedDocument = useMemo(
    () => sections.documents.items.find((document) => document.id === selectedDocumentId) || null,
    [sections.documents.items, selectedDocumentId],
  );

  const filteredTimeline = useMemo(() => {
    if (timelineFilters.length === 0) return sections.timeline.items;
    return sections.timeline.items.filter((item) => timelineFilters.includes(item.tipo));
  }, [sections.timeline.items, timelineFilters]);

  const learningQuestions = useMemo(() => buildLearningQuestions(caseItem), [caseItem]);

  const quizScore = useMemo(() => {
    return learningQuestions.reduce((acc, question) => {
      const selected = quizAnswers[question.id];
      return acc + (selected === question.correctIndex ? 1 : 0);
    }, 0);
  }, [learningQuestions, quizAnswers]);

  const filteredEntities = useMemo(() => {
    const query = entityQuery.trim().toLowerCase();
    return sections.entities.items.filter((entity) => {
      const matchesQuery =
        !query ||
        [entity.nome, entity.papel, entity.statusJuridico, entity.organizacao || "", entity.cargo || "", ...(entity.aliases || []), ...(entity.relacoesPrincipais || [])]
          .join(" ")
          .toLowerCase()
          .includes(query);
      const matchesType = entityType === "all" || entity.tipo === entityType;
      return matchesQuery && matchesType;
    });
  }, [sections.entities.items, entityQuery, entityType]);

  const filteredDocuments = useMemo(() => {
    const query = documentQuery.trim().toLowerCase();
    return sections.documents.items.filter((document) => {
      const blob = [
        document.titulo,
        document.tipo,
        document.subtipo || "",
        document.orgaoFonte,
        document.resumoIA,
        document.numeroProcesso || "",
        ...(document.trechosChave || []),
        ...(document.envolvidosCitados || []),
      ]
        .join(" ")
        .toLowerCase();
      const matchesQuery = !query || blob.includes(query);
      const matchesType = documentType === "all" || document.tipo === documentType;
      return matchesQuery && matchesType;
    });
  }, [sections.documents.items, documentQuery, documentType]);

  const filteredGraph = useMemo(() => {
    const rootId = `case:${caseItem.id}`;
    const adjacency = new Map<string, Set<string>>();
    for (const link of sections.graph.links) {
      if (!adjacency.has(link.source)) adjacency.set(link.source, new Set());
      if (!adjacency.has(link.target)) adjacency.set(link.target, new Set());
      adjacency.get(link.source)!.add(link.target);
      adjacency.get(link.target)!.add(link.source);
    }

    const baseAllowedIds = new Set<string>();
    const queue: Array<{ id: string; level: number }> = [{ id: rootId, level: 0 }];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (baseAllowedIds.has(current.id) || current.level > graphDepth) continue;
      baseAllowedIds.add(current.id);
      const next = adjacency.get(current.id);
      if (!next) continue;
      for (const neighbor of next) {
        queue.push({ id: neighbor, level: current.level + 1 });
      }
    }

    const nodeIds = new Set<string>();
    const nodes = sections.graph.nodes.filter((node) => {
      if (!baseAllowedIds.has(node.id)) {
        return false;
      }

      if (node.kind === "case") {
        nodeIds.add(node.id);
        return true;
      }

      if (graphView === "orgs") {
        return node.kind === "orgao";
      }
      if (graphView === "companies") {
        return node.kind === "empresa";
      }
      if (graphView === "confirmed") {
        return node.status === "confirmado" || node.status === "confirmada";
      }
      if (graphView === "confirmed_investigated") {
        return node.status === "confirmado" || node.status === "investigado" || node.kind === "orgao" || node.kind === "empresa";
      }

      if (hideNoise) {
        const degree = adjacency.get(node.id)?.size ?? 0;
        if (degree <= 1 && (node.size ?? 0) < 9) {
          return false;
        }
      }

      return true;
    });

    nodes.forEach((node) => nodeIds.add(node.id));

    let links = sections.graph.links.filter((link) => {
      const includeByMode =
        graphView === "temporal"
          ? link.kind === "temporal"
          : graphView === "orgs"
            ? true
            : graphView === "companies"
              ? true
              : true;
      return includeByMode && nodeIds.has(link.source) && nodeIds.has(link.target);
    });

    let finalNodes = nodes;

    if (replayMode) {
      const currentTimestamp = replaySteps[Math.min(replayStepIndex, replaySteps.length - 1)]?.timestamp;
      links = links.filter((link) => {
        if (!link.temporalidade) {
          return true;
        }
        const linkTs = parseFlexibleDate(link.temporalidade);
        return Number.isFinite(linkTs) ? linkTs <= currentTimestamp : true;
      });
      const availableNodeIds = new Set<string>();
      links.forEach((link) => {
        availableNodeIds.add(link.source);
        availableNodeIds.add(link.target);
      });
      availableNodeIds.add(rootId);
      finalNodes = nodes.filter((node) => availableNodeIds.has(node.id));
    }

    if (highlightFinance) {
      links = links.filter((link) => link.kind === "financa");
    }

    if (focusNodeId !== "case") {
      const focusedIds = new Set<string>([focusNodeId]);
      for (const link of links) {
        if (link.source === focusNodeId) focusedIds.add(link.target);
        if (link.target === focusNodeId) focusedIds.add(link.source);
      }
      focusedIds.add(rootId);
      finalNodes = nodes.filter((node) => focusedIds.has(node.id));
      const finalIds = new Set(finalNodes.map((node) => node.id));
      links = links.filter((link) => finalIds.has(link.source) && finalIds.has(link.target));
    }

    return { nodes: finalNodes, links };
  }, [sections.graph.links, sections.graph.nodes, graphView, graphDepth, hideNoise, highlightFinance, focusNodeId, caseItem.id, replayMode, replayStepIndex, replaySteps]);

  const geoFlow = useMemo(() => {
    const grouped = new Map<string, Array<any>>();
    geoPointsFromApi.forEach((point) => {
      const flowId = String(point.flow_id || point.flowId || "");
      if (!flowId) return;
      if (!grouped.has(flowId)) grouped.set(flowId, []);
      grouped.get(flowId)!.push({
        role: point.role,
        label: point.label,
        place: point.city || "A definir",
        region: point.state || "BR",
        confidence: point.confidence || "estimated",
        source: point.geocoder || "database",
      });
    });

    return sections.moneyFlow.items.map((step) => ({
      id: step.id,
      valor: step.valor || caseItem.valorEnvolvido,
      data: step.data || caseItem.ultimaAtualizacao,
      path:
        grouped.get(step.id)?.length
          ? grouped.get(step.id)
          : [
              buildGeoMarker(step.origem, "origem"),
              step.intermediario ? buildGeoMarker(step.intermediario, "intermediario") : null,
              buildGeoMarker(step.destino, "destino"),
            ].filter(Boolean),
      tipo: step.tipo,
    }));
  }, [sections.moneyFlow.items, caseItem.valorEnvolvido, caseItem.ultimaAtualizacao, geoPointsFromApi]);

  const performantGraph = useMemo(() => {
    const maxNodes = 260;
    const maxLinks = 420;
    if (filteredGraph.nodes.length <= maxNodes && filteredGraph.links.length <= maxLinks) {
      return filteredGraph;
    }

    const priorityNodes = filteredGraph.nodes
      .slice()
      .sort((a, b) => {
        const aScore = (a.kind === "case" ? 1000 : 0) + (a.size || 0);
        const bScore = (b.kind === "case" ? 1000 : 0) + (b.size || 0);
        return bScore - aScore;
      })
      .slice(0, maxNodes);

    const nodeIds = new Set(priorityNodes.map((node) => node.id));
    const sampledLinks = filteredGraph.links
      .filter((link) => nodeIds.has(link.source) && nodeIds.has(link.target))
      .slice(0, maxLinks);

    return {
      nodes: priorityNodes,
      links: sampledLinks,
    };
  }, [filteredGraph]);

  const documentTypes = sections.documents.documentTypes;
  const entityTypes = Array.from(new Set(sections.entities.items.map((entity) => entity.tipo))).sort();

  function generateAiAnswer(prompt: string) {
    const lower = prompt.toLowerCase();
    if (lower.includes("12")) {
      return `Se eu explicar como se você tivesse 12 anos: ${caseItem.resumo30s}. A versão mais simples é que o caso tenta responder quem fez o quê, com que dinheiro e em qual fase está.`;
    }
    if (lower.includes("jurista")) {
      return `Como jurista: o caso está em ${caseItem.status} e precisa ser lido pela separação entre fato confirmado, narrativa adversarial e conclusão judicial. Os alertas jurídicos do dossiê reforçam que a posição processual não equivale a condenação automática.`;
    }
    if (lower.includes("jornalista")) {
      return `Como jornalista: o foco é o impacto público, os principais atores, a cronologia dos marcos e a documentação rastreável. O valor estimado é ${caseItem.valorEnvolvido} e os órgãos centrais incluem ${caseItem.orgaosEnvolvidos.slice(0, 3).join(", ")}.`;
    }
    if (lower.includes("simples")) {
      return caseItem.resumo30s;
    }
    if (lower.includes("principal")) {
      return `Os principais atores são ${sections.overview.principalActors.slice(0, 6).join(", ")}.`;
    }
    if (lower.includes("mecanismo")) {
      return `O mecanismo suposto aparece na combinação de fluxos financeiros, documentos, cronologia e relações entre entidades. Veja a aba de fluxo do dinheiro para seguir a trilha e a aba de envolvidos para entender quem ocupava cada função.`;
    }
    if (lower.includes("confirmado")) {
      return `Já confirmado: ${caseItem.fatosConfirmados.slice(0, 4).join("; ")}.`;
    }
    if (lower.includes("disputa")) {
      return `Ainda em disputa: ${caseItem.emInvestigacao.slice(0, 4).join("; ")}.`;
    }
    if (lower.includes("importante") || lower.includes("por que")) {
      return `Esse caso importa pelo valor estimado de ${caseItem.valorEnvolvido}, pela quantidade de atores e pela relevância institucional nos órgãos envolvidos.`;
    }
    if (lower.includes("compare")) {
      return `Compare este caso usando valor estimado, quantidade de envolvidos, documentos, órgãos e estágio processual. Os critérios que mais pesam aqui são ${sections.ai.compareHints.slice(0, 4).join(", ")}.`;
    }
    return `${caseItem.resumo30s} Se quiser, eu posso detalhar os fatos confirmados, o que está em disputa ou montar uma comparação com outro caso.`;
  }

  function handleAskAi() {
    if (!aiPrompt.trim()) return;
    setAiResponse(generateAiAnswer(aiPrompt));
  }

  function toggleTimelineFilter(value: string) {
    setTimelineFilters((current) => (current.includes(value) ? current.filter((item) => item !== value) : [...current, value]));
  }

  function graphLabel(graphKind: GraphView) {
    switch (graphKind) {
      case "confirmed":
        return "Somente confirmados";
      case "confirmed_investigated":
        return "Confirmados + investigados";
      case "orgs":
        return "Apenas órgãos";
      case "companies":
        return "Apenas empresas";
      case "temporal":
        return "Relação temporal";
      default:
        return "Rede completa";
    }
  }

  const semanticEntityNames = useMemo(
    () => sections.entities.items.map((item) => item.nome).filter((name) => name.length >= 4).sort((a, b) => b.length - a.length).slice(0, 60),
    [sections.entities.items],
  );

  const semanticOrgs = useMemo(() => caseItem.orgaosEnvolvidos.filter((item) => item.length >= 3), [caseItem.orgaosEnvolvidos]);
  const penalTypes = useMemo(
    () => ["corrupcao passiva", "corrupcao ativa", "peculato", "lavagem", "organizacao criminosa", "improbidade", "fraude licitatoria"],
    [],
  );

  const semanticPattern = useMemo(() => {
    const datePart = "\\b\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}\\b";
    const moneyPart = "R\\$\\s?\\d[\\d\\.\\,\\s]*(?:mil|mi|milhao|milhoes|bi|bilhao|bilhoes)?";
    const processPart = "\\b\\d{4,7}-\\d{2}\\.\\d{4}\\.\\d\\.\\d{2}\\.\\d{4}\\b";
    const entityPart = semanticEntityNames.map((name) => escapeRegex(name)).join("|");
    const orgPart = semanticOrgs.map((name) => escapeRegex(name)).join("|");
    const penalPart = penalTypes.map((name) => escapeRegex(name)).join("|");
    const dynamicParts = [entityPart, orgPart, penalPart].filter(Boolean).join("|");
    const pattern = dynamicParts
      ? `(${dynamicParts}|${moneyPart}|${datePart}|${processPart})`
      : `(${moneyPart}|${datePart}|${processPart})`;
    return new RegExp(pattern, "gi");
  }, [semanticEntityNames, semanticOrgs, penalTypes]);

  function detectSemanticKind(token: string): SemanticKind | null {
    const trimmed = token.trim();
    if (!trimmed) return null;
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(trimmed)) return "data";
    if (/^R\$/i.test(trimmed)) return "valor";
    if (/^\d{4,7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/.test(trimmed)) return "processo";
    const normalized = normalizeText(trimmed);
    const entityMatch = semanticEntityNames.some((name) => normalizeText(name) === normalized);
    if (entityMatch) return "pessoa";
    const orgMatch = semanticOrgs.some((name) => normalizeText(name) === normalized);
    if (orgMatch) return "orgao";
    const penalMatch = penalTypes.some((name) => normalizeText(name) === normalized);
    return penalMatch ? "tipo_penal" : null;
  }

  function jumpToSemantic(hit: SemanticHit) {
    trackFeatureEvent("semantic", `click_${hit.kind}`);
    setSemanticSelection(hit);
    if (hit.kind === "pessoa") {
      const normalized = normalizeText(hit.value);
      const entity = sections.entities.items.find((item) => normalizeText(item.nome) === normalized);
      if (entity) {
        setActiveTab("entities");
        setSelectedEntityId(entity.id);
      }
      return;
    }

    if (hit.kind === "valor") {
      setActiveTab("money");
      setMoneyView("tabela");
      return;
    }

    if (hit.kind === "processo") {
      setDocumentQuery(hit.value);
      setActiveTab("documents");
      return;
    }

    if (hit.kind === "orgao") {
      setDocumentQuery(hit.value);
      setActiveTab("documents");
      return;
    }

    if (hit.kind === "tipo_penal") {
      setActiveTab("evidence");
      setExpandedEvidence("disputed");
      return;
    }

    setActiveTab("timeline");
    setTimelineFilters([]);
  }

  function renderSemanticText(text: string, keyPrefix: string) {
    const chunks = text.split(semanticPattern).filter(Boolean);
    return chunks.map((chunk, index) => {
      const kind = detectSemanticKind(chunk);
      if (!kind) {
        return <span key={`${keyPrefix}-${index}`}>{chunk}</span>;
      }

      return (
        <button
          key={`${keyPrefix}-${index}`}
          type="button"
          onClick={() => jumpToSemantic({ kind, value: chunk.trim() })}
          className={cn(
            "mx-0.5 rounded px-1 py-0.5 text-left transition",
            kind === "pessoa" && "bg-sky-500/20 text-sky-200 hover:bg-sky-500/30",
            kind === "valor" && "bg-amber-500/20 text-amber-200 hover:bg-amber-500/30",
            kind === "data" && "bg-violet-500/20 text-violet-200 hover:bg-violet-500/30",
            kind === "processo" && "bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30",
            kind === "orgao" && "bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30",
            kind === "tipo_penal" && "bg-rose-500/20 text-rose-200 hover:bg-rose-500/30",
          )}
          aria-label={`Navegar por marcador semântico ${chunk.trim()}`}
        >
          {chunk}
        </button>
      );
    });
  }

  const semanticQuickFilters = useMemo(() => {
    if (!selectedDocument) return [] as SemanticHit[];
    const source = [selectedDocument.resumoIA, ...(selectedDocument.trechosChave || []), selectedDocument.numeroProcesso || ""].join(" ");
    const matches = source.match(semanticPattern) || [];
    const unique = Array.from(new Set(matches.map((item) => item.trim()).filter(Boolean)));
    return unique
      .map((value) => ({ value, kind: detectSemanticKind(value) }))
      .filter((item): item is SemanticHit => Boolean(item.kind))
      .slice(0, 10);
  }, [selectedDocument, semanticPattern]);

  const typeOptions = entityTypes.length > 0 ? entityTypes : ["pessoa", "empresa", "orgao"];

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden border-border/60 bg-card/80 p-0" role="region" aria-labelledby="caso-titulo">
        <div className="border-b border-border/40 bg-gradient-to-r from-rose-950/40 via-card to-card p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-rose-500/30 bg-rose-500/10 text-rose-200">
                  <span className="mr-2 inline-block h-2 w-2 rounded-full bg-rose-400" aria-hidden />
                  Investigação em tempo real
                </Badge>
                <Badge variant="outline" className="border-border/60 bg-secondary/50 text-muted-foreground">
                  {caseItem.status}
                </Badge>
                {caseItem.orgaosEnvolvidos.slice(0, 3).map((orgao) => (
                  <Badge key={orgao} variant="secondary" className="text-xs">
                    {orgao}
                  </Badge>
                ))}
              </div>
              <h2 id="caso-titulo" className="mt-3 text-2xl font-bold sm:text-3xl">
                {caseItem.titulo}
              </h2>
              <p className="mt-1 text-muted-foreground">{caseItem.subtitulo}</p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-muted-foreground">Última atualização</p>
              <p className="font-semibold">{caseItem.ultimaAtualizacao}</p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border/40 bg-background/40 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Search className="h-3.5 w-3.5" aria-hidden />
                Valor estimado
              </div>
              <p className="mt-1 font-bold">{caseItem.valorEnvolvido}</p>
            </div>
            <div className="rounded-lg border border-border/40 bg-background/40 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Users className="h-3.5 w-3.5" aria-hidden />
                Envolvidos
              </div>
              <p className="mt-1 font-bold">{sections.entities.totalCount}</p>
            </div>
            <div className="rounded-lg border border-border/40 bg-background/40 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <BookOpen className="h-3.5 w-3.5" aria-hidden />
                Documentos
              </div>
              <p className="mt-1 font-bold">{sections.documents.items.length}</p>
            </div>
            <div className="rounded-lg border border-border/40 bg-background/40 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Timer className="h-3.5 w-3.5" aria-hidden />
                Linha do tempo
              </div>
              <p className="mt-1 font-bold">{sections.timeline.items.length} eventos</p>
            </div>
          </div>
        </div>

        <div className="border-b border-border/40 bg-primary/5 p-4 sm:p-6">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden />
            <h3 className="font-bold">Entenda em 30 segundos</h3>
          </div>
          <p className="text-sm leading-7">{sections.overview.quickSummary}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {sections.overview.legalAlerts.map((alerta) => (
              <Badge key={alerta} variant="outline" className="border-amber-500/30 bg-amber-500/10 text-amber-200">
                {alerta}
              </Badge>
            ))}
          </div>
        </div>

        <div className="p-4 sm:p-6">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
            <TabsList className="h-auto w-full flex-nowrap justify-start gap-2 overflow-x-auto rounded-2xl border border-border/60 bg-secondary/20 p-2 sm:flex-wrap">
              <TabsTrigger className="shrink-0" value="overview">Visão geral</TabsTrigger>
              <TabsTrigger className="shrink-0" value="timeline">Linha do tempo</TabsTrigger>
              <TabsTrigger className="shrink-0" value="entities">Envolvidos</TabsTrigger>
              <TabsTrigger className="shrink-0" value="graph">Rede de conexões</TabsTrigger>
              <TabsTrigger className="shrink-0" value="documents">Documentos</TabsTrigger>
              <TabsTrigger className="shrink-0" value="money">Fluxo do dinheiro</TabsTrigger>
              <TabsTrigger className="shrink-0" value="evidence">Fato x disputa</TabsTrigger>
              <TabsTrigger className="shrink-0" value="ai">IA explica</TabsTrigger>
              <TabsTrigger className="shrink-0" value="learning">Aprendizado</TabsTrigger>
              <TabsTrigger className="shrink-0" value="context">Contexto público</TabsTrigger>
              <TabsTrigger className="shrink-0" value="updates">Atualizações</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {sections.overview.blocks.map((block) => (
                  <Card key={block.title} className="border-border/60 p-4">
                    <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">{block.title}</p>
                    <p className="mt-2 text-lg font-semibold">{block.value}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{block.description}</p>
                  </Card>
                ))}
              </div>

              <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
                <Card className="border-border/60 p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <Shield className="h-4 w-4 text-primary" aria-hidden />
                    <h3 className="font-semibold">Resumo executivo</h3>
                  </div>
                  <p className="text-sm leading-7 text-muted-foreground">{caseItem.explicacaoDetalhada}</p>
                  <Separator className="my-4" />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Principais atores</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {sections.overview.principalActors.map((actor) => (
                          <Badge key={actor} variant="secondary">
                            {actor}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Pontos críticos</p>
                      <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                        {sections.overview.criticalPoints.map((point) => (
                          <li key={point} className="rounded-lg border border-border/50 bg-secondary/20 p-2">
                            {point}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </Card>

                <Card className="border-border/60 p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden />
                    <h3 className="font-semibold">Alertas legais</h3>
                  </div>
                  <ul className="space-y-3 text-sm text-muted-foreground">
                    {sections.overview.legalAlerts.map((alerta) => (
                      <li key={alerta} className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                        {alerta}
                      </li>
                    ))}
                  </ul>
                  <Separator className="my-4" />
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p><strong className="text-foreground">Fase:</strong> {caseItem.faseProcessual || caseItem.status}</p>
                    <p><strong className="text-foreground">Resumo 2 min:</strong> {caseItem.explicacaoSimples}</p>
                    <p><strong className="text-foreground">Nível de complexidade:</strong> {sections.entities.totalCount > 10 ? "Alta" : "Média"}</p>
                  </div>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="timeline" className="space-y-4">
              <Card className="border-border/60 p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h3 className="font-semibold">Linha do tempo completa</h3>
                    <p className="text-sm text-muted-foreground">Filtre por tipo de evento e percorra a cronologia do caso.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sections.timeline.filters.map((filter) => (
                      <Button
                        key={filter}
                        type="button"
                        size="sm"
                        variant={timelineFilters.includes(filter) ? "default" : "outline"}
                        onClick={() => toggleTimelineFilter(filter)}
                        className="capitalize"
                      >
                        {filter}
                      </Button>
                    ))}
                  </div>
                </div>
              </Card>

              <ScrollArea className="h-[60dvh] max-h-[720px] min-h-[300px] rounded-2xl border border-border/60 bg-card/70 p-3 sm:p-4 lg:h-[720px]">
                <div className="space-y-4 pr-2">
                  {filteredTimeline.map((event, index) => (
                    <Card key={`${event.data}-${index}`} className="border-border/60 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <Badge variant="outline" className="mb-2 capitalize">
                            {event.tipo}
                          </Badge>
                          <h4 className="text-lg font-semibold">{event.titulo}</h4>
                          <p className="text-sm text-muted-foreground">{event.data}</p>
                        </div>
                        <Badge variant="secondary">{event.orgaoRelacionado || "sem órgão"}</Badge>
                      </div>
                      <p className="mt-3 text-sm leading-7 text-muted-foreground">{event.descricao}</p>
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <div className="rounded-xl border border-border/50 bg-secondary/20 p-3 text-sm">
                          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Envolvidos relacionados</p>
                          <p className="mt-1">{(event.envolvidosRelacionados || []).join(", ")}</p>
                        </div>
                        <div className="rounded-xl border border-border/50 bg-secondary/20 p-3 text-sm">
                          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Impacto</p>
                          <p className="mt-1">{event.impacto || "Impacto em consolidação"}</p>
                        </div>
                      </div>
                      <div className="mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-muted-foreground">
                        <strong className="text-primary">IA explica:</strong> {event.iaExplica}
                      </div>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="entities" className="space-y-4">
              <Card className="border-border/60 p-4">
                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input value={entityQuery} onChange={(event) => setEntityQuery(event.target.value)} placeholder="Buscar por nome, papel, cargo, organização, relação..." className="pl-9" />
                  </div>
                  <Select value={entityType} onValueChange={setEntityType}>
                    <SelectTrigger>
                      <SelectValue placeholder="Tipo de entidade" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os tipos</SelectItem>
                      {typeOptions.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </Card>

              <Card className="border-border/60 p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Papel</TableHead>
                      <TableHead>Status jurídico</TableHead>
                      <TableHead>Centralidade</TableHead>
                      <TableHead>Relações</TableHead>
                      <TableHead>Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredEntities.map((entity) => (
                      <TableRow key={entity.id} className="cursor-pointer" onClick={() => setSelectedEntityId(entity.id)}>
                        <TableCell className="font-medium">{entity.nome}</TableCell>
                        <TableCell>{entity.tipo}</TableCell>
                        <TableCell className="max-w-md text-muted-foreground">{entity.papel}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{entity.statusJuridico}</Badge>
                        </TableCell>
                        <TableCell>{entity.grauCentralidade}</TableCell>
                        <TableCell>{entity.relacoesPrincipais.length}</TableCell>
                        <TableCell>
                          <Button size="sm" variant="outline" onClick={() => setSelectedEntityId(entity.id)}>
                            Ver painel
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </TabsContent>

            <TabsContent value="graph" className="space-y-4">
              <Card className="border-border/60 p-4">
                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-center">
                  <div>
                    <h3 className="font-semibold">Rede de conexões</h3>
                    <p className="text-sm text-muted-foreground">Filtre a malha por confirmação, órgãos, empresas ou tempo.</p>
                  </div>
                  <Select value={graphView} onValueChange={(value) => setGraphView(value as GraphView)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Visualização" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Rede completa</SelectItem>
                      <SelectItem value="confirmed">Somente confirmados</SelectItem>
                      <SelectItem value="confirmed_investigated">Confirmados + investigados</SelectItem>
                      <SelectItem value="orgs">Apenas órgãos</SelectItem>
                      <SelectItem value="companies">Apenas empresas</SelectItem>
                      <SelectItem value="temporal">Relação temporal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                  <Select value={String(graphDepth)} onValueChange={(value) => setGraphDepth(Number(value) as 1 | 2 | 3)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Nível de expansão" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Expandir 1 nível</SelectItem>
                      <SelectItem value="2">Expandir 2 níveis</SelectItem>
                      <SelectItem value="3">Expandir tudo (3 níveis)</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={focusNodeId} onValueChange={setFocusNodeId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Centralizar ator" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="case">Centralizar no caso</SelectItem>
                      {sections.entities.items.slice(0, 40).map((entity) => (
                        <SelectItem key={entity.id} value={`entity:${entity.id}`}>
                          {entity.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button size="sm" variant={hideNoise ? "default" : "outline"} onClick={() => setHideNoise((value) => !value)}>
                    Ocultar ruído
                  </Button>
                  <Button size="sm" variant={highlightFinance ? "default" : "outline"} onClick={() => setHighlightFinance((value) => !value)}>
                    Destacar fluxo financeiro
                  </Button>
                </div>
                <div className="mt-3 rounded-xl border border-border/50 bg-secondary/20 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Timer className="h-4 w-4 text-primary" aria-hidden />
                      Replay temporal da rede
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant={replayMode ? "default" : "outline"} onClick={() => {
                        setReplayMode((value) => {
                          const next = !value;
                          trackFeatureEvent("replay", next ? "enabled" : "disabled");
                          return next;
                        });
                      }}>
                        <span className="sr-only">Alternar replay temporal</span>
                        {replayMode ? "Replay ativo" : "Ativar replay"}
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        disabled={!replayMode || replaySteps.length <= 1}
                        onClick={() => {
                          setReplayPlaying((value) => {
                            const next = !value;
                            trackFeatureEvent("replay", next ? "play" : "pause");
                            return next;
                          });
                        }}
                        aria-label={replayPlaying ? "Pausar replay" : "Iniciar replay"}
                        aria-pressed={replayPlaying}
                      >
                        {replayPlaying ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
                      </Button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, replaySteps.length - 1)}
                    value={Math.min(replayStepIndex, replaySteps.length - 1)}
                    disabled={!replayMode || replaySteps.length <= 1}
                    onChange={(event) => {
                      setReplayPlaying(false);
                      trackFeatureEvent("replay", "scrub");
                      setReplayStepIndex(Number(event.target.value));
                    }}
                    aria-label="Controle temporal da rede"
                    aria-valuetext={replaySteps[Math.min(replayStepIndex, replaySteps.length - 1)]?.label || "Sem marco"}
                    className="w-full"
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Origem da malha</span>
                    <span>{replaySteps[Math.min(replayStepIndex, replaySteps.length - 1)]?.label || "Sem marco"}</span>
                    <span>Estado atual</span>
                  </div>
                </div>
              </Card>

              <Card className="border-border/60 p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Network className="h-4 w-4 text-primary" aria-hidden />
                    {graphLabel(graphView)}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <PanelRightOpen className="h-4 w-4" aria-hidden />
                    Expanda 1 nível, reduza ruído ou destaque o fluxo financeiro usando a mudança de visualização.
                  </div>
                </div>
                {activeTab === "graph" ? (
                  <ConnectionGraph
                    envolvidos={caseItem.envolvidos.map((entity) => ({ nome: entity.nome, tipo: entity.tipo as "pessoa" | "empresa" | "orgao", papel: entity.papel }))}
                    tituloCaso={caseItem.titulo}
                    graphData={performantGraph}
                    highlightFinance={highlightFinance}
                    focusNodeId={focusNodeId === "case" ? `case:${caseItem.id}` : focusNodeId}
                  />
                ) : null}
                {filteredGraph.nodes.length > performantGraph.nodes.length ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Modo performance: exibindo subconjunto de maior relevância ({performantGraph.nodes.length}/{filteredGraph.nodes.length} nós).
                  </p>
                ) : null}
              </Card>
            </TabsContent>

            <TabsContent value="documents" className="space-y-4">
              <Card className="border-border/60 p-4">
                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input value={documentQuery} onChange={(event) => setDocumentQuery(event.target.value)} placeholder="Buscar dentro dos documentos..." className="pl-9" />
                  </div>
                  <Select value={documentType} onValueChange={setDocumentType}>
                    <SelectTrigger>
                      <SelectValue placeholder="Tipo de documento" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os tipos</SelectItem>
                      {documentTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </Card>

              <div className="grid gap-4 xl:grid-cols-2">
                {filteredDocuments.map((document) => (
                  <Card key={document.id} className="border-border/60 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{document.tipo}</Badge>
                          <Badge variant="secondary">{document.grauRelevancia}</Badge>
                          <Badge variant="secondary">{document.confiabilidade}</Badge>
                        </div>
                        <h4 className="mt-2 text-lg font-semibold">{document.titulo}</h4>
                        <p className="text-sm text-muted-foreground">{document.data} · {document.orgaoFonte}</p>
                      </div>
                      {document.linkOrigem ? (
                        <Button asChild variant="outline" size="sm">
                          <a href={safeHref(document.linkOrigem)} target="_blank" rel="noreferrer">
                            <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
                            Origem
                          </a>
                        </Button>
                      ) : null}
                    </div>

                    <p className="mt-3 text-sm leading-7 text-muted-foreground">{document.resumoIA}</p>

                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-border/50 bg-secondary/20 p-3 text-sm">
                        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Trechos-chave</p>
                        <ul className="mt-2 space-y-2">
                          {document.trechosChave.slice(0, 3).map((trecho) => (
                            <li key={trecho} className="rounded-lg border border-border/40 bg-background/40 p-2 text-xs">
                              {trecho}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-xl border border-border/50 bg-secondary/20 p-3 text-sm">
                        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Envolvidos citados</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {document.envolvidosCitados.slice(0, 6).map((item) => (
                            <Badge key={item} variant="outline">
                              {item}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => setSelectedDocumentId(document.id)}>
                        Versão explicada
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setSelectedDocumentId(document.id)}>
                        Detalhar documento
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="money" className="space-y-4">
              <Card className="border-border/60 p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h3 className="font-semibold">Fluxo do dinheiro</h3>
                    <p className="text-sm text-muted-foreground">Origem, caminho, intermediários, destino e ativos ligados ao caso.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant={moneyView === "sankey" ? "default" : "outline"} onClick={() => setMoneyView("sankey")}>Sankey</Button>
                    <Button size="sm" variant={moneyView === "tabela" ? "default" : "outline"} onClick={() => setMoneyView("tabela")}>Tabela</Button>
                    <Button size="sm" variant={moneyView === "mapa" ? "default" : "outline"} onClick={() => setMoneyView("mapa")}>Mapa</Button>
                    <Button size="sm" variant={moneyView === "trilha" ? "default" : "outline"} onClick={() => setMoneyView("trilha")}>Trilha cronológica</Button>
                  </div>
                </div>
              </Card>

              {moneyView === "sankey" && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {sections.moneyFlow.items.map((step) => (
                    <Card key={step.id} className="border-border/60 p-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline">{step.tipo}</Badge>
                        <span>{step.data || caseItem.ultimaAtualizacao}</span>
                      </div>
                      <div className="mt-3 grid gap-3 rounded-2xl border border-border/50 bg-secondary/20 p-4 text-sm">
                        <div><span className="text-muted-foreground">Origem:</span> <strong>{step.origem}</strong></div>
                        <div><span className="text-muted-foreground">Intermediário:</span> <strong>{step.intermediario || "—"}</strong></div>
                        <div><span className="text-muted-foreground">Destino:</span> <strong>{step.destino}</strong></div>
                        <div><span className="text-muted-foreground">Valor:</span> <strong>{step.valor || caseItem.valorEnvolvido}</strong></div>
                        <div><span className="text-muted-foreground">Ativo:</span> <strong>{step.ativoAdquirido || "—"}</strong></div>
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">{step.observacoes || "Trilha financeira em consolidação."}</p>
                    </Card>
                  ))}
                </div>
              )}

              {moneyView === "tabela" && (
                <Card className="border-border/60 p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Origem</TableHead>
                        <TableHead>Intermediário</TableHead>
                        <TableHead>Destino</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Ativo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sections.moneyFlow.items.map((step) => (
                        <TableRow key={step.id}>
                          <TableCell>{step.origem}</TableCell>
                          <TableCell>{step.intermediario || "—"}</TableCell>
                          <TableCell>{step.destino}</TableCell>
                          <TableCell>{step.valor || caseItem.valorEnvolvido}</TableCell>
                          <TableCell>{step.tipo}</TableCell>
                          <TableCell>{step.ativoAdquirido || "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              )}

              {moneyView === "trilha" && (
                <ScrollArea className="h-[60dvh] max-h-[560px] min-h-[280px] rounded-2xl border border-border/60 p-3 sm:p-4 lg:h-[560px]">
                  <div className="space-y-4 pr-2">
                    {sections.moneyFlow.items.map((step, index) => (
                      <Card key={step.id} className="border-border/60 p-4">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="outline">Passo {index + 1}</Badge>
                          <span>{step.data || caseItem.ultimaAtualizacao}</span>
                        </div>
                        <h4 className="mt-2 font-semibold">{step.origem} → {step.destino}</h4>
                        <p className="mt-2 text-sm text-muted-foreground">{step.observacoes || "Rota financeira em consolidação."}</p>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
              )}

              {moneyView === "mapa" && (
                <div className="space-y-4">
                  <Card className="border-border/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <MapIcon className="h-4 w-4 text-primary" aria-hidden />
                        <p className="text-sm font-medium">Camadas geoespaciais</p>
                      </div>
                      <Select value={geoLayer} onValueChange={(value) => setGeoLayer(value as "municipios" | "estados" | "rotas" | "calor") }>
                        <SelectTrigger className="w-full sm:w-[220px]">
                          <SelectValue placeholder="Camada" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="municipios">Municípios estimados</SelectItem>
                          <SelectItem value="estados">Estados</SelectItem>
                          <SelectItem value="rotas">Rotas de transferência</SelectItem>
                          <SelectItem value="calor">Mapa de calor financeiro</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Esta camada usa geocodificação heurística local. Com base mais rica de geocodificação, a malha passa a mostrar coordenadas reais e rotas precisas.
                    </p>
                  </Card>
                  <div className="grid gap-4 md:grid-cols-2">
                  {geoFlow.map((flow) => (
                    <Card key={`map-${flow.id}`} className="border-border/60 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline">{flow.tipo}</Badge>
                        <Badge variant="secondary">{flow.data}</Badge>
                      </div>
                      <div className="mt-3 rounded-xl border border-border/50 bg-secondary/20 p-3 text-sm">
                        {(flow.path ?? []).map((marker: any, index: number) => (
                          <div key={`${flow.id}-${marker.role}-${index}`}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="min-w-0 break-words font-medium">{marker.label}</span>
                              <Badge variant="secondary" className="text-xs">{marker.role}</Badge>
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {geoLayer === "municipios" ? marker.place : marker.region} · confiabilidade {marker.confidence} · {marker.source}
                            </div>
                            {index < (flow.path?.length ?? 0) - 1 ? <div className="my-2 text-xs text-muted-foreground">↓ rota {geoLayer}</div> : null}
                          </div>
                        ))}
                      </div>
                      <p className="mt-3 text-sm text-muted-foreground">{flow.valor} · intensidade {geoLayer === "calor" ? "alta" : "moderada"}</p>
                    </Card>
                  ))}
                  </div>
                </div>
              )}
            </TabsContent>

            <TabsContent value="evidence" className="space-y-4">
              <Card className="border-border/60 p-4">
                <div className="flex flex-wrap gap-2">
                  {(["confirmed", "disputed", "narratives"] as const).map((group) => (
                    <Button
                      key={group}
                      size="sm"
                      variant={expandedEvidence === group ? "default" : "outline"}
                      onClick={() => setExpandedEvidence(group)}
                    >
                      {group === "confirmed" ? "Fatos confirmados" : group === "disputed" ? "Em investigação" : "Narrativas / disputa"}
                    </Button>
                  ))}
                </div>
              </Card>

              <div className="grid gap-4 xl:grid-cols-3">
                {expandedEvidence === "confirmed" && sections.evidence.confirmed.map((item) => (
                  <EvidenceCard key={`${item.frase}-${item.data}`} item={item} tone="emerald" />
                ))}
                {expandedEvidence === "disputed" && sections.evidence.disputed.map((item) => (
                  <EvidenceCard key={`${item.frase}-${item.data}`} item={item} tone="amber" />
                ))}
                {expandedEvidence === "narratives" && sections.evidence.narratives.map((item) => (
                  <EvidenceCard key={`${item.frase}-${item.data}`} item={item} tone="rose" />
                ))}
              </div>
            </TabsContent>

            <TabsContent value="ai" className="space-y-4">
              <div className="grid gap-4 xl:grid-cols-[1fr_0.9fr]">
                <Card className="border-border/60 p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <WandSparkles className="h-4 w-4 text-primary" aria-hidden />
                    <h3 className="font-semibold">IA explica</h3>
                  </div>
                  <p className="text-sm text-muted-foreground">Perguntas prontas e respostas guiadas a partir do dossiê.</p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {sections.ai.prompts.map((prompt) => (
                      <Button
                        key={prompt}
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAiPrompt(prompt);
                          setAiResponse(generateAiAnswer(prompt));
                        }}
                      >
                        {prompt}
                      </Button>
                    ))}
                  </div>

                  <div className="mt-4 space-y-3">
                    <Textarea value={aiPrompt} onChange={(event) => setAiPrompt(event.target.value)} placeholder="Faça sua pergunta sobre o caso..." className="min-h-28" />
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={handleAskAi}>Responder</Button>
                      <Button variant="outline" onClick={() => {
                        setAiPrompt("Explique em linguagem simples");
                        setAiResponse(generateAiAnswer("Explique em linguagem simples"));
                      }}>
                        Linguagem simples
                      </Button>
                    </div>
                  </div>
                </Card>

                <Card className="border-border/60 p-5">
                  <h4 className="font-semibold">Resposta</h4>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">{aiResponse}</p>
                  <Separator className="my-4" />
                  <h4 className="font-semibold">Sugestões de comparação</h4>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {sections.ai.compareHints.map((hint) => (
                      <Badge key={hint} variant="secondary">{hint}</Badge>
                    ))}
                  </div>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="learning" className="space-y-4">
              <Card className="border-border/60 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="h-5 w-5 text-primary" aria-hidden />
                    <h3 className="font-semibold">Modo aprendizado investigativo</h3>
                  </div>
                  <Select value={learningTrack} onValueChange={(value) => {
                    setLearningTrack(value as LearningTrack);
                    trackFeatureEvent("learning", `track_${value}`);
                  }}>
                    <SelectTrigger className="w-full sm:w-[220px]">
                      <SelectValue placeholder="Trilha" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="iniciante">Trilha iniciante</SelectItem>
                      <SelectItem value="investigativo">Trilha investigativa</SelectItem>
                      <SelectItem value="juridico">Trilha jurídica</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <Card className={cn("border-border/50 bg-secondary/20 p-3", checkpointOverview && "border-emerald-500/40 bg-emerald-500/10")}>
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Checkpoint 1</p>
                    <p className="mt-1 text-sm font-medium">Entender o caso</p>
                    <p className="mt-1 text-xs text-muted-foreground">Resumo 30s + alertas legais</p>
                  </Card>
                  <Card className={cn("border-border/50 bg-secondary/20 p-3", checkpointEvidence && "border-emerald-500/40 bg-emerald-500/10")}>
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Checkpoint 2</p>
                    <p className="mt-1 text-sm font-medium">Ler evidências</p>
                    <p className="mt-1 text-xs text-muted-foreground">Documentos + fatos x disputa</p>
                  </Card>
                  <Card className={cn("border-border/50 bg-secondary/20 p-3", checkpointGraph && "border-emerald-500/40 bg-emerald-500/10")}>
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Checkpoint 3</p>
                    <p className="mt-1 text-sm font-medium">Conectar a rede</p>
                    <p className="mt-1 text-xs text-muted-foreground">Grafo + replay temporal + dinheiro</p>
                  </Card>
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <Card className="border-border/50 bg-secondary/10 p-3">
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Tentativas</p>
                    <p className="mt-1 text-lg font-semibold">{learningAttempts}</p>
                  </Card>
                  <Card className="border-border/50 bg-secondary/10 p-3">
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Melhor score</p>
                    <p className="mt-1 text-lg font-semibold">{learningBestScore}/{learningQuestions.length}</p>
                  </Card>
                  <Card className="border-border/50 bg-secondary/10 p-3">
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Último score</p>
                    <p className="mt-1 text-lg font-semibold">{learningLastScore}/{learningQuestions.length}</p>
                  </Card>
                </div>
                <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-muted-foreground">
                  {learningTrack === "iniciante" && "Ritmo recomendado: visão geral, linha do tempo e dois documentos-chave antes do quiz."}
                  {learningTrack === "investigativo" && "Ritmo recomendado: iniciar no grafo temporal, validar documentos e fechar com fluxo financeiro."}
                  {learningTrack === "juridico" && "Ritmo recomendado: foco em status processual, alertas legais, decisões e pontos em disputa."}
                </div>
              </Card>

              <Card className="border-border/60 p-5">
                <div className="mb-3 flex items-center gap-2">
                  <Brain className="h-4 w-4 text-primary" aria-hidden />
                  <h3 className="font-semibold">Quiz guiado</h3>
                </div>
                <div className="space-y-4">
                  {learningQuestions.map((question) => (
                    <div key={question.id} className="rounded-xl border border-border/50 bg-secondary/10 p-4">
                      <p className="text-sm font-medium">{question.question}</p>
                      <div className="mt-3 grid gap-2">
                        {question.options.map((option, index) => {
                          const selected = quizAnswers[question.id] === index;
                          const isCorrect = question.correctIndex === index;
                          const reveal = quizSubmitted;
                          return (
                            <button
                              key={`${question.id}-${option}`}
                              type="button"
                              onClick={() => setQuizAnswers((current) => ({ ...current, [question.id]: index }))}
                              className={cn(
                                "min-h-11 rounded-lg border px-3 py-2 text-left text-sm transition",
                                selected ? "border-primary/40 bg-primary/10" : "border-border/50 bg-background/40",
                                reveal && isCorrect && "border-emerald-500/40 bg-emerald-500/10",
                                reveal && selected && !isCorrect && "border-rose-500/40 bg-rose-500/10",
                              )}
                              aria-pressed={selected}
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted ? (
                        <p className="mt-2 text-xs text-muted-foreground">{question.explanation}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button
                    onClick={() => {
                      setQuizSubmitted(true);
                      const score = quizScore;
                      setLearningAttempts((value) => value + 1);
                      setLearningLastScore(score);
                      setLearningBestScore((value) => Math.max(value, score));
                      trackFeatureEvent("learning", "quiz_submitted");
                    }}
                  >
                    Finalizar quiz
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setQuizAnswers({});
                      setQuizSubmitted(false);
                    }}
                  >
                    Reiniciar
                  </Button>
                  {quizSubmitted ? (
                    <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-200" aria-live="polite">
                      Pontuação: {quizScore}/{learningQuestions.length}
                    </Badge>
                  ) : null}
                </div>
              </Card>
            </TabsContent>

            <TabsContent value="context" className="space-y-4">
              <Card className="border-border/60 p-4">
                <div className="relative max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input value={publicQuery} onChange={(event) => setPublicQuery(event.target.value)} placeholder="Filtrar notas oficiais, imprensa ou falas públicas..." className="pl-9" />
                </div>
              </Card>
              <div className="grid gap-4 xl:grid-cols-2">
                {sections.publicContext.items
                  .filter((item) => !publicQuery || `${item.tipo} ${item.fonte} ${item.texto}`.toLowerCase().includes(publicQuery.toLowerCase()))
                  .map((item) => (
                    <Card key={`${item.fonte}-${item.data}-${item.texto}`} className="border-border/60 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{item.tipo}</Badge>
                        <Badge variant="secondary">{item.data}</Badge>
                      </div>
                      <h4 className="mt-3 font-semibold">{item.fonte}</h4>
                      <p className="mt-2 text-sm leading-7 text-muted-foreground">{item.texto}</p>
                    </Card>
                  ))}
              </div>
            </TabsContent>

            <TabsContent value="updates" className="space-y-4">
              <ScrollArea className="h-[60dvh] max-h-[540px] min-h-[280px] rounded-2xl border border-border/60 p-3 sm:p-4 lg:h-[540px]">
                <div className="space-y-4 pr-2">
                  {sections.updates.items.map((item) => (
                    <Card key={`${item.data}-${item.texto}`} className="border-border/60 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{item.tipo}</Badge>
                        <Badge variant="secondary">{item.data}</Badge>
                      </div>
                      <p className="mt-3 text-sm leading-7 text-muted-foreground">{item.texto}</p>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>
      </Card>

      <Sheet open={Boolean(selectedEntity)} onOpenChange={(open) => !open && setSelectedEntityId(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {selectedEntity ? (
            <>
              <SheetHeader>
                <SheetTitle>{selectedEntity.nome}</SheetTitle>
                <SheetDescription>{selectedEntity.papel}</SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Card className="border-border/60 p-4">
                    <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Tipo</p>
                    <p className="mt-1 font-semibold">{selectedEntity.tipo}</p>
                  </Card>
                  <Card className="border-border/60 p-4">
                    <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Status jurídico</p>
                    <p className="mt-1 font-semibold">{selectedEntity.statusJuridico}</p>
                  </Card>
                </div>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Mini biografia</p>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">
                    {selectedEntity.miniBio || `${selectedEntity.nome} aparece no dossiê como ${selectedEntity.papel.toLowerCase()}.`}
                  </p>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Relações principais</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedEntity.relacoesPrincipais.map((relation) => (
                      <Badge key={relation} variant="secondary">{relation}</Badge>
                    ))}
                  </div>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Documentos citados</p>
                  <div className="mt-2 space-y-2">
                    {selectedEntity.documentosCitados.length > 0 ? selectedEntity.documentosCitados.map((document) => (
                      <div key={document} className="rounded-lg border border-border/50 bg-secondary/20 p-3 text-sm">{document}</div>
                    )) : <p className="text-sm text-muted-foreground">Sem documentos indexados nesta visão.</p>}
                  </div>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Fatos confirmados</p>
                  <div className="mt-2 space-y-2">
                    {(selectedEntity.fatosConfirmados || []).length > 0 ? selectedEntity.fatosConfirmados!.map((fact) => (
                      <div key={fact} className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-muted-foreground">{fact}</div>
                    )) : <p className="text-sm text-muted-foreground">Sem fatos confirmados específicos.</p>}
                  </div>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Pontos em disputa</p>
                  <div className="mt-2 space-y-2">
                    {(selectedEntity.pontosEmDisputa || []).length > 0 ? selectedEntity.pontosEmDisputa!.map((point) => (
                      <div key={point} className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-muted-foreground">{point}</div>
                    )) : <p className="text-sm text-muted-foreground">Sem disputas adicionais registradas.</p>}
                  </div>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Observação jurídica</p>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">{selectedEntity.observacaoJuridica || "Observação em consolidação editorial."}</p>
                </Card>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet open={Boolean(selectedDocument)} onOpenChange={(open) => !open && setSelectedDocumentId(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {selectedDocument ? (
            <>
              <SheetHeader>
                <SheetTitle>{selectedDocument.titulo}</SheetTitle>
                <SheetDescription>{selectedDocument.tipo} · {selectedDocument.data}</SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-4">
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Resumo por IA</p>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">{renderSemanticText(selectedDocument.resumoIA, `summary-${selectedDocument.id}`)}</p>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Trechos-chave</p>
                  <div className="mt-2 space-y-2">
                    {selectedDocument.trechosChave.map((trecho) => (
                      <div key={trecho} className="rounded-lg border border-border/50 bg-secondary/20 p-3 text-sm">
                        {renderSemanticText(trecho, `snippet-${selectedDocument.id}-${trecho.slice(0, 12)}`)}
                      </div>
                    ))}
                  </div>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Versão original</p>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">
                    {renderSemanticText(selectedDocument.textoOriginal || selectedDocument.versaoOriginal || "Conteúdo original indisponível no momento.", `original-${selectedDocument.id}`)}
                  </p>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Versão explicada</p>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">
                    {renderSemanticText(selectedDocument.textoExplicado || selectedDocument.versaoExplicada || selectedDocument.resumoIA, `explained-${selectedDocument.id}`)}
                  </p>
                </Card>
                <Card className="border-border/60 p-4">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Navegação semântica</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Clique em pessoas, valores (R$), datas, processo, órgão e tipo penal para navegar direto pelo dossiê.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {semanticQuickFilters.map((hit) => (
                      <button
                        key={`${hit.kind}-${hit.value}`}
                        type="button"
                        onClick={() => jumpToSemantic(hit)}
                        className="inline-flex min-h-11 items-center rounded-full border border-border/60 bg-secondary/20 px-3 py-2 text-xs text-muted-foreground hover:border-primary/30 hover:text-primary"
                      >
                        {hit.value}
                      </button>
                    ))}
                  </div>
                  {semanticSelection ? (
                    <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
                      Último salto: <strong>{semanticSelection.value}</strong> ({semanticSelection.kind})
                    </div>
                  ) : null}
                </Card>
                {selectedDocument.linkOrigem ? (
                  <Button asChild className="w-full">
                    <a href={safeHref(selectedDocument.linkOrigem)} target="_blank" rel="noreferrer">
                      Abrir origem <ExternalLink className="ml-2 h-4 w-4" aria-hidden />
                    </a>
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function EvidenceCard({ item, tone }: { item: ScandalEvidenceItem; tone: "emerald" | "amber" | "rose" }) {
  return (
    <Card className={cn(
      "border-border/60 p-4",
      tone === "emerald" && "border-emerald-500/20 bg-emerald-500/5",
      tone === "amber" && "border-amber-500/20 bg-amber-500/5",
      tone === "rose" && "border-rose-500/20 bg-rose-500/5",
    )}>
      <div className="flex items-center justify-between gap-3">
        <Badge variant="outline">{item.nivelEvidencia}</Badge>
        <Badge variant="secondary">{item.data}</Badge>
      </div>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">{item.frase}</p>
      <p className="mt-3 rounded-lg border border-border/50 bg-background/40 p-3 text-xs text-muted-foreground">{item.observacaoLegal}</p>
      <p className="mt-2 text-xs text-muted-foreground">Fonte: {item.fonte}</p>
    </Card>
  );
}

function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  return fetch(input, { ...init, headers });
}

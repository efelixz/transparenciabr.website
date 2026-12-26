import { safeHref } from "@shared/safe-url";
import { seoCaso } from "@shared/seo";
import { aplicarSeo } from "@/lib/seo";
import { formatDateBR, formatDateTimeBR } from "@/lib/format";
import { dedupeEditorialItems, editorialStageLabel, PRESUNCAO_INOCENCIA } from "@/lib/editorial";
import { deveReconsultarMonitoramento, fetchMonitoramento, MONITORAMENTO_INTERVALO_RECONSULTA_MS, type MonitoramentoStatus } from "@/lib/monitoramento";
import { normalizarListaEscandalos } from "@/lib/escandalos-client";
import type { CoberturaBase } from "@shared/estado-base";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Header from "@/components/Header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  DollarSign,
  ExternalLink,
  FileText,
  Gavel,
  HelpCircle,
  Info,
  Layers,
  MessageSquare,
  Network,
  Scale,
  Search,
  Shield,
  Timer,
  TrendingUp,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { EngagementPanel } from "@/components/EngagementPanel";
import { ConnectionGraph } from "@/components/ConnectionGraph";
import ScandalDossier from "@/components/ScandalDossier";

// ─── Types ───────────────────────────────────────────────────────────────────

type StatusType = "investigacao" | "denunciado" | "julgamento" | "encerrado" | "condenado" | "anulado" | "arquivado";

interface TimelineEvent {
  data: string;
  titulo: string;
  descricao: string;
  tipo: "votacao" | "decisao" | "documento" | "denuncia" | "audiencia" | "prisao";
  iaExplica: string;
}

interface Envolvido {
  nome: string;
  tipo: "pessoa" | "empresa" | "orgao";
  papel: string;
  nivelEvidencia: "confirmado" | "investigado" | "suspeito";
  fonte: string;
}

interface VotoRecord {
  nome: string;
  partido: string;
  uf: string;
  voto: "sim" | "nao" | "abstencao" | "ausente";
  descricaoVoto?: string;
}

interface Documento {
  titulo: string;
  tipo: string;
  data: string;
  resumoIA: string;
  url?: string;
}

interface Escandalo {
  id: string;
  titulo: string;
  subtitulo: string;
  status: StatusType;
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
  timeline: TimelineEvent[];
  envolvidos: Envolvido[];
  votos: VotoRecord[];
  documentos: Documento[];
  glossario: Record<string, string>;
  mudancasHoje: string[];
}


// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Sinônimos de busca por tema (espelho de SCANDAL_THEME_SYNONYMS no servidor).
 * Só encontram registros já existentes; não criam caso nem vínculo.
 */
const THEME_SYNONYMS: string[][] = [
  ["inss", "aposentados", "pensionistas", "descontos indevidos", "fraude nos descontos"],
  ["mensalao", "acao penal 470", "ap 470"],
  ["banco master", "caso master", "vorcaro", "brb master"],
  ["lava jato", "petrolao", "petrobras"],
  ["orcamento secreto", "emendas de relator", "rp9", "rp 9"],
  ["rachadinha", "rachadinhas"],
  ["joias", "presentes sauditas", "arabia saudita"],
  ["8 de janeiro", "oito de janeiro", "invasao dos tres poderes", "atos de 8 de janeiro"],
  ["americanas", "lojas americanas"],
];

function normalizeSearchText(value: string | null | undefined): string {
  return (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function matchesThemeSearch(fields: Array<string | null | undefined>, query: string): boolean {
  const normalized = normalizeSearchText(query);
  if (!normalized) return true;
  const haystack = normalizeSearchText(fields.filter(Boolean).join(" "));
  const theme = THEME_SYNONYMS.find((synonyms) => synonyms.some((term) => normalized.includes(term) || term.includes(normalized)));
  if (theme) return theme.some((term) => haystack.includes(term));
  return haystack.includes(normalized) || normalized.split(" ").every((word) => haystack.includes(word));
}

function statusConfig(status: StatusType) {
  switch (status) {
    case "investigacao": return { label: "Em investigação — sem conclusão", color: "border-amber-500/40 bg-amber-500/10 text-amber-300", dot: "bg-amber-400" };
    case "denunciado": return { label: "Denúncia apresentada — sem julgamento", color: "border-amber-500/40 bg-amber-500/10 text-amber-300", dot: "bg-amber-400" };
    case "julgamento": return { label: "Em julgamento — sem decisão final", color: "border-sky-500/40 bg-sky-500/10 text-sky-300", dot: "bg-sky-400" };
    case "condenado": return { label: "Condenação registrada na fonte", color: "border-rose-500/40 bg-rose-500/10 text-rose-300", dot: "bg-rose-400" };
    case "anulado": return { label: "Decisão anulada", color: "border-slate-500/40 bg-slate-500/10 text-slate-300", dot: "bg-slate-400" };
    case "encerrado": return { label: "Encerrado", color: "border-slate-500/40 bg-slate-500/10 text-slate-300", dot: "bg-slate-400" };
    case "arquivado": return { label: "Arquivado", color: "border-muted/40 bg-muted/10 text-muted-foreground", dot: "bg-muted-foreground" };
    default: return { label: "Status não informado", color: "border-muted/40 bg-muted/10 text-muted-foreground", dot: "bg-muted-foreground" };
  }
}

function tipoEvento(tipo: TimelineEvent["tipo"]) {
  switch (tipo) {
    case "votacao": return { icon: "🗳️", label: "Votação" };
    case "decisao": return { icon: "⚖️", label: "Decisão" };
    case "documento": return { icon: "📄", label: "Documento" };
    case "denuncia": return { icon: "🚨", label: "Denúncia" };
    case "audiencia": return { icon: "🏛️", label: "Audiência" };
    case "prisao": return { icon: "🔒", label: "Prisão" };
  }
}

function evidenciaConfig(nivel: Envolvido["nivelEvidencia"]) {
  switch (nivel) {
    case "confirmado": return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "investigado": return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    case "suspeito": return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  }
}

function votoConfig(voto: VotoRecord["voto"]) {
  switch (voto) {
    case "sim": return { label: "SIM", color: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30" };
    case "nao": return { label: "NÃO", color: "bg-rose-500/10 text-rose-300 border-rose-500/30" };
    case "abstencao": return { label: "ABSTENÇÃO", color: "bg-amber-500/10 text-amber-300 border-amber-500/30" };
    case "ausente": return { label: "AUSENTE", color: "bg-muted/10 text-muted-foreground border-border" };
  }
}

type ModoExplicacao = "simples" | "detalhado" | "tecnico";

// ─── DossiêDetalhe ───────────────────────────────────────────────────────────

function DossieDetalhe({ caso }: { caso: Escandalo }) {
  const [modo, setModo] = useState<ModoExplicacao>("simples");
  const [glossarioAberto, setGlossarioAberto] = useState(false);
  const [timelineExpanded, setTimelineExpanded] = useState<number | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<Array<{ q: string; a: string }>>([]);

  const modos: Array<{ id: ModoExplicacao; label: string; icon: string }> = [
    { id: "simples", label: "Modo simples", icon: "🧠" },
    { id: "detalhado", label: "Modo detalhado", icon: "📊" },
    { id: "tecnico", label: "Modo técnico", icon: "⚖️" },
  ];

  const explicacaoAtual = {
    simples: caso.explicacaoSimples,
    detalhado: caso.explicacaoDetalhada,
    tecnico: caso.explicacaoTecnica,
  }[modo];

  const st = statusConfig(caso.status);

  // Chatbot simples baseado em palavras-chave
  function responderPergunta(q: string): string {
    const ql = q.toLowerCase();
    if (ql.includes("envolvid") || ql.includes("quem")) {
      return `Os principais envolvidos são: ${caso.envolvidos.map(e => e.nome).join(", ")}. Clique na seção "Mapa de Envolvidos" para mais detalhes.`;
    }
    if (ql.includes("comprovad") || ql.includes("fato") || ql.includes("prova")) {
      return `Fatos confirmados: ${caso.fatosConfirmados[0]} — além de ${caso.fatosConfirmados.length - 1} outros pontos documentados.`;
    }
    if (ql.includes("investiga") || ql.includes("ainda")) {
      return `Ainda está sendo investigado: ${caso.emInvestigacao[0]}. O processo pode levar meses ou anos.`;
    }
    if (ql.includes("acabou") || ql.includes("concluiu") || ql.includes("resolveu")) {
      return `O caso está com status: "${st.label}". ${caso.status === "investigacao" ? "Ainda está em andamento — não há conclusão." : caso.status === "julgamento" ? "Está em julgamento — a decisão final ainda não veio." : "Veja o status para mais detalhes."}`;
    }
    if (ql.includes("valor") || ql.includes("dinheiro") || ql.includes("quanto")) {
      return `O valor estimado envolvido é de ${caso.valorEnvolvido}. Esse número pode variar à medida que a investigação avança.`;
    }
    return `Com base nos dados disponíveis: ${caso.resumo30s} Para perguntas mais específicas, verifique as seções de fatos, timeline e documentos.`;
  }

  function handleChat() {
    if (!chatInput.trim()) return;
    const resposta = responderPergunta(chatInput);
    setChatHistory(prev => [...prev, { q: chatInput, a: resposta }]);
    setChatInput("");
  }

  return (
    <div className="space-y-6">
      {/* Header do caso */}
      <Card className="overflow-hidden border-border/60 bg-card/80 p-0" role="region" aria-labelledby="caso-titulo">
        <div className="border-b border-border/40 bg-gradient-to-r from-rose-950/40 via-card to-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className={`${st.color} flex items-center gap-1.5`}>
                  <span className={`h-2 w-2 rounded-full ${st.dot} animate-pulse`} aria-hidden />
                  {st.label}
                </Badge>
                {caso.orgaosEnvolvidos.slice(0, 3).map(o => (
                  <Badge key={o} variant="secondary" className="text-xs">{o}</Badge>
                ))}
              </div>
              <h2 id="caso-titulo" className="mt-3 text-2xl font-bold sm:text-3xl">{caso.titulo}</h2>
              <p className="mt-1 text-muted-foreground">{caso.subtitulo}</p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-muted-foreground">Última atualização</p>
              <p className="font-semibold">{caso.ultimaAtualizacao}</p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border/40 bg-background/40 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <DollarSign className="h-3.5 w-3.5" aria-hidden />
                Valor estimado
              </div>
              <p className="mt-1 font-bold">{caso.valorEnvolvido}</p>
            </div>
            <div className="rounded-lg border border-border/40 bg-background/40 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Shield className="h-3.5 w-3.5" aria-hidden />
                Órgãos investigando
              </div>
              <p className="mt-1 font-bold">{caso.orgaosEnvolvidos.length} órgãos</p>
            </div>
            <div className="rounded-lg border border-border/40 bg-background/40 p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Timer className="h-3.5 w-3.5" aria-hidden />
                Eventos na timeline
              </div>
              <p className="mt-1 font-bold">{caso.timeline.length} marcos</p>
            </div>
          </div>
        </div>

        {/* Entenda em 30 segundos */}
        <div className="border-b border-border/40 bg-primary/5 p-4 sm:p-6">
          <div className="mb-3 flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" aria-hidden />
            <h3 className="font-bold">Entenda em 30 segundos</h3>
          </div>
          <p className="text-sm leading-7">{caso.resumo30s}</p>
        </div>

        {/* Modos de explicação */}
        <div className="p-4 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium text-muted-foreground">Nível de explicação</span>
          </div>
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Selecionar nível de explicação">
            {modos.map(m => (
              <button
                key={m.id}
                onClick={() => setModo(m.id)}
                className={`flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  modo === m.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary/30 text-foreground hover:border-primary/50"
                }`}
                aria-pressed={modo === m.id}
              >
                <span aria-hidden>{m.icon}</span>
                {m.label}
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-border/40 bg-secondary/10 p-5">
            <p className="text-sm leading-7">{explicacaoAtual}</p>
          </div>
        </div>
      </Card>

      {/* O que mudou hoje */}
      {caso.mudancasHoje.length > 0 && (
        <Card className="border-sky-500/20 bg-sky-500/5 p-5">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-sky-400" aria-hidden />
            <h3 className="font-bold text-sky-300">O que mudou hoje</h3>
          </div>
          <ul className="space-y-2" role="list">
            {caso.mudancasHoje.map((m, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className="mt-1 h-2 w-2 flex-none rounded-full bg-sky-400" aria-hidden />
                {m}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* Fatos vs Disputa */}
          <Card className="border-border/60 p-6">
            <h3 className="mb-4 flex items-center gap-2 font-bold">
              <Scale className="h-5 w-5 text-primary" aria-hidden />
              O que é fato vs o que é disputa
            </h3>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  Fatos confirmados
                </div>
                <ul className="space-y-2" role="list">
                  {caso.fatosConfirmados.map((f, i) => (
                    <li key={i} className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs leading-5">
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-400">
                  <HelpCircle className="h-4 w-4" aria-hidden />
                  Em investigação
                </div>
                <ul className="space-y-2" role="list">
                  {caso.emInvestigacao.map((f, i) => (
                    <li key={i} className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5">
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-rose-400">
                  <MessageSquare className="h-4 w-4" aria-hidden />
                  Narrativas políticas
                </div>
                <ul className="space-y-2" role="list">
                  {caso.narrativasPoliticas.map((f, i) => (
                    <li key={i} className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-xs leading-5 italic">
                      "{f}"
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>

          {/* Timeline */}
          <Card className="border-border/60 p-6">
            <h3 className="mb-5 flex items-center gap-2 font-bold">
              <Clock className="h-5 w-5 text-primary" aria-hidden />
              Linha do tempo
            </h3>
            <ol className="relative border-l border-border/60 pl-6 space-y-0" aria-label="Linha do tempo do caso">
              {caso.timeline.map((evento, i) => {
                const te = tipoEvento(evento.tipo);
                const isOpen = timelineExpanded === i;
                return (
                  <li key={i} className="mb-0 pb-6 last:pb-0">
                    <div className="absolute -left-2.5 mt-1.5 h-5 w-5 rounded-full border-2 border-background bg-primary/80 flex items-center justify-center" aria-hidden>
                      <span className="text-xs">{te.icon}</span>
                    </div>
                    <time className="mb-1 block text-xs text-muted-foreground">{evento.data} · {te.label}</time>
                    <button
                      onClick={() => setTimelineExpanded(isOpen ? null : i)}
                      className="group w-full text-left"
                      aria-expanded={isOpen}
                      aria-controls={`timeline-${i}`}
                    >
                      <div className="flex items-center justify-between rounded-lg border border-border/40 bg-secondary/20 p-3 transition hover:border-primary/30 hover:bg-secondary/30">
                        <p className="font-medium text-sm">{evento.titulo}</p>
                        <ChevronDown className={`h-4 w-4 flex-none text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                      </div>
                    </button>
                    {isOpen && (
                      <div id={`timeline-${i}`} className="mt-2 space-y-2 pl-1">
                        <p className="text-sm text-muted-foreground leading-6">{evento.descricao}</p>
                        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
                            <Zap className="h-3.5 w-3.5" aria-hidden />
                            IA explica
                          </div>
                          <p className="text-xs leading-5 text-muted-foreground">{evento.iaExplica}</p>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </Card>

          {/* Votos */}
          {caso.votos.length > 0 && (
            <Card className="border-border/60 p-6">
              <h3 className="mb-4 flex items-center gap-2 font-bold">
                <Gavel className="h-5 w-5 text-primary" aria-hidden />
                Como cada um votou
              </h3>
              <p className="mb-4 text-xs text-muted-foreground">
                Votos registrados oficialmente. Clicar em um voto mostra o que ele significa no contexto do caso.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm" role="table" aria-label="Votação">
                  <thead>
                    <tr className="border-b border-border/40">
                      <th className="pb-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wide">Nome</th>
                      <th className="pb-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wide">Partido/UF</th>
                      <th className="pb-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wide">Voto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {caso.votos.map((v, i) => {
                      const vc = votoConfig(v.voto);
                      return (
                        <tr key={i}>
                          <td className="py-3 font-medium">{v.nome}</td>
                          <td className="py-3 text-muted-foreground">{v.partido}/{v.uf}</td>
                          <td className="py-3">
                            <div>
                              <Badge variant="outline" className={`${vc.color} text-xs`}>{vc.label}</Badge>
                              {v.descricaoVoto && (
                                <p className="mt-1 text-xs text-muted-foreground">{v.descricaoVoto}</p>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs">
                <Zap className="mb-1 inline mr-1 h-3.5 w-3.5 text-primary" aria-hidden />
                <strong>IA explica:</strong> Um voto "sim" ou "não" em uma CPI ou votação legislativa não significa culpa ou inocência — significa apenas posição sobre aquela decisão específica (ex: abrir investigação, aprovar relatório, etc.).
              </div>
            </Card>
          )}

          {/* Mapa de envolvidos */}
          <Card className="border-border/60 p-6">
            <h3 className="mb-4 flex items-center gap-2 font-bold">
              <Network className="h-5 w-5 text-primary" aria-hidden />
              Mapa de conexões e envolvidos
            </h3>
            
            <div className="mb-6">
              <ConnectionGraph envolvidos={caso.envolvidos} tituloCaso={caso.titulo} />
            </div>

            <div className="space-y-3">
              {caso.envolvidos.map((e, i) => (
                <div key={i} className="rounded-xl border border-border/40 bg-secondary/10 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{e.nome}</span>
                        <Badge variant="outline" className="text-xs">{e.tipo === "pessoa" ? "👤 Pessoa" : e.tipo === "empresa" ? "🏢 Empresa" : "🏛️ Órgão"}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{e.papel}</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <Badge variant="outline" className={`text-xs ${evidenciaConfig(e.nivelEvidencia)}`}>
                        {e.nivelEvidencia === "confirmado" ? "Confirmado em documento" : e.nivelEvidencia === "investigado" ? "Em investigação" : "Citado sem confirmação"}
                      </Badge>
                      <p className="mt-1 text-xs text-muted-foreground">Fonte: {e.fonte}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Documentos */}
          {caso.documentos.length > 0 && (
            <Card className="border-border/60 p-4 sm:p-6">
              <h3 className="mb-4 flex items-center gap-2 font-bold">
                <FileText className="h-5 w-5 text-primary" aria-hidden />
                Documentos e provas
              </h3>
              <div className="space-y-3">
                {caso.documentos.map((d, i) => (
                  <div key={i} className="rounded-xl border border-border/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-medium">{d.titulo}</p>
                        <p className="text-xs text-muted-foreground">{d.tipo} · {d.data}</p>
                        <div className="mt-2 rounded-lg border border-primary/20 bg-primary/5 p-2">
                          <p className="text-xs">
                            <Zap className="inline mr-1 h-3 w-3 text-primary" aria-hidden />
                            {d.resumoIA}
                          </p>
                        </div>
                      </div>
                      {d.url && (
                        <a
                          href={safeHref(d.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex h-11 w-11 flex-none items-center justify-center rounded-lg border border-border/50 transition hover:border-primary/50 hover:text-primary"
                          aria-label={`Abrir documento: ${d.titulo}`}
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <EngagementPanel targetType="scandal" targetId={caso.id} />

        </div>

        {/* Sidebar: Glossário + Chat */}
        <aside className="space-y-5">
          {/* Chat IA */}
          <Card className="border-primary/20 bg-primary/5 p-5">
            <div className="mb-3 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-primary" aria-hidden />
              <h3 className="font-bold">Pergunte sobre o caso</h3>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">Exemplos: "Quem são os envolvidos?" · "O que já foi comprovado?" · "Isso acabou?"</p>
            <div className="mb-3 space-y-3 max-h-48 overflow-y-auto" role="log" aria-live="polite" aria-label="Histórico de perguntas">
              {chatHistory.map((c, i) => (
                <div key={i}>
                  <p className="text-xs font-medium text-primary">Você: {c.q}</p>
                  <p className="mt-1 rounded-lg bg-secondary/40 p-2 text-xs leading-5">{c.a}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleChat()}
                placeholder="Digite sua pergunta..."
                className="min-h-11 flex-1 rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                aria-label="Campo de pergunta sobre o caso"
              />
              <button
                onClick={handleChat}
                disabled={!chatInput.trim()}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/80 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="Enviar pergunta"
              >
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </Card>

          {/* Tradução da política / Glossário */}
          <Card className="border-border/60 p-5">
            <button
              onClick={() => setGlossarioAberto(!glossarioAberto)}
              className="flex w-full items-center justify-between text-left"
              aria-expanded={glossarioAberto}
            >
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" aria-hidden />
                <h3 className="font-bold">Tradução da política</h3>
              </div>
              <ChevronDown className={`h-4 w-4 transition-transform ${glossarioAberto ? "rotate-180" : ""}`} aria-hidden />
            </button>
            <p className="mt-1 text-xs text-muted-foreground">Termos técnicos explicados em linguagem simples</p>
            {glossarioAberto && (
              <dl className="mt-4 space-y-3">
                {Object.entries(caso.glossario).map(([termo, def]) => (
                  <div key={termo} className="rounded-lg border border-border/30 p-3">
                    <dt className="text-sm font-semibold text-primary">{termo}</dt>
                    <dd className="mt-1 text-xs text-muted-foreground">{def}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>

          {/* Orgãos envolvidos */}
          <Card className="border-border/60 p-5">
            <div className="mb-3 flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" aria-hidden />
              <h3 className="font-bold text-sm">Órgãos envolvidos</h3>
            </div>
            <ul className="space-y-1.5" role="list">
              {caso.orgaosEnvolvidos.map(o => (
                <li key={o} className="flex items-center gap-2 rounded-lg border border-border/30 bg-secondary/10 px-3 py-2 text-sm">
                  <span className="h-2 w-2 rounded-full bg-primary/60" aria-hidden />
                  {o}
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function Escandalos() {
  const navigate = useNavigate();
  const { id } = useParams<{ id?: string }>();
  const [scandals, setScandals] = useState<Escandalo[]>([]);
  const [loading, setLoading] = useState(true);
  const [casoSelecionado, setCasoSelecionado] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [viewMode, setViewMode] = useState<"all" | "dossiers" | "monitoring">("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [linkedOnly, setLinkedOnly] = useState(false);
  const [periodFilter, setPeriodFilter] = useState("all");
  const [sortFilter, setSortFilter] = useState("newest");
  const [monitoramento, setMonitoramento] = useState<Array<{title:string;link:string;source:string;relatedSources?: string[];relatedLinks?: string[];publishedAt:string|null;confirmation:string;entities?: Array<{name:string;type:string}>;investigationLinks?: string[];officialSearches?: Array<{source:string;url:string;type:string}>;timeline?: Array<{event:string;at:string;source:string}>;politicianLinks?: Array<{id:number;slug:string;name:string;office:string|null;confidence:string}>}>>([]);
  const [monitoramentoColeta, setMonitoramentoColeta] = useState<string | null>(null);
  const [monitoramentoCarregando, setMonitoramentoCarregando] = useState(true);
  const [monitoramentoErro, setMonitoramentoErro] = useState(false);
  const [monitoramentoStatus, setMonitoramentoStatus] = useState<MonitoramentoStatus | null>(null);
  const [monitoramentoReloadKey, setMonitoramentoReloadKey] = useState(0);
  const [monitoramentoSelecionado, setMonitoramentoSelecionado] = useState<typeof monitoramento[number] | null>(null);
  const [monitoramentoLimite, setMonitoramentoLimite] = useState(12);
  const [scandalsErro, setScandalsErro] = useState(false);
  const [coberturaDossies, setCoberturaDossies] = useState<CoberturaBase | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setScandalsErro(false);
    fetch("/api/scandals", { signal: AbortSignal.timeout(15000) })
      .then(res => { if (res.ok === false) throw new Error(`HTTP ${res.status}`); return res.json(); })
      .then(data => {
        const lista = normalizarListaEscandalos<Escandalo>(data);
        setCoberturaDossies(lista.cobertura);
        setScandals(dedupeEditorialItems(lista.items, (item: Escandalo) => ({ id: item.id, title: item.titulo })));
        setLoading(false);
      })
      .catch(err => {
        console.error("Falha ao carregar escândalos:", err);
        setScandals([]);
        setScandalsErro(true);
        setLoading(false);
      });
  }, [reloadKey]);

  useEffect(() => {
    // Timeout explícito por requisição e reconsulta limitada enquanto o
    // servidor declara coleta em andamento: "carregando" só enquanto há
    // requisição viva ou reconsulta pendente dentro do teto.
    const controller = new AbortController();
    let timer: number | undefined;
    let reconsultas = 0;
    setMonitoramentoCarregando(true);
    setMonitoramentoErro(false);
    const consultar = () => {
      fetchMonitoramento<typeof monitoramento[number]>(controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          setMonitoramento(dedupeEditorialItems(data.items, (item) => ({ link: item.link, title: item.title })));
          setMonitoramentoColeta(data.collectedAt);
          setMonitoramentoStatus(data.status);
          if (deveReconsultarMonitoramento(data, reconsultas)) {
            reconsultas += 1;
            timer = window.setTimeout(consultar, MONITORAMENTO_INTERVALO_RECONSULTA_MS);
          } else {
            setMonitoramentoCarregando(false);
            if (data.status === "indisponivel") setMonitoramentoErro(true);
          }
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setMonitoramento([]);
          setMonitoramentoStatus("indisponivel");
          setMonitoramentoErro(true);
          setMonitoramentoCarregando(false);
        });
    };
    consultar();
    return () => { controller.abort(); if (timer) window.clearTimeout(timer); };
  }, [monitoramentoReloadKey]);

  useEffect(() => {
    if (!id) {
      setCasoSelecionado(null);
      return;
    }

    if (scandals.some((item) => item.id === id)) {
      setCasoSelecionado(id);
    }
  }, [id, scandals]);

  const caso = casoSelecionado ? scandals.find(e => e.id === casoSelecionado) : null;

  useEffect(() => {
    if (!caso || !id) return;
    aplicarSeo(`/escandalos/${id}`, { ...seoCaso({ titulo: caso.titulo }), nomeFolha: caso.titulo });
  }, [caso, id]);

  const filtrados = Array.isArray(scandals) ? scandals.filter(e =>
    matchesThemeSearch([e.titulo, e.subtitulo, e.resumo30s, ...(e.orgaosEnvolvidos ?? []), ...(e.envolvidos ?? []).map((entity) => entity.nome)], busca)
  ) : [];
  const monitoramentoFiltrado = monitoramento.filter((item) =>
    matchesThemeSearch([item.title, item.source, ...(item.entities ?? []).map((entity) => entity.name), ...(item.politicianLinks ?? []).map((politician) => politician.name)], busca) &&
    (sourceFilter === "all" || item.source === sourceFilter) &&
    (!linkedOnly || Boolean(item.politicianLinks?.length)) &&
    (periodFilter === "all" || (item.publishedAt && Date.now() - Date.parse(item.publishedAt) <= Number(periodFilter) * 86400000)),
  );
  const monitoringSources = [...new Set(monitoramento.map((item) => item.source))].sort();
  const sortedMonitoring = [...monitoramentoFiltrado].sort((a, b) => sortFilter === "source" ? a.source.localeCompare(b.source) : (Date.parse(b.publishedAt || "") - Date.parse(a.publishedAt || "")) * (sortFilter === "oldest" ? -1 : 1));
  const monitoramentoVisivel = sortedMonitoring.slice(0, monitoramentoLimite);
  const showDossiers = viewMode !== "monitoring";
  const showMonitoring = viewMode !== "dossiers";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="pt-24 md:pt-28">
        {/* Hero */}
        <section className="border-b border-border/30 bg-gradient-to-b from-rose-950/20 to-background py-12 md:py-16" aria-labelledby="escandalos-heading">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="mb-2 flex items-center gap-2">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-rose-500" aria-hidden />
              <span className="text-xs uppercase tracking-widest text-rose-300">Monitoramento e dossiês com fonte</span>
            </div>
            <h1 id="escandalos-heading" className="mb-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
              Casos e dossiês
            </h1>
            <p className="max-w-2xl text-lg text-muted-foreground">
              Dossiês com vínculo documentado ficam separados das matérias em monitoramento.
              Monitoramento é descoberta jornalística aguardando confirmação documental — nunca é acusação.
            </p>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">{PRESUNCAO_INOCENCIA}</p>

            {caso && (
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setCasoSelecionado(null);
                  navigate("/escandalos");
                }}
                aria-label="Voltar para lista de escândalos"
              >
                ← Todos os casos
              </Button>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-12">
          {loading ? (
             <div className="py-20 text-center text-muted-foreground">Carregando dossiês de investigação...</div>
          ) : !caso ? (
            <>
              {/* Busca */}
              <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative w-full sm:max-w-md sm:flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    value={busca}
                    onChange={e => { setBusca(e.target.value); setMonitoramentoLimite(12); }}
                    placeholder="Buscar tema: INSS, mensalão, Banco Master, Lava Jato…"
                    className="min-h-11 w-full rounded-xl border border-border bg-secondary/30 pl-9 pr-4 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-primary"
                    aria-label="Buscar escândalos"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="max-w-full whitespace-normal text-left">{scandalsErro || coberturaDossies?.estado === "coleta_indisponivel" ? "dossiês indisponíveis" : coberturaDossies?.estado === "base_vazia" ? "dossiês: sem coleta confirmada ainda" : busca && filtrados.length === 0 ? `0 dossiê(s) para a busca (de ${scandals.length} na base)` : `${filtrados.length} dossiê(s) com vínculo documentado`}</Badge>
                  <Badge variant="outline" className="max-w-full whitespace-normal border-amber-500/40 text-left text-amber-200">
                    {monitoramentoCarregando ? "monitoramento: carregando…" : monitoramentoErro ? "monitoramento indisponível" : monitoramentoStatus === "vazio" && monitoramento.length === 0 ? "monitoramento: coleta sem matérias ainda" : monitoramentoFiltrado.length === 0 && monitoramento.length > 0 ? `0 em monitoramento neste filtro (de ${monitoramento.length} na coleta)` : monitoramentoStatus === "desatualizado" ? `${monitoramentoFiltrado.length} em monitoramento (última coleta, atualizando)` : `${monitoramentoFiltrado.length} em monitoramento (sem confirmação)`}
                  </Badge>
                </div>
              </div>
              <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Tipo de registro">
                {([["all", "Todos"], ["dossiers", "Dossiês com vínculo documentado"], ["monitoring", "Monitoramento (não confirmado)"]] as const).map(([value, label]) => (
                  <Button key={value} type="button" size="sm" aria-pressed={viewMode === value} variant={viewMode === value ? "default" : "outline"} onClick={() => setViewMode(value)}>{label}</Button>
                ))}
              </div>
              <div className="mb-6 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center">
                <label className="flex flex-col gap-1 text-sm text-muted-foreground sm:flex-row sm:items-center sm:gap-2" htmlFor="escandalos-veiculo">Veículo
                  <select id="escandalos-veiculo" value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)} className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground sm:w-auto">
                    <option value="all">Todos</option>{monitoringSources.map((source) => <option key={source} value={source}>{source}</option>)}
                  </select>
                </label>
                <label className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" className="h-5 w-5" checked={linkedOnly} onChange={(event) => setLinkedOnly(event.target.checked)} /> Só com político relacionado</label>
                <label className="flex flex-col gap-1 text-sm text-muted-foreground sm:flex-row sm:items-center sm:gap-2" htmlFor="escandalos-periodo">Período
                  <select id="escandalos-periodo" value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)} className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground sm:w-auto"><option value="all">Todo o histórico</option><option value="1">Últimas 24 horas</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option></select>
                </label>
                <label className="flex flex-col gap-1 text-sm text-muted-foreground sm:flex-row sm:items-center sm:gap-2" htmlFor="escandalos-ordenar">Ordenar
                  <select id="escandalos-ordenar" value={sortFilter} onChange={(event) => setSortFilter(event.target.value)} className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground sm:w-auto"><option value="newest">Mais recentes</option><option value="oldest">Mais antigas</option><option value="source">Por veículo</option></select>
                </label>
              </div>

              {/* Cards de casos */}
              {showDossiers && <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filtrados.map(e => {
                  const st = statusConfig(e.status);
                  return (
                    <button
                      key={e.id}
                      onClick={() => {
                        setCasoSelecionado(e.id);
                        navigate(`/escandalos/${e.id}`);
                      }}
                      className="group rounded-2xl border border-border/60 bg-card/80 p-4 sm:p-6 text-left transition hover:border-rose-500/40 hover:shadow-lg hover:shadow-rose-900/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      aria-label={`Ver dossiê: ${e.titulo}`}
                    >
                      <div className="mb-3 flex flex-wrap items-start justify-between gap-2 sm:gap-3">
                        <Badge variant="outline" className={`${st.color} flex items-center gap-1.5 text-xs`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden />
                          {st.label}
                        </Badge>
                        <span className="text-xs text-muted-foreground">Atualizado em {e.ultimaAtualizacao || "data não informada"}</span>
                      </div>

                      <h2 className="mb-1 text-lg font-bold group-hover:text-rose-300 transition-colors">{e.titulo}</h2>
                      <p className="mb-3 text-sm text-muted-foreground">{e.subtitulo}</p>
                      <p className="mb-4 text-sm leading-6 text-muted-foreground line-clamp-3">{e.resumo30s}</p>

                      <div className="mb-4 flex flex-wrap gap-2">
                        <div className="flex items-center gap-1.5 rounded-full border border-border/40 bg-secondary/20 px-3 py-1 text-xs">
                          <DollarSign className="h-3 w-3 text-amber-400" aria-hidden />
                          {e.valorEnvolvido}
                        </div>
                        <div className="flex items-center gap-1.5 rounded-full border border-border/40 bg-secondary/20 px-3 py-1 text-xs">
                          <Users className="h-3 w-3 text-sky-400" aria-hidden />
                          {e.envolvidos.length} envolvidos
                        </div>
                        <div className="flex items-center gap-1.5 rounded-full border border-border/40 bg-secondary/20 px-3 py-1 text-xs">
                          <Clock className="h-3 w-3 text-primary/60" aria-hidden />
                          {e.timeline.length} marcos
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1">
                          {e.orgaosEnvolvidos.slice(0, 2).map(o => (
                            <span key={o} className="rounded-full bg-secondary/30 px-2 py-0.5 text-xs text-muted-foreground">{o}</span>
                          ))}
                          {e.orgaosEnvolvidos.length > 2 && (
                            <span className="rounded-full bg-secondary/30 px-2 py-0.5 text-xs text-muted-foreground">+{e.orgaosEnvolvidos.length - 2}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-xs font-medium text-rose-400 group-hover:gap-2 transition-all">
                          Ver dossiê <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>}

              {showDossiers && filtrados.length === 0 && (
                <Card className="p-8 text-center text-muted-foreground">
                  <Info className="mx-auto mb-3 h-10 w-10 opacity-30" aria-hidden />
                  {scandalsErro || coberturaDossies?.estado === "coleta_indisponivel"
                    ? "Não foi possível carregar os dossiês agora: a consulta falhou. Isso não significa que não existam casos."
                    : coberturaDossies?.estado === "base_vazia"
                      ? <>{coberturaDossies.explicacao}{monitoramentoFiltrado.length ? " Há matérias em monitoramento abaixo, ainda sem confirmação — monitoramento não é dossiê nem acusação." : ""}</>
                      : busca
                        ? `Nenhum dossiê com vínculo documentado encontrado para "${busca}" — zero só desta busca, de ${scandals.length} registro(s) na base. Limpe a busca para ver a base.`
                        : monitoramentoFiltrado.length
                          ? "Nenhum dossiê com vínculo documentado nesta edição. Há matérias em monitoramento abaixo, ainda sem confirmação."
                          : "Nenhum dossiê com vínculo político documentado está disponível nesta edição."}
                  {scandalsErro && (
                    <Button type="button" variant="outline" className="mt-4" onClick={() => setReloadKey((key) => key + 1)}>Tentar novamente</Button>
                  )}
                </Card>
              )}

              {showMonitoring && monitoramentoCarregando && monitoramentoFiltrado.length === 0 && <Card className="mt-10 p-6 text-muted-foreground">Consultando fontes jornalísticas… Se a coleta estiver em andamento no servidor, esta tela atualiza sozinha por alguns segundos.</Card>}
              {showMonitoring && !monitoramentoCarregando && monitoramentoErro && <Card className="mt-10 flex flex-wrap items-center justify-between gap-4 p-6 text-muted-foreground"><span>Não foi possível consultar as fontes jornalísticas agora. Isso é falha de coleta, não ausência de matérias.</span><Button type="button" variant="outline" onClick={() => setMonitoramentoReloadKey((key) => key + 1)}>Tentar novamente</Button></Card>}
              {showMonitoring && !monitoramentoCarregando && !monitoramentoErro && monitoramentoFiltrado.length === 0 && (
                <Card className="mt-10 flex flex-wrap items-center justify-between gap-4 p-6 text-muted-foreground">
                  <span>{monitoramento.length > 0
                    ? `Nenhuma matéria em monitoramento atende à busca/filtros atuais — zero só do filtro, de ${monitoramento.length} matéria(s) nesta coleta. Limpe a busca e os filtros para ver a coleta inteira.`
                    : monitoramentoStatus === "coletando"
                      ? "A primeira coleta de monitoramento ainda está em andamento no servidor. Tente de novo em instantes."
                      : "A coleta de monitoramento rodou e não retornou matérias ainda — base vazia nesta coleta, não prova de que não exista tema a monitorar. Falta a coleta jornalística retornar matérias e a revisão editorial confirmar documento primário."}</span>
                  {!busca && <Button type="button" variant="outline" onClick={() => setMonitoramentoReloadKey((key) => key + 1)}>Tentar novamente</Button>}
                </Card>
              )}
              {showMonitoring && !monitoramentoCarregando && monitoramentoFiltrado.length > 0 && (
                <section className="mt-10 space-y-4" aria-labelledby="monitoramento-heading">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">Descoberta jornalística</p>
                    <h2 id="monitoramento-heading" className="mt-2 text-2xl font-bold">Casos em monitoramento</h2>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{editorialStageLabel("monitoramento")}. Matérias recentes que podem originar um dossiê após revisão editorial e confirmação documental. Não são acusações nem condenações. {PRESUNCAO_INOCENCIA}</p>
                    {monitoramentoColeta && <p className="mt-2 text-xs text-muted-foreground">{monitoramentoStatus === "desatualizado" ? "Última coleta em" : "Coleta atualizada em"} {formatDateTimeBR(monitoramentoColeta)}{monitoramentoStatus === "desatualizado" ? " — uma nova coleta está em andamento ou falhou; os itens abaixo são da última coleta concluída." : ""}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">Origem da descoberta: GDELT e Google Notícias. A fonte original permanece disponível em cada pré-dossiê.</p>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {monitoramentoVisivel.map((item) => (
                      <button type="button" key={item.link} onClick={() => setMonitoramentoSelecionado(item)} className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-5 text-left transition hover:border-amber-300/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        <p className="text-xs font-semibold uppercase tracking-wide text-amber-200">{item.source} · em monitoramento</p>
                        <p className="mt-1 text-xs text-muted-foreground">Publicado em {item.publishedAt ? formatDateBR(item.publishedAt) : "data não informada"}</p>
                        <h3 className="mt-2 line-clamp-3 text-base font-semibold leading-6">{item.title}</h3>
                        <p className="mt-3 text-xs leading-5 text-muted-foreground">{item.confirmation}</p>
                        <span className="mt-4 inline-block text-sm text-amber-200">Ver pré-dossiê e fonte original ↗</span>
                      </button>
                    ))}
                  </div>
                  {monitoramentoVisivel.length < monitoramentoFiltrado.length && (
                    <Button type="button" variant="outline" onClick={() => setMonitoramentoLimite((value) => value + 12)}>
                      Carregar mais matérias ({monitoramentoFiltrado.length - monitoramentoVisivel.length} restantes)
                    </Button>
                  )}
                </section>
              )}

              {/* Aviso de dados */}
              <div className="mt-8 rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-sm text-amber-200/80">
                <AlertTriangle className="mb-1 inline mr-1.5 h-4 w-4" aria-hidden />
                <strong>Sobre os dados:</strong> Dossiês exigem vínculo documentado; matérias em monitoramento aguardam revisão e confirmação. Informações "em investigação" não configuram condenação. {PRESUNCAO_INOCENCIA}
              </div>
            </>
          ) : (
            <ScandalDossier caseItem={caso as any} />
          )}
        </section>
      </main>
      <Dialog open={Boolean(monitoramentoSelecionado)} onOpenChange={(open) => !open && setMonitoramentoSelecionado(null)}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto border-border bg-background">
          <DialogHeader>
            <DialogTitle>{monitoramentoSelecionado?.title || "Pré-dossiê em monitoramento"}</DialogTitle>
            <DialogDescription>Registro de descoberta jornalística em monitoramento. Não é acusação nem confirmação judicial. {PRESUNCAO_INOCENCIA}</DialogDescription>
          </DialogHeader>
          {monitoramentoSelecionado && (
            <div className="space-y-5 text-base leading-7">
              <p><strong>Status editorial:</strong> {editorialStageLabel("monitoramento")}</p>
              <p><strong>Publicado em:</strong> {monitoramentoSelecionado.publishedAt ? formatDateTimeBR(monitoramentoSelecionado.publishedAt) : "data não informada"}</p>
              <p><strong>Fonte:</strong> {monitoramentoSelecionado.source}{monitoramentoSelecionado.relatedSources && monitoramentoSelecionado.relatedSources.length > 1 ? ` + ${monitoramentoSelecionado.relatedSources.length - 1} fonte(s) relacionada(s)` : ""}</p>
              {monitoramentoSelecionado.relatedLinks && monitoramentoSelecionado.relatedLinks.length > 1 && (
                <div className="rounded-xl border border-border bg-secondary/20 p-4">
                  <h3 className="font-semibold">Fontes que trataram o mesmo caso</h3>
                  <ul className="mt-2 space-y-2 text-sm">
                    {monitoramentoSelecionado.relatedLinks.map((link, index) => <li key={link}><a href={safeHref(link)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-primary underline">Fonte {index + 1} ↗</a></li>)}
                  </ul>
                </div>
              )}
              <p>{monitoramentoSelecionado.confirmation}</p>
              <div className="rounded-xl border border-border bg-secondary/20 p-4">
                <h3 className="font-semibold">Políticos relacionados</h3>
                {monitoramentoSelecionado.politicianLinks?.length ? (
                  <ul className="mt-2 space-y-2">
                    {monitoramentoSelecionado.politicianLinks.map((politician) => (
                      <li key={politician.id}>
                        <Link className="inline-flex min-h-11 items-center text-primary underline" to={`/politicos/${politician.slug}`} onClick={() => setMonitoramentoSelecionado(null)}>
                          {politician.name}
                        </Link>
                        {politician.office ? ` · ${politician.office}` : ""}
                        <span className="ml-2 text-xs text-muted-foreground">({politician.confidence})</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-muted-foreground">Nenhuma correspondência segura encontrada. A associação aguarda revisão.</p>}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><h3 className="font-semibold">Entidades encontradas</h3><p className="mt-2 text-sm text-muted-foreground">{monitoramentoSelecionado.entities?.length ? monitoramentoSelecionado.entities.map((entity) => `${entity.name} (${entity.type})`).join(", ") : "Nenhuma entidade segura extraída."}</p></div>
                <div><h3 className="font-semibold">Fontes oficiais relacionadas</h3><p className="mt-2 text-sm text-muted-foreground">{monitoramentoSelecionado.investigationLinks?.length ? `${monitoramentoSelecionado.investigationLinks.length} link(s) oficial(is) encontrado(s).` : "Nenhum link oficial encontrado na matéria."}</p></div>
              </div>
              {monitoramentoSelecionado.officialSearches?.length ? <div><h3 className="font-semibold">Pesquisar documentos oficiais</h3><div className="mt-2 flex flex-wrap gap-2">{monitoramentoSelecionado.officialSearches.map((search) => <a key={search.source} href={safeHref(search.url)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 py-2 text-sm text-primary hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{search.source} ↗</a>)}</div><p className="mt-2 text-xs text-muted-foreground">São buscas sugeridas; os resultados ainda não são evidência confirmada.</p></div> : null}
              <div><h3 className="font-semibold">Histórico da coleta</h3><ul className="mt-2 space-y-1 text-sm text-muted-foreground">{(monitoramentoSelecionado.timeline || []).map((event) => <li key={`${event.event}-${event.at}`}>{event.event} · {formatDateTimeBR(event.at)}</li>)}</ul></div>
              <div className="rounded-xl border border-border bg-secondary/20 p-4">
                <h3 className="font-semibold">Próximas verificações</h3>
                <p className="mt-2 text-muted-foreground">Identificar pessoas, processos e documentos oficiais antes de criar um dossiê confirmado.</p>
              </div>
              <a href={safeHref(monitoramentoSelecionado.link)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-primary underline">Abrir matéria original <ExternalLink className="h-4 w-4" /></a>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

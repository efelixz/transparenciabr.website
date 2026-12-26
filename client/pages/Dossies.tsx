import { formatDateTimeBR } from "@/lib/format";
import { useEffect, useState } from "react";
import { FileDown, FileText, Send } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { dedupeEditorialItems, PRESUNCAO_INOCENCIA } from "@/lib/editorial";

type Section = { heading: string; paragraphs: string[] };
type Dossier = { id: number; title: string; payloadSha256: string; pdfSha256: string; createdAt: string };
type Analysis = { auditor: { findings: { text: string }[]; recordsReviewed: number }; juridico: { sections: Section[]; reviewNotice: string }; internacional: { notice: string }; limitApplied: boolean };

export default function Dossies() {
  const [items, setItems] = useState<Dossier[]>([]);
  const [status, setStatus] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [title, setTitle] = useState("");
  const [sourcesText, setSourcesText] = useState("");
  const [period, setPeriod] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [channel, setChannel] = useState<Record<number, "email" | "whatsapp">>({});
  const [recipient, setRecipient] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  async function load() {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await fetch("/api/dossies");
      if (response.status === 401 || response.status === 403) { setForbidden(true); return; }
      if (response.ok === false) { setLoadError(true); setStatus("Não foi possível listar os dossiês."); return; }
      const body = await response.json();
      setItems(dedupeEditorialItems(Array.isArray(body.items) ? body.items : [], (item: Dossier) => ({ id: String(item.id), title: item.title })));
    } catch {
      setLoadError(true);
      setStatus("Não foi possível listar os dossiês.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function analyze() {
    setStatus("Analisando registros importados…");
    const response = await fetch("/api/agentes/analise", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(period ? { period } : {}) });
    if (!response.ok) { setStatus("Não foi possível executar a análise."); return; }
    const body = (await response.json()) as Analysis;
    setAnalysis(body);
    setStatus(`${body.auditor.findings.length} alerta(s) em ${body.auditor.recordsReviewed} registro(s).`);
  }

  async function createDossier() {
    if (!analysis) return;
    const sections = [...analysis.juridico.sections, { heading: "Referências internacionais", paragraphs: [analysis.internacional.notice] }];
    // Fontes são registradas explicitamente pelo revisor; nunca presumidas.
    // Sem fonte, a minuta não deve ser tratada nem enviada como dossiê confirmado.
    const sources = sourcesText.split("\n").map((line) => line.trim()).filter(Boolean);
    if (sources.length === 0) {
      setStatus("Registre ao menos uma fonte (URL oficial ou documento) antes de gerar o dossiê. Sem fonte, não há dossiê confirmado.");
      return;
    }
    const response = await fetch("/api/dossies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title || "Dossiê de remunerações", sections, sources }) });
    if (!response.ok) { setStatus("Não foi possível gerar o dossiê. Confira o título e as seções."); return; }
    setStatus("Dossiê gerado.");
    setTitle("");
    await load();
  }

  async function dispatch(id: number) {
    const to = recipient[id]?.trim() ?? "";
    const response = await fetch(`/api/dossies/${id}/envios`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel: channel[id] ?? "email", to }) });
    const body = await response.json();
    setStatus(response.ok || response.status === 202 ? `${body.status}: ${body.detail}` : body.error || "Falha no envio.");
  }

  if (forbidden) {
    return (
      <div className="min-h-screen bg-background text-foreground"><Header />
        <main id="main-content" className="mx-auto max-w-3xl px-4 pb-16 pt-24 md:pt-28"><Card className="p-5 sm:p-8">Esta área é restrita a administradores. Entre com uma conta administrativa.</Card></main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-6xl px-4 pb-16 pt-24 md:px-6 md:pt-28">
        <div className="mb-8">
          <div className="mb-3 flex items-center gap-2 text-sm text-primary"><FileText className="h-4 w-4" />Área administrativa</div>
          <h1 className="text-3xl font-bold md:text-4xl">Dossiês em PDF</h1>
          <p className="mt-3 max-w-3xl text-muted-foreground">
            Gera um PDF com hash SHA-256 a partir da análise dos registros importados. Revise o texto antes de enviar: a minuta é gerada por regras, não substitui parecer jurídico e não transforma monitoramento ou investigação em acusação. {PRESUNCAO_INOCENCIA}
          </p>
        </div>

        <section className="mb-10 space-y-4">
          <h2 className="text-xl font-semibold">1. Analisar e gerar</h2>
          <div className="flex flex-wrap items-end gap-3">
            <label className="block w-full text-sm font-medium sm:w-auto" htmlFor="dossie-periodo">Período AAAA-MM (opcional)<input id="dossie-periodo" className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3 py-2 sm:w-auto" placeholder="AAAA-MM" value={period} maxLength={7} onChange={(event) => setPeriod(event.target.value.trim())} /></label>
            <Button type="button" variant="outline" onClick={analyze}>Executar análise</Button>
          </div>
          {analysis && (
            <Card className="p-5">
              <p className="text-sm text-muted-foreground">{analysis.juridico.reviewNotice}</p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                {analysis.auditor.findings.slice(0, 20).map((finding, index) => <li key={index}>{finding.text}</li>)}
              </ul>
              {analysis.limitApplied && <p className="mt-3 text-sm text-muted-foreground">A análise considerou os 500 registros mais recentes.</p>}
              <div className="mt-4 flex flex-wrap gap-3">
                <label className="block w-full text-sm font-medium sm:w-auto" htmlFor="dossie-titulo">Título do dossiê<input id="dossie-titulo" className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3 py-2 sm:w-auto" placeholder="Título do dossiê" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} /></label>
                <label className="block w-full max-w-xl text-sm font-medium" htmlFor="dossie-fontes">Fontes do dossiê, uma URL por linha (obrigatório)</label>
                <textarea id="dossie-fontes" className="min-h-11 w-full max-w-xl rounded-md border bg-background px-3 py-2 text-sm" placeholder="Fontes (uma URL oficial ou documento por linha) — obrigatório" value={sourcesText} onChange={(event) => setSourcesText(event.target.value)} rows={3} />
                <Button type="button" onClick={createDossier}>Gerar PDF</Button>
              </div>
            </Card>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold">2. Dossiês gerados</h2>
          {loading && <p role="status" className="text-muted-foreground">Carregando dossiês gerados…</p>}
          {!loading && loadError && (
            <p role="alert" className="text-muted-foreground">
              Não foi possível listar os dossiês agora.{" "}
              <Button type="button" variant="outline" onClick={() => void load()}>Tentar novamente</Button>
            </p>
          )}
          {!loading && !loadError && items.length === 0 && <p className="text-muted-foreground">Nenhum dossiê gerado ainda.</p>}
          {items.map((item) => (
            <Card key={item.id} className="p-5">
              <p className="font-semibold">{item.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">Minuta administrativa gerada a partir de registros importados — não é, por si só, dossiê confirmado de escândalo nem acusação.</p>
              <p className="mt-1 break-all text-xs text-muted-foreground">SHA-256 do PDF: {item.pdfSha256}</p>
              <p className="text-xs text-muted-foreground">Criado em {formatDateTimeBR(item.createdAt)}</p>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <a className="inline-flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" href={`/api/dossies/${item.id}/pdf`}><FileDown className="h-4 w-4" />Baixar PDF</a>
                <label className="block w-full text-sm font-medium sm:w-auto" htmlFor={`dossie-canal-${item.id}`}>Canal de envio<select id={`dossie-canal-${item.id}`} aria-label={`Canal de envio do dossiê ${item.title}`} className="mt-1 block min-h-11 w-full rounded-md border bg-background px-2 py-2 text-sm sm:w-auto" value={channel[item.id] ?? "email"} onChange={(event) => setChannel({ ...channel, [item.id]: event.target.value as "email" | "whatsapp" })}>
                  <option value="email">E-mail</option>
                  <option value="whatsapp">WhatsApp</option>
                </select></label>
                <label className="block w-full text-sm font-medium sm:flex-1 sm:w-auto" htmlFor={`dossie-destinatario-${item.id}`}>Destinatário<input id={`dossie-destinatario-${item.id}`} className="mt-1 block min-h-11 w-full min-w-0 rounded-md border bg-background px-3 py-2 text-sm sm:min-w-64" placeholder={(channel[item.id] ?? "email") === "email" ? "destinatario@exemplo.org" : "+5511999998888"} value={recipient[item.id] ?? ""} onChange={(event) => setRecipient({ ...recipient, [item.id]: event.target.value })} /></label>
                <Button type="button" variant="outline" onClick={() => dispatch(item.id)}><Send className="mr-2 h-4 w-4" />Enviar</Button>
              </div>
            </Card>
          ))}
        </section>

        <p role="status" aria-live="polite" className="mt-8 text-sm text-muted-foreground">{status}</p>
      </main>
    </div>
  );
}

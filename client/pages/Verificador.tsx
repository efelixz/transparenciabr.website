import { safeHref } from "@shared/safe-url";
import { useState, useRef } from "react";
import Header from "@/components/Header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Info,
  FileText,
} from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

interface VerificacaoResultado {
  tipo: "materia" | "politico" | "indicador" | "nao_encontrado";
  titulo: string;
  status: "CONFIRMADO" | "PARCIAL" | "NAO_ENCONTRADO" | "INDISPONIVEL";
  resumo: string;
  detalhe: string;
  fontes: Array<{ nome: string; url: string | null; desc: string }>;
  metadados?: Record<string, string | null>;
  alertas?: string[];
  verificadoEm: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function statusIcon(status: VerificacaoResultado["status"]) {
  switch (status) {
    case "CONFIRMADO":
      return <CheckCircle2 className="h-6 w-6 text-emerald-400" aria-hidden />;
    case "PARCIAL":
      return <AlertTriangle className="h-6 w-6 text-amber-400" aria-hidden />;
    case "NAO_ENCONTRADO":
      return <XCircle className="h-6 w-6 text-rose-400" aria-hidden />;
    default:
      return <Info className="h-6 w-6 text-muted-foreground" aria-hidden />;
  }
}

function statusColor(status: VerificacaoResultado["status"]) {
  switch (status) {
    case "CONFIRMADO": return "border-emerald-500/30 bg-emerald-500/10";
    case "PARCIAL": return "border-amber-500/30 bg-amber-500/10";
    case "NAO_ENCONTRADO": return "border-rose-500/30 bg-rose-500/10";
    default: return "border-border bg-secondary/20";
  }
}

export function statusLabel(status: VerificacaoResultado["status"]) {
  switch (status) {
    case "CONFIRMADO": return "Registro localizado na fonte";
    case "PARCIAL": return "Informação parcial";
    case "NAO_ENCONTRADO": return "Não localizado nas bases consultadas";
    default: return "Consulta indisponível";
  }
}

// ─── Sugestões ───────────────────────────────────────────────────────────────

const SUGESTOES = [
  { label: "PEC 45/2019 — Reforma tributária", query: "PEC 45/2019" },
  { label: "PL 2630/2020 — Lei das Fake News", query: "PL 2630/2020" },
  { label: "Deputado Arthur Lira", query: "Arthur Lira" },
  { label: "Senador Rodrigo Pacheco", query: "Rodrigo Pacheco" },
  { label: "IPCA — Inflação", query: "IPCA" },
  { label: "Selic — Taxa de juros", query: "SELIC" },
];

// ─── Verificação client-side via APIs do servidor ────────────────────────────

export async function verificarQuery(query: string): Promise<VerificacaoResultado> {
  const q = query.trim();
  const now = new Date().toLocaleString("pt-BR");

  // 1. Detecta padrão de matéria — PL, PEC, MP, PDL, PLP, ADO, etc.
  const materiaMatch = q.match(/^(PL|PEC|PLP|MP|PDL|PDS|ADO|MSC|INC)\s*[- ]?\s*(\d+)\s*[/\\]\s*(\d{4})/i);
  if (materiaMatch) {
    const sigla = materiaMatch[1].toUpperCase();
    const numero = materiaMatch[2];
    const ano = materiaMatch[3];
    const codigo = `${sigla} ${numero}/${ano}`;

    let camaraFailed = false;
    let senadoFailed = false;
    try {
      // Tenta API Câmara
      const camaraUrl = `https://dadosabertos.camara.leg.br/api/v2/proposicoes?siglaTipo=${sigla}&numero=${numero}&ano=${ano}&ordem=id&ordenarPor=id`;
      const camaraResp = await fetch(camaraUrl);
      if (!camaraResp.ok) camaraFailed = true;
      const camaraData = camaraResp.ok ? await camaraResp.json() : null;
      const camaraItem = camaraData?.dados?.[0];
      const camaraCount = Array.isArray(camaraData?.dados) ? camaraData.dados.length : 0;

      if (camaraItem) {
        // Busca detalhes
        const detailResp = await fetch(`https://dadosabertos.camara.leg.br/api/v2/proposicoes/${camaraItem.id}`);
        const detail = detailResp.ok ? (await detailResp.json())?.dados : null;

        return {
          tipo: "materia",
          titulo: codigo,
          status: camaraCount > 1 ? "PARCIAL" : "CONFIRMADO",
          resumo: detail?.ementa || camaraItem.ementa || `${codigo} localizado na base da Câmara dos Deputados.`,
          alertas: camaraCount > 1 ? [`A Câmara retornou ${camaraCount} registros para este código; mostrando o primeiro. Confira o código exato na fonte.`] : [],
          detalhe: [
            detail?.ementaDetalhada || detail?.ementa || "",
            detail?.statusProposicao?.descricaoSituacao
              ? `\n\nSituação atual: ${detail.statusProposicao.descricaoSituacao}`
              : "",
            detail?.statusProposicao?.descricaoTramitacao
              ? `\nTramitação: ${detail.statusProposicao.descricaoTramitacao}`
              : "",
          ].join("").trim() || "Detalhes disponíveis na fonte oficial.",
          fontes: [
            {
              nome: "Câmara dos Deputados — API Oficial",
              url: `https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${camaraItem.id}`,
              desc: "Dados abertos da Câmara (dadosabertos.camara.leg.br)",
            },
          ],
          metadados: {
            "Código": codigo,
            "Ano": ano,
            "Situação": detail?.statusProposicao?.descricaoSituacao || null,
            "Órgão": detail?.statusProposicao?.siglaOrgao || null,
            "Regime": detail?.regime || null,
            "Autores": detail?.autores?.map((a: { nome: string }) => a.nome).join(", ") || null,
          },
          verificadoEm: now,
        };
      }
    } catch {
      camaraFailed = true; // erro de rede não é "não encontrado": tenta o Senado e, se ele também falhar, INDISPONIVEL
    }

    // Tenta Senado
    try {
      const senadoUrl = `https://legis.senado.leg.br/dadosabertos/materia/pesquisa/lista?sigla=${sigla}&numero=${numero}&ano=${ano}`;
      const senadoResp = await fetch(senadoUrl);
      if (!senadoResp.ok) senadoFailed = true;
      const senadoData = senadoResp.ok ? await senadoResp.json() : null;
      const senadoMaterias = senadoData?.PesquisaBasicaMateria?.Materias?.Materia;
      const senadoItem = Array.isArray(senadoMaterias) ? senadoMaterias[0] : senadoMaterias;

      if (senadoItem) {
        return {
          tipo: "materia",
          titulo: codigo,
          status: "CONFIRMADO",
          resumo: senadoItem.DescricaoSubtipoMateria || senadoItem.EmentaMateria || `${codigo} localizado no Senado Federal.`,
          detalhe: senadoItem.EmentaMateria || "Ementa disponível na fonte oficial.",
          fontes: [
            {
              nome: "Senado Federal — Dados Abertos",
              url: `https://www25.senado.leg.br/web/atividade/materias/-/materia/${senadoItem.CodigoMateria}`,
              desc: "legis.senado.leg.br",
            },
          ],
          metadados: {
            "Código": codigo,
            "Situação": senadoItem.DescricaoSituacaoAtual || null,
            "Ementa": senadoItem.EmentaMateria?.substring(0, 120) || null,
          },
          verificadoEm: now,
        };
      }
    } catch {
      senadoFailed = true;
    }

    if (camaraFailed || senadoFailed) {
      return {
        tipo: "materia",
        titulo: codigo,
        status: "INDISPONIVEL",
        resumo: `Não foi possível consultar ${camaraFailed && senadoFailed ? "a Câmara nem o Senado" : camaraFailed ? "a Câmara" : "o Senado"} agora.`,
        detalhe: "Isso é falha de consulta, não prova de que a matéria não existe. Tente novamente ou confira direto na fonte oficial.",
        fontes: [
          { nome: "Câmara dos Deputados", url: "https://www.camara.leg.br/proposicoesWeb/pesquisaAvancada", desc: "Busca avançada de proposições" },
          { nome: "Senado Federal", url: "https://www25.senado.leg.br/web/atividade/materias", desc: "Sistema de Matérias do Senado" },
        ],
        verificadoEm: now,
      };
    }

    return {
      tipo: "materia",
      titulo: codigo,
      status: "NAO_ENCONTRADO",
      resumo: `${codigo} não foi localizado nas bases abertas da Câmara ou do Senado.`,
      detalhe: "A matéria pode não existir, ter código diferente ou estar fora do período coberto pela API. Verifique o código exato no site oficial.",
      fontes: [
        { nome: "Câmara dos Deputados", url: "https://www.camara.leg.br/proposicoesWeb/pesquisaAvancada", desc: "Busca avançada de proposições" },
        { nome: "Senado Federal", url: "https://www25.senado.leg.br/web/atividade/materias", desc: "Sistema de Matérias do Senado" },
      ],
      verificadoEm: now,
    };
  }

  // 2. Detecta indicador econômico
  const indicadorKeys: Record<string, string> = {
    ipca: "IPCA",
    selic: "SELIC",
    pib: "PIB",
    câmbio: "Câmbio",
    cambio: "Câmbio",
    dolar: "Câmbio",
    dólar: "Câmbio",
    desemprego: "Desemprego",
  };
  const qLower = q.toLowerCase();
  const indicadorLabel = Object.keys(indicadorKeys).find((k) =>
    new RegExp(`(^|[^a-zà-ÿ])${k}([^a-zà-ÿ]|$)`).test(qLower),
  );
  const isPlainIndicatorQuery = indicadorLabel
    ? qLower.replace(indicadorLabel, "").replace(/[^a-zà-ÿ]/g, "").length <= 3
    : false;

  if (indicadorLabel) {
    try {
      const resp = await fetch("/api/indicadores");
      if (!resp.ok) throw new Error("indicadores indisponíveis");
      const data: Array<{ label: string; atual: string | null; variacao: string | null; explicacao: string | null; alerta: string | null; fonte: { nome: string; link: string } | null }> = await resp.json();
      const found = data.find((d) => d.label === indicadorKeys[indicadorLabel]);

      if (found) {
        return {
          tipo: "indicador",
          titulo: found.label,
          status: isPlainIndicatorQuery ? "CONFIRMADO" : "PARCIAL",
          resumo: `${found.label}: ${found.atual ?? "—"} (variação: ${found.variacao ?? "—"})`,
          detalhe: found.explicacao || `Dado oficial coletado da fonte: ${found.fonte?.nome ?? "BCB/IBGE"}.`,
          fontes: found.fonte
            ? [{ nome: found.fonte.nome, url: found.fonte.link, desc: "Fonte oficial do indicador" }]
            : [],
          metadados: {
            "Valor atual": found.atual,
            "Variação": found.variacao,
            "Alerta": found.alerta,
          },
          alertas: [
            ...(isPlainIndicatorQuery ? [] : ["Mostramos o valor atual do indicador; isso não confirma nem refuta a afirmação da sua consulta."]),
            ...(found.alerta ? [found.alerta] : []),
          ],
          verificadoEm: now,
        };
      }
    } catch {
      return {
        tipo: "indicador",
        titulo: indicadorKeys[indicadorLabel],
        status: "INDISPONIVEL",
        resumo: "Não foi possível consultar os indicadores agora.",
        detalhe: "Falha de consulta não é dado zerado nem ausência do indicador. Tente novamente em instantes.",
        fontes: [],
        verificadoEm: now,
      };
    }
  }

  // 3. Detecta nome de político — busca no banco
  if (q.length >= 4 && !q.match(/^\d/)) {
    try {
      const resp = await fetch(`/api/politicos?search=${encodeURIComponent(q)}&pageSize=12`);
      if (!resp.ok) throw new Error("base de políticos indisponível");
      const data: { items?: Array<{ nome: string; cargo: string; partido: string | null; estado: string | null; slug: string }> } = await resp.json();
      const politicos = data?.items ?? [];

      if (politicos.length > 0) {
        const p = politicos[0];
        return {
          tipo: "politico",
          titulo: p.nome,
          status: politicos.length > 1 ? "PARCIAL" : "CONFIRMADO",
          resumo: `${p.nome} — ${p.cargo}${p.partido ? ` (${p.partido})` : ""}${p.estado ? ` • ${p.estado}` : ""}`,
          detalhe: politicos.length > 1
            ? `Encontrados ${politicos.length} registros compatíveis (${politicos.slice(0, 5).map((item) => `${item.nome} — ${item.cargo}`).join("; ")}). Mostrando o primeiro; homônimo não é a mesma pessoa. Refine com cargo ou estado e confira o perfil.`
            : "Registro localizado na base integrada. Isso confirma a existência do cadastro, não qualquer afirmação sobre a pessoa. Acesse o perfil para o dossiê completo.",
          fontes: [
            { nome: "TransparênciaBR — Base integrada TSE/Câmara/Senado", url: `/politicos/${p.slug}`, desc: "Dossiê completo com dados reais" },
          ],
          metadados: {
            "Nome": p.nome,
            "Cargo": p.cargo,
            "Partido": p.partido,
            "Estado": p.estado,
          },
          verificadoEm: now,
        };
      }
    } catch {
      return {
        tipo: "politico",
        titulo: q,
        status: "INDISPONIVEL",
        resumo: "Não foi possível consultar a base de políticos agora.",
        detalhe: "Falha de consulta não significa que a pessoa não exista na base. Tente novamente em instantes.",
        fontes: [],
        verificadoEm: now,
      };
    }
  }

  // 4. Não encontrado
  return {
    tipo: "nao_encontrado",
    titulo: q,
    status: "NAO_ENCONTRADO",
    resumo: "Não foi possível localizar dados estruturados para essa consulta.",
    detalhe: "O verificador funciona com: código de matéria (ex: PL 2630/2020), nome de político, ou indicador econômico (IPCA, Selic, PIB). Para verificação de afirmações textuais abertas, insira o código da matéria legislativa relacionada.",
    fontes: [
      { nome: "Câmara dos Deputados", url: "https://dadosabertos.camara.leg.br", desc: "API oficial de dados abertos" },
      { nome: "Senado Federal", url: "https://legis.senado.leg.br/dadosabertos", desc: "Dados abertos do Senado" },
      { nome: "Portal da Transparência", url: "https://portaldatransparencia.gov.br", desc: "Gastos e execução orçamentária" },
    ],
    verificadoEm: now,
  };
}

// ─── Componente principal ─────────────────────────────────────────────────────

export default function Verificador() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState<VerificacaoResultado | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleVerificar(q = query) {
    const cleaned = q.trim();
    if (!cleaned || loading) return;
    setLoading(true);
    setResultado(null);
    try {
      const res = await verificarQuery(cleaned);
      setResultado(res);
    } finally {
      setLoading(false);
    }
  }

  function handleSugestao(q: string) {
    setQuery(q);
    void handleVerificar(q);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28" id="main-content">
        <section
          className="mx-auto max-w-5xl px-4 py-12 md:px-6 md:py-16"
          aria-labelledby="verificador-heading"
        >
          {/* Header */}
          <div className="mb-8">
            <h1 id="verificador-heading" className="mb-2 text-3xl font-bold md:text-4xl">
              Verificador de Informações
            </h1>
            <p className="text-muted-foreground">
              Consulte dados oficiais de matérias legislativas, políticos e indicadores econômicos com base em fontes públicas verificáveis.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              <Badge variant="outline">Busca determinística em fontes oficiais · sem IA</Badge>{" "}
              Localizar um registro não confirma uma afirmação sobre ele.
            </p>
          </div>

          {/* Busca */}
          <div className="mb-6">
            <div className="flex gap-2" role="search">
              <Input
                ref={inputRef}
                id="verificador-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void handleVerificar()}
                placeholder="Ex: PL 2630/2020 · PEC 45/2019 · Arthur Lira · IPCA"
                className="flex-1"
                aria-label="Campo de consulta do verificador"
                disabled={loading}
              />
              <Button
                onClick={() => void handleVerificar()}
                disabled={loading || !query.trim()}
                aria-label="Verificar informação"
              >
                {loading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Search className="h-4 w-4" aria-hidden />
                )}
                <span className="ml-2 hidden sm:inline">Verificar</span>
              </Button>
            </div>

            {/* Sugestões */}
            <div className="mt-3" aria-label="Consultas sugeridas">
              <p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">
                Sugestões:
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGESTOES.map((s) => (
                  <button
                    key={s.query}
                    onClick={() => handleSugestao(s.query)}
                    className="inline-flex min-h-11 items-center rounded-full border border-border/60 bg-secondary/30 px-3.5 py-2 text-xs text-left transition hover:border-primary/50 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label={`Consultar: ${s.label}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Loading */}
          {loading && (
            <Card className="animate-pulse border-border/40 p-8 text-center">
              <RefreshCw className="mx-auto mb-3 h-8 w-8 animate-spin text-primary" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Consultando bases oficiais — Câmara, Senado, BCB, IBGE...
              </p>
            </Card>
          )}

          {/* Resultado */}
          {!loading && resultado && (
            <div className="space-y-4">
              {/* Status principal */}
              <Card className={`border p-6 ${statusColor(resultado.status)}`} role="region" aria-live="polite" aria-label="Resultado da verificação">
                <div className="mb-4 flex items-start gap-3">
                  {statusIcon(resultado.status)}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-semibold uppercase">
                        {statusLabel(resultado.status)}
                      </Badge>
                      {resultado.tipo !== "nao_encontrado" && (
                        <Badge variant="outline">{resultado.tipo === "materia" ? "Matéria legislativa" : resultado.tipo === "politico" ? "Político" : "Indicador econômico"}</Badge>
                      )}
                    </div>
                    <h2 className="mt-2 text-xl font-bold">{resultado.titulo}</h2>
                  </div>
                </div>

                <p className="mb-3 font-medium text-foreground">{resultado.resumo}</p>
                <p className="text-sm leading-7 text-muted-foreground">{resultado.detalhe}</p>

                {resultado.alertas && resultado.alertas.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {resultado.alertas.map((a, i) => (
                      <div key={i} className="flex items-center gap-2 rounded bg-amber-500/10 px-3 py-2 text-sm text-amber-300">
                        <AlertTriangle className="h-4 w-4 flex-none" aria-hidden />
                        {a}
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Metadados */}
              {resultado.metadados && Object.keys(resultado.metadados).length > 0 && (
                <Card className="p-5">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                    <FileText className="h-4 w-4" aria-hidden />
                    Dados estruturados
                  </h3>
                  <dl className="grid gap-2 sm:grid-cols-2">
                    {Object.entries(resultado.metadados).filter(([, v]) => v).map(([k, v]) => (
                      <div key={k} className="rounded-lg border border-border/40 bg-secondary/10 p-3">
                        <dt className="text-xs text-muted-foreground">{k}</dt>
                        <dd className="mt-0.5 text-sm font-medium">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              )}

              {/* Fontes */}
              {resultado.fontes.length > 0 && (
                <Card className="p-5">
                  <h3 className="mb-3 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                    Fontes consultadas
                  </h3>
                  <ul className="space-y-3" role="list">
                    {resultado.fontes.map((f, i) => (
                      <li key={i} className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 rounded-lg border border-border/40 p-3">
                        <div className="min-w-0 flex-1">
                          <p className="break-words font-medium text-foreground">{f.nome}</p>
                          <p className="text-xs text-muted-foreground">{f.desc}</p>
                        </div>
                        {f.url ? (
                          f.url.startsWith("/") ? (
                            <a
                              href={safeHref(f.url)}
                              className="inline-flex min-h-11 flex-none items-center rounded px-3 py-2 text-xs font-medium text-primary transition hover:underline"
                              aria-label={`Abrir ${f.nome}`}
                            >
                              Ver perfil
                            </a>
                          ) : (
                            <a
                              href={safeHref(f.url)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-11 flex-none items-center gap-1 rounded px-3 py-2 text-xs font-medium text-primary transition hover:underline"
                              aria-label={`Abrir fonte oficial: ${f.nome}`}
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden />
                              Fonte oficial
                            </a>
                          )
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Consulta feita em {resultado.verificadoEm}. Matérias vêm das APIs oficiais no ato da consulta; políticos e indicadores vêm da base integrada, cuja data de coleta pode ser anterior.
                  </p>
                </Card>
              )}

              {/* Link perfil político */}
              {resultado.tipo === "politico" && resultado.fontes[0]?.url?.startsWith("/") && (
                <div className="text-center">
                  <Button asChild>
                    <a href={safeHref(resultado.fontes[0].url)}>Ver dossiê completo do político</a>
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Estado inicial */}
          {!loading && !resultado && (
            <Card className="border-border/30 p-5 sm:p-8">
              <div className="text-center">
                <Search className="mx-auto mb-4 h-12 w-12 text-muted-foreground/30" aria-hidden />
                <h2 className="mb-2 text-lg font-semibold">Como usar o Verificador</h2>
                <div className="mx-auto max-w-lg space-y-2 text-sm text-muted-foreground">
                  <p><strong className="text-foreground">Código de matéria:</strong> PL 2630/2020 → busca na Câmara e Senado</p>
                  <p><strong className="text-foreground">Nome de político:</strong> "Arthur Lira" → busca no banco integrado TSE/Câmara</p>
                  <p><strong className="text-foreground">Indicador econômico:</strong> "IPCA" ou "Selic" → dados do BCB e IBGE</p>
                </div>
              </div>
              <div className="mt-6 rounded-lg border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200/80">
                <AlertTriangle className="mb-1 inline mr-1 h-4 w-4" aria-hidden />
                <strong>Limitação:</strong> Este verificador não julga afirmações textuais abertas (ex: "O governo fez X?") e não usa inteligência artificial — configurar uma chave de IA no servidor, sozinho, não ativa esse recurso, porque não existe esse serviço aqui. Ele localiza registros estruturados — código de matéria, nome de político ou indicador econômico — e mostra a fonte para você conferir.
              </div>
            </Card>
          )}
        </section>
      </main>
    </div>
  );
}

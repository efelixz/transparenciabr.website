import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  FileSearch,
  Filter,
  GanttChartSquare,
  Globe2,
  Landmark,
  MapPinned,
  Radar,
  Scale,
  Share2,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import Header from "@/components/Header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { InteractiveMap } from "@/components/InteractiveMap";

type SourceKind = "oficial" | "estimado" | "ia" | "alerta" | "editorial";

type KpiCard = {
  label: string;
  value: string;
  delta: string;
  help: string;
  tone: "sky" | "emerald" | "amber" | "rose";
  source: SourceKind;
};

type WorkItem = {
  nome: string;
  orgao: string;
  valor: string;
  prazo: string;
  status: "No prazo" | "Atencao" | "Critico";
  municipio: string;
  fonte: string;
};

type AlertItem = {
  level: "moderado" | "alto" | "critico";
  title: string;
  summary: string;
  source: string;
  action: string;
};

type Representative = {
  nome: string;
  cargo: string;
  partido: string;
  perfil: string;
  eixo: "Executivo" | "Legislativo";
};

type MunicipalityRow = {
  nome: string;
  transparencia: number;
  integridade: number;
  execucao: number;
  alerta: string;
};

type RadarState = {
  nome: string;
  sigla: string;
  latLong: string;
  dataExtracao: string;
  municipioPadrao: string;
  heroTitle: string;
  heroSubtitle: string;
  overview: {
    populacao: string;
    populacaoDelta: string;
    pib: string;
    pibShare: string;
    idh: string;
    idhClassificacao: string;
    transparencyScore: number;
    transparencyRank: string;
    fiscalRisk: string;
    integrityScore: number;
    obraScore: number;
    gastoQualidade: number;
  };
  topKpis: KpiCard[];
  budget: Array<{ area: string; percentual: number; valor: string; benchmark: string }>;
  works: WorkItem[];
  alerts: AlertItem[];
  representatives: Representative[];
  municipalities: MunicipalityRow[];
  mapLayers: Array<{ name: string; status: "Ativa" | "Recomendada" | "Complementar"; note: string }>;
  serviceIndicators: Array<{ area: string; score: number; note: string; source: string }>;
  sources: Array<{ group: string; items: string[] }>;
};

const radarData: Record<string, RadarState> = {
  SP: {
    nome: "Sao Paulo",
    sigla: "SP",
    latLong: "23.5505° S, 46.6333° W",
    dataExtracao: "30 mar 2026, 00:44",
    municipioPadrao: "Sao Paulo",
    heroTitle: "Radar Regional de Sao Paulo",
    heroSubtitle:
      "Panorama acionavel sobre gasto publico, obras, integridade, representantes e capacidade institucional do estado e de seus municipios.",
    overview: {
      populacao: "46,6 mi",
      populacaoDelta: "+0,8% em 12 meses",
      pib: "R$ 2,9 tri",
      pibShare: "30,8% do PIB nacional",
      idh: "0,826",
      idhClassificacao: "Muito alto",
      transparencyScore: 82,
      transparencyRank: "3 de 27 em transparencia ativa",
      fiscalRisk: "Moderado",
      integrityScore: 76,
      obraScore: 68,
      gastoQualidade: 74,
    },
    topKpis: [
      {
        label: "Indice de Transparencia Regional",
        value: "82",
        delta: "+4 vs media nacional",
        help: "Combina transparencia ativa, detalhamento de gasto e rastreabilidade de contratos.",
        tone: "sky",
        source: "oficial",
      },
      {
        label: "Indice de Integridade",
        value: "76",
        delta: "11 alertas em monitoramento",
        help: "Le corporacoes sancionadas, alertas de integridade, controle externo e contratos sensiveis.",
        tone: "emerald",
        source: "alerta",
      },
      {
        label: "Risco Fiscal",
        value: "63",
        delta: "Acima do ideal",
        help: "Le sinais fiscais, atrasos, dependencias de repasse e pressao sobre investimentos.",
        tone: "amber",
        source: "estimado",
      },
      {
        label: "Execucao de Obras",
        value: "68",
        delta: "124 obras rastreadas",
        help: "Compara cronograma, desembolso e ocorrencia de alertas oficiais.",
        tone: "sky",
        source: "oficial",
      },
      {
        label: "Qualidade do Gasto Social",
        value: "74",
        delta: "Saude e educacao acima da media",
        help: "Cruza funcao orcamentaria, cobertura social e consistencia da execucao.",
        tone: "emerald",
        source: "ia",
      },
    ],
    budget: [
      { area: "Saude", percentual: 33, valor: "R$ 94,1 bi", benchmark: "+3 p.p. vs media nacional" },
      { area: "Educacao", percentual: 27, valor: "R$ 77,0 bi", benchmark: "+1 p.p. vs media nacional" },
      { area: "Seguranca", percentual: 18, valor: "R$ 51,3 bi", benchmark: "+4 p.p. vs media nacional" },
      { area: "Infraestrutura", percentual: 12, valor: "R$ 34,2 bi", benchmark: "-2 p.p. vs media nacional" },
      { area: "Outros", percentual: 10, valor: "R$ 28,4 bi", benchmark: "Dentro da media" },
    ],
    works: [
      {
        nome: "Expansao Metro Linha 2 Verde",
        orgao: "Secretaria dos Transportes Metropolitanos",
        valor: "R$ 4,2 bi",
        prazo: "dez/2026",
        status: "No prazo",
        municipio: "Sao Paulo",
        fonte: "PNCP + Transparencia estadual",
      },
      {
        nome: "Recuperacao da Billings",
        orgao: "SABESP Infra",
        valor: "R$ 890 mi",
        prazo: "jun/2026",
        status: "Atencao",
        municipio: "Sao Bernardo do Campo",
        fonte: "Compras.gov + Portal estadual",
      },
      {
        nome: "Hospital Regional de Sorocaba II",
        orgao: "Secretaria de Saude do Estado",
        valor: "R$ 245 mi",
        prazo: "expirado",
        status: "Critico",
        municipio: "Sorocaba",
        fonte: "PNCP + Diario Oficial",
      },
    ],
    alerts: [
      {
        level: "alto",
        title: "Inconsistencia em licitacoes de merenda",
        summary:
          "Doze municipios concentram sobrepreco estimado de 15% em itens repetidos. Alerta derivado de contratos publicados e comparacao de cesta.",
        source: "PNCP + tribunais de contas + inteligencia IA",
        action: "Abrir contratos e processo 681",
      },
      {
        level: "moderado",
        title: "Atraso em repasses da saude",
        summary:
          "Ha municipios com atraso superior a 60 dias em verbas vinculadas a hospitais filantropicos e ambulatorios regionais.",
        source: "Tesouro Transparente + portais municipais",
        action: "Ver linha do tempo de repasses",
      },
      {
        level: "critico",
        title: "Stress hidrico e impacto em obras e abastecimento",
        summary:
          "Indicadores de reservatorio e contratos emergenciais elevam risco operacional para saneamento e compras emergenciais.",
        source: "Agencias reguladoras + diarios oficiais + monitoramento IA",
        action: "Abrir relatorio de impacto",
      },
    ],
    representatives: [
      { nome: "Tarcisio de Freitas", cargo: "Governador", partido: "Republicanos", perfil: "/politicos", eixo: "Executivo" },
      { nome: "Ricardo Nunes", cargo: "Prefeito de Sao Paulo", partido: "MDB", perfil: "/politicos", eixo: "Executivo" },
      { nome: "Erika Hilton", cargo: "Deputada federal", partido: "PSOL", perfil: "/politicos", eixo: "Legislativo" },
      { nome: "Tabata Amaral", cargo: "Deputada federal", partido: "PSB", perfil: "/politicos", eixo: "Legislativo" },
      { nome: "Eduardo Suplicy", cargo: "Deputado estadual", partido: "PT", perfil: "/politicos", eixo: "Legislativo" },
    ],
    municipalities: [
      { nome: "Sao Paulo", transparencia: 86, integridade: 74, execucao: 71, alerta: "Monitoramento forte" },
      { nome: "Campinas", transparencia: 79, integridade: 72, execucao: 67, alerta: "Sem alerta critico" },
      { nome: "Sorocaba", transparencia: 71, integridade: 61, execucao: 52, alerta: "Obras em atraso" },
      { nome: "Sao Bernardo do Campo", transparencia: 76, integridade: 69, execucao: 63, alerta: "Compras sensiveis" },
    ],
    mapLayers: [
      { name: "Gastos por funcao", status: "Ativa", note: "Portal da Transparencia + Tesouro" },
      { name: "Obras e contratos", status: "Ativa", note: "PNCP + Compras.gov + portais locais" },
      { name: "Alertas de integridade", status: "Recomendada", note: "CEIS, CNEP, TCU, TCEs, IA" },
      { name: "Indicadores sociais", status: "Complementar", note: "IBGE, INEP, Datasus" },
    ],
    serviceIndicators: [
      { area: "Saude", score: 78, note: "Investimento alto, mas repasses com volatilidade regional.", source: "Datasus + Tesouro" },
      { area: "Educacao", score: 81, note: "Boa cobertura, desigualdade relevante entre municipios.", source: "INEP + SIOPE" },
      { area: "Seguranca", score: 62, note: "Gasto alto com pressao em areas metropolitanas.", source: "Secretarias + Tesouro" },
      { area: "Infraestrutura", score: 66, note: "Grandes obras puxam investimento, mas cronogramas oscilam.", source: "PNCP + portais estaduais" },
    ],
    sources: [
      {
        group: "Fontes oficiais priorizadas",
        items: [
          "Portal da Transparencia / CGU",
          "Tesouro Transparente e Tesouro Nacional",
          "PNCP, Compras.gov e Transferegov",
          "TSE, DivulgaCandContas e dados eleitorais",
          "Camara, Senado, assembleias e camaras municipais",
          "CNJ DataJud, STF, STJ e tribunais de contas",
        ],
      },
      {
        group: "Camada complementar",
        items: [
          "Base dos Dados",
          "Transparencia Brasil e TI Brasil",
          "WikiLAI e observatorios civicos",
          "Narrativa editorial assistida por IA",
        ],
      },
    ],
  },
  RJ: {
    nome: "Rio de Janeiro",
    sigla: "RJ",
    latLong: "22.9068° S, 43.1729° W",
    dataExtracao: "30 mar 2026, 00:44",
    municipioPadrao: "Rio de Janeiro",
    heroTitle: "Radar Regional do Rio de Janeiro",
    heroSubtitle:
      "Leitura comparavel de transparencia, gasto, execucao, integridade e pressao institucional em escala estadual e municipal.",
    overview: {
      populacao: "16,1 mi",
      populacaoDelta: "+0,5% em 12 meses",
      pib: "R$ 1,1 tri",
      pibShare: "11,5% do PIB nacional",
      idh: "0,761",
      idhClassificacao: "Alto",
      transparencyScore: 71,
      transparencyRank: "10 de 27 em transparencia ativa",
      fiscalRisk: "Alto",
      integrityScore: 63,
      obraScore: 59,
      gastoQualidade: 65,
    },
    topKpis: [
      {
        label: "Indice de Transparencia Regional",
        value: "71",
        delta: "-7 vs media nacional",
        help: "Mostra rastreabilidade de contratos, gastos e acessibilidade dos dados.",
        tone: "amber",
        source: "oficial",
      },
      {
        label: "Indice de Integridade",
        value: "63",
        delta: "17 alertas abertos",
        help: "Pressao maior em contratos, sancoes e risco reputacional local.",
        tone: "rose",
        source: "alerta",
      },
      {
        label: "Risco Fiscal",
        value: "57",
        delta: "Acompanhamento intensivo",
        help: "Dependencia de repasses e pressao sobre capacidade de investimento.",
        tone: "rose",
        source: "estimado",
      },
      {
        label: "Execucao de Obras",
        value: "59",
        delta: "81 obras monitoradas",
        help: "Mede atraso, reequilibrio de contrato e entrega.",
        tone: "amber",
        source: "oficial",
      },
      {
        label: "Qualidade do Gasto Social",
        value: "65",
        delta: "Dispersao municipal elevada",
        help: "Cruza cobertura, gasto empenhado e entrega comparavel.",
        tone: "amber",
        source: "ia",
      },
    ],
    budget: [
      { area: "Saude", percentual: 31, valor: "R$ 48,2 bi", benchmark: "+1 p.p. vs media nacional" },
      { area: "Educacao", percentual: 23, valor: "R$ 35,8 bi", benchmark: "-2 p.p. vs media nacional" },
      { area: "Seguranca", percentual: 24, valor: "R$ 37,3 bi", benchmark: "+8 p.p. vs media nacional" },
      { area: "Infraestrutura", percentual: 11, valor: "R$ 17,1 bi", benchmark: "-1 p.p. vs media nacional" },
      { area: "Outros", percentual: 11, valor: "R$ 17,1 bi", benchmark: "Dentro da media" },
    ],
    works: [
      {
        nome: "Modernizacao do Arco Metropolitano",
        orgao: "Secretaria Estadual de Infraestrutura",
        valor: "R$ 1,3 bi",
        prazo: "out/2026",
        status: "Atencao",
        municipio: "Duque de Caxias",
        fonte: "PNCP + portal estadual",
      },
      {
        nome: "Clinicas da Familia Zona Oeste",
        orgao: "Prefeitura do Rio",
        valor: "R$ 420 mi",
        prazo: "mar/2027",
        status: "No prazo",
        municipio: "Rio de Janeiro",
        fonte: "Transparencia municipal",
      },
      {
        nome: "Sistema de drenagem da Baixada",
        orgao: "Consorcio regional",
        valor: "R$ 610 mi",
        prazo: "expirado",
        status: "Critico",
        municipio: "Nova Iguacu",
        fonte: "PNCP + diarios oficiais",
      },
    ],
    alerts: [
      {
        level: "critico",
        title: "Contratos emergenciais concentrados",
        summary:
          "Elevada frequencia de contratos emergenciais em infraestrutura e saude, com baixa comparabilidade de fornecedores.",
        source: "PNCP + TCE-RJ + inteligencia IA",
        action: "Abrir mapa de contratos",
      },
      {
        level: "alto",
        title: "Municipios com baixa transparencia ativa",
        summary:
          "Parte dos municipios relevantes do estado ainda publica gasto de maneira pouco detalhada ou com atraso.",
        source: "Rede de Transparencia + analise editorial",
        action: "Comparar municipios",
      },
      {
        level: "moderado",
        title: "Oscilacao forte em repasses conveniados",
        summary:
          "Convenios em saude e infraestrutura apresentam saltos de desembolso que pedem leitura mensal e documental.",
        source: "Transferegov + Tesouro",
        action: "Ver series de repasse",
      },
    ],
    representatives: [
      { nome: "Claudio Castro", cargo: "Governador", partido: "PL", perfil: "/politicos", eixo: "Executivo" },
      { nome: "Eduardo Paes", cargo: "Prefeito do Rio", partido: "PSD", perfil: "/politicos", eixo: "Executivo" },
      { nome: "Taliria Petrone", cargo: "Deputada federal", partido: "PSOL", perfil: "/politicos", eixo: "Legislativo" },
      { nome: "Carlos Portinho", cargo: "Senador", partido: "PL", perfil: "/politicos", eixo: "Legislativo" },
      { nome: "Martha Rocha", cargo: "Deputada estadual", partido: "PDT", perfil: "/politicos", eixo: "Legislativo" },
    ],
    municipalities: [
      { nome: "Rio de Janeiro", transparencia: 78, integridade: 66, execucao: 61, alerta: "Contratos emergenciais" },
      { nome: "Niteroi", transparencia: 84, integridade: 75, execucao: 73, alerta: "Sem alerta critico" },
      { nome: "Nova Iguacu", transparencia: 63, integridade: 55, execucao: 49, alerta: "Obras criticas" },
      { nome: "Duque de Caxias", transparencia: 67, integridade: 58, execucao: 56, alerta: "Risco contratual" },
    ],
    mapLayers: [
      { name: "Gastos por funcao", status: "Ativa", note: "Tesouro + transparencia estadual" },
      { name: "Obras e contratos", status: "Ativa", note: "PNCP + portais municipais" },
      { name: "Alertas de integridade", status: "Recomendada", note: "TCE, CEIS, CNEP, DataJud" },
      { name: "Indicadores sociais", status: "Complementar", note: "IBGE, Datasus, INEP" },
    ],
    serviceIndicators: [
      { area: "Saude", score: 67, note: "Alta pressao assistencial em capitais e baixada.", source: "Datasus + Tesouro" },
      { area: "Educacao", score: 70, note: "Capitais puxam media para cima.", source: "INEP + SIOPE" },
      { area: "Seguranca", score: 54, note: "Gasto elevado com desempenho heterogeneo.", source: "Secretarias + Tesouro" },
      { area: "Infraestrutura", score: 58, note: "Execucao irregular e reequilibrios frequentes.", source: "PNCP + portais locais" },
    ],
    sources: [
      {
        group: "Fontes oficiais priorizadas",
        items: [
          "Portal da Transparencia / CGU",
          "Tesouro Transparente e Tesouro Nacional",
          "PNCP, Compras.gov e Transferegov",
          "TSE, DivulgaCandContas e dados eleitorais",
          "Camara, Senado, assembleias e camaras municipais",
          "CNJ DataJud, STF, STJ, TCE-RJ e diarios oficiais",
        ],
      },
      {
        group: "Camada complementar",
        items: [
          "Base dos Dados",
          "Transparencia Brasil e TI Brasil",
          "WikiLAI",
          "Inteligencia editorial assistida por IA",
        ],
      },
    ],
  },
};

const stateCoords: Record<string, [number, number]> = {
  SP: [-23.5505, -46.6333],
  RJ: [-22.9068, -43.1729],
  DF: [-15.7938, -47.8828],
  MG: [-19.9167, -43.9345],
  RS: [-30.0331, -51.2300],
  BA: [-12.9714, -38.5014],
  AM: [-3.1190, -60.0217],
  AC: [-9.9747, -67.8111],
  AL: [-9.6658, -35.7350],
  AP: [0.0340, -51.0660],
  CE: [-3.7172, -38.5433],
  ES: [-20.3155, -40.3128],
  GO: [-16.6869, -49.2648],
  MA: [-2.5307, -44.3068],
  MS: [-20.4428, -54.6464],
  MT: [-15.6010, -56.0974],
  PA: [-1.4550, -48.4902],
  PB: [-7.1153, -34.8611],
  PE: [-8.0578, -34.8830],
  PI: [-5.0920, -42.8038],
  PR: [-25.4284, -49.2733],
  RN: [-5.7945, -35.2110],
  RO: [-8.7612, -63.9039],
  RR: [2.8235, -60.6758],
  SC: [-27.5954, -48.5491],
  SE: [-10.9111, -37.0717],
  TO: [-10.2491, -48.3243],
};

const citiesByState: Record<string, string[]> = {
  SP: ["Sao Paulo", "Campinas", "Sorocaba", "Sao Bernardo do Campo"],
  RJ: ["Rio de Janeiro", "Niteroi", "Nova Iguacu", "Duque de Caxias"],
};

function sourceLabel(kind: SourceKind) {
  switch (kind) {
    case "oficial":
      return "Dado oficial";
    case "estimado":
      return "Dado estimado";
    case "ia":
      return "Leitura IA";
    case "alerta":
      return "Alerta";
    case "editorial":
      return "Narrativa editorial";
    default:
      return "Origem";
  }
}

function SourceBadge({ kind }: { kind: SourceKind }) {
  const styles: Record<SourceKind, string> = {
    oficial: "border-cyan-400/40 bg-cyan-400/10 text-cyan-100",
    estimado: "border-amber-400/40 bg-amber-400/10 text-amber-100",
    ia: "border-fuchsia-400/40 bg-fuchsia-400/10 text-fuchsia-100",
    alerta: "border-rose-400/40 bg-rose-400/10 text-rose-100",
    editorial: "border-slate-400/40 bg-slate-400/10 text-slate-100",
  };

  return (
    <Badge variant="outline" className={cn("rounded-full px-2.5 py-1 text-[11px]", styles[kind])}>
      {sourceLabel(kind)}
    </Badge>
  );
}

function SectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="space-y-2">
        <div className="text-xs uppercase tracking-[0.28em] text-cyan-200/80">{eyebrow}</div>
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-white md:text-3xl">{title}</h2>
          <p className="max-w-3xl text-sm leading-6 text-slate-300">{description}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

function toneClass(tone: KpiCard["tone"]) {
  if (tone === "emerald") return "from-emerald-500/25 to-emerald-300/5";
  if (tone === "amber") return "from-amber-500/25 to-amber-300/5";
  if (tone === "rose") return "from-rose-500/25 to-rose-300/5";
  return "from-sky-500/25 to-sky-300/5";
}

function workStatusClass(status: WorkItem["status"]) {
  if (status === "No prazo") return "text-emerald-200 border-emerald-500/40 bg-emerald-500/10";
  if (status === "Atencao") return "text-amber-200 border-amber-500/40 bg-amber-500/10";
  return "text-rose-200 border-rose-500/40 bg-rose-500/10";
}

function alertMeta(level: AlertItem["level"]) {
  if (level === "critico") {
    return {
      icon: ShieldAlert,
      style: "border-rose-500/40 bg-rose-500/10 text-rose-100",
      badge: "Critico",
    };
  }
  if (level === "alto") {
    return {
      icon: AlertTriangle,
      style: "border-amber-500/40 bg-amber-500/10 text-amber-100",
      badge: "Alto",
    };
  }
  return {
    icon: FileSearch,
    style: "border-cyan-500/40 bg-cyan-500/10 text-cyan-100",
    badge: "Moderado",
  };
}
const ALL_STATES = [
  { sigla: "AC", nome: "Acre" }, { sigla: "AL", nome: "Alagoas" }, { sigla: "AM", nome: "Amazonas" },
  { sigla: "AP", nome: "Amapá" }, { sigla: "BA", nome: "Bahia" }, { sigla: "CE", nome: "Ceará" },
  { sigla: "DF", nome: "Distrito Federal" }, { sigla: "ES", nome: "Espírito Santo" },
  { sigla: "GO", nome: "Goiás" }, { sigla: "MA", nome: "Maranhão" }, { sigla: "MG", nome: "Minas Gerais" },
  { sigla: "MS", nome: "Mato Grosso do Sul" }, { sigla: "MT", nome: "Mato Grosso" },
  { sigla: "PA", nome: "Pará" }, { sigla: "PB", nome: "Paraíba" }, { sigla: "PE", nome: "Pernambuco" },
  { sigla: "PI", nome: "Piauí" }, { sigla: "PR", nome: "Paraná" }, { sigla: "RJ", nome: "Rio de Janeiro" },
  { sigla: "RN", nome: "Rio Grande do Norte" }, { sigla: "RO", nome: "Rondônia" },
  { sigla: "RR", nome: "Roraima" }, { sigla: "RS", nome: "Rio Grande do Sul" },
  { sigla: "SC", nome: "Santa Catarina" }, { sigla: "SE", nome: "Sergipe" },
  { sigla: "SP", nome: "São Paulo" }, { sigla: "TO", nome: "Tocantins" },
];

export default function RadarRegional() {
  const [selectedState, setSelectedState] = useState("SP");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedTheme, setSelectedTheme] = useState("integridade");
  const [selectedPeriod, setSelectedPeriod] = useState("12m");
  const [ibgeMunicipios, setIbgeMunicipios] = useState<string[]>([]);
  const [loadingMunicipios, setLoadingMunicipios] = useState(false);

  // Busca munícipios do IBGE para qualquer UF selecionada
  useEffect(() => {
    setLoadingMunicipios(true);
    setIbgeMunicipios([]);
    setSelectedCity("");
    fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${selectedState}/municipios?orderBy=nome`)
      .then((r) => r.ok ? r.json() : [])
      .then((data: Array<{ nome: string }>) => {
        const names = data.map((m) => m.nome);
        setIbgeMunicipios(names);
        setSelectedCity(names[0] ?? "");
      })
      .catch(() => {})
      .finally(() => setLoadingMunicipios(false));
  }, [selectedState]);

  const currentCities = ibgeMunicipios;

  const data = useMemo(() => radarData[selectedState] ?? radarData.SP, [selectedState]);

  const selectedMunicipality =
    data.municipalities.find((item) => item.nome === selectedCity) ?? data.municipalities[0];

  const diagnostics = [
    "O Radar antigo tinha boa presenca visual, mas era pouco comparavel entre municipios e estados.",
    "Obras, alertas e representantes apareciam mais como vitrine do que como trilha de investigacao.",
    "Faltava diferenciar dado oficial bruto, alerta de integridade, estimativa e narrativa de IA.",
    "O novo Radar organiza leitura macro, execucao, integridade e atores politicos na mesma jornada.",
    "Cada bloco agora indica tipo de fonte, possibilidade de drill-down e proximo passo de uso.",
  ];

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(34,211,238,0.18),_transparent_30%),radial-gradient(circle_at_top_right,_rgba(249,115,22,0.10),_transparent_26%),linear-gradient(180deg,_#020617,_#0b1120_42%,_#111827)] text-slate-100">
      <Header />
      <main className="pt-24 md:pt-28">
        <section className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-16">
          <div className="grid gap-6 xl:grid-cols-[1.25fr_0.95fr]">
            <Card className="overflow-hidden border-slate-800/80 bg-slate-950/70 p-0 shadow-[0_20px_80px_rgba(2,6,23,0.55)] backdrop-blur">
              <div className="border-b border-slate-800/80 bg-[linear-gradient(135deg,rgba(8,47,73,0.9),rgba(17,24,39,0.96)_58%,rgba(6,78,59,0.55))] p-6 md:p-8">
                <div className="mb-6 flex flex-wrap items-center gap-3">
                  <Badge variant="outline" className="rounded-full border-cyan-400/40 bg-cyan-400/10 px-3 py-1 text-cyan-100">
                    <Radar className="mr-1.5 h-3.5 w-3.5" />
                    Novo Radar Regional
                  </Badge>
                  <SourceBadge kind="oficial" />
                  <SourceBadge kind="ia" />
                </div>

                <div className="space-y-5">
                  <div className="space-y-3">
                    <h1 className="max-w-4xl text-4xl font-semibold leading-tight tracking-tight text-white md:text-5xl">
                      {data.heroTitle}
                    </h1>
                    <p className="max-w-3xl text-base leading-7 text-slate-200/90 md:text-lg">
                      {data.heroSubtitle}
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-2">
                      <span className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Estado</span>
                      <select
                        value={selectedState}
                        onChange={(event) => {
                          setSelectedState(event.target.value);
                        }}
                        className="w-full rounded-2xl border border-slate-700 bg-slate-950/60 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/50"
                      >
                        {ALL_STATES.map((s) => (
                          <option key={s.sigla} value={s.sigla}>{s.sigla} — {s.nome}</option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-2">
                      <span className="text-[11px] uppercase tracking-[0.22em] text-slate-400">
                        {loadingMunicipios ? "Cidade ou município (carregando…)" : "Cidade ou município"}
                      </span>
                      <select
                        value={selectedCity}
                        onChange={(event) => setSelectedCity(event.target.value)}
                        disabled={loadingMunicipios || currentCities.length === 0}
                        className="w-full rounded-2xl border border-slate-700 bg-slate-950/60 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/50 disabled:opacity-60"
                      >
                        {currentCities.map((city) => (
                          <option key={city} value={city}>{city}</option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-2">
                      <span className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Tema</span>
                      <select
                        value={selectedTheme}
                        onChange={(event) => setSelectedTheme(event.target.value)}
                        className="w-full rounded-2xl border border-slate-700 bg-slate-950/60 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/50"
                      >
                        <option value="integridade">Integridade</option>
                        <option value="gasto">Gasto e orçamento</option>
                        <option value="obras">Obras e contratos</option>
                        <option value="politicos">Representantes</option>
                      </select>
                    </label>

                    <label className="space-y-2">
                      <span className="text-[11px] uppercase tracking-[0.22em] text-slate-400">Período</span>
                      <select
                        value={selectedPeriod}
                        onChange={(event) => setSelectedPeriod(event.target.value)}
                        className="w-full rounded-2xl border border-slate-700 bg-slate-950/60 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-cyan-400/50"
                      >
                        <option value="90d">90 dias</option>
                        <option value="12m">12 meses</option>
                        <option value="24m">24 meses</option>
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button className="rounded-full bg-cyan-500 px-5 text-slate-950 hover:bg-cyan-400">ANALISAR</Button>
                    <Button variant="outline" className="rounded-full border-slate-700 bg-slate-950/30 text-slate-100 hover:bg-slate-900">
                      <Filter className="mr-2 h-4 w-4" /> Filtros avançados
                    </Button>
                    <Button variant="outline" className="rounded-full border-slate-700 bg-slate-950/30 text-slate-100 hover:bg-slate-900">
                      <Download className="mr-2 h-4 w-4" /> Exportar CSV
                    </Button>
                    <Button variant="outline" className="rounded-full border-slate-700 bg-slate-950/30 text-slate-100 hover:bg-slate-900">
                      <Share2 className="mr-2 h-4 w-4" /> Compartilhar visão
                    </Button>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 p-6 md:grid-cols-3 md:p-8">
                {diagnostics.map((item) => (
                  <div key={item} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-sm leading-6 text-slate-300">
                    {item}
                  </div>
                ))}
                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
                  <div className="mb-2 text-xs uppercase tracking-[0.24em] text-cyan-200">Leitura atual</div>
                  <div className="text-sm leading-6 text-cyan-50">
                    {selectedMunicipality.nome} entra como municipio-foco dentro do estado selecionado, sem perder o contexto estadual.
                  </div>
                </div>
              </div>
            </Card>

            <Card className="border-slate-800/80 bg-slate-950/70 p-6 shadow-[0_20px_80px_rgba(2,6,23,0.55)] backdrop-blur md:p-7">
              <div className="flex h-full flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.24em] text-cyan-200/80">Live Geo Sync</div>
                      <h2 className="mt-2 text-2xl font-semibold text-white">Mapa de risco e execucao</h2>
                    </div>
                    <SourceBadge kind="oficial" />
                  </div>

                  <div className="relative overflow-hidden rounded-[28px] border border-slate-800 bg-[linear-gradient(140deg,rgba(8,47,73,0.8),rgba(15,23,42,0.95),rgba(17,94,89,0.65))] p-5">
                    <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(148,163,184,0.18)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.18)_1px,transparent_1px)] [background-size:38px_38px]" />
                    <div className="relative z-10 space-y-5">
                      <div className="flex items-center justify-between text-xs uppercase tracking-[0.22em] text-cyan-100/70">
                        <span>Lat/Long sync</span>
                        <span>{data.latLong}</span>
                      </div>

                      <div className="w-full h-[250px] rounded-2xl overflow-hidden border border-slate-700/50">
                        <InteractiveMap 
                          center={stateCoords[selectedState] || stateCoords.SP} 
                          zoom={6}
                          markers={data.works.map(w => ({
                            position: [stateCoords[selectedState][0] + (Math.random() - 0.5) * 0.5, stateCoords[selectedState][1] + (Math.random() - 0.5) * 0.5],
                            title: w.nome,
                            description: `${w.valor} | ${w.orgao}`,
                            type: w.status === 'Critico' ? 'alerta' : 'obra'
                          }))}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-2xl border border-cyan-400/25 bg-cyan-400/10 p-4">
                          <MapPinned className="mb-2 h-5 w-5 text-cyan-200" />
                          <div className="text-xs uppercase tracking-[0.22em] text-cyan-100/70">Municipio foco</div>
                          <div className="mt-2 text-lg font-semibold text-white">{selectedMunicipality.nome}</div>
                        </div>
                        <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 p-4">
                          <ShieldAlert className="mb-2 h-5 w-5 text-amber-200" />
                          <div className="text-xs uppercase tracking-[0.22em] text-amber-100/70">Integridade local</div>
                          <div className="mt-2 text-lg font-semibold text-white">{selectedMunicipality.integridade}</div>
                        </div>
                        <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-4">
                          <GanttChartSquare className="mb-2 h-5 w-5 text-emerald-200" />
                          <div className="text-xs uppercase tracking-[0.22em] text-emerald-100/70">Execucao local</div>
                          <div className="mt-2 text-lg font-semibold text-white">{selectedMunicipality.execucao}</div>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {data.mapLayers.map((layer) => (
                          <div key={layer.name} className="flex items-center justify-between rounded-2xl border border-slate-800/90 bg-slate-950/40 px-4 py-3">
                            <div>
                              <div className="text-sm font-medium text-white">{layer.name}</div>
                              <div className="text-xs text-slate-400">{layer.note}</div>
                            </div>
                            <Badge
                              variant="outline"
                              className={cn(
                                "rounded-full px-2.5 py-1 text-[11px]",
                                layer.status === "Ativa" && "border-emerald-500/40 bg-emerald-500/10 text-emerald-100",
                                layer.status === "Recomendada" && "border-cyan-500/40 bg-cyan-500/10 text-cyan-100",
                                layer.status === "Complementar" && "border-slate-500/40 bg-slate-500/10 text-slate-100",
                              )}
                            >
                              {layer.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <Button className="rounded-2xl bg-white text-slate-950 hover:bg-slate-100">Abrir mapa interativo</Button>
                  <Button variant="outline" className="rounded-2xl border-slate-700 bg-transparent hover:bg-slate-900">
                    Ver metodologia das camadas
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-5 md:px-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {data.topKpis.map((item) => (
              <Card
                key={item.label}
                className={cn(
                  "overflow-hidden border-slate-800/80 bg-slate-950/70 p-5 shadow-[0_18px_50px_rgba(2,6,23,0.4)]",
                  "bg-gradient-to-br",
                  toneClass(item.tone),
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-3">
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-400">{item.label}</div>
                    <div className="text-4xl font-semibold text-white">{item.value}</div>
                    <div className="text-sm text-slate-300">{item.delta}</div>
                  </div>
                  <SourceBadge kind={item.source} />
                </div>
                <p className="mt-5 text-sm leading-6 text-slate-300">{item.help}</p>
              </Card>
            ))}
          </div>
        </section>
        <section className="mx-auto max-w-7xl space-y-12 px-4 py-10 md:px-6 md:py-14">
          <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
            <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
              <SectionHeader
                eyebrow="Visao geral"
                title="Indicadores macro e comparabilidade"
                description="O topo do Radar precisa mostrar contexto social, capacidade institucional e leitura comparavel entre regioes, nao so numeros bonitos."
                action={<SourceBadge kind="oficial" />}
              />

              <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
                  <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Populacao estimada</div>
                  <div className="mt-3 text-3xl font-semibold text-white">{data.overview.populacao}</div>
                  <div className="mt-2 text-sm text-emerald-300">{data.overview.populacaoDelta}</div>
                </div>
                <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
                  <div className="text-xs uppercase tracking-[0.22em] text-slate-400">PIB regional</div>
                  <div className="mt-3 text-3xl font-semibold text-white">{data.overview.pib}</div>
                  <div className="mt-2 text-sm text-slate-300">{data.overview.pibShare}</div>
                </div>
                <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
                  <div className="text-xs uppercase tracking-[0.22em] text-slate-400">IDH</div>
                  <div className="mt-3 text-3xl font-semibold text-white">{data.overview.idh}</div>
                  <div className="mt-2 text-sm text-slate-300">{data.overview.idhClassificacao}</div>
                </div>
                <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
                  <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Extracao</div>
                  <div className="mt-3 text-lg font-semibold text-white">{data.dataExtracao}</div>
                  <div className="mt-2 text-sm text-slate-300">Atualizacao de camadas em janela curta</div>
                </div>
              </div>

              <div className="mt-7 rounded-[28px] border border-slate-800 bg-slate-900/60 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Comparador estadual x municipal</div>
                    <div className="mt-1 text-lg font-semibold text-white">
                      Transparencia, integridade e execucao em {selectedMunicipality.nome}
                    </div>
                  </div>
                  <Button variant="outline" className="rounded-full border-slate-700 bg-transparent hover:bg-slate-900">
                    Ver todos os municipios
                  </Button>
                </div>

                <div className="space-y-4">
                  {[
                    { label: "Transparencia", local: selectedMunicipality.transparencia, estado: data.overview.transparencyScore },
                    { label: "Integridade", local: selectedMunicipality.integridade, estado: data.overview.integrityScore },
                    { label: "Execucao de obras", local: selectedMunicipality.execucao, estado: data.overview.obraScore },
                  ].map((row) => (
                    <div key={row.label} className="space-y-2">
                      <div className="flex items-center justify-between text-sm text-slate-200">
                        <span>{row.label}</span>
                        <span>Municipio {row.local} / Estado {row.estado}</span>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="space-y-2">
                          <Progress value={row.local} className="h-2.5 bg-slate-800 [&>div]:bg-cyan-400" />
                          <div className="text-xs text-slate-400">{selectedMunicipality.nome}</div>
                        </div>
                        <div className="space-y-2">
                          <Progress value={row.estado} className="h-2.5 bg-slate-800 [&>div]:bg-emerald-400" />
                          <div className="text-xs text-slate-400">{data.nome}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
              <SectionHeader
                eyebrow="Leitura por servico"
                title="Desempenho de servicos publicos"
                description="Uma boa pagina regional precisa traduzir orcamento em entrega. Aqui, o usuario entende se o gasto esta virando servico."
                action={<SourceBadge kind="estimado" />}
              />

              <div className="mt-7 space-y-4">
                {data.serviceIndicators.map((indicator) => (
                  <div key={indicator.area} className="rounded-3xl border border-slate-800 bg-slate-900/60 p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="text-base font-medium text-white">{indicator.area}</div>
                      <div className="text-sm text-slate-300">{indicator.score}/100</div>
                    </div>
                    <Progress value={indicator.score} className="h-2.5 bg-slate-800 [&>div]:bg-cyan-400" />
                    <p className="mt-3 text-sm leading-6 text-slate-300">{indicator.note}</p>
                    <div className="mt-2 text-xs text-slate-500">Fonte base: {indicator.source}</div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Tabs defaultValue="gastos" className="space-y-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <SectionHeader
                eyebrow="Radar operacional"
                title="Gastos, obras, contratos e alertas"
                description="O usuario deve conseguir sair do agregado e cair no item auditavel: contrato, obra, alerta, representante ou dossie."
              />
              <TabsList className="h-auto flex-wrap gap-2 rounded-2xl bg-slate-900/90 p-1.5">
                <TabsTrigger value="gastos" className="rounded-xl data-[state=active]:bg-cyan-500 data-[state=active]:text-slate-950">Orcamento</TabsTrigger>
                <TabsTrigger value="obras" className="rounded-xl data-[state=active]:bg-cyan-500 data-[state=active]:text-slate-950">Obras e contratos</TabsTrigger>
                <TabsTrigger value="integridade" className="rounded-xl data-[state=active]:bg-cyan-500 data-[state=active]:text-slate-950">Integridade</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="gastos">
              <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
                <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Gasto consolidado</div>
                      <div className="mt-2 text-3xl font-semibold text-white">Painel por funcao e benchmark</div>
                    </div>
                    <SourceBadge kind="oficial" />
                  </div>

                  <div className="mt-6 space-y-4">
                    {data.budget.map((item) => (
                      <div key={item.area} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                        <div className="mb-2 flex items-center justify-between text-sm text-slate-200">
                          <span>{item.area}</span>
                          <span>{item.percentual}%</span>
                        </div>
                        <Progress value={item.percentual} className="h-2.5 bg-slate-800 [&>div]:bg-emerald-400" />
                        <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                          <span>{item.valor}</span>
                          <span>{item.benchmark}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Indice de qualidade do gasto</div>
                      <div className="mt-2 text-3xl font-semibold text-white">{data.overview.gastoQualidade}/100</div>
                    </div>
                    <div className="flex gap-2">
                      <SourceBadge kind="ia" />
                      <SourceBadge kind="oficial" />
                    </div>
                  </div>

                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    {[
                      {
                        title: "O que o jornalista pode fazer",
                        copy: "Abrir a serie historica, comparar com estados pares e exportar a base para apuracao externa.",
                      },
                      {
                        title: "O que o cidadao pode fazer",
                        copy: "Ver se o municipio esta acima ou abaixo da media e abrir os gastos por funcao e por orgao.",
                      },
                      {
                        title: "Leitura metodologica",
                        copy: "Esse indice cruza gasto executado, consistencia da publicacao e sinais de entrega do servico.",
                      },
                      {
                        title: "Drill-down disponivel",
                        copy: "Estado > municipio > funcao > orgao > contrato > representante relacionado.",
                      },
                    ].map((item) => (
                      <div key={item.title} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                        <div className="text-sm font-medium text-white">{item.title}</div>
                        <p className="mt-2 text-sm leading-6 text-slate-300">{item.copy}</p>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="obras">
              <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
                <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Obras e contratos rastreados</div>
                      <div className="mt-2 text-3xl font-semibold text-white">{data.overview.obraScore}/100</div>
                    </div>
                    <div className="flex gap-2">
                      <SourceBadge kind="oficial" />
                      <SourceBadge kind="alerta" />
                    </div>
                  </div>

                  <div className="mt-6 space-y-4">
                    {data.works.map((work) => (
                      <div key={work.nome} className="rounded-3xl border border-slate-800 bg-slate-900/60 p-5">
                        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="text-lg font-semibold text-white">{work.nome}</div>
                              <Badge variant="outline" className={cn("rounded-full px-2.5 py-1 text-[11px]", workStatusClass(work.status))}>
                                {work.status}
                              </Badge>
                            </div>
                            <div className="text-sm text-slate-300">{work.orgao}</div>
                            <div className="text-xs text-slate-500">{work.municipio} • Fonte base: {work.fonte}</div>
                          </div>

                          <div className="grid gap-2 text-right">
                            <div className="text-2xl font-semibold text-white">{work.valor}</div>
                            <div className="text-sm text-slate-400">Prazo {work.prazo}</div>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button size="sm" className="rounded-full bg-white text-slate-950 hover:bg-slate-100">Abrir obra</Button>
                          <Button size="sm" variant="outline" className="rounded-full border-slate-700 bg-transparent hover:bg-slate-900">Ver contrato</Button>
                          <Button size="sm" variant="outline" className="rounded-full border-slate-700 bg-transparent hover:bg-slate-900">Ver dossie dos atores</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Rede politica-contrato-empresa</div>
                      <div className="mt-2 text-2xl font-semibold text-white">Ligacoes que o Radar deve revelar</div>
                    </div>
                    <SourceBadge kind="editorial" />
                  </div>

                  <div className="mt-6 grid gap-4">
                    {[
                      {
                        icon: Landmark,
                        title: "Representante da regiao",
                        copy: "Conecta governador, prefeito, deputados e vereadores ao territorio e aos orgaos executores.",
                      },
                      {
                        icon: Building2,
                        title: "Contrato ou obra",
                        copy: "Cada contrato precisa abrir orgao, fornecedor, valor, fase, aditivo, prazo e fonte oficial.",
                      },
                      {
                        icon: Scale,
                        title: "Risco e controle",
                        copy: "Alertas devem apontar tribunal, processo, sancao, sobrepreco, atraso ou inconsistencias.",
                      },
                    ].map((item) => (
                      <div key={item.title} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                        <item.icon className="mb-3 h-5 w-5 text-cyan-200" />
                        <div className="text-base font-medium text-white">{item.title}</div>
                        <p className="mt-2 text-sm leading-6 text-slate-300">{item.copy}</p>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </TabsContent>
            <TabsContent value="integridade">
              <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
                <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Alertas de integridade</div>
                      <div className="mt-2 text-3xl font-semibold text-white">{data.alerts.length} focos priorizados</div>
                    </div>
                    <div className="flex gap-2">
                      <SourceBadge kind="alerta" />
                      <SourceBadge kind="oficial" />
                    </div>
                  </div>

                  <div className="mt-6 space-y-4">
                    {data.alerts.map((alert) => {
                      const meta = alertMeta(alert.level);
                      const Icon = meta.icon;
                      return (
                        <div key={alert.title} className={cn("rounded-3xl border p-5", meta.style)}>
                          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                            <div className="space-y-2">
                              <div className="flex items-center gap-2">
                                <Icon className="h-5 w-5" />
                                <Badge variant="outline" className="rounded-full border-white/15 bg-black/10 text-[11px] text-current">
                                  {meta.badge}
                                </Badge>
                              </div>
                              <div className="text-lg font-semibold text-white">{alert.title}</div>
                              <p className="max-w-2xl text-sm leading-6 text-current/90">{alert.summary}</p>
                              <div className="text-xs text-current/80">Base de leitura: {alert.source}</div>
                            </div>

                            <Button variant="outline" className="rounded-full border-white/20 bg-transparent text-current hover:bg-black/10">
                              {alert.action}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>

                <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-slate-400">Regras de confiabilidade</div>
                      <div className="mt-2 text-2xl font-semibold text-white">Como diferenciar cada camada</div>
                    </div>
                    <SourceBadge kind="editorial" />
                  </div>

                  <div className="mt-6 space-y-4">
                    {[
                      {
                        kind: "oficial" as const,
                        title: "Dado oficial bruto",
                        copy: "Vem de portais oficiais, APIs governamentais, diarios oficiais, tribunais e bases publicas primarias.",
                      },
                      {
                        kind: "estimado" as const,
                        title: "Dado estimado ou modelado",
                        copy: "Derivado de agregacoes, benchmarks e regras transparentes. Nunca substitui o dado oficial quando ele existe.",
                      },
                      {
                        kind: "ia" as const,
                        title: "Leitura de IA",
                        copy: "Explica, resume e sinaliza padroes. Nao cria fato novo e deve apontar fontes de sustentacao.",
                      },
                      {
                        kind: "alerta" as const,
                        title: "Alerta ou risco",
                        copy: "Sinaliza algo que merece atencao. Nao equivale a irregularidade comprovada sem documento robusto.",
                      },
                    ].map((item) => (
                      <div key={item.title} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                        <div className="mb-2 flex items-center gap-2">
                          <SourceBadge kind={item.kind} />
                          <div className="text-sm font-medium text-white">{item.title}</div>
                        </div>
                        <p className="text-sm leading-6 text-slate-300">{item.copy}</p>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </TabsContent>
          </Tabs>

          <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
            <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
              <SectionHeader
                eyebrow="Atores politicos"
                title="Representantes e dossies conectados"
                description="O Radar so vira produto forte quando conecta a regiao aos agentes politicos que a executam ou representam."
                action={<SourceBadge kind="oficial" />}
              />

              <div className="mt-7 grid gap-4 md:grid-cols-2">
                {data.representatives.map((person) => (
                  <div key={person.nome} className="rounded-3xl border border-slate-800 bg-slate-900/60 p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <Badge variant="outline" className="rounded-full border-slate-700 bg-slate-950/60 text-[11px] text-slate-300">
                        {person.eixo}
                      </Badge>
                      <Users className="h-4 w-4 text-cyan-200" />
                    </div>
                    <div className="text-lg font-semibold text-white">{person.nome}</div>
                    <div className="mt-1 text-sm text-slate-300">{person.cargo} • {person.partido}</div>
                    <div className="mt-4 flex gap-2">
                      <Button asChild size="sm" className="rounded-full bg-white text-slate-950 hover:bg-slate-100">
                        <Link to={person.perfil}>Ver dossie</Link>
                      </Button>
                      <Button size="sm" variant="outline" className="rounded-full border-slate-700 bg-transparent hover:bg-slate-900">
                        Ver ligacoes locais
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
              <SectionHeader
                eyebrow="Comparador"
                title="Municipios do mesmo estado"
                description="Comparar municipios da mesma unidade federativa ajuda o usuario a ver quem publica melhor, executa melhor e concentra mais alertas."
                action={<SourceBadge kind="oficial" />}
              />

              <div className="mt-7 overflow-hidden rounded-[28px] border border-slate-800">
                <div className="grid grid-cols-[1.4fr_repeat(4,0.9fr)] bg-slate-900/80 px-4 py-3 text-[11px] uppercase tracking-[0.22em] text-slate-400">
                  <div>Municipio</div>
                  <div>Transp.</div>
                  <div>Integr.</div>
                  <div>Execucao</div>
                  <div>Leitura</div>
                </div>
                <div className="divide-y divide-slate-800 bg-slate-950/40">
                  {data.municipalities.map((row) => (
                    <div key={row.nome} className="grid grid-cols-[1.4fr_repeat(4,0.9fr)] items-center px-4 py-4 text-sm">
                      <div>
                        <div className="font-medium text-white">{row.nome}</div>
                        <div className="text-xs text-slate-500">{row.alerta}</div>
                      </div>
                      <div className="text-slate-200">{row.transparencia}</div>
                      <div className="text-slate-200">{row.integridade}</div>
                      <div className="text-slate-200">{row.execucao}</div>
                      <div>
                        <Button variant="link" className="h-auto p-0 text-cyan-300">Abrir</Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          <Card className="border-slate-800/80 bg-slate-950/70 p-6 md:p-7">
            <SectionHeader
              eyebrow="Metodologia e fontes"
              title="Como o Radar explica, calcula e prova"
              description="Cada indicador precisa dizer se e dado oficial, estimativa, leitura de IA ou alerta. E o usuario deve ter acesso facil ao caminho metodologico."
              action={
                <div className="flex gap-2">
                  <SourceBadge kind="oficial" />
                  <SourceBadge kind="estimado" />
                  <SourceBadge kind="ia" />
                </div>
              }
            />

            <div className="mt-7 grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
              <div className="space-y-4">
                {data.sources.map((group) => (
                  <div key={group.group} className="rounded-3xl border border-slate-800 bg-slate-900/60 p-5">
                    <div className="mb-3 text-sm font-medium text-white">{group.group}</div>
                    <div className="space-y-2">
                      {group.items.map((item) => (
                        <div key={item} className="flex items-start gap-2 text-sm leading-6 text-slate-300">
                          <CheckCircle2 className="mt-1 h-4 w-4 flex-none text-cyan-300" />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid gap-4">
                {[
                  {
                    icon: Globe2,
                    title: "Microcopy de titulo",
                    body: "Radar Regional de Integridade e Execucao Publica",
                  },
                  {
                    icon: BarChart3,
                    title: "Subtitulo sugerido",
                    body: "Compare estados e municipios, acompanhe gasto, obras, contratos e alertas com base em fontes oficiais e leitura explicada.",
                  },
                  {
                    icon: Sparkles,
                    title: "Tooltip de indice",
                    body: "Indice calculado a partir de dados oficiais, series historicas e regras publicas. Quando houver estimativa ou IA, isso aparece explicitamente na interface.",
                  },
                  {
                    icon: Banknote,
                    title: "Acao esperada",
                    body: "O usuario pode exportar a base, abrir contratos, seguir representantes e compartilhar uma visao especifica da regiao.",
                  },
                ].map((item) => (
                  <div key={item.title} className="rounded-3xl border border-slate-800 bg-slate-900/60 p-5">
                    <item.icon className="mb-3 h-5 w-5 text-cyan-200" />
                    <div className="text-sm font-medium text-white">{item.title}</div>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{item.body}</p>
                  </div>
                ))}

                <div className="rounded-3xl border border-cyan-500/30 bg-cyan-500/10 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">Roadmap visual da pagina</div>
                      <p className="mt-2 text-sm leading-6 text-cyan-50/90">
                        MVP com agregados estaduais, comparador municipal, obras, alertas e metodologia. Versao avancada com mapa interativo, series historicas, rede politico-contrato-empresa e API publica.
                      </p>
                    </div>
                    <Button variant="outline" className="rounded-full border-cyan-300/30 bg-white/10 text-white hover:bg-white/15">
                      Abrir backlog
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 bg-slate-950/80 py-10 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <p>© {new Date().getFullYear()} TRANSPARÊNCIABR — O PODER DO CONTROLE SOCIAL.</p>
          <p className="mt-2 text-slate-600">Dado oficial, leitura explicada e caminhos de auditoria para cidadania e jornalismo.</p>
        </div>
      </footer>
    </div>
  );
}

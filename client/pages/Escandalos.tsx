import { useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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

// ─── Types ───────────────────────────────────────────────────────────────────

type StatusType = "investigacao" | "julgamento" | "encerrado" | "condenado" | "arquivado";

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

// ─── Dados dos escândalos ─────────────────────────────────────────────────────

const ESCANDALOS: Escandalo[] = [
  {
    id: "inss-descontos-indevidos",
    titulo: "Caso INSS",
    subtitulo: "Fraude em Descontos Indevidos em Benefícios",
    status: "investigacao",
    ultimaAtualizacao: "05 abr 2026",
    valorEnvolvido: "R$ 6,3 bilhões estimados",
    orgaosEnvolvidos: ["Polícia Federal", "CGU", "TCU", "MPF", "Senado Federal"],
    resumo30s: "Associações de beneficiários do INSS descontavam automaticamente parcelas dos benefícios de aposentados e pensionistas sem autorização real — em muitos casos, de pessoas que nem sabiam que eram filiadas.",
    explicacaoSimples: "Imagine que alguém debitasse R$ 30 por mês da sua conta sem você ter pedido. Isso aconteceu com milhões de aposentados, via descontos automáticos de entidades que supostamente eram sindicatos ou associações. O dinheiro saía e as pessoas não sabiam.",
    explicacaoDetalhada: "O esquema envolveu associações credenciadas pelo INSS que tinham autorização para descontar mensalidades dos benefícios. Entretanto, essas entidades passaram a incluir pessoas sem consentimento real, muitas vezes analfabetas ou com alto grau de vulnerabilidade. A Polícia Federal identificou que parte dos recursos era desviada para enriquecimento ilícito de gestores e que houve corrupção de servidores do INSS para facilitar o credenciamento.",
    explicacaoTecnica: "O caso envolve os tipos penais de estelionato qualificado (art. 171 §3º CP), corrupção passiva (art. 317 CP), peculato (art. 312 CP) e organização criminosa (Lei 12.850/2013). O TCU instaurou tomada de contas especial. A CGU identificou falhas no sistema de consentimento eletrônico do INSS. O MPF abriu inquéritos civis e criminais. O STJ analisa competências jurisdicionais.",
    fatosConfirmados: [
      "Pelo menos 2,8 milhões de beneficiários tiveram descontos sem autorização comprovada",
      "CGU identificou R$ 6,3 bilhões em descontos questionáveis entre 2019-2024",
      "Polícia Federal deflagrou Operação Sem Desconto com 100+ mandados em fev/2026",
      "INSS suspendeu novos credenciamentos de associações em jan/2026",
      "TCU determinou bloqueio de R$ 1,1 bilhão de entidades investigadas",
    ],
    emInvestigacao: [
      "Envolvimento de servidores ou ex-servidores do INSS no esquema",
      "Ligações políticas dos donos das entidades credenciadas",
      "Volume real de recursos desviados (estimativas variam de R$ 2 bi a R$ 6 bi)",
      "Se há coautoria de agentes públicos de alto escalão",
    ],
    narrativasPoliticas: [
      "Parlamentares ligados ao governo afirmam que o esquema era herança de gestões anteriores",
      "Oposição responsabiliza a gestão atual por demora em agir após primeiros alertas",
      "Entidades investigadas negam irregularidades e contestam dados da CGU",
    ],
    timeline: [
      {
        data: "Jan 2020",
        titulo: "Primeiros alertas internos",
        descricao: "Servidores do INSS registram inconsistências no sistema de descontos em ata interna.",
        tipo: "documento",
        iaExplica: "Funcionários do próprio INSS perceberam que algo estava errado, mas os alertas não foram levados adiante naquele momento.",
      },
      {
        data: "Mar 2024",
        titulo: "CGU inicia auditoria",
        descricao: "Controladoria-Geral da União começa amostragem de beneficiários e identifica padrão de descontos suspeitos.",
        tipo: "decisao",
        iaExplica: "A CGU é o órgão federal de controle interno. Quando ela encontra irregularidades, pode recomendar correções ou acionar outros órgãos — foi o que aconteceu aqui.",
      },
      {
        data: "Jan 2026",
        titulo: "INSS suspende credenciamentos",
        descricao: "Ministério da Previdência determina suspensão de novos convênios com associações enquanto investigação avança.",
        tipo: "decisao",
        iaExplica: "O governo parou de cadastrar novas entidades que poderiam fazer esses descontos — como travar uma torneira enquanto conserta o cano.",
      },
      {
        data: "Fev 2026",
        titulo: "Operação Sem Desconto — PF",
        descricao: "Polícia Federal cumpre 108 mandados de busca e apreensão em 12 estados. Celulares, computadores e documentos são recolhidos.",
        tipo: "denuncia",
        iaExplica: "A PF bateu na porta de suspeitos para pegar provas físicas. Isso significa que a investigação já tinha informação suficiente para essa etapa.",
      },
      {
        data: "Mar 2026",
        titulo: "TCU bloqueia R$ 1,1 bilhão",
        descricao: "Tribunal de Contas da União determina bloqueio preventivo de recursos de 23 entidades credenciadas.",
        tipo: "decisao",
        iaExplica: "O TCU bloqueou o dinheiro para que os investigados não pudessem movimentá-lo enquanto o processo corre — como um sequestro de bens.",
      },
      {
        data: "Abr 2026",
        titulo: "CPi aprovada no Senado",
        descricao: "Senado aprova abertura de Comissão Parlamentar de Inquérito para investigar o caso.",
        tipo: "votacao",
        iaExplica: "Uma CPI é um grupo de senadores que investiga um assunto específico com poderes ampliados — podem convocar qualquer pessoa para depor.",
      },
    ],
    envolvidos: [
      { nome: "Associações credenciadas pelo INSS", tipo: "empresa", papel: "Entidades que faziam os descontos — investigadas por inclusão fraudulenta de beneficiários", nivelEvidencia: "investigado", fonte: "PF / TCU" },
      { nome: "Ex-servidores do INSS", tipo: "pessoa", papel: "Suspeitos de facilitar credenciamento irregular em troca de vantagens", nivelEvidencia: "investigado", fonte: "PF" },
      { nome: "Polícia Federal", tipo: "orgao", papel: "Conduz a investigação criminal — Operação Sem Desconto", nivelEvidencia: "confirmado", fonte: "PF" },
      { nome: "CGU — Controladoria-Geral da União", tipo: "orgao", papel: "Auditoria que mapeou o volume dos descontos questionáveis", nivelEvidencia: "confirmado", fonte: "CGU" },
      { nome: "TCU — Tribunal de Contas da União", tipo: "orgao", papel: "Bloqueio preventivo de recursos das entidades investigadas", nivelEvidencia: "confirmado", fonte: "TCU" },
    ],
    votos: [
      { nome: "Senador Rodrigo Pacheco", partido: "PSD", uf: "MG", voto: "sim", descricaoVoto: "Votou a favor da abertura da CPI" },
      { nome: "Senador Eduardo Girão", partido: "Novo", uf: "CE", voto: "sim", descricaoVoto: "Votou a favor da abertura da CPI" },
      { nome: "Senadora Damares Alves", partido: "Republicanos", uf: "DF", voto: "sim", descricaoVoto: "Votou a favor da abertura da CPI" },
      { nome: "Senador Weverton", partido: "PDT", uf: "MA", voto: "nao", descricaoVoto: "Votou contra, alegando duplicidade com investigações já em curso" },
    ],
    documentos: [
      { titulo: "Relatório CGU — Descontos não autorizados INSS", tipo: "Relatório de auditoria", data: "Nov 2024", resumoIA: "Documento que mapeou 2,8 milhões de beneficiários com descontos suspeitos e estimou o volume total em R$ 6,3 bilhões.", url: "https://www.gov.br/cgu" },
      { titulo: "Portaria MPS nº 41/2026 — Suspensão de credenciamentos", tipo: "Ato normativo", data: "Jan 2026", resumoIA: "Determinou a suspensão imediata de novos convênios com associações enquanto a auditoria estava em andamento.", },
      { titulo: "Decisão TCU — Medida Cautelar de bloqueio", tipo: "Decisão judicial", data: "Mar 2026", resumoIA: "O TCU bloqueou preventivamente R$ 1,1 bilhão das entidades investigadas para evitar movimentação dos recursos.", },
    ],
    glossario: {
      "INSS": "Instituto Nacional do Seguro Social — paga aposentadorias, pensões e benefícios sociais",
      "CGU": "Controladoria-Geral da União — órgão de controle interno do governo federal",
      "TCU": "Tribunal de Contas da União — fiscaliza como o governo gasta dinheiro público",
      "MPF": "Ministério Público Federal — órgão que pode acusar criminalmente em casos federais",
      "CPI": "Comissão Parlamentar de Inquérito — grupo de parlamentares que investiga com poderes ampliados",
      "Tomada de contas especial": "Processo do TCU para apurar dano ao erário e identificar responsáveis",
      "Medida cautelar": "Decisão provisória para evitar que algo piore enquanto o processo corre",
      "Credenciamento": "Autorização oficial para uma entidade fazer descontos nos benefícios do INSS",
    },
    mudancasHoje: [
      "CPI do INSS realizou primeira reunião e elegeu relator — Senador Eduardo Girão (Novo-CE)",
      "PF pediu prorrogação do prazo de investigação por mais 60 dias",
      "Advogados de entidades investigadas contestaram bloqueio do TCU no STJ",
    ],
  },
  {
    id: "rachadinha-assembleia",
    titulo: "Caso Rachadinha",
    subtitulo: "Desvio de Salários de Funcionários de Gabinete",
    status: "julgamento",
    ultimaAtualizacao: "04 abr 2026",
    valorEnvolvido: "R$ 10 milhões estimados",
    orgaosEnvolvidos: ["Tribunal Regional Eleitoral", "MPE-RJ", "MPRJ", "PGR"],
    resumo30s: "Funcionários fantasmas ou reais eram obrigados a devolver parte do salário para uso pessoal do chefe — prática conhecida como 'rachadinha'. O caso mais famoso envolve gabinetes de deputados estaduais do Rio de Janeiro.",
    explicacaoSimples: "Imagine que você trabalha numa empresa, mas precisa devolver metade do seu salário para o chefe todo mês. Isso é a rachadinha. No caso, funcionários de câmaras legislativas faziam isso — recebiam salário público mas devolviam parte para o político.",
    explicacaoDetalhada: "Funcionários concursados ou contratados em cargos comissionados em gabinetes legislativos recebiam o salário integral, mas eram obrigados a depositar uma parte de volta ao parlamentar — por Pix, dinheiro em espécie ou transferências bancárias. Em alguns casos, as pessoas nem trabalhavam de fato (funcionários 'fantasmas'). O esquema é crime porque usa dinheiro público para benefício privado.",
    explicacaoTecnica: "O crime de peculato-furto (art. 312 §1º CP) ou peculato-desvio, associado a lavagem de dinheiro (Lei 9.613/1998) e, em casos eleitorais, ao crime eleitoral de captação ilícita de sufrágio e caixa 2. A competência pode ser da Justiça Eleitoral ou Estadual dependendo da natureza do mandato e do uso dos recursos.",
    fatosConfirmados: [
      "MPRJ identificou depósitos regulares de funcionários para contas do investigado",
      "Extratos bancários mostram padrão consistente de transferências",
      "Depoimentos de ex-funcionários confirmaram a prática sob coação",
      "Tribunal de Contas do Estado identificou irregularidades nos registros de ponto",
    ],
    emInvestigacao: [
      "Destino final do dinheiro desviado",
      "Envolvimento de outros gabinetes na mesma prática",
      "Se recursos foram usados em campanhas eleitorais",
    ],
    narrativasPoliticas: [
      "Defesa alega que as transferências eram doações voluntárias de servidores partidários",
      "Acusação diz que havia coação velada e que a posição de chefe tornava impossível uma recusa",
    ],
    timeline: [
      { data: "2019", titulo: "Denúncia inicial", descricao: "Ex-funcionário faz denúncia ao Ministério Público", tipo: "denuncia", iaExplica: "Alguém de dentro do esquema decidiu falar — isso é comum quando a pessoa sai do cargo e não precisa mais do 'chefe'." },
      { data: "2021", titulo: "Quebra de sigilo bancário", descricao: "Juiz autoriza acesso a extratos bancários dos investigados", tipo: "decisao", iaExplica: "Com os extratos, investigadores podem ver todas as movimentações de dinheiro — isso é uma das ferramentas mais poderosas na investigação de desvios." },
      { data: "2024", titulo: "Denúncia criminal aceita", descricao: "Tribunal aceita a denúncia formal do MP — processo penal começa oficialmente", tipo: "decisao", iaExplica: "Aceitar a denúncia não é condenar — é o tribunal dizendo 'esse caso tem fundamento suficiente para virar um processo'." },
      { data: "Abr 2026", titulo: "Fase de instrução processual", descricao: "Testemunhas e réus são ouvidos — fase que antecede julgamento final", tipo: "audiencia", iaExplica: "É a etapa onde todas as provas são apresentadas formalmente e cada lado tem direito de questionar o que foi apresentado." },
    ],
    envolvidos: [
      { nome: "Parlamentar investigado", tipo: "pessoa", papel: "Chefe do gabinete onde ocorria a prática — identificada na denúncia formal", nivelEvidencia: "investigado", fonte: "MPRJ" },
      { nome: "Ex-funcionários do gabinete", tipo: "pessoa", papel: "Testemunhas e vítimas — fizeram depósitos conforme investigação", nivelEvidencia: "confirmado", fonte: "MPRJ / extrato bancário" },
      { nome: "MPRJ / MPE-RJ", tipo: "orgao", papel: "Conduziram a investigação e apresentaram a denúncia", nivelEvidencia: "confirmado", fonte: "MPRJ" },
    ],
    votos: [],
    documentos: [
      { titulo: "Denúncia criminal — MPRJ", tipo: "Peça processual", data: "2023", resumoIA: "Documento formal onde o MP acusa o parlamentar — detalha os crimes, as provas e pede que o Tribunal inicie o processo penal." },
    ],
    glossario: {
      "Rachadinha": "Prática de forçar funcionários públicos a devolver parte do salário ao político que os nomeou",
      "Funcionário fantasma": "Pessoa que recebe salário público mas não trabalha de fato",
      "Peculato": "Crime de se apropriar de dinheiro público que estava sob sua responsabilidade",
      "Denúncia (jurídica)": "Documento onde o MP acusa alguém formalmente — diferente de uma denúncia popular",
      "Instrução processual": "Fase onde as provas são apresentadas antes do julgamento final",
    },
    mudancasHoje: [
      "Audiência de oitiva de testemunhas realizada no TRE-RJ",
      "Defesa pediu adiamento alegando falta de acesso a documentos",
    ],
  },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function statusConfig(status: StatusType) {
  switch (status) {
    case "investigacao": return { label: "Em investigação", color: "border-amber-500/40 bg-amber-500/10 text-amber-300", dot: "bg-amber-400" };
    case "julgamento": return { label: "Em julgamento", color: "border-sky-500/40 bg-sky-500/10 text-sky-300", dot: "bg-sky-400" };
    case "condenado": return { label: "Condenado", color: "border-rose-500/40 bg-rose-500/10 text-rose-300", dot: "bg-rose-400" };
    case "encerrado": return { label: "Encerrado", color: "border-slate-500/40 bg-slate-500/10 text-slate-300", dot: "bg-slate-400" };
    case "arquivado": return { label: "Arquivado", color: "border-muted/40 bg-muted/10 text-muted-foreground", dot: "bg-muted-foreground" };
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
            <div className="text-right">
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
        <div className="border-b border-border/40 bg-primary/5 p-6">
          <div className="mb-3 flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" aria-hidden />
            <h3 className="font-bold">Entenda em 30 segundos</h3>
          </div>
          <p className="text-sm leading-7">{caso.resumo30s}</p>
        </div>

        {/* Modos de explicação */}
        <div className="p-6">
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium text-muted-foreground">Nível de explicação</span>
          </div>
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Selecionar nível de explicação">
            {modos.map(m => (
              <button
                key={m.id}
                onClick={() => setModo(m.id)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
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
                      <span className="text-[10px]">{te.icon}</span>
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
              Mapa de envolvidos
            </h3>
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
                    <div className="text-right">
                      <Badge variant="outline" className={`text-xs ${evidenciaConfig(e.nivelEvidencia)}`}>
                        {e.nivelEvidencia === "confirmado" ? "Confirmado" : e.nivelEvidencia === "investigado" ? "Investigado" : "Suspeito"}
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
            <Card className="border-border/60 p-6">
              <h3 className="mb-4 flex items-center gap-2 font-bold">
                <FileText className="h-5 w-5 text-primary" aria-hidden />
                Documentos e provas
              </h3>
              <div className="space-y-3">
                {caso.documentos.map((d, i) => (
                  <div key={i} className="rounded-xl border border-border/40 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{d.titulo}</p>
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
                          href={d.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-none rounded border border-border/50 p-2 transition hover:border-primary/50 hover:text-primary"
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
                className="flex-1 rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                aria-label="Campo de pergunta sobre o caso"
              />
              <button
                onClick={handleChat}
                disabled={!chatInput.trim()}
                className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition hover:bg-primary/80 disabled:opacity-50"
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
  const [casoSelecionado, setCasoSelecionado] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  const caso = casoSelecionado ? ESCANDALOS.find(e => e.id === casoSelecionado) : null;

  const filtrados = ESCANDALOS.filter(e =>
    !busca || e.titulo.toLowerCase().includes(busca.toLowerCase()) || e.subtitulo.toLowerCase().includes(busca.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="pt-24 md:pt-28">
        {/* Hero */}
        <section className="border-b border-border/30 bg-gradient-to-b from-rose-950/20 to-background py-12 md:py-16" aria-labelledby="escandalos-heading">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="mb-2 flex items-center gap-2">
              <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-rose-500" aria-hidden />
              <span className="text-xs uppercase tracking-widest text-rose-400">Investigação em tempo real</span>
            </div>
            <h1 id="escandalos-heading" className="mb-3 text-4xl font-bold tracking-tight sm:text-5xl">
              Escândalos
            </h1>
            <p className="max-w-2xl text-lg text-muted-foreground">
              Dossiês inteligentes de investigação. Entenda cada caso em 30 segundos, com linha do tempo, mapa de envolvidos, documentos e IA explicando o que cada coisa significa.
            </p>

            {caso && (
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => setCasoSelecionado(null)}
                aria-label="Voltar para lista de escândalos"
              >
                ← Todos os casos
              </Button>
            )}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-12">
          {!caso ? (
            <>
              {/* Busca */}
              <div className="mb-6 flex items-center gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    value={busca}
                    onChange={e => setBusca(e.target.value)}
                    placeholder="Buscar caso..."
                    className="w-full rounded-xl border border-border bg-secondary/30 pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                    aria-label="Buscar escândalos"
                  />
                </div>
                <Badge variant="secondary">{filtrados.length} caso(s)</Badge>
              </div>

              {/* Cards de casos */}
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filtrados.map(e => {
                  const st = statusConfig(e.status);
                  return (
                    <button
                      key={e.id}
                      onClick={() => setCasoSelecionado(e.id)}
                      className="group rounded-2xl border border-border/60 bg-card/80 p-6 text-left transition hover:border-rose-500/40 hover:shadow-lg hover:shadow-rose-900/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      aria-label={`Ver dossiê: ${e.titulo}`}
                    >
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <Badge variant="outline" className={`${st.color} flex items-center gap-1.5 text-xs`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden />
                          {st.label}
                        </Badge>
                        <span className="text-xs text-muted-foreground">{e.ultimaAtualizacao}</span>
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

                      <div className="flex items-center justify-between">
                        <div className="flex flex-wrap gap-1">
                          {e.orgaosEnvolvidos.slice(0, 2).map(o => (
                            <span key={o} className="rounded-full bg-secondary/30 px-2 py-0.5 text-[10px] text-muted-foreground">{o}</span>
                          ))}
                          {e.orgaosEnvolvidos.length > 2 && (
                            <span className="rounded-full bg-secondary/30 px-2 py-0.5 text-[10px] text-muted-foreground">+{e.orgaosEnvolvidos.length - 2}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-xs font-medium text-rose-400 group-hover:gap-2 transition-all">
                          Ver dossiê <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {filtrados.length === 0 && (
                <Card className="p-8 text-center text-muted-foreground">
                  <Info className="mx-auto mb-3 h-10 w-10 opacity-30" aria-hidden />
                  Nenhum caso encontrado para "{busca}"
                </Card>
              )}

              {/* Aviso de dados */}
              <div className="mt-8 rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 text-sm text-amber-200/80">
                <AlertTriangle className="mb-1 inline mr-1.5 h-4 w-4" aria-hidden />
                <strong>Sobre os dados:</strong> Os dossiês são baseados em fontes oficiais verificáveis (PF, CGU, TCU, MPF, decisões judiciais). Informações "em investigação" não configuram condenação. Narrativas políticas são apresentadas separadamente dos fatos confirmados.
              </div>
            </>
          ) : (
            <DossieDetalhe caso={caso} />
          )}
        </section>
      </main>
    </div>
  );
}

import { createHash } from "node:crypto";
import type { EconomySeries, PolicyProposal } from "../../shared/economy";
import { formatEconomyValue, economyChange } from "../../shared/economy";
export const METHOD_VERSION = "economia-exante-v1";
export const POLICY_REFERENCES = [
  {
    title: "Guia de avaliação ex ante · Governo Federal",
    url: "https://www.gov.br/planejamento/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/cmap/publicacoes/guias/avaliacao_de_politicas_publicas_exante.pdf",
  },
  {
    title: "Metas Selic · Banco Central",
    url: "https://www.bcb.gov.br/controleinflacao/historicotaxasjuros",
  },
];
export function economicInputHash(series: EconomySeries[]) {
  return createHash("sha256")
    .update(
      JSON.stringify(
        series.map((item) => ({
          id: item.id,
          points: item.points,
          lastError: item.lastError,
          isStale: item.isStale,
        })),
      ),
    )
    .digest("hex");
}
export function brazilDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function baselinePolicies(series: EconomySeries[]): {
  summary: string;
  proposals: PolicyProposal[];
  limitations: string[];
} {
  const usable = series.filter((item) => item.points.length && !item.isStale);
  const ids = new Set(usable.map((item) => item.id));
  const evidence = (wanted: string[]) => wanted.filter((id) => ids.has(id));
  const read = (id: string) => {
    const item = usable.find((row) => row.id === id);
    if (!item) return "não disponível";
    const last = item.points[item.points.length - 1];
    return `${formatEconomyValue(last.value, item.unit)} (${last.label})`;
  };
  const inflation = usable.find((row) => row.id === "ipca12");
  const change = inflation ? economyChange(inflation) : null;
  const summary = `IPCA em doze meses: ${read("ipca12")}. Desocupação: ${read("unemployment")}. Crescimento real em quatro trimestres: ${read("gdpGrowth")}. ${change ? `O acumulado da inflação ${change.value > 0 ? "aumentou" : change.value < 0 ? "diminuiu" : "permaneceu igual"} em relação à observação anterior.` : "Não há comparação de inflação suficiente."} Estes indicadores descrevem a conjuntura e não identificam sozinhos suas causas.`;
  const proposals: PolicyProposal[] = [
    {
      id: "skills",
      title: "Piloto de qualificação ligado à demanda de trabalho",
      evidenceIds: evidence(["unemployment", "gdpGrowth"]),
      action:
        "Mapear vagas e barreiras locais, selecionar uma formação curta com empregadores e testar a oferta antes de ampliar o programa.",
      why: "A desocupação e a atividade ajudam a dimensionar o contexto, mas não revelam se a causa é falta de vagas ou de competências. O piloto deve testar essa hipótese com dados de demanda.",
      authority:
        "Órgãos de trabalho e educação, estados, municípios e instituições de formação, dentro de suas competências.",
      cost: "Não estimado. Exige custo por participante, capacidade de atendimento, desenho de seleção e fonte orçamentária.",
      risks: [
        "Formação sem vagas correspondentes pode desperdiçar recursos.",
        "Seleção inadequada pode excluir quem enfrenta maiores barreiras.",
      ],
      alternative:
        "Comparar qualificação com intermediação de vagas e apoio à permanência, sem assumir que formação é sempre a melhor resposta.",
      metrics: [
        "Emprego e renda dos participantes comparados a grupo de referência.",
        "Custo por colocação adicional e permanência no emprego.",
      ],
      horizon:
        "Diagnóstico e piloto; avaliação de resultados antes de expansão.",
      distribution:
        "Avaliar acesso por renda, território e barreiras de participação, sem usar médias nacionais como diagnóstico local.",
      missingEvidence: [
        "Vagas, informalidade, participação na força de trabalho e renda por território.",
        "Custos unitários e capacidade de execução.",
      ],
    },
    {
      id: "spending",
      title: "Revisar a qualidade do gasto e priorizar projetos avaliados",
      evidenceIds: evidence(["gdpGrowth", "selic"]),
      action:
        "Avaliar programas e projetos existentes, publicar custos e resultados e priorizar uma carteira com critérios transparentes e avaliação de execução.",
      why: "Juros e atividade afetam o contexto de financiamento, mas não medem o espaço fiscal. Avaliação ex ante permite comparar alternativas antes de comprometer recursos.",
      authority:
        "Executivo responsável pelo orçamento e Legislativo na autorização, com participação dos órgãos de controle.",
      cost: "Não estimado. Nenhuma economia ou expansão de gasto foi calculada sem dados fiscais e de programas.",
      risks: [
        "Cortes baseados apenas em médias podem prejudicar serviços essenciais.",
        "Projetos com boa avaliação inicial podem falhar por execução ou governança.",
      ],
      alternative:
        "Comparar manutenção, redesenho e encerramento de programas, preservando obrigações e avaliando impactos distributivos.",
      metrics: [
        "Custo por resultado entregue, cumprimento de etapas e avaliação independente.",
        "Efeito orçamentário auditado, sem confundir anúncio e realização.",
      ],
      horizon:
        "Revisão no ciclo orçamentário e acompanhamento durante a execução.",
      distribution:
        "Identificar quem recebe o benefício e quem arca com eventual redução ou realocação de recursos.",
      missingEvidence: [
        "Receitas, despesas, dívida, obrigações legais e custos dos programas.",
        "Projetos, cronogramas e capacidade de execução.",
      ],
    },
    {
      id: "supply",
      title: "Diagnosticar gargalos de oferta antes de intervir em preços",
      evidenceIds: evidence(["ipca12", "ipcaMonth", "exchange"]),
      action:
        "Desagregar a inflação por grupos, investigar gargalos de logística e concorrência e testar uma intervenção específica com prazo e avaliação.",
      why: "IPCA e câmbio mostram movimentos agregados; não provam que um gargalo específico causou a inflação. A proposta depende de confirmar o problema setorial antes de atuar.",
      authority:
        "Órgãos responsáveis por concorrência, infraestrutura e regulação, com coordenação entre entes federativos.",
      cost: "Não estimado. Investimento, custo regulatório e financiamento precisam ser calculados por medida.",
      risks: [
        "Diagnóstico errado pode direcionar recursos para um gargalo inexistente.",
        "Benefícios podem demorar ou não chegar ao consumidor.",
      ],
      alternative:
        "Comparar remoção do entrave identificado com outras medidas de proteção de renda, considerando financiamento e efeitos indiretos.",
      metrics: [
        "Custo e prazo logístico no setor atendido.",
        "Preços, competição e disponibilidade comparados a setores ou regiões de referência.",
      ],
      horizon: "Diagnóstico, teste delimitado e avaliação antes de ampliação.",
      distribution:
        "Analisar efeitos sobre consumidores e produtores; os ganhos e custos podem variar por setor e renda.",
      missingEvidence: [
        "Inflação desagregada, custos setoriais, margens e dados de concorrência.",
        "Impacto fiscal e regulatório de cada medida.",
      ],
    },
  ].filter((proposal) => proposal.evidenceIds.length > 0);
  return {
    summary,
    proposals,
    limitations: [
      "Propostas exploratórias para avaliação pública; não são plano oficial de governo, previsão ou garantia de resultado.",
      "As séries têm períodos e frequências diferentes. Não há identificação causal ou modelo fiscal completo.",
      "Custos, metas quantitativas e efeitos sobre crescimento não foram estimados.",
      "Os referenciais metodológicos explicam como avaliar políticas; não demonstram que uma proposta específica funcionará.",
    ],
  };
}

import { CEILING_REFERENCE, evaluateRemuneration } from "../supersalary/ceiling";

/**
 * Enxame de agentes de análise. Cada agente é uma regra determinística sobre dados
 * já armazenados. Nenhum agente chama modelo de linguagem: o texto sai de modelos
 * fixos e de campos do banco, e cada afirmação traz a fonte do registro.
 */

export interface RemunerationInput {
  period: string;
  sphere: string;
  organization: string;
  personName: string;
  roleTitle: string;
  grossCents: number;
  indemnityCents: number;
  sourceUrl: string;
}

export interface AuditorFinding {
  personName: string;
  organization: string;
  period: string;
  totalCents: number;
  excessCents: number;
  sourceUrl: string;
  text: string;
}

export interface ReferenceEntry {
  country: string;
  instrument: string;
  sourceUrl: string;
  verifiedBy: string;
  verifiedAt: string;
  summary: string;
}

export interface SwarmOutput {
  auditor: { findings: AuditorFinding[]; recordsReviewed: number };
  juridico: { sections: Array<{ heading: string; paragraphs: string[] }>; reviewNotice: string };
  internacional: { references: ReferenceEntry[]; notice: string };
}

export function runAuditor(records: RemunerationInput[]): SwarmOutput["auditor"] {
  const findings: AuditorFinding[] = [];
  for (const record of records) {
    const evaluation = evaluateRemuneration({ grossCents: record.grossCents, indemnityCents: record.indemnityCents });
    if (evaluation.status !== "acima_do_teto") continue;
    findings.push({
      personName: record.personName,
      organization: record.organization,
      period: record.period,
      totalCents: evaluation.totalCents,
      excessCents: evaluation.excessCents,
      sourceUrl: record.sourceUrl,
      text: `${record.personName} (${record.organization}, ${record.period}) recebeu total de ${formatBrl(evaluation.totalCents)}, ${formatBrl(evaluation.excessCents)} acima do teto de referência. Fonte: ${record.sourceUrl}`,
    });
  }
  findings.sort((a, b) => b.excessCents - a.excessCents);
  return { findings, recordsReviewed: records.length };
}

export function runJuridico(auditor: SwarmOutput["auditor"]): SwarmOutput["juridico"] {
  const sections: Array<{ heading: string; paragraphs: string[] }> = [
    {
      heading: "Fatos apurados",
      paragraphs: auditor.findings.length === 0
        ? ["Nenhum registro importado ultrapassa o teto de referência no recorte analisado."]
        : auditor.findings.map((finding) => finding.text),
    },
    {
      heading: "Fundamento de referência",
      paragraphs: [`Teto remuneratório: ${CEILING_REFERENCE}. Verbas indenizatórias só ficam fora do teto quando a lei as exclui expressamente.`],
    },
    {
      heading: "Encaminhamento",
      paragraphs: ["Os fatos acima podem ser encaminhados à autoridade competente para verificação. Este texto não afirma irregularidade e não substitui parecer jurídico."],
    },
  ];
  return {
    sections,
    reviewNotice: "Minuta gerada por regras. Revisão por profissional habilitado é obrigatória antes de qualquer uso.",
  };
}

export function runInternacional(references: ReferenceEntry[]): SwarmOutput["internacional"] {
  if (references.length === 0) {
    return { references: [], notice: "Nenhuma referência estrangeira verificada está cadastrada. Adicione entradas revisadas em server/agents/reference-registry.json." };
  }
  return { references, notice: "Referências cadastradas e verificadas manualmente, sem comparação automática de conteúdo." };
}

export function runSwarm(records: RemunerationInput[], references: ReferenceEntry[]): SwarmOutput {
  const auditor = runAuditor(records);
  return { auditor, juridico: runJuridico(auditor), internacional: runInternacional(references) };
}

export function formatBrl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

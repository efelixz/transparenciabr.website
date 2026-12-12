const RAW_LABELS: Record<string, string> = {
  camara: "Câmara dos Deputados",
  senado: "Senado Federal",
  tse: "TSE · cadastro eleitoral",
  assembleia: "Assembleia Legislativa",
  executivo_federal: "Executivo Federal",
  editorial: "Cadastro editorial",
  eleito: "Eleito (exercício não confirmado)",
  "ex-presidente": "Ex-presidente",
  historico: "Histórico",
  em_exercicio: "Em exercício",
  funcao_institucional: "Função institucional não eletiva",
  judiciario: "Judiciário",
  ministerio_publico: "Ministério Público Federal",
  banco_central: "Banco Central do Brasil",
  fora_de_exercicio: "Fora de exercício",
  licenciado: "Licenciado",
  suplente: "Suplente",
  investigacao: "Investigação",
  monitoramento: "Monitoramento",
  condenado: "Condenado",
  julgamento: "Em julgamento",
  orgao: "Órgão",
  pessoa: "Pessoa",
  empresa: "Empresa",
};

/** Converte um valor de data da API em Date válido, ou null. Nunca devolve Invalid Date. */
export function parseDateBR(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const date = new Date(`${value.trim()}T12:00:00`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateBR(
  value: string | number | Date | null | undefined,
  fallback = "data não informada",
): string {
  const date = parseDateBR(value);
  return date ? date.toLocaleDateString("pt-BR") : fallback;
}

export function formatDateTimeBR(
  value: string | number | Date | null | undefined,
  fallback = "data não informada",
): string {
  const date = parseDateBR(value);
  return date ? date.toLocaleString("pt-BR") : fallback;
}

/** Rótulo legível para tokens crus da API (camara, em_exercicio, ...), com acentos. */
export function humanizeLabel(value: string | null | undefined, fallback = "Não informado"): string {
  if (!value) return fallback;
  const key = value.trim().toLowerCase();
  if (RAW_LABELS[key]) return RAW_LABELS[key];
  const text = key.replace(/[_-]+/g, " ").trim();
  if (!text) return fallback;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function labelCasa(casa: string | null | undefined): string {
  if (!casa) return "Casa não informada";
  return RAW_LABELS[casa.trim().toLowerCase()] || humanizeLabel(casa);
}

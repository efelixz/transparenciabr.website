import { classificarCobertura, type CoberturaBase } from "@shared/estado-base";

/**
 * Leitura do envelope de GET /api/scandals ({ items, cobertura }).
 * Aceita também o formato antigo (array puro) para cache/testes, mas nesse
 * caso a cobertura é derivada honestamente: array vazio sem envelope é
 * tratado como base sem coleta registrada, nunca como "0 casos" de dado.
 */
export function normalizarListaEscandalos<TItem>(data: unknown): {
  items: TItem[];
  cobertura: CoberturaBase;
} {
  if (Array.isArray(data)) {
    return {
      items: data as TItem[],
      cobertura: classificarCobertura({
        rotulo: "dossiês com vínculo político documentado",
        totalNaBase: data.length,
        totalNoRecorte: data.length,
        oQueFalta: "curadoria com documento primário e revisão dupla para um caso sair do monitoramento e virar dossiê",
      }),
    };
  }
  const raw = (data ?? {}) as { items?: unknown; cobertura?: CoberturaBase };
  const items = Array.isArray(raw.items) ? (raw.items as TItem[]) : [];
  const cobertura =
    raw.cobertura && typeof raw.cobertura.estado === "string"
      ? raw.cobertura
      : classificarCobertura({
          rotulo: "dossiês com vínculo político documentado",
          totalNaBase: items.length,
          totalNoRecorte: items.length,
        });
  return { items, cobertura };
}

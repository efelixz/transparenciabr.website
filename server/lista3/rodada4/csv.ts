/**
 * Lista 3, Rodada 4 (itens 16–20) — helper de CSV de exportação oficial.
 * Uma fonte por arquivo, declarada pelo loader (nunca inferida do arquivo).
 * Linha inválida é contada como rejeitada pelo parser de cada item,
 * nunca corrigida por chute.
 */

export function normalizarCabecalho(h: string): string {
  return h
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_");
}

/** CSV (";" ou ",") -> linhas como mapa cabeçalho_normalizado -> valor. */
export function linhasCsv(csv: string): Array<Record<string, string>> {
  const linhas = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (linhas.length < 2) return [];
  const separador = linhas[0].includes(";") ? ";" : ",";
  const cab = linhas[0].split(separador).map(normalizarCabecalho);
  return linhas.slice(1).map((linha) => {
    const celulas = linha.split(separador);
    const registro: Record<string, string> = {};
    cab.forEach((nome, i) => {
      registro[nome] = (celulas[i] ?? "").trim();
    });
    return registro;
  });
}

export function hojeIso(agora = new Date()): string {
  return agora.toISOString().slice(0, 10);
}

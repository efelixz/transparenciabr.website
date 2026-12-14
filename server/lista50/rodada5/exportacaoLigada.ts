/**
 * Lista 50, Rodada 5, item 46 — Exportação CSV/PDF ligada.
 *
 * O motor já existe (server/lista4/rodada4/exportacao.ts: CSV RFC 4180,
 * anti-injeção de fórmula, coluna sensível recusa tudo, rodapé com
 * fonte+data de coleta, HTML imprimível para salvar como PDF) e a rota
 * já está montada em server/index.ts — mas SEM loader
 * (createLista4Rodada4Router() sem deps), ou seja, hoje exportar
 * responde 404 "sem fonte ligada". Esta é a camada de ligação que
 * faltava: registro de provedores por tipo de ficha, injetável pelo
 * coordenador com as consultas reais (político, município, contrato,
 * votação). Sem provedor para o tipo, a resposta é lacuna nomeada —
 * nunca arquivo vazio disfarçado de export.
 *
 * Guardas novas nesta camada: teto de linhas com recusa explícita (sem
 * truncamento silencioso) e nome de arquivo saneado a partir de
 * tipo+id, nunca do título livre da ficha.
 */
import {
  ExportacaoRecusada,
  gerarCsv,
  gerarHtmlImprimivel,
  type FichaExportavel,
} from "../../lista4/rodada4/exportacao";

export { ExportacaoRecusada };
export type { FichaExportavel };

export type TipoFichaExportavel = "politico" | "municipio" | "contrato" | "votacao";
export const TIPOS_FICHA: readonly TipoFichaExportavel[] = [
  "politico",
  "municipio",
  "contrato",
  "votacao",
];

/** Acima disto o export é recusado com motivo; paginar é decisão da fonte. */
export const MAX_LINHAS_EXPORT = 5_000;

export type ProvedorFicha = (
  id: string,
) => FichaExportavel | null | Promise<FichaExportavel | null>;

export type ProvedoresExportacao = Partial<Record<TipoFichaExportavel, ProvedorFicha>>;

export type ResultadoExportacao =
  | {
      ok: true;
      formato: "csv" | "html";
      contentType: string;
      nomeArquivo: string;
      corpo: string;
      linhas: number;
    }
  | { ok: false; status: 404 | 422; erro: string; lacuna?: string };

function nomeArquivoSeguro(tipo: string, id: string, formato: "csv" | "html"): string {
  const limpo = `${tipo}-${id}`
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^\.+/, "")
    .slice(0, 80);
  return `${limpo || "ficha"}.${formato === "csv" ? "csv" : "html"}`;
}

export async function exportarFichaLigada(
  provedores: ProvedoresExportacao,
  tipo: string,
  id: string,
  formato: "csv" | "html",
): Promise<ResultadoExportacao> {
  if (!TIPOS_FICHA.includes(tipo as TipoFichaExportavel)) {
    return {
      ok: false,
      status: 404,
      erro: `tipo de ficha desconhecido para export: ${tipo}`,
      lacuna: `tipos previstos: ${TIPOS_FICHA.join(", ")}`,
    };
  }
  const provedor = provedores[tipo as TipoFichaExportavel];
  if (!provedor) {
    return {
      ok: false,
      status: 404,
      erro: `export de ${tipo} ainda sem fonte ligada nesta rota`,
      lacuna: `ligar provedor real de ${tipo} (consulta com fonte oficial + data de coleta) na integração`,
    };
  }
  const ficha = await provedor(id);
  if (!ficha) {
    return { ok: false, status: 404, erro: `ficha de ${tipo} não encontrada: ${id}` };
  }
  if (ficha.linhas.length > MAX_LINHAS_EXPORT) {
    return {
      ok: false,
      status: 422,
      erro: `export recusado: ${ficha.linhas.length} linhas acima do teto de ${MAX_LINHAS_EXPORT} (sem truncamento silencioso; reduza o período/filtro na fonte)`,
    };
  }
  try {
    const corpo = formato === "csv" ? gerarCsv(ficha) : gerarHtmlImprimivel(ficha);
    return {
      ok: true,
      formato,
      contentType:
        formato === "csv" ? "text/csv; charset=utf-8" : "text/html; charset=utf-8",
      nomeArquivo: nomeArquivoSeguro(tipo, id, formato),
      corpo,
      linhas: ficha.linhas.length,
    };
  } catch (error) {
    if (error instanceof ExportacaoRecusada) {
      return { ok: false, status: 422, erro: error.message };
    }
    throw error;
  }
}

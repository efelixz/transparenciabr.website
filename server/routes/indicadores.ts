import { RequestHandler } from "express";
import { openDb } from "../db";
import { refreshIndicatorsIfNeeded } from "../updateIndicadores";
import { EconomicIndicator } from "@shared/api";

function buildAnaliseIA(indicador: {
  label: string;
  atual: string | null;
  variacao: string | null;
  explicacao: string | null;
  impacto: string | null;
  previsao_detalhada: string | null;
}) {
  return {
    resumo:
      indicador.previsao_detalhada ||
      `Análise automática: ${indicador.label} está em ${indicador.atual ?? "N/D"} e a variação recente registrada foi de ${indicador.variacao ?? "N/D"}.`,
    positivo:
      indicador.impacto ||
      "Quando esse indicador melhora, ele tende a favorecer previsibilidade, confiança e tomada de decisão.",
    negativo:
      `Se o movimento de ${indicador.label} caminhar em direção desfavorável, o efeito pode pressionar consumo, investimento e percepção de risco.`,
  };
}

export const getIndicadores: RequestHandler = async (_req, res) => {
  try {
    await refreshIndicatorsIfNeeded();

    const db = openDb();
    const rows = db
      .prepare("SELECT * FROM indicadores_economicos ORDER BY id ASC")
      .all() as Array<Record<string, unknown>>;
    db.close();

    const parsed: EconomicIndicator[] = rows.map((row) => ({
      id: Number(row.id),
      label: String(row.label),
      icone: row.icone ? String(row.icone) : null,
      atual: row.atual ? String(row.atual) : null,
      ano: row.ano ? String(row.ano) : null,
      cinco: row.cinco ? String(row.cinco) : null,
      variacao: row.variacao ? String(row.variacao) : null,
      grafico: row.grafico ? JSON.parse(String(row.grafico)) : [],
      explicacao: row.explicacao ? String(row.explicacao) : null,
      impacto: row.impacto ? String(row.impacto) : null,
      previsao: row.previsao ? String(row.previsao) : null,
      previsaoDetalhada: row.previsao_detalhada ? String(row.previsao_detalhada) : null,
      alerta: row.alerta ? String(row.alerta) : null,
      detalhe: row.detalhe ? String(row.detalhe) : null,
      atualizadoEm: row.atualizado_em ? String(row.atualizado_em) : null,
      fonte: row.fonte_nome
        ? {
            nome: String(row.fonte_nome),
            link: row.fonte_link ? String(row.fonte_link) : "",
            calculo: row.fonte_calculo ? String(row.fonte_calculo) : "",
            tratamento: row.fonte_tratamento ? String(row.fonte_tratamento) : "",
          }
        : null,
      analiseIA: buildAnaliseIA({
        label: String(row.label),
        atual: row.atual ? String(row.atual) : null,
        variacao: row.variacao ? String(row.variacao) : null,
        explicacao: row.explicacao ? String(row.explicacao) : null,
        impacto: row.impacto ? String(row.impacto) : null,
        previsao_detalhada: row.previsao_detalhada ? String(row.previsao_detalhada) : null,
      }),
    }));

    res.json(parsed);
  } catch (error) {
    console.error("Erro ao buscar indicadores:", error);
    res.status(500).json({ error: "Erro ao buscar indicadores." });
  }
};

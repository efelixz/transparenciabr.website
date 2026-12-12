/**
 * Lista 2 · Rodada 2 · Item 9 — Calendário de leis que entram em vigor.
 *
 * Guardas:
 * - vigência SÓ a partir do texto oficial publicado: exige fonte oficial +
 *   trecho do texto de vigência (textoVigenciaOficial) + regra estruturada
 *   (data expressa, vacatio em dias ou "na publicação", como consta no texto);
 * - sem isso, o estado é "vigencia_nao_confirmada" — nunca presumir
 *   (nem 45 dias da LINDB, nem a data de publicação como padrão);
 * - "quem afeta" só entra com fonte oficial por grupo;
 * - a estrutura ComoIssoTeAfeta espelha o componente existente
 *   (client/components/ComoIssoTeAfeta.tsx): fato/inferência separados,
 *   completeness honesta e incertezas listadas.
 */
import { dataIsoValida, errosDaFonte, sustentaFatoOficial, type FonteDocumental } from "../../rodada2/fonte";

export type RegraVigencia =
  | { tipo: "data_expressa"; data: string }
  | { tipo: "vacatio_dias"; dias: number }
  | { tipo: "na_publicacao" };

export interface GrupoAfetado {
  grupo: string;
  descricao: string;
  fonte: FonteDocumental;
}

export interface LeiVigencia {
  id: string;
  /** Ex.: "Lei nº 0.000/0000" — como consta na fonte. */
  rotulo: string;
  ementa: string;
  dataPublicacao: string;
  /** Trecho literal do artigo de vigência do texto oficial publicado. */
  textoVigenciaOficial: string | null;
  regraVigencia: RegraVigencia | null;
  fonte: FonteDocumental;
  quemAfeta?: GrupoAfetado[];
}

export type ResultadoVigencia =
  | { estado: "confirmada"; dataVigencia: string; comoCalculado: string; textoVigenciaOficial: string }
  | { estado: "vigencia_nao_confirmada"; dataVigencia: null; lacuna: string };

function somarDias(dataIso: string, dias: number): string {
  const data = new Date(`${dataIso}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

export function calcularVigencia(lei: LeiVigencia): ResultadoVigencia {
  const naoConfirmada = (lacuna: string): ResultadoVigencia => ({
    estado: "vigencia_nao_confirmada",
    dataVigencia: null,
    lacuna,
  });
  if (!dataIsoValida(lei.dataPublicacao)) return naoConfirmada("Data de publicação inválida ou ausente na coleta.");
  if (errosDaFonte(lei.fonte).length || !sustentaFatoOficial(lei.fonte)) {
    return naoConfirmada("Sem fonte oficial válida do texto publicado: vigência não confirmada.");
  }
  if (!lei.textoVigenciaOficial?.trim()) {
    return naoConfirmada("O trecho de vigência do texto oficial não consta nesta coleta: não presumimos a data.");
  }
  if (!lei.regraVigencia) {
    return naoConfirmada("Texto de vigência coletado, mas regra ainda não estruturada/revisada: data não exibida.");
  }
  const regra = lei.regraVigencia;
  if (regra.tipo === "data_expressa") {
    if (!dataIsoValida(regra.data)) return naoConfirmada("Data expressa de vigência inválida na coleta.");
    return {
      estado: "confirmada",
      dataVigencia: regra.data,
      comoCalculado: "Data expressa no texto oficial publicado.",
      textoVigenciaOficial: lei.textoVigenciaOficial,
    };
  }
  if (regra.tipo === "na_publicacao") {
    return {
      estado: "confirmada",
      dataVigencia: lei.dataPublicacao,
      comoCalculado: "O texto oficial diz que entra em vigor na data da publicação.",
      textoVigenciaOficial: lei.textoVigenciaOficial,
    };
  }
  if (!Number.isInteger(regra.dias) || regra.dias < 0) {
    return naoConfirmada("Vacatio em dias inválida na coleta.");
  }
  return {
    estado: "confirmada",
    dataVigencia: somarDias(lei.dataPublicacao, regra.dias),
    comoCalculado: `Publicação em ${lei.dataPublicacao} + ${regra.dias} dias de vacatio previstos no texto oficial (contagem simples; confira prazos processuais no texto).`,
    textoVigenciaOficial: lei.textoVigenciaOficial,
  };
}

export interface ItemCalendario {
  lei: LeiVigencia;
  vigencia: ResultadoVigencia;
  quemAfeta: GrupoAfetado[];
  lacunas: string[];
}

function itemCalendario(lei: LeiVigencia): ItemCalendario {
  const lacunas: string[] = [];
  const quemAfeta = (lei.quemAfeta ?? []).filter((grupo) => {
    const ok = grupo.grupo?.trim() && grupo.descricao?.trim() && sustentaFatoOficial(grupo.fonte);
    if (!ok) lacunas.push(`grupo afetado "${grupo.grupo ?? "(sem nome)"}" sem fonte oficial: não exibido`);
    return ok;
  });
  if (!quemAfeta.length) lacunas.push("quem é afetado ainda não documentado com fonte oficial nesta coleta");
  return { lei, vigencia: calcularVigencia(lei), quemAfeta, lacunas };
}

export function montarCalendarioVigencia(leis: LeiVigencia[], hoje: string): {
  hoje: string;
  proximas: ItemCalendario[];
  jaEmVigor: ItemCalendario[];
  /** Fora do calendário datado: estado honesto, sem data presumida. */
  semVigenciaConfirmada: ItemCalendario[];
} {
  if (!dataIsoValida(hoje)) throw new Error("hoje deve ser AAAA-MM-DD válido");
  const itens = leis.map(itemCalendario);
  const confirmadas = itens.filter(
    (i): i is ItemCalendario & { vigencia: Extract<ResultadoVigencia, { estado: "confirmada" }> } =>
      i.vigencia.estado === "confirmada",
  );
  const porData = (a: (typeof confirmadas)[number], b: (typeof confirmadas)[number]) =>
    a.vigencia.dataVigencia.localeCompare(b.vigencia.dataVigencia);
  return {
    hoje,
    proximas: confirmadas.filter((i) => i.vigencia.dataVigencia > hoje).sort(porData),
    jaEmVigor: confirmadas.filter((i) => i.vigencia.dataVigencia <= hoje).sort(porData).reverse(),
    semVigenciaConfirmada: itens.filter((i) => i.vigencia.estado !== "confirmada"),
  };
}

/** Espelho servidor da estrutura do componente ComoIssoTeAfeta existente. */
export interface ComoIssoTeAfetaLei {
  completeness: "suficiente" | "parcial" | "insuficiente";
  status: string;
  oQueAconteceu: { text: string; evidence: "fato"; source: { name: string; url: string; date?: string } }[];
  quemGanhou?: never;
  incertezas: string[];
  sources: { name: string; url: string; date?: string }[];
  reviewed: false;
}

export function montarComoIssoTeAfetaLei(lei: LeiVigencia): ComoIssoTeAfetaLei {
  const item = itemCalendario(lei);
  const fonte = { name: lei.fonte.nome, url: lei.fonte.url, date: lei.fonte.publicadoEm ?? lei.dataPublicacao };
  const oQueAconteceu: ComoIssoTeAfetaLei["oQueAconteceu"] = [
    { text: `${lei.rotulo} publicada em ${lei.dataPublicacao}: ${lei.ementa}`, evidence: "fato", source: fonte },
  ];
  const incertezas = [...item.lacunas];
  if (item.vigencia.estado === "confirmada") {
    oQueAconteceu.push({
      text: `Entra em vigor em ${item.vigencia.dataVigencia}. ${item.vigencia.comoCalculado} Texto oficial: "${item.vigencia.textoVigenciaOficial}"`,
      evidence: "fato",
      source: fonte,
    });
  } else {
    incertezas.push(item.vigencia.lacuna);
  }
  for (const grupo of item.quemAfeta) {
    oQueAconteceu.push({
      text: `Afeta ${grupo.grupo}: ${grupo.descricao}`,
      evidence: "fato",
      source: { name: grupo.fonte.nome, url: grupo.fonte.url, date: grupo.fonte.publicadoEm ?? undefined },
    });
  }
  return {
    completeness: item.vigencia.estado === "confirmada" && item.quemAfeta.length ? "parcial" : "insuficiente",
    status: item.vigencia.estado === "confirmada" ? `Vigência confirmada: ${item.vigencia.dataVigencia}` : "Vigência não confirmada",
    oQueAconteceu,
    incertezas,
    sources: [fonte],
    reviewed: false,
  };
}

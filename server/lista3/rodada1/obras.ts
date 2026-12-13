import {
  dataIsoValida,
  diferencaDias,
  fonteOficialUrl,
  normalizarTexto,
  type Envelope,
} from "./tipos";

/**
 * Item 4 — Mapa de obras da cidade.
 * Obra só entra com fonte OFICIAL (host .gov.br/.leg.br/.jus.br/.mp.br/.tc.br).
 * Atraso só é calculado com datas oficiais (prazo oficial × conclusão oficial
 * ou hoje injetado); sem prazo oficial, atraso = null ("não calculável"),
 * nunca zero. Valor/percentual/coordenada ausentes ou inválidos viram null +
 * lacuna — nada é geocodificado nem estimado. A lista acessível carrega a
 * mesma informação do mapa (o mapa é só uma vista; a lista é equivalente).
 */

export interface ObraEntrada {
  id: string;
  titulo: string;
  cidade: string;
  uf?: string | null;
  orgaoResponsavel: string;
  valorContratadoCents?: number | null;
  valorExecutadoCents?: number | null;
  percentualExecutadoOficial?: number | null; // 0–100, como publicado
  dataInicioOficial?: string | null; // AAAA-MM-DD
  prazoOficial?: string | null; // data oficial prevista de conclusão
  dataConclusaoOficial?: string | null;
  latitude?: number | null; // só se publicada oficialmente
  longitude?: number | null;
  fonteNome: string;
  fonteUrl: string;
  [extra: string]: unknown; // ignorado na saída de propósito
}

export type SituacaoObra = "concluida" | "atrasada" | "dentro_do_prazo" | "prazo_desconhecido";

export interface Obra {
  id: string;
  titulo: string;
  cidade: string;
  uf: string | null;
  orgaoResponsavel: string;
  valorContratadoCents: number | null;
  valorExecutadoCents: number | null;
  percentualExecutadoOficial: number | null;
  dataInicioOficial: string | null;
  prazoOficial: string | null;
  dataConclusaoOficial: string | null;
  /** Dias de atraso calculados das datas oficiais; null = não calculável. */
  atrasoDias: number | null;
  situacao: SituacaoObra;
  situacaoRotulo: string;
  latitude: number | null;
  longitude: number | null;
  fonteNome: string;
  fonteUrl: string;
}

export interface ObrasDados {
  cidade: string;
  hoje: string | null;
  obras: Obra[];
  /** Mesma informação do mapa, em texto — equivalente acessível. */
  listaAcessivel: string[];
  totalContratadoConhecidoCents: number | null;
  obrasSemValorContratado: number;
  descartadasSemFonteOficial: number;
}

const centsValido = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
const percentualValido = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100 ? v : null;
const coordenadaValida = (v: number | null | undefined, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max ? v : null;
const dataOuNull = (v: string | null | undefined): string | null =>
  dataIsoValida(v ?? null) ? (v as string) : null;

export function montarMapaObras(
  entradas: ObraEntrada[],
  opts: { cidade: string; hoje: string },
): Envelope<ObrasDados> {
  const cidade = opts.cidade?.trim() ?? "";
  const hoje = dataIsoValida(opts.hoje) ? opts.hoje : null;
  const lacunas: string[] = [];
  if (!cidade) lacunas.push("Informe a cidade das obras.");
  if (!hoje) lacunas.push("Data de referência (hoje) inválida: atraso de obra em andamento não é calculado.");

  let descartadas = 0;
  let semValor = 0;
  let semCoordenada = 0;
  let semPrazo = 0;
  const obras: Obra[] = [];

  for (const e of entradas ?? []) {
    if (!e || normalizarTexto(e.cidade ?? "") !== normalizarTexto(cidade)) continue;
    const fonteUrl = fonteOficialUrl(e.fonteUrl);
    if (!fonteUrl || !e.id || !e.titulo?.trim() || !e.orgaoResponsavel?.trim() || !e.fonteNome?.trim()) {
      descartadas++;
      continue;
    }
    const prazo = dataOuNull(e.prazoOficial);
    const conclusao = dataOuNull(e.dataConclusaoOficial);
    let atrasoDias: number | null = null;
    let situacao: SituacaoObra;
    if (conclusao) {
      situacao = "concluida";
      if (prazo) atrasoDias = Math.max(0, diferencaDias(prazo, conclusao) ?? 0);
    } else if (prazo && hoje) {
      const diff = diferencaDias(prazo, hoje) ?? 0;
      atrasoDias = Math.max(0, diff);
      situacao = diff > 0 ? "atrasada" : "dentro_do_prazo";
    } else {
      situacao = "prazo_desconhecido";
    }
    if (!prazo) semPrazo++;
    const valorContratado = centsValido(e.valorContratadoCents);
    if (valorContratado === null) semValor++;
    const latitude = coordenadaValida(e.latitude, 90);
    const longitude = coordenadaValida(e.longitude, 180);
    if (latitude === null || longitude === null) semCoordenada++;
    const rotulos: Record<SituacaoObra, string> = {
      concluida:
        atrasoDias === null
          ? "Concluída (prazo oficial não publicado: atraso não calculável)"
          : atrasoDias > 0
            ? `Concluída com ${atrasoDias} dia(s) de atraso em relação ao prazo oficial`
            : "Concluída dentro do prazo oficial",
      atrasada: `Atrasada: ${atrasoDias} dia(s) além do prazo oficial`,
      dentro_do_prazo: "Dentro do prazo oficial até hoje",
      prazo_desconhecido: "Prazo oficial não publicado: atraso não calculável (não é zero)",
    };
    obras.push({
      id: e.id,
      titulo: e.titulo.trim(),
      cidade: e.cidade.trim(),
      uf: e.uf?.trim().toUpperCase() || null,
      orgaoResponsavel: e.orgaoResponsavel.trim(),
      valorContratadoCents: valorContratado,
      valorExecutadoCents: centsValido(e.valorExecutadoCents),
      percentualExecutadoOficial: percentualValido(e.percentualExecutadoOficial),
      dataInicioOficial: dataOuNull(e.dataInicioOficial),
      prazoOficial: prazo,
      dataConclusaoOficial: conclusao,
      atrasoDias,
      situacao,
      situacaoRotulo: rotulos[situacao],
      latitude,
      longitude,
      fonteNome: e.fonteNome.trim(),
      fonteUrl,
    });
  }

  obras.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  if (descartadas > 0)
    lacunas.push(`${descartadas} obra(s) descartada(s) por falta de fonte oficial (host governamental) ou de identificação.`);
  if (semPrazo > 0)
    lacunas.push(`${semPrazo} obra(s) sem prazo oficial publicado: atraso não calculável para elas (exibido como lacuna, não como zero).`);
  if (semValor > 0)
    lacunas.push(`${semValor} obra(s) sem valor contratado oficial: fora do total conhecido (não contam como R$ 0).`);
  if (semCoordenada > 0)
    lacunas.push(`${semCoordenada} obra(s) sem coordenada oficial publicada: aparecem na lista acessível, sem ponto inventado no mapa.`);
  if (cidade && obras.length === 0)
    lacunas.push(
      `Nenhuma obra com fonte oficial de ${cidade} foi entregue pelo loader; sem loader de obras ligado, esta é uma lacuna de cobertura — não significa que não existam obras.`,
    );

  const conhecidos = obras.filter((o) => o.valorContratadoCents !== null);
  return {
    status: obras.length === 0 ? "lacuna" : lacunas.length ? "parcial" : "ok",
    fonte: "Fonte oficial de cada obra (portal da prefeitura/órgão responsável)",
    fonteUrl: null,
    periodo: hoje,
    limitacoes: [
      "Atraso calculado só de datas oficiais publicadas (prazo × conclusão, ou prazo × hoje); prorrogação não publicada não aparece.",
      "Total é a soma apenas dos valores contratados conhecidos; obra sem valor não entra como zero.",
    ],
    lacunas,
    dados: {
      cidade,
      hoje,
      obras,
      listaAcessivel: obras.map(
        (o) =>
          `${o.titulo} — ${o.orgaoResponsavel}. ${o.situacaoRotulo}. ` +
          `Prazo oficial: ${o.prazoOficial ?? "não publicado"}. Fonte: ${o.fonteNome}.`,
      ),
      totalContratadoConhecidoCents: conhecidos.length
        ? conhecidos.reduce((s, o) => s + (o.valorContratadoCents ?? 0), 0)
        : null,
      obrasSemValorContratado: semValor,
      descartadasSemFonteOficial: descartadas,
    },
  };
}

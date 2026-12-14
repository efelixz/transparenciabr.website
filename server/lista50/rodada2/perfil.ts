/**
 * Itens 11–14, 17 e 18 — blocos ligados ao perfil + agregador.
 * Cada bloco reaproveita o módulo puro da lista anterior e só acrescenta a
 * ligação: loader ausente/vazio/falho = lacuna nomeada no bloco, sem
 * derrubar os outros blocos do perfil.
 */
import { montarFicha30s, type ResultadoFicha30s } from "../../lista4/rodada2/ficha30s";
import { avaliarVotosDecisivos, type ResultadoVotoDecisivo } from "../../lista4/rodada2/votoDecisivo";
import { montarRedeFinanciamento, type ResultadoQuemFinancia } from "../../lista4/rodada2/quemFinancia";
import { fonteOficialValida } from "../../lista4/rodada2/fonte";
import { buildPersonTimeline, type PersonTimeline } from "../../rodada4/timeline";
import { buildVoteCardSvg, type VoteCardInput, type VoteCardResult } from "../../rodada4/voteCard";
import { dataIsoValida, urlOficial } from "../../rodada3/fonte";
import {
  bloco, hojePadrao, tentarLoader,
  type BlocoLigado, type IdentidadePerfil, type Lista50Rodada2Deps, type PerfilComparavel,
} from "./contratos";
import {
  ligarDiscursoVoto, ligarPromessas,
  type ResultadoDiscursoVotoLigado, type ResultadoPromessasLigadas,
} from "./revisao";

/* 11 · Ficha 30s ligada --------------------------------------------------- */
export async function blocoFicha30s(
  deps: Lista50Rodada2Deps, id: IdentidadePerfil,
): Promise<BlocoLigado<ResultadoFicha30s>> {
  const { valor, lacuna } = await tentarLoader(
    deps.carregarFicha ? () => deps.carregarFicha!(id.politicoId) : undefined,
    "Loader da ficha 30s não ligado ao perfil (carregarFicha): campos aparecem como lacuna, não como zero.",
  );
  const dados = montarFicha30s(valor ?? { politicoId: id.politicoId });
  const lacunas = [
    ...(lacuna ? [lacuna] : []),
    ...dados.lacunas.map((l) => `${l.rotulo}: ${l.motivo}`),
  ];
  return bloco(11, "Ficha em 30 segundos",
    dados.status === "completa" && !lacuna ? "com-dado" : dados.status === "sem-dado" ? "lacuna" : "parcial",
    lacunas, dados);
}

/* 13 · Voto decisivo ligado ------------------------------------------------ */
export async function blocoVotoDecisivo(
  deps: Lista50Rodada2Deps, id: IdentidadePerfil,
): Promise<BlocoLigado<ResultadoVotoDecisivo>> {
  const { valor, lacuna } = await tentarLoader(
    deps.carregarVotacoes ? () => deps.carregarVotacoes!(id.politicoId) : undefined,
    "Loader de votações (placar oficial + regra de maioria) não ligado ao perfil (carregarVotacoes).",
  );
  const dados = avaliarVotosDecisivos(id.politicoId, valor ?? []);
  const lacunas = [
    ...(lacuna ? [lacuna] : []),
    ...(dados.lacuna ? [dados.lacuna.motivo] : []),
    ...(dados.resumo.indeterminadas
      ? [`${dados.resumo.indeterminadas} votação(ões) indeterminada(s): sem placar/regra/fonte completos, decisividade não é afirmada nem negada.`]
      : []),
  ];
  return bloco(13, "Votos matematicamente decisivos",
    dados.status === "sem-dado" ? "lacuna" : lacunas.length ? "parcial" : "com-dado",
    lacunas, dados);
}

/* 14 · Quem financia quem ligado ------------------------------------------- */
export async function blocoQuemFinancia(
  deps: Lista50Rodada2Deps, id: IdentidadePerfil, ano?: number,
): Promise<BlocoLigado<ResultadoQuemFinancia>> {
  const { valor, lacuna } = await tentarLoader(
    deps.carregarDoacoes ? () => deps.carregarDoacoes!() : undefined,
    "Loader de doações da prestação de contas ao TSE não ligado ao perfil (carregarDoacoes).",
  );
  // Só aresta documentada entra (validação do módulo); documento nunca é exposto.
  const dados = montarRedeFinanciamento(valor ?? [], { candidatoId: id.politicoId, ano });
  const lacunas = [
    ...(lacuna ? [lacuna] : []),
    ...(dados.lacuna ? [dados.lacuna.motivo] : []),
    ...(dados.rejeitadas.quantidade
      ? [`${dados.rejeitadas.quantidade} registro(s) recusado(s) por falta de documentação: ${dados.rejeitadas.motivos.join("; ")}.`]
      : []),
  ];
  return bloco(14, "Quem financia quem (TSE)",
    dados.status === "sem-dado" ? "lacuna" : lacunas.length ? "parcial" : "com-dado",
    lacunas, dados);
}

/* 15 · Promessas ligadas (público; fila é rota gated) ---------------------- */
export async function blocoPromessas(
  deps: Lista50Rodada2Deps, id: IdentidadePerfil,
): Promise<BlocoLigado<Omit<ResultadoPromessasLigadas, "fila">>> {
  const { valor, lacuna } = await tentarLoader(
    deps.carregarPromessas ? () => deps.carregarPromessas!(id.slug) : undefined,
    "Loader de promessas não ligado ao perfil (carregarPromessas; ex.: createPgPromessasStore().listarPorSlug).",
  );
  const { fila: _fila, ...dados } = ligarPromessas(valor ?? [], hojePadrao(deps));
  const lacunas = [
    ...(lacuna ? [lacuna] : []),
    ...(dados.lacuna ? [dados.lacuna] : []),
    ...(dados.emRevisao
      ? [`${dados.emRevisao} promessa(s) fora do público aguardando revisão editorial (status só com evidência + revisor + contraditório).`]
      : []),
  ];
  return bloco(15, "Promessas documentadas",
    dados.publicas.length ? (lacunas.length ? "parcial" : "com-dado") : "lacuna",
    lacunas, dados);
}

/* 16 · Discurso × voto ligado (público; fila é rota gated) ----------------- */
export async function blocoDiscursoVoto(
  deps: Lista50Rodada2Deps, id: IdentidadePerfil,
): Promise<BlocoLigado<Omit<ResultadoDiscursoVotoLigado, "fila">>> {
  const { valor, lacuna } = await tentarLoader(
    deps.carregarDiscursoVoto ? () => deps.carregarDiscursoVoto!(id.slug) : undefined,
    "Loader de pares posição×voto não ligado ao perfil (carregarDiscursoVoto).",
  );
  const { fila: _fila, ...dados } = ligarDiscursoVoto(valor ?? []);
  const aguardando = dados.itens.filter((i) => i.avaliacao.estado !== "leitura_registrada").length;
  const lacunas = [
    ...(lacuna ? [lacuna] : []),
    ...(dados.lacuna ? [dados.lacuna] : []),
    ...(aguardando
      ? [`${aguardando} par(es) sem leitura editorial registrada: o portal não rotula incoerência automaticamente.`]
      : []),
  ];
  return bloco(16, "Discurso × voto",
    dados.itens.length ? (lacunas.length ? "parcial" : "com-dado") : "lacuna",
    lacunas, dados);
}

/* 17 · Linha do tempo ligada ------------------------------------------------ */
export interface LinhaDoTempoLigada extends PersonTimeline {
  /** Oficial × imprensa sempre separados e contados à parte. */
  camadas: { oficial: number; noticia: number };
  aviso: string;
}

export async function blocoLinhaDoTempo(
  deps: Lista50Rodada2Deps, id: IdentidadePerfil,
): Promise<BlocoLigado<LinhaDoTempoLigada>> {
  const { valor, lacuna } = await tentarLoader(
    deps.carregarLinhaDoTempo ? () => deps.carregarLinhaDoTempo!(id.politicoId) : undefined,
    "Loader da linha do tempo não ligado ao perfil (carregarLinhaDoTempo: cargos/eleições/votos/processos/notícias).",
  );
  const base = buildPersonTimeline(valor ?? {});
  const dados: LinhaDoTempoLigada = {
    ...base,
    camadas: { oficial: base.counts.oficial, noticia: base.counts.noticia },
    aviso: "Eventos oficiais e notícias são camadas separadas e rotuladas; notícia não é fato confirmado. Evento sem data na fonte fica fora da cronologia, sem data estimada.",
  };
  const lacunas = [
    ...(lacuna ? [lacuna] : []),
    ...(base.gaps.length ? [`Blocos sem registro coletado: ${base.gaps.join(", ")}.`] : []),
    ...(base.semData.length ? [`${base.semData.length} evento(s) sem data na fonte (lacuna explícita).`] : []),
    ...(base.rejected.length ? [`${base.rejected.length} registro(s) recusado(s) sem título/fonte identificada.`] : []),
  ];
  const temEvento = base.events.length + base.semData.length > 0;
  return bloco(17, "Linha do tempo", temEvento ? (lacunas.length ? "parcial" : "com-dado") : "lacuna",
    lacunas, dados);
}

/* 18 · Card compartilhável ligado (SVG com fonte) --------------------------- */
export type ResultadoCardLigado =
  | { disponivel: true; svg: string; fileName: string; altText: string; fonte: { nome: string; url: string } }
  | { disponivel: false; faltantes: string[]; lacuna: string };

/**
 * Além das guardas do gerador original, a ligação exige data real e URL de
 * fonte oficial no card: card que circula fora do site precisa continuar
 * verificável. Sem isso, recusa com os faltantes — nunca voto presumido.
 */
export function montarCardLigado(input: VoteCardInput | null): ResultadoCardLigado {
  if (!input) {
    return {
      disponivel: false, faltantes: ["voto documentado"],
      lacuna: "Nenhum voto nominal documentado ligado a este perfil para gerar o card — lacuna, não card genérico.",
    };
  }
  const faltantes: string[] = [];
  if (!dataIsoValida(input.voteDate)) faltantes.push("voteDate (data real AAAA-MM-DD)");
  if (!input.sourceUrl || !urlOficial(input.sourceUrl))
    faltantes.push("sourceUrl oficial (https em domínio .gov.br/.jus.br/.leg.br)");
  const gerado: VoteCardResult = buildVoteCardSvg(input);
  if (!gerado.ok) faltantes.push(...gerado.missing);
  if (faltantes.length || !gerado.ok) {
    return {
      disponivel: false, faltantes: [...new Set(faltantes)],
      lacuna: "Card não gerado: faltam dados da fonte oficial. Não geramos card com voto presumido nem sem fonte verificável.",
    };
  }
  return {
    disponivel: true, svg: gerado.svg, fileName: gerado.fileName, altText: gerado.altText,
    fonte: { nome: input.sourceName.trim(), url: input.sourceUrl as string },
  };
}

export async function blocoCard(
  deps: Lista50Rodada2Deps, id: IdentidadePerfil, votacaoId?: string,
): Promise<BlocoLigado<Omit<ResultadoCardLigado, "svg"> & { svgDisponivel: boolean }>> {
  const { valor, lacuna } = await tentarLoader(
    deps.carregarVotoCard ? () => deps.carregarVotoCard!(id.politicoId, votacaoId) : undefined,
    "Loader do voto do card não ligado ao perfil (carregarVotoCard).",
  );
  const card = montarCardLigado(valor ?? null);
  const { svg: _svg, ...semSvg } = card.disponivel ? card : { ...card, svg: undefined };
  return bloco(18, "Card compartilhável (como votou)",
    card.disponivel ? "com-dado" : "lacuna",
    [...(lacuna ? [lacuna] : []), ...(card.disponivel ? [] : [card.lacuna])],
    { ...semSvg, svgDisponivel: card.disponivel });
}

/* 12 · Comparador lado a lado ligado ---------------------------------------- */
export interface CampoExtraLigado {
  chave: string; rotulo: string;
  valorA: number | string | null; valorB: number | string | null;
  periodoA: string | null; periodoB: string | null;
  fonteA: string | null; fonteB: string | null;
  aviso: string | null;
}

export interface ComparadorLigado {
  a: PerfilComparavel["politico"] | null;
  b: PerfilComparavel["politico"] | null;
  camposExtras: CampoExtraLigado[];
  lacunas: string[];
  aviso: string;
}

/**
 * Mesma régua dos dois lados (client/components/rodada2/comparadorModelo
 * monta as linhas). Aqui a ligação valida: campo extra sem fonte oficial
 * vira lacuna (valor null) naquele lado; período ausente/divergente é
 * avisado e bloqueia comparação direta na linha.
 */
export function montarComparadorLigado(
  perfilA: PerfilComparavel | null, perfilB: PerfilComparavel | null,
): ComparadorLigado {
  const lacunas: string[] = [];
  if (!perfilA) lacunas.push("Primeiro perfil não encontrado/comparável nesta base.");
  if (!perfilB) lacunas.push("Segundo perfil não encontrado/comparável nesta base.");

  const chaves = new Map<string, string>();
  for (const campo of [...(perfilA?.camposExtras ?? []), ...(perfilB?.camposExtras ?? [])])
    if (!chaves.has(campo.chave)) chaves.set(campo.chave, campo.rotulo);

  const lado = (perfil: PerfilComparavel | null, chave: string, rotulo: string) => {
    const campo = perfil?.camposExtras?.find((c) => c.chave === chave);
    if (!perfil || !campo || campo.valor === null || campo.valor === undefined ||
        (typeof campo.valor === "string" && !campo.valor.trim()) ||
        (typeof campo.valor === "number" && !Number.isFinite(campo.valor))) {
      lacunas.push(`"${rotulo}" sem dado em um dos lados — lacuna, não zero.`);
      return { valor: null, periodo: campo?.periodo ?? null, fonte: null };
    }
    if (!fonteOficialValida(campo.fonte ?? undefined)) {
      lacunas.push(`"${rotulo}" não exibido em um dos lados: sem fonte oficial identificada.`);
      return { valor: null, periodo: campo.periodo ?? null, fonte: null };
    }
    return { valor: campo.valor, periodo: campo.periodo ?? null, fonte: campo.fonte!.nome };
  };

  const camposExtras: CampoExtraLigado[] = [...chaves].map(([chave, rotulo]) => {
    const a = lado(perfilA, chave, rotulo);
    const b = lado(perfilB, chave, rotulo);
    const aviso = a.periodo && b.periodo && a.periodo !== b.periodo
      ? `Períodos diferentes (${a.periodo} × ${b.periodo}): não comparar diretamente.`
      : (a.valor !== null && !a.periodo) || (b.valor !== null && !b.periodo)
        ? "Período não declarado em um dos lados: comparação direta não é segura."
        : null;
    return {
      chave, rotulo, valorA: a.valor, valorB: b.valor,
      periodoA: a.periodo, periodoB: b.periodo, fonteA: a.fonte, fonteB: b.fonte, aviso,
    };
  });

  return {
    a: perfilA?.politico ?? null, b: perfilB?.politico ?? null, camposExtras,
    lacunas: [...new Set(lacunas)],
    aviso: "Comparação descritiva, mesma régua dos dois lados: o portal não calcula vencedor. Lacuna é ausência de dado, não zero nem desvantagem.",
  };
}

/* Agregador do perfil (11, 13–18) ------------------------------------------- */
export interface PerfilLigado {
  identidade: IdentidadePerfil;
  blocos: {
    ficha30s: BlocoLigado<ResultadoFicha30s>;
    votoDecisivo: BlocoLigado<ResultadoVotoDecisivo>;
    quemFinancia: BlocoLigado<ResultadoQuemFinancia>;
    promessas: BlocoLigado<Omit<ResultadoPromessasLigadas, "fila">>;
    discursoVoto: BlocoLigado<Omit<ResultadoDiscursoVotoLigado, "fila">>;
    linhaDoTempo: BlocoLigado<LinhaDoTempoLigada>;
    card: BlocoLigado<Omit<ResultadoCardLigado, "svg"> & { svgDisponivel: boolean }>;
  };
  /** Resumo honesto da ligação: quantos blocos têm dado, parcial ou lacuna. */
  resumoLigacao: { comDado: number; parcial: number; lacuna: number; total: number };
}

export async function montarPerfilLigado(
  deps: Lista50Rodada2Deps, identidade: IdentidadePerfil,
): Promise<PerfilLigado> {
  const [ficha30s, votoDecisivo, quemFinancia, promessas, discursoVoto, linhaDoTempo, card] =
    await Promise.all([
      blocoFicha30s(deps, identidade), blocoVotoDecisivo(deps, identidade),
      blocoQuemFinancia(deps, identidade), blocoPromessas(deps, identidade),
      blocoDiscursoVoto(deps, identidade), blocoLinhaDoTempo(deps, identidade),
      blocoCard(deps, identidade),
    ]);
  const blocos = { ficha30s, votoDecisivo, quemFinancia, promessas, discursoVoto, linhaDoTempo, card };
  const estados = Object.values(blocos).map((b) => b.estado);
  return {
    identidade, blocos,
    resumoLigacao: {
      comDado: estados.filter((e) => e === "com-dado").length,
      parcial: estados.filter((e) => e === "parcial").length,
      lacuna: estados.filter((e) => e === "lacuna").length,
      total: estados.length,
    },
  };
}

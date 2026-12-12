import { fonteOficialUrl, type Envelope } from "./tipos";

/**
 * Item 2 — Modo Eleição 2026.
 * Candidatos SOMENTE de fonte oficial do TSE via loader injetável (registro
 * de candidaturas / DivulgaCandContas / dados abertos TSE). Antes das
 * convenções não existe candidatura oficial: estado honesto de preparação
 * com o calendário oficial. Pré-candidato de imprensa nunca entra.
 *
 * Calendário: Resolução TSE nº 23.760, de 2 de março de 2026 (alterada pela
 * Res. 23.771/2026 em itens pontuais que não mudam as datas abaixo).
 * Fonte: página oficial do TSE citada em CALENDARIO_2026_FONTE_URL,
 * consultada em 2026-12-12.
 */
export const CALENDARIO_2026_FONTE_URL =
  "https://www.tse.jus.br/comunicacao/noticias/2026/Marco/eleicoes-2026-confira-as-principais-datas-do-calendario-eleitoral";

export const CALENDARIO_2026 = [
  { data: "2026-07-20", ate: "2026-08-05", evento: "Convenções partidárias para escolha de candidatos" },
  { data: "2026-08-15", ate: null, evento: "Prazo final para registro das candidaturas na Justiça Eleitoral" },
  { data: "2026-08-16", ate: null, evento: "Início oficial da propaganda eleitoral" },
  { data: "2026-10-04", ate: null, evento: "1º turno das Eleições Gerais de 2026" },
  { data: "2026-10-25", ate: null, evento: "Eventual 2º turno (presidente e governadores)" },
] as const;

export type Cargo2026 =
  | "presidente" | "governador" | "senador" | "deputado_federal" | "deputado_estadual";

export const CARGOS_2026: Array<{ cargo: Cargo2026; rotulo: string; abrangencia: "nacional" | "uf" }> = [
  { cargo: "presidente", rotulo: "Presidente da República", abrangencia: "nacional" },
  { cargo: "governador", rotulo: "Governador", abrangencia: "uf" },
  { cargo: "senador", rotulo: "Senador", abrangencia: "uf" },
  { cargo: "deputado_federal", rotulo: "Deputado federal", abrangencia: "uf" },
  { cargo: "deputado_estadual", rotulo: "Deputado estadual (distrital no DF)", abrangencia: "uf" },
];

export interface CandidatoTse {
  nomeUrna: string;
  numero: number | null;
  partido: string | null;
  cargo: Cargo2026;
  uf: string | null;
  /** Situação do registro como o TSE publica (ex.: deferido, indeferido, aguardando julgamento). */
  situacaoRegistro: string;
  fonteUrl: string;
}

export type FaseEleicao =
  | "preparacao" | "convencoes_e_registro" | "campanha" | "entre_turnos" | "pos_eleicao";

export function faseEleicao2026(hojeIso: string): FaseEleicao {
  if (hojeIso < "2026-07-20") return "preparacao";
  if (hojeIso <= "2026-08-15") return "convencoes_e_registro";
  if (hojeIso <= "2026-10-04") return "campanha";
  if (hojeIso <= "2026-10-25") return "entre_turnos";
  return "pos_eleicao";
}

export interface Eleicao2026Dados {
  fase: FaseEleicao;
  uf: string | null;
  municipio: string | null;
  calendario: typeof CALENDARIO_2026;
  porCargo: Array<{ cargo: Cargo2026; rotulo: string; candidatos: CandidatoTse[] }>;
}

export async function montarEleicao2026(
  entrada: { uf?: string | null; municipio?: string | null; hoje?: string },
  carregarCandidatos?: (cargo: Cargo2026, uf: string | null) => Promise<CandidatoTse[]>,
): Promise<Envelope<Eleicao2026Dados>> {
  const hoje = entrada.hoje ?? new Date().toISOString().slice(0, 10);
  const fase = faseEleicao2026(hoje);
  const uf = entrada.uf?.toUpperCase() ?? null;
  const lacunas: string[] = [];
  const limitacoes = [
    "Candidatura só existe após convenção e pedido de registro no TSE; nomes citados na imprensa como pré-candidatos não são exibidos.",
    "Situação do registro muda com julgamentos; vale a situação publicada pelo TSE na coleta.",
  ];

  const cargosAplicaveis = CARGOS_2026.filter((c) => c.abrangencia === "nacional" || uf !== null);
  if (!uf)
    lacunas.push("Sem UF informada, só o cargo nacional (presidente) é listado; governador, senador e deputados dependem da UF do eleitor (a cidade define a UF — resolução cidade→UF é do loader/coordenador).");

  const porCargo: Eleicao2026Dados["porCargo"] = [];
  let algumCandidato = false;
  for (const { cargo, rotulo } of cargosAplicaveis) {
    let candidatos: CandidatoTse[] = [];
    if (fase === "preparacao") {
      // Nem chama o loader: não há registro oficial possível.
    } else if (!carregarCandidatos) {
      lacunas.push(`Loader de candidaturas TSE não ligado para ${rotulo}; lista vazia é lacuna, não ausência de candidatos.`);
    } else {
      const brutos = await carregarCandidatos(cargo, cargo === "presidente" ? null : uf);
      candidatos = brutos.filter((c) => {
        const url = fonteOficialUrl(c.fonteUrl);
        const doTse = url !== null && new URL(url).hostname.endsWith(".jus.br");
        return doTse && c.cargo === cargo && (cargo === "presidente" || c.uf?.toUpperCase() === uf);
      });
      const descartados = brutos.length - candidatos.length;
      if (descartados > 0)
        lacunas.push(`${descartados} registro(s) de ${rotulo} descartados por fonte não-TSE ou cargo/UF divergentes.`);
      if (!candidatos.length)
        lacunas.push(`Nenhuma candidatura de ${rotulo} importada do TSE para ${uf ?? "o Brasil"} até aqui.`);
    }
    if (candidatos.length) algumCandidato = true;
    porCargo.push({ cargo, rotulo, candidatos });
  }
  if (fase === "preparacao")
    lacunas.unshift("Registro oficial ainda não aberto: convenções de 20/07 a 05/08/2026 e registro até 15/08/2026 (Res. TSE 23.760/2026). Nenhuma lista de candidatos é exibida antes disso.");

  return {
    status: algumCandidato && !lacunas.length ? "ok" : algumCandidato ? "parcial" : "lacuna",
    fonte: "TSE — Resolução nº 23.760/2026 (calendário) e registro oficial de candidaturas",
    fonteUrl: CALENDARIO_2026_FONTE_URL,
    periodo: "Eleições Gerais de 2026 (1º turno em 04/10/2026)",
    limitacoes,
    lacunas,
    dados: { fase, uf, municipio: entrada.municipio ?? null, calendario: CALENDARIO_2026, porCargo },
  };
}

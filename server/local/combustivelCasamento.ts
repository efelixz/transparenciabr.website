/**
 * Casamento município ANP -> código IBGE.
 *
 * O CSV da ANP traz só nome (maiúsculas, em geral sem acento) + UF, sem código
 * IBGE. A regra é a mesma dos contratos na camada local: nome normalizado
 * (sem acento, minúsculas, espaços colapsados) dentro da UF, casamento único.
 * O que não casa — ou casa com mais de um município do IBGE na UF — NÃO vai
 * para a UI: volta em `naoCasados` para o relatório de importação, e só entra
 * depois de alias revisado manualmente (tabela anp_municipio_alias).
 * Nunca casar por semelhança vaga (prefixo, distância de edição etc.).
 */
import type { AnpPrecoMunicipio } from "./anpPrecos";
import { readJsonCapped } from "../security/safeUrl";
import { officialRequest } from "../postgres/officialRequest";

/**
 * Mesma normalização de `normalizarNomeLocal` em client/lib/localidade.ts.
 * Duplicada aqui porque o cliente não pode importar de server/ (vite fs.deny)
 * e o servidor não deve importar do cliente; se mudar uma, mude a outra.
 */
export function normalizarNomeMunicipio(value: string | null | undefined): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export type MunicipioIbge = { id: number; nome: string };

/** Alias revisado manualmente (linha de anp_municipio_alias). */
export type AliasMunicipioAnp = {
  uf: string;
  /** Nome ANP já normalizado por normalizarNomeMunicipio. */
  nomeAnpNormalizado: string;
  municipioIbgeId: number;
  municipioNomeIbge: string;
};

export type AnpPrecoMunicipioCasado = AnpPrecoMunicipio & {
  municipioIbgeId: number;
  municipioNomeIbge: string;
  municipioNomeNormalizado: string;
  /** Como casou: nome normalizado idêntico ou alias manual. */
  casamento: "nome-normalizado" | "alias-manual";
};

export type MunicipioAnpNaoCasado = {
  uf: string;
  municipioNomeAnp: string;
  motivo: "sem-correspondencia" | "ambiguo" | "alias-invalido" | "uf-sem-lista-ibge";
  /** Agregados (produto/semana) afetados por este nome. */
  agregados: number;
  /** Candidatos do IBGE quando o motivo é "ambiguo". */
  candidatos?: MunicipioIbge[];
};

/**
 * Casa agregados da ANP com municípios do IBGE.
 * `municipiosPorUf`: lista oficial do IBGE por UF (só as UFs presentes nos
 * agregados precisam estar aqui; UF ausente vira naoCasado, não chute).
 */
export function casarMunicipiosAnp(
  agregados: AnpPrecoMunicipio[],
  municipiosPorUf: ReadonlyMap<string, MunicipioIbge[]>,
  aliases: AliasMunicipioAnp[] = [],
): { casados: AnpPrecoMunicipioCasado[]; naoCasados: MunicipioAnpNaoCasado[] } {
  const aliasPorChave = new Map(aliases.map((alias) => [`${alias.uf}|${alias.nomeAnpNormalizado}`, alias]));
  const indicePorUf = new Map<string, Map<string, MunicipioIbge[]>>();
  for (const [uf, municipios] of municipiosPorUf) {
    const indice = new Map<string, MunicipioIbge[]>();
    for (const municipio of municipios) {
      if (!Number.isInteger(municipio.id) || !municipio.nome) continue;
      const chave = normalizarNomeMunicipio(municipio.nome);
      const lista = indice.get(chave);
      if (lista) lista.push(municipio);
      else indice.set(chave, [municipio]);
    }
    indicePorUf.set(uf, indice);
  }

  const casados: AnpPrecoMunicipioCasado[] = [];
  const naoCasadosPorChave = new Map<string, MunicipioAnpNaoCasado>();
  const registrarNaoCasado = (item: Omit<MunicipioAnpNaoCasado, "agregados">) => {
    const chave = `${item.uf}|${item.municipioNomeAnp}|${item.motivo}`;
    const existente = naoCasadosPorChave.get(chave);
    if (existente) existente.agregados += 1;
    else naoCasadosPorChave.set(chave, { ...item, agregados: 1 });
  };

  for (const agregado of agregados) {
    const nomeNormalizado = normalizarNomeMunicipio(agregado.municipioNomeAnp);
    const alias = aliasPorChave.get(`${agregado.uf}|${nomeNormalizado}`);
    if (alias) {
      // Alias só vale se o código existir na lista oficial da UF; alias
      // apontando para fora da UF é erro de revisão, não dado para publicar.
      const candidatos = indicePorUf.get(agregado.uf);
      const existeNaUf = candidatos
        ? [...candidatos.values()].some((lista) => lista.some((municipio) => municipio.id === alias.municipioIbgeId))
        : false;
      if (!existeNaUf) {
        registrarNaoCasado({ uf: agregado.uf, municipioNomeAnp: agregado.municipioNomeAnp, motivo: "alias-invalido" });
        continue;
      }
      casados.push({
        ...agregado,
        municipioIbgeId: alias.municipioIbgeId,
        municipioNomeIbge: alias.municipioNomeIbge,
        municipioNomeNormalizado: normalizarNomeMunicipio(alias.municipioNomeIbge),
        casamento: "alias-manual",
      });
      continue;
    }

    const indice = indicePorUf.get(agregado.uf);
    if (!indice) {
      registrarNaoCasado({ uf: agregado.uf, municipioNomeAnp: agregado.municipioNomeAnp, motivo: "uf-sem-lista-ibge" });
      continue;
    }
    const candidatos = indice.get(nomeNormalizado) || [];
    if (candidatos.length === 1) {
      casados.push({
        ...agregado,
        municipioIbgeId: candidatos[0].id,
        municipioNomeIbge: candidatos[0].nome,
        municipioNomeNormalizado: normalizarNomeMunicipio(candidatos[0].nome),
        casamento: "nome-normalizado",
      });
    } else if (candidatos.length > 1) {
      registrarNaoCasado({
        uf: agregado.uf,
        municipioNomeAnp: agregado.municipioNomeAnp,
        motivo: "ambiguo",
        candidatos: candidatos.map((municipio) => ({ id: municipio.id, nome: municipio.nome })),
      });
    } else {
      registrarNaoCasado({ uf: agregado.uf, municipioNomeAnp: agregado.municipioNomeAnp, motivo: "sem-correspondencia" });
    }
  }

  return {
    casados,
    naoCasados: [...naoCasadosPorChave.values()].sort(
      (a, b) => a.uf.localeCompare(b.uf) || a.municipioNomeAnp.localeCompare(b.municipioNomeAnp),
    ),
  };
}

/* ------------------------------------------------------------ IBGE fetch */

/** Municípios de uma UF — IBGE Localidades, mesmo endpoint que o radar usa. */
export function ibgeMunicipiosUrl(uf: string): string {
  if (!/^[A-Z]{2}$/.test(uf)) throw new RangeError("UF inválida.");
  return `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`;
}

export function parseMunicipiosIbge(payload: unknown): MunicipioIbge[] {
  if (!Array.isArray(payload)) throw new Error("Resposta do IBGE (municípios) fora do formato esperado.");
  const municipios: MunicipioIbge[] = [];
  for (const item of payload as Array<{ id?: unknown; nome?: unknown }>) {
    if (typeof item?.id === "number" && Number.isInteger(item.id) && typeof item?.nome === "string" && item.nome.trim()) {
      municipios.push({ id: item.id, nome: item.nome });
    }
  }
  if (!municipios.length) throw new Error("IBGE não retornou municípios para a UF.");
  return municipios;
}

export async function buscarMunicipiosIbge(
  uf: string,
  options: { fetchFn?: typeof fetch; signal?: AbortSignal } = {},
): Promise<MunicipioIbge[]> {
  const init = { signal: options.signal ?? AbortSignal.timeout(20_000) };
  const response = options.fetchFn
    ? await options.fetchFn(ibgeMunicipiosUrl(uf), init)
    : await officialRequest(ibgeMunicipiosUrl(uf), init, { attempts: 1, maxBytes: 8 * 1024 * 1024 });
  if (!response.ok) throw new Error(`IBGE não respondeu à lista de municípios de ${uf} (HTTP ${response.status}).`);
  return parseMunicipiosIbge(await readJsonCapped(response, 8 * 1024 * 1024));
}

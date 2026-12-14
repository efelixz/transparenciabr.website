import type { Lacuna } from "./contratos";

/**
 * Itens 6 e 7 — vínculo federal → TSE e o bloqueio sem vínculo.
 *
 * DECISÃO DOCUMENTADA (vale até decisão contrária registrada):
 * patrimônio e doações do TSE só são ligados a um perfil federal com
 * vínculo de identidade VERIFICADO, por um destes métodos, nesta ordem:
 *
 * 1. `sq_candidato` — o perfil É o registro da candidatura: mesma
 *    eleição e mesmo SQ_CANDIDATO (source `tse_consulta_cand_<ano>`).
 *    É o método que os importadores existentes já usam
 *    (importTseAssets/importTseDonations casam só por SQ_CANDIDATO).
 * 2. `cpf_hash_oficial` — hash de CPF idêntico nos dois lados, gerado
 *    a partir de fonte oficial nos dois lados. CPF em texto nunca é
 *    armazenado nem comparado aqui; só o hash.
 * 3. `revisao_manual_com_evidencia` — vínculo revisado por pessoa,
 *    com URL de evidência oficial e responsável registrados.
 *
 * NUNCA vincula: nome igual (mesmo nome civil completo exato e único),
 * nome de urna, partido+UF, foto parecida ou qualquer semelhança.
 * Nome civil exato continua valendo para vincular CARGO do Executivo
 * (docs/CARGOS_EXECUTIVO.md), mas NÃO para patrimônio/doação: erro aqui
 * atribui bens e doadores à pessoa errada, dano maior que a lacuna.
 *
 * Sem vínculo: patrimônio/doações ficam BLOQUEADOS no perfil federal
 * (lacuna nomeada), mesmo que exista candidatura homônima no TSE.
 */

export type MetodoVinculoTse =
  | "sq_candidato"
  | "cpf_hash_oficial"
  | "revisao_manual_com_evidencia";

export interface IdentidadeFederal {
  slug: string;
  /** Source do registro, ex.: "camara", "senado", "tse_consulta_cand_2022". */
  source: string;
  /** ID oficial na fonte (código Câmara/Senado ou SQ_CANDIDATO). */
  externalId: string | null;
  /** Hash de CPF de fonte oficial, quando existir. Nunca CPF em texto. */
  cpfHash?: string | null;
  /** Apenas para diagnóstico no relatório — nunca usado para vincular. */
  nomeCivil?: string | null;
}

export interface CandidaturaTse {
  anoEleicao: number;
  sqCandidato: string;
  cpfHash?: string | null;
  nomeCivil?: string | null;
}

export interface RevisaoManualVinculo {
  evidenciaUrl: string;
  responsavel: string;
  revisadoEm: string; // ISO
}

export type DecisaoVinculoTse =
  | {
      vinculado: true;
      metodo: MetodoVinculoTse;
      anoEleicao: number;
      sqCandidato: string;
      justificativa: string;
    }
  | { vinculado: false; lacuna: Lacuna };

const LACUNA_SEM_VINCULO: Lacuna = {
  codigo: "sem_vinculo_tse_verificado",
  descricao:
    "Patrimônio e doações do TSE não são exibidos neste perfil porque ainda não há vínculo de identidade verificado entre esta pessoa e uma candidatura. Nome igual não é vínculo: homônimo nunca recebe bens ou doadores de outra pessoa.",
  fonteEsperada: "TSE · consulta_cand / bens declarados / receitas de campanha",
  fonteUrl: "https://dadosabertos.tse.jus.br",
};

function ehUrlOficial(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      /\.(gov|leg|jus|mp|tc)\.br$/.test(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export function decidirVinculoTse(
  federal: IdentidadeFederal,
  candidatura: CandidaturaTse | null,
  revisaoManual?: RevisaoManualVinculo | null,
): DecisaoVinculoTse {
  if (!candidatura || !candidatura.sqCandidato?.trim()) {
    return { vinculado: false, lacuna: LACUNA_SEM_VINCULO };
  }

  // 1) O perfil é a própria candidatura (mesma eleição + SQ_CANDIDATO).
  if (
    federal.source === `tse_consulta_cand_${candidatura.anoEleicao}` &&
    federal.externalId != null &&
    federal.externalId === candidatura.sqCandidato
  ) {
    return {
      vinculado: true,
      metodo: "sq_candidato",
      anoEleicao: candidatura.anoEleicao,
      sqCandidato: candidatura.sqCandidato,
      justificativa: `Mesmo registro oficial: SQ_CANDIDATO ${candidatura.sqCandidato} da eleição de ${candidatura.anoEleicao}.`,
    };
  }

  // 2) Hash de CPF oficial idêntico nos dois lados.
  if (
    federal.cpfHash &&
    candidatura.cpfHash &&
    federal.cpfHash === candidatura.cpfHash
  ) {
    return {
      vinculado: true,
      metodo: "cpf_hash_oficial",
      anoEleicao: candidatura.anoEleicao,
      sqCandidato: candidatura.sqCandidato,
      justificativa:
        "Hash de CPF idêntico gerado de fonte oficial nos dois lados (CPF em texto nunca é armazenado).",
    };
  }

  // 3) Revisão manual com evidência oficial registrada.
  if (
    revisaoManual &&
    ehUrlOficial(revisaoManual.evidenciaUrl) &&
    revisaoManual.responsavel.trim() &&
    !Number.isNaN(Date.parse(revisaoManual.revisadoEm))
  ) {
    return {
      vinculado: true,
      metodo: "revisao_manual_com_evidencia",
      anoEleicao: candidatura.anoEleicao,
      sqCandidato: candidatura.sqCandidato,
      justificativa: `Vínculo revisado manualmente por ${revisaoManual.responsavel} em ${revisaoManual.revisadoEm}, com evidência oficial: ${revisaoManual.evidenciaUrl}`,
    };
  }

  // Nome igual, partido, UF etc. caem aqui de propósito: bloqueado.
  return { vinculado: false, lacuna: LACUNA_SEM_VINCULO };
}

/**
 * Item 7 — portão de exibição de patrimônio/doações.
 * Sem vínculo, ou com registro de eleição diferente da vinculada,
 * nada é exibido e a lacuna acompanha a resposta.
 */
export interface RegistroTseExibivel<T> {
  anoEleicao: number;
  sqCandidato: string;
  dado: T;
}

export function filtrarPatrimonioDoacoes<T>(
  registros: readonly RegistroTseExibivel<T>[],
  decisao: DecisaoVinculoTse,
): { exibiveis: T[]; lacuna: Lacuna | null } {
  if (!decisao.vinculado) {
    return { exibiveis: [], lacuna: decisao.lacuna };
  }
  const exibiveis = registros
    .filter(
      (r) => r.anoEleicao === decisao.anoEleicao && r.sqCandidato === decisao.sqCandidato,
    )
    .map((r) => r.dado);
  return {
    exibiveis,
    lacuna:
      exibiveis.length === 0
        ? {
            codigo: "vinculado_sem_registro_tse",
            descricao: `Vínculo verificado com a candidatura de ${decisao.anoEleicao}, mas nenhum registro de patrimônio/doações dessa candidatura foi importado ainda. Ausência de registro não significa patrimônio ou doação zero.`,
            fonteEsperada: "TSE · bens declarados / receitas de campanha",
            fonteUrl: "https://dadosabertos.tse.jus.br",
          }
        : null,
  };
}

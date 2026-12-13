/**
 * Lista 3 · Rodada 3 · Item 14 — Benefícios sociais (triagem orientativa).
 *
 * Guardas:
 * - catálogo só entra com regra oficial citada (fonte .gov.br) e link
 *   oficial de inscrição/informação; nenhum benefício/regra é hardcoded
 *   aqui — sem catálogo coletado, a resposta é lacuna explícita;
 * - a triagem NÃO decide elegibilidade: todo resultado termina em
 *   "pode ter direito, confirme no órgão" (ou equivalente orientativo);
 * - respostas são só faixas/categorias declaradas nos critérios do
 *   catálogo; campo sensível (CPF, nome, endereço, renda exata, dado de
 *   saúde) é recusado e nada é gravado — cálculo puro, sem persistência.
 */
import { z } from "zod";
import { urlHttpValida, type FonteDocumental } from "../../rodada2/fonte";

export interface CriterioBeneficio {
  id: string;
  /** Campo de resposta em faixa/categoria (nunca dado sensível exato). */
  campo: string;
  descricao: string;
  valoresAceitos: Array<string | number | boolean>;
}

export interface Beneficio {
  id: string;
  nome: string;
  orgao: string;
  regraOficialResumo: string;
  linkOficial: string;
  criterios: CriterioBeneficio[];
  fonte: FonteDocumental;
}

const beneficioSchema = z.object({
  id: z.string().min(1),
  nome: z.string().min(1),
  orgao: z.string().min(1),
  regraOficialResumo: z.string().min(1),
  linkOficial: z.string().min(1),
  criterios: z
    .array(
      z.object({
        id: z.string().min(1),
        campo: z.string().min(1),
        descricao: z.string().min(1),
        valoresAceitos: z.array(z.union([z.string(), z.number(), z.boolean()])).min(1),
      }),
    )
    .min(1),
  fonte: z.object({
    nome: z.string().min(1),
    url: z.string().min(1),
    tipo: z.enum(["oficial", "documento_publico", "noticia"]),
    publicadoEm: z.string().nullable().optional(),
    coletadoEm: z.string().min(1),
  }),
});

const CAMPOS_SENSIVEIS = /cpf|nome|endere|telefone|email|renda_?exata|salario_?exato|saude|diagnostico|nis|rg\b/i;

function hostGovBr(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "gov.br" || host.endsWith(".gov.br");
  } catch {
    return false;
  }
}

export function parseBeneficio(value: unknown): Beneficio {
  const record = beneficioSchema.parse(value);
  if (record.fonte.tipo !== "oficial" || !urlHttpValida(record.fonte.url) || !hostGovBr(record.fonte.url)) {
    throw new Error("Benefício sem regra oficial citada em domínio .gov.br não é exibido");
  }
  if (!urlHttpValida(record.linkOficial) || !hostGovBr(record.linkOficial)) {
    throw new Error("Benefício sem link oficial .gov.br de inscrição/informação não é exibido");
  }
  for (const criterio of record.criterios) {
    if (CAMPOS_SENSIVEIS.test(criterio.campo)) {
      throw new Error(`Critério pede dado sensível desnecessário (${criterio.campo}): benefício descartado`);
    }
  }
  return { ...record, fonte: { ...record.fonte, publicadoEm: record.fonte.publicadoEm ?? null } };
}

export type ResultadoTriagem =
  | "pode_ter_direito_confirme_no_orgao"
  | "pelas_respostas_nao_parece_enquadrar_confirme_no_orgao"
  | "informacao_insuficiente_confirme_no_orgao";

export const FRASE_TRIAGEM =
  "Isto é só uma orientação inicial e não decide elegibilidade: pode ter direito, confirme no órgão responsável pelo link oficial.";

export function triagemBeneficios(
  catalogo: Beneficio[],
  respostas: Record<string, string | number | boolean>,
) {
  const sensiveis = Object.keys(respostas).filter((campo) => CAMPOS_SENSIVEIS.test(campo));
  if (sensiveis.length) {
    throw new Error(`Não coletamos dado sensível para a triagem (campo recusado: ${sensiveis.join(", ")}).`);
  }
  const camposDeclarados = new Set(catalogo.flatMap((b) => b.criterios.map((c) => c.campo)));
  const naoDeclarados = Object.keys(respostas).filter((campo) => !camposDeclarados.has(campo));
  if (naoDeclarados.length) {
    throw new Error(`Resposta fora dos critérios oficiais do catálogo (campo recusado: ${naoDeclarados.join(", ")}).`);
  }
  const resultados = catalogo.map((beneficio) => {
    const avaliados = beneficio.criterios.map((criterio) => {
      const resposta = respostas[criterio.campo];
      return {
        criterioId: criterio.id,
        descricao: criterio.descricao,
        estado:
          resposta === undefined
            ? ("sem_resposta" as const)
            : criterio.valoresAceitos.includes(resposta)
              ? ("compativel" as const)
              : ("incompativel" as const),
      };
    });
    const resultado: ResultadoTriagem = avaliados.some((a) => a.estado === "incompativel")
      ? "pelas_respostas_nao_parece_enquadrar_confirme_no_orgao"
      : avaliados.some((a) => a.estado === "sem_resposta")
        ? "informacao_insuficiente_confirme_no_orgao"
        : "pode_ter_direito_confirme_no_orgao";
    return {
      beneficioId: beneficio.id,
      nome: beneficio.nome,
      orgao: beneficio.orgao,
      regraOficialResumo: beneficio.regraOficialResumo,
      linkOficial: beneficio.linkOficial,
      fonte: beneficio.fonte,
      resultado,
      frase: FRASE_TRIAGEM,
      criterios: avaliados,
    };
  });
  return {
    resultados,
    aviso: FRASE_TRIAGEM,
    lacuna: catalogo.length
      ? null
      : "Nenhum benefício com regra oficial citada foi coletado nesta base ainda. Confira os programas no portal oficial gov.br.",
  };
}

import { z } from "zod";
import { normalizeCnjNumber, requireOfficialJudicialUrl } from "./publicIdentifiers";

const states = "ac al am ap ba ce df es go ma mg ms mt pa pb pe pi pr rj rn ro rr rs sc se sp to".split(" ");
const aliases = new Set([...states.map((state) => `api_publica_tj${state}`), ...Array.from({ length: 6 }, (_, index) => `api_publica_trf${index + 1}`), ...Array.from({ length: 24 }, (_, index) => `api_publica_trt${index + 1}`), "api_publica_stj", "api_publica_tst", "api_publica_stm", "api_publica_tse"]);
const referenceSchema = z.object({ numeroProcesso: z.string(), tribunalAlias: z.string(), papel: z.enum(["autor", "reu", "interessado", "citado", "nao_informado"]) });
export function parseVerifiedCaseReference(value: unknown, evidenceUrl: string) {
  const parsed = referenceSchema.parse(value);
  if (!aliases.has(parsed.tribunalAlias)) throw new Error("Tribunal DataJud não suportado ou alias inválido");
  return { ...parsed, numeroProcesso: normalizeCnjNumber(parsed.numeroProcesso), evidenceUrl: requireOfficialJudicialUrl(evidenceUrl) };
}
const sourceSchema = z.object({
  numeroProcesso: z.string(), tribunal: z.string(), nivelSigilo: z.number().int(),
  classe: z.object({ codigo: z.union([z.number(), z.string()]), nome: z.string() }).optional(),
  movimentos: z.array(z.object({ codigo: z.union([z.number(), z.string()]), nome: z.string(), dataHora: z.string() })).optional(),
});
export function normalizeDataJudCase(value: unknown, reference: ReturnType<typeof parseVerifiedCaseReference>) {
  const record = sourceSchema.parse(value);
  if (normalizeCnjNumber(record.numeroProcesso) !== reference.numeroProcesso) throw new Error("DataJud retornou outro processo");
  if (record.tribunal.toLowerCase() !== reference.tribunalAlias.replace("api_publica_", "")) throw new Error("Tribunal da resposta diverge do solicitado");
  if (record.nivelSigilo !== 0) throw new Error("Metadados de processo sigiloso não serão importados");
  const movements = (record.movimentos || []).map((movement) => {
    if (!Number.isFinite(Date.parse(movement.dataHora))) throw new Error("Data de movimentação inválida");
    return movement;
  }).sort((a, b) => Date.parse(b.dataHora) - Date.parse(a.dataHora));
  const latest = movements[0];
  return {
    number: reference.numeroProcesso, court: record.tribunal, className: record.classe?.nome || "Classe não informada",
    lastMovement: latest?.nome || "Movimentação não informada", occurredAt: latest?.dataHora || null,
    evidenceUrl: reference.evidenceUrl, partyRole: reference.papel,
    summary: `Processo ${reference.numeroProcesso}, ${record.tribunal}. Classe: ${record.classe?.nome || "não informada"}. Última movimentação publicada: ${latest?.nome || "não informada"}. O vínculo com o perfil foi verificado na fonte indicada; estes metadados não comprovam culpa ou condenação.`,
  };
}

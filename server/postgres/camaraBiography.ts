import { birthDate, maskedCpf } from "../../shared/profile-evidence";
import type { PoliticianStructuredField } from "@shared/api";
export function normalizeCamaraBiography(expectedId: string, data: Record<string, unknown>, collectedAt: string) {
  if (!/^\d+$/.test(expectedId) || String(data.id) !== expectedId) throw new Error("Identificador da Câmara não corresponde ao perfil");
  const sourceUrl = `https://dadosabertos.camara.leg.br/api/v2/deputados/${expectedId}`;
  const text = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : null;
  const birthday = birthDate(data.dataNascimento);
  const municipality = text(data.municipioNascimento);
  const state = text(data.ufNascimento);
  const cpf = /^\d{11}$/.test(String(data.cpf || "").replace(/\D/g,"")) ? maskedCpf(data.cpf) : null;
  const values = { dataNascimento:birthday, naturalidade:municipality, estadoNascimento:state, cpf };
  const fields: PoliticianStructuredField[] = Object.entries(values).filter(([,value]) => value !== null).map(([campo,valor]) => ({campo: campo === "dataNascimento" ? "data_nascimento" : campo,valor,label:campo,fonteNome:"Câmara dos Deputados · ficha individual",fonteUrl:sourceUrl,fonteTipo:"oficial",statusVerificacao:"confirmado",coletadoEm:collectedAt}));
  return { values, fields, sourceUrl };
}

import { z } from "zod";
import { load } from "cheerio";
import type { PoliticianProfileDetail } from "@shared/api";

export const ALMG_BASE = "https://dadosabertos.almg.gov.br/api/v2";
const listSchema = z.object({ list: z.array(z.object({ id: z.number().int().positive(), nome: z.string().trim().min(1), partido: z.string().optional() })).min(1) });
export function parseAlmgList(payload: unknown) {
  const rows = listSchema.parse(payload).list;
  if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error("ALMG retornou identificadores duplicados");
  return rows;
}
const timestamp = z.object({ $: z.string() }).passthrough();
const deputySchema = z.object({ deputado: z.object({
  id: z.number().int().positive(), nome: z.string().trim().min(1), nomeServidor: z.string().optional(),
  partido: z.string().optional(), situacao: z.string(),
  dataNascimento: z.string().optional(), naturalidadeMunicipio: z.string().optional(), naturalidadeUf: z.string().optional(),
  vidaProfissionalPolitica: z.string().optional(), atividadeProfissional: z.string().optional(),
  emails: z.array(z.object({ endereco: z.string() })).optional(),
  redesSociais: z.array(z.object({ url: z.string(), redeSocial: z.object({ nome: z.string() }).optional() })).optional(),
  enderecos: z.array(z.object({ telefones: z.array(z.object({ ddd: z.string(), numero: z.string(), fax: z.string().optional() })).optional() })).optional(),
  filiacoes: z.array(z.object({ dataInicio: timestamp.optional(), dataTermino: timestamp.optional(), partido: z.object({ sigla: z.string() }) })).optional(),
  legislaturas: z.array(z.object({ numeroLegislatura: z.number(), inicioExercicio: timestamp.optional(), terminoExercicio: timestamp.optional(), inicioLegislatura: timestamp.optional(), terminoLegislatura: timestamp.optional(), tipoMandato: z.string().optional(), situacoes: z.array(z.object({ dataInicio: timestamp.optional(), dataTermino: timestamp.optional(), status: z.string() })).optional() })).optional(),
}).passthrough() });

function isoBirthDate(value?: string) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    if (new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) throw new Error("Data ALMG fora do calendário");
    return value;
  }
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!match) throw new Error("Data de nascimento ALMG inválida");
  const [, day, month, year] = match;
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  if (new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) !== iso) throw new Error("Data ALMG fora do calendário");
  return iso;
}
export function normalizeAlmgDeputy(payload: unknown, expectedId: number) {
  const deputy = deputySchema.parse(payload).deputado;
  if (deputy.id !== expectedId) throw new Error("Identificador ALMG diverge da lista oficial");
  if (deputy.situacao !== "Em exercício") throw new Error("Situação mudou durante a coleta; repetir o snapshot");
  const sourceUrl = `${ALMG_BASE}/deputados/${deputy.id}?formato=json`;
  const emailValue = deputy.emails?.[0]?.endereco?.trim();
  const email = emailValue ? (emailValue.includes("@") ? emailValue : `${emailValue}@almg.gov.br`) : null;
  const social = (deputy.redesSociais || []).filter((item) => /^https?:\/\//i.test(item.url)).map((item) => ({ label: item.redeSocial?.nome || "Rede social", url: item.url }));
  const birthplace = deputy.naturalidadeMunicipio || null;
  const plain = (value?:string) => { const $=load(value||'');$('script,style').remove();return $.root().text().replace(/\s+/g,' ').trim(); };
  const professional=plain(deputy.atividadeProfissional);const biography=plain(deputy.vidaProfissionalPolitica);
  const affiliationItems=(deputy.filiacoes||[]).map(row=>({label:row.partido.sigla,value:row.partido.sigla,descricao:`Início registrado: ${row.dataInicio?.$||'não informado'}; término registrado: ${row.dataTermino?.$.startsWith('2999-')?'não materializado (sentinela 2999 na fonte)':row.dataTermino?.$||'não informado'}. Não presume filiação atual além da data da fonte.`,url:sourceUrl,origemDados:'ALMG · filiações registradas'}));
  const exerciseItems=(deputy.legislaturas||[]).flatMap(term=>(term.situacoes||[]).map(situation=>({term,situation})));
  const detail: Partial<PoliticianProfileDetail> = {
    dataNascimento: isoBirthDate(deputy.dataNascimento), naturalidade: birthplace, estadoNascimento: deputy.naturalidadeUf || null,
    carreiraPolitica: biography, redesSociais: social,
    historico: {status:biography?'partial':'unavailable',resumo:'Biografia institucional publicada pela ALMG. Texto de origem, sem checagem independente de toda a carreira.',itens:biography?[{label:'Biografia na fonte',descricao:biography,url:sourceUrl,origemDados:'ALMG · biografia institucional'}]:[]},
    historicoDeTrabalho: {status:professional?'partial':'unavailable',resumo:'Atividade profissional declarada na ficha da ALMG; não equivale a vínculo trabalhista comprovado.',itens:professional?[{label:'Atividade profissional declarada',value:professional,url:sourceUrl,origemDados:'ALMG · ficha individual'}]:[]},
    filiacao: {status:affiliationItems.length?'partial':'unavailable',resumo:'Partidos e datas registrados pela ALMG. Datas sentinela de término não são tratadas como datas reais.',itens:affiliationItems},
    cargosPoliticos: {status:exerciseItems.length?'partial':'unavailable',resumo:'Situações de exercício por legislatura. Calendário legislativo não substitui período efetivo de exercício.',itens:exerciseItems.map(({term,situation})=>({label:`${term.numeroLegislatura}ª legislatura`,value:situation.status,descricao:`Início da situação: ${situation.dataInicio?.$||'não informado'}; término informado: ${situation.dataTermino?.$||'não informado'}. Tipo: ${term.tipoMandato||'não informado'}.`,url:sourceUrl,origemDados:'ALMG · situações de exercício'}))},
    mandatos: (deputy.legislaturas || []).flatMap(mandate => {
      const situations=(mandate.situacoes||[]).filter(situation=>situation.status==='Em exercício');
      const periods=situations.length?situations.map(situation=>({inicio:situation.dataInicio?.$||null,fim:situation.dataTermino?.$||null})):mandate.inicioExercicio?[{inicio:mandate.inicioExercicio.$,fim:mandate.terminoExercicio?.$||null}]:[];
      return periods.map(period=>({titulo:`Deputado Estadual — ${mandate.numeroLegislatura}ª legislatura`,casa:'Assembleia Legislativa de Minas Gerais',estado:'MG',...period,status:`${mandate.tipoMandato||'Tipo não informado'}; período informado em registro de exercício, sem inferir continuidade`}));
    }),
  };
  const phones = (deputy.enderecos || []).flatMap((address) => address.telefones || []).filter((phone) => phone.fax !== "S").map((phone) => `(${phone.ddd}) ${phone.numero}`);
  const evidence: Record<string, unknown> = {
    nome_completo: deputy.nomeServidor || deputy.nome, partido_atual: deputy.partido || null,
    data_nascimento: detail.dataNascimento, naturalidade: birthplace, estado_nascimento: detail.estadoNascimento, atividade_profissional: professional||null, filiacao_almg: affiliationItems.length?affiliationItems:null, exercicios_almg: exerciseItems.length?exerciseItems.map(({term,situation})=>({legislatura:term.numeroLegislatura,...situation})):null, email, biografia: detail.carreiraPolitica || null,
    telefones: phones.length ? phones : null, redes_sociais: social.length ? social : null,
  };
  return { id: String(deputy.id), slug: `almg-${deputy.id}`, name: deputy.nome, fullName: deputy.nomeServidor || deputy.nome, party: deputy.partido || null, email, sourceUrl, detail, evidence };
}

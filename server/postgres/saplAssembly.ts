import { z } from "zod";
import { load } from "cheerio";
import { saveAssemblySnapshot, type AssemblyMember } from "./assemblyPersistence";
import { officialRequest } from "./officialRequest";

const BASE = "https://sapl.al.am.leg.br";
const pageSchema = z.object({ results:z.array(z.unknown()),pagination:z.object({ total_entries:z.number().int(),total_pages:z.number().int(),page:z.number().int() }) });
const legislatureSchema = z.object({id:z.number().int(),numero:z.number().int(),data_inicio:z.iso.date(),data_fim:z.iso.date()});
const mandateSchema = z.object({id:z.number().int(),parlamentar:z.number().int(),legislatura:z.number().int(),data_inicio_mandato:z.iso.date(),data_fim_mandato:z.iso.date().nullable(),tipo_causa_fim_mandato:z.number().nullable(),tipo_afastamento:z.number().nullable(),titular:z.boolean()});
const memberSchema = z.object({id:z.number().int(),nome_parlamentar:z.string().min(1),nome_completo:z.string().min(1),ativo:z.boolean(),email:z.string().nullable(),telefone:z.string().nullable(),biografia:z.string().nullable(),profissao:z.string().nullable().optional()});
async function pages(path: string) {
  const records: unknown[]=[]; let total=0;
  for(let page=1;;page++) {
    if(page>100) throw new Error("Paginação SAPL excedeu o limite");
    const url=new URL(`${BASE}${path}`);url.searchParams.set("page_size","100");url.searchParams.set("page",String(page));
    const response=await officialRequest(url.toString(),{signal:AbortSignal.timeout(20000),headers:{Accept:"application/json"}},{attempts:1,maxBytes:5*1024*1024});
    if(!response.ok) throw new Error(`SAPL respondeu HTTP ${response.status}`);
    const payload=pageSchema.parse(await response.json());
    if(payload.pagination.page!==page) throw new Error("SAPL ignorou a página solicitada");
    records.push(...payload.results);total=payload.pagination.total_entries;
    if(page>=payload.pagination.total_pages) break;
    await new Promise((resolve)=>setTimeout(resolve,250));
  }
  if(records.length!==total) throw new Error("SAPL retornou um snapshot incompleto");
  return records;
}
export function selectSaplCurrentMembers(legislatures: unknown[],mandates: unknown[],members: unknown[],today: string) {
  const current=legislatures.map((row)=>legislatureSchema.parse(row)).filter((row)=>row.data_inicio<=today&&row.data_fim>=today);
  if(current.length!==1) throw new Error("SAPL não identificou uma única legislatura atual");
  const allMandates=mandates.filter((row)=>z.object({legislatura:z.number()}).parse(row).legislatura===current[0].id).map((row)=>mandateSchema.parse(row));
  const currentMandates=allMandates.filter((row)=>row.legislatura===current[0].id&&row.data_inicio_mandato<=today&&(!row.data_fim_mandato||row.data_fim_mandato>=today)&&row.tipo_afastamento===null&&row.tipo_causa_fim_mandato===null);
  const allMembers=members.map((row)=>memberSchema.parse(row));
  if(new Set(allMembers.map((row)=>row.id)).size!==allMembers.length) throw new Error("SAPL repetiu um identificador parlamentar");
  const selected=allMembers.filter((row)=>row.ativo&&currentMandates.some((mandate)=>mandate.parlamentar===row.id));
  if(!selected.length) throw new Error("Nenhum mandato atual validado; snapshot anterior preservado");
  return selected.map((member): AssemblyMember=>{
    const $=load(member.biografia||"");$("script,style").remove();const biography=$.root().text().replace(/\s+/g," ").trim();
    const email=member.email&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(member.email)?member.email:null;
    return {id:String(member.id),slug:`aleam-${member.id}`,name:member.nome_parlamentar,fullName:member.nome_completo,party:null,email,sourceUrl:`${BASE}/api/parlamentares/parlamentar/${member.id}/`,
      detail:{carreiraPolitica:biography,
        historico:{status:biography?'partial':'unavailable',resumo:'Biografia institucional publicada no SAPL da ALEAM, sem validação independente de todas as afirmações.',itens:biography?[{label:'Biografia na fonte',descricao:biography,url:`${BASE}/api/parlamentares/parlamentar/${member.id}/`,origemDados:'ALEAM · SAPL'}]:[]},
        historicoDeTrabalho:{status:member.profissao?.trim()?'partial':'unavailable',resumo:'Profissão declarada no campo específico do SAPL; não inferida da biografia.',itens:member.profissao?.trim()?[{label:'Profissão declarada',value:member.profissao.trim(),url:`${BASE}/api/parlamentares/parlamentar/${member.id}/`,origemDados:'ALEAM · SAPL'}]:[]},
        cargosPoliticos:{status:'partial',resumo:'Mandatos do parlamentar identificados na legislatura atual. Término futuro informado não comprova exercício até essa data.',itens:currentMandates.filter(mandate=>mandate.parlamentar===member.id).map(mandate=>({label:`Mandato ${mandate.id} · ${current[0].numero}ª legislatura`,value:mandate.titular?'Titular registrado':'Suplente registrado',descricao:`Início informado: ${mandate.data_inicio_mandato}; término informado: ${mandate.data_fim_mandato||'não informado'}.`,url:`${BASE}/api/parlamentares/mandato/${mandate.id}/`,origemDados:'ALEAM · SAPL mandatos'}))},
        mandatos:currentMandates.filter((mandate)=>mandate.parlamentar===member.id).map((mandate)=>({titulo:`Deputado Estadual — ${current[0].numero}ª legislatura`,casa:"Assembleia Legislativa do Amazonas",estado:"AM",inicio:mandate.data_inicio_mandato,fim:mandate.data_fim_mandato,status:mandate.titular?"Titular registrado na fonte":"Suplente registrado na fonte"}))},
      evidence:{nome_completo:member.nome_completo,email,biografia:biography||null,profissao:member.profissao?.trim()||null,telefones:member.telefone||null},
    };
  });
}
export async function importAleam() {
  const legislatures=await pages("/api/parlamentares/legislatura/");
  const mandates=await pages("/api/parlamentares/mandato/");
  const members=await pages("/api/parlamentares/parlamentar/");
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
  const selected=selectSaplCurrentMembers(legislatures,mandates,members,today);
  return saveAssemblySnapshot({state:"AM",stateName:"Amazonas",region:"Norte",source:"aleam_sapl",sourceName:"Assembleia Legislativa do Amazonas — SAPL",sourceUrl:`${BASE}/api/parlamentares/mandato/`},selected);
}

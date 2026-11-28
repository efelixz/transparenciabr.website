import { getPgPool } from "./client";
import { normalizeCnpj } from "./publicIdentifiers";
import type { PoliticianSection } from "@shared/api";

export async function getVerifiedCompanyContracts(politicianId: number) {
  const pool=getPgPool();
  const evidence=await pool.query<{field_value_json:unknown;source_url:string}>(`SELECT field_value_json,source_url FROM politician_field_values WHERE politician_id=$1 AND field_key='empresa_vinculada_cnpj' AND is_verified=true AND source_type='official' AND source_url IS NOT NULL`,[politicianId]);
  const companies=new Map<string,{relationship:string;sourceUrl:string}>();
  for(const row of evidence.rows){
    try{
      const value=row.field_value_json as {cnpj?:string;relationship?:string};
      const source=new URL(row.source_url);
      if(source.protocol!=="https:"||![".gov.br",".jus.br",".leg.br"].some((suffix)=>source.hostname.endsWith(suffix)))continue;
      if(!value?.cnpj||!["socio","administrador"].includes(value.relationship||""))continue;
      companies.set(normalizeCnpj(value.cnpj),{relationship:value.relationship!,sourceUrl:row.source_url});
    }catch{continue;}
  }
  if(!companies.size)return null;
  const records=await pool.query<{pncp_id:string;organization_name:string;supplier_name:string;supplier_cnpj:string;contract_object:string;global_value:string|null;source_url:string}>(`SELECT pncp_id,organization_name,supplier_name,supplier_cnpj,contract_object,global_value::text,source_url FROM public_contracts WHERE supplier_cnpj=ANY($1::text[]) ORDER BY publication_date DESC,pncp_id LIMIT 50`,[[...companies.keys()]]);
  if(!records.rows.length)return null;
  const section:PoliticianSection={status:"partial",resumo:"Contratos de empresas com vínculo societário documentado, associados por CNPJ exato. A lista cobre até 50 registros do PNCP já importados; um contrato não indica irregularidade.",itens:records.rows.map((record)=>({label:record.supplier_name,value:record.global_value===null?"Valor não informado":Number(record.global_value).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}),descricao:`${record.organization_name} — ${record.contract_object}. CNPJ: ${record.supplier_cnpj}. Fonte do vínculo: ${companies.get(record.supplier_cnpj)!.sourceUrl}`,url:record.source_url,origemDados:"PNCP e evidência societária verificada"}))};
  return section;
}

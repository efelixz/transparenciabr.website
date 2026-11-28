import "dotenv/config";
import { readFile,stat } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { getPgPool,closePgPool } from "./client";
import { parseVerifiedCaseReference } from "./dataJud";
import { normalizeCnpj } from "./publicIdentifiers";
import { bumpCacheNamespaceVersion,closeRedisClient } from "../cache/redis";

const inputSchema=z.array(z.object({
  politicianSlug:z.string().min(1).max(200),type:z.enum(["judicial_case","company"]),sourceUrl:z.string().url(),reviewedBy:z.string().trim().min(3).max(150),
  payload:z.record(z.string(),z.unknown()),
})).min(1).max(500);
export function validateReferences(input:unknown){
  return inputSchema.parse(input).map((entry)=>{
    const url=new URL(entry.sourceUrl);
    if(url.protocol!=="https:"||url.username||url.password||![".jus.br",".gov.br",".leg.br"].some((suffix)=>url.hostname.endsWith(suffix)))throw new Error("Referência precisa de fonte oficial HTTPS");
    let field:string;let payload:Record<string,unknown>;let identity:string;
    if(entry.type==="judicial_case"){
      const reference=parseVerifiedCaseReference(entry.payload,entry.sourceUrl);
      field="processo_cnj_verificado";payload=reference;identity=reference.numeroProcesso;
    }else{
      const company=z.object({cnpj:z.string(),relationship:z.enum(["socio","administrador"])}).parse(entry.payload);
      field="empresa_vinculada_cnpj";identity=normalizeCnpj(company.cnpj);payload={...company,cnpj:identity};
    }
    // Fragments distinguish multiple verified references in a single official document.
    url.hash=[url.hash.slice(1),`reference=${identity}`].filter(Boolean).join("&");
    return {...entry,field,storageUrl:url.href,payload:{...payload,reviewedBy:entry.reviewedBy,reviewedAt:new Date().toISOString(),evidenceUrl:entry.sourceUrl}};
  });
}
async function run(file:string){
  if(!file)throw new Error("Informe um arquivo JSON de referências revisadas por um responsável");
  if((await stat(file)).size>1024*1024)throw new Error("Arquivo de referências acima de 1 MB");
  const entries=validateReferences(JSON.parse(await readFile(file,"utf8")));
  const pool=getPgPool();
  const result=await pool.query<{slug:string;id:string}>("SELECT id,slug FROM politicians WHERE slug=ANY($1::text[])",[entries.map((entry)=>entry.politicianSlug)]);
  const ids=new Map(result.rows.map((row)=>[row.slug,row.id]));
  if(entries.some((entry)=>!ids.has(entry.politicianSlug)))throw new Error("Uma referência indica um perfil inexistente; nenhuma referência foi gravada");
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    for(const entry of entries)await client.query(`INSERT INTO politician_field_values (politician_id,field_key,field_value_json,source_name,source_url,source_type,is_verified,source_tier,collected_at)
      VALUES ($1,$2,$3::jsonb,'Referência oficial revisada',$4,'official',true,'A',now())
      ON CONFLICT(politician_id,field_key,source_url) DO UPDATE SET field_value_json=EXCLUDED.field_value_json,is_verified=true,updated_at=now(),collected_at=now()`,[ids.get(entry.politicianSlug),entry.field,JSON.stringify(entry.payload),entry.storageUrl]);
    await client.query("COMMIT");
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  await bumpCacheNamespaceVersion("politicians");
  console.log(JSON.stringify({registered:entries.length,policy:"Referências fornecidas pelo revisor; nenhum vínculo foi inferido por nome."}));
}
if(process.argv[1]?.endsWith("registerVerifiedReferences.ts")&&import.meta.url===pathToFileURL(process.argv[1]).href){
  run(process.argv[2]).catch((error)=>{console.error("[referências]",error.message);process.exitCode=1;}).finally(async()=>{await closePgPool();await closeRedisClient();});
}

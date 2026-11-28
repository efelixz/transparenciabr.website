import "dotenv/config";
import { getPgPool, closePgPool } from "./client";
import { officialRequest } from "./officialRequest";
import { normalizeCamaraBiography } from "./camaraBiography";
import { bumpCacheNamespaceVersion } from "../cache/redis";
const pool = getPgPool();
async function main() {
  const slug=process.argv[2];
  const result=await pool.query<{id:number;slug:string;external_id:string}>(`SELECT p.id,p.slug,p.external_id FROM politicians p WHERE p.source_house='camara' AND p.external_id ~ '^[0-9]+$' AND ${slug ? "p.slug=$1" : "EXISTS (SELECT 1 FROM elected_offices_current e WHERE e.politician_id=p.id AND e.is_active=1)"} ORDER BY p.id`,slug?[slug]:[]);
  let success=0,failed=0;const failures:string[]=[];let next=0;
  await Promise.all(Array.from({length:3},async()=>{
    while(next<result.rows.length){const row=result.rows[next++];
      try {
        const response=await officialRequest(`https://dadosabertos.camara.leg.br/api/v2/deputados/${row.external_id}`);
        if(!response.ok)throw new Error(`HTTP ${response.status}`);
        const payload=await response.json() as {dados:Record<string,unknown>};
        const biography=normalizeCamaraBiography(row.external_id,payload.dados,new Date().toISOString());
        const keys=["data_nascimento","dataNascimento","naturalidade","municipio_nascimento","estadoNascimento","cpf"];
        await pool.query(`UPDATE politicians SET detail_json=(coalesce(detail_json,'{}'::jsonb) || $1::jsonb) || jsonb_build_object('camposEstruturados',coalesce((SELECT jsonb_agg(field) FROM jsonb_array_elements(coalesce(detail_json->'camposEstruturados','[]'::jsonb)) AS field WHERE NOT (field->>'campo'=ANY($2::text[]))),'[]'::jsonb) || $3::jsonb),updated_at=now() WHERE id=$4`,[JSON.stringify(biography.values),keys,JSON.stringify(biography.fields),row.id]);
        success++;
      }catch(error){failed++;failures.push(`${row.slug}: ${error instanceof Error?error.message:"Falha na fonte"}`);}
      if((success+failed)%50===0)console.log(JSON.stringify({processed:success+failed,total:result.rows.length,success,failed}));
    }
  }));
  await bumpCacheNamespaceVersion("politicians");
  console.log(JSON.stringify({source:"Câmara dos Deputados · ficha individual",total:result.rows.length,success,failed,failures}));
  if(failed)process.exitCode=1;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(closePgPool);

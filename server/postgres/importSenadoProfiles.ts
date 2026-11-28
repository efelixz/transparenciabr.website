import { workSnapshot } from "./workSnapshot";
import "dotenv/config";
import fs from 'node:fs/promises';
import { getPgPool,closePgPool } from './client';
import { officialRequest } from './officialRequest';
import { normalizeSenadoProfile,SENADO_BASE } from './senadoProfile';
import { bumpCacheNamespaceVersion } from '../cache/redis';
async function main(){
 const pool=getPgPool();const result=await pool.query<{id:number;slug:string;external_id:string}>(`SELECT p.id,p.slug,p.external_id FROM politicians p WHERE p.source_house='senado' AND p.external_id ~ '^[0-9]+$' AND EXISTS(SELECT 1 FROM elected_offices_current e WHERE e.politician_id=p.id AND e.is_active=1) ORDER BY p.id`);
 let next=0,success=0,failed=0;const failures:string[]=[];const counts={affiliations:0,exercises:0,offices:0,professions:0};
 const fetchJson=async(url:string)=>{const response=await officialRequest(url,{headers:{Accept:'application/json'}});if(!response.ok)throw new Error(`Fonte HTTP ${response.status}`);return response.json();};
 await Promise.all(Array.from({length:2},async()=>{while(next<result.rows.length){const row=result.rows[next++];try{
  const base=`${SENADO_BASE}/${row.external_id}`;const [biography,affiliations,mandates,offices,professions]=await Promise.all([fetchJson(base),fetchJson(base+'/filiacoes'),fetchJson(base+'/mandatos'),fetchJson(base+'/cargos'),fetchJson(base+'/profissao')]);
  const profile=normalizeSenadoProfile(row.external_id,{biography,affiliations,mandates,offices,professions},new Date().toISOString());
  const keys=['data_nascimento','dataNascimento','naturalidade','municipio_nascimento','estadoNascimento','filiacao_senado','exercicios_senado','cargos_senado','profissoes_senado'];
  await pool.query(`UPDATE politicians SET detail_json=(coalesce(detail_json,'{}'::jsonb)||$1::jsonb)||jsonb_build_object('camposEstruturados',coalesce((SELECT jsonb_agg(field) FROM jsonb_array_elements(coalesce(detail_json->'camposEstruturados','[]'::jsonb)) field WHERE NOT(field->>'campo'=ANY($2::text[]))),'[]'::jsonb)||$3::jsonb),updated_at=now() WHERE id=$4`,[JSON.stringify(profile.detail),keys,JSON.stringify(profile.fields),row.id]);
  const work=workSnapshot(profile.detail.historicoDeTrabalho,base+'/profissao','Senado Federal · profissões declaradas');
  await pool.query(`INSERT INTO politician_official_snapshots(politician_id,kind,period,source_urls,metadata_json,records_json) VALUES($1,'work',0,$2::jsonb,$3::jsonb,$4::jsonb) ON CONFLICT(politician_id,kind,period) DO UPDATE SET source_urls=excluded.source_urls,metadata_json=excluded.metadata_json,records_json=excluded.records_json,collected_at=now()`,[row.id,JSON.stringify(work.sources),JSON.stringify(work.metadata),JSON.stringify(work.records)]);
  success++;for(const key of Object.keys(counts) as Array<keyof typeof counts>)counts[key]+=profile.counts[key];
 }catch(error){failed++;failures.push(`${row.slug}: ${error instanceof Error?error.message:'Fonte indisponível'}`);}if((success+failed)%10===0)console.log(JSON.stringify({processed:success+failed,total:result.rows.length,success,failed}));}}));
 await bumpCacheNamespaceVersion('politicians');const report={collectedAt:new Date().toISOString(),source:SENADO_BASE,profiles:result.rows.length,success,failed,counts,failures};await fs.writeFile('reports/senado-profiles-import.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(failed)process.exitCode=1;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(closePgPool);

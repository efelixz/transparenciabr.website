import "dotenv/config";
import { getPgPool,closePgPool } from "./client";
import { officialRequest } from "./officialRequest";
import { camaraHistory } from "./camaraHistory";
import { bumpCacheNamespaceVersion } from "../cache/redis";
import fs from 'node:fs/promises';
async function main(){
 const pool=getPgPool();const result=await pool.query<{id:number;slug:string;external_id:string}>(`SELECT p.id,p.slug,p.external_id FROM politicians p WHERE p.source_house='camara' AND p.external_id ~ '^[0-9]+$' AND EXISTS(SELECT 1 FROM elected_offices_current e WHERE e.politician_id=p.id AND e.is_active=1) ORDER BY p.id`);
 let next=0,success=0,failed=0,records=0;const failures:string[]=[];
 await Promise.all(Array.from({length:3},async()=>{while(next<result.rows.length){const row=result.rows[next++];try{
  const url=`https://dadosabertos.camara.leg.br/api/v2/deputados/${row.external_id}/historico`;const response=await officialRequest(url);if(!response.ok)throw new Error(`HTTP ${response.status}`);const data=await response.json() as {dados:Record<string,unknown>[];links?:Array<{rel:string}>};
  if(!Array.isArray(data.dados)||data.links?.some(link=>link.rel==='next'))throw new Error('Histórico incompleto ou inválido');
  const history=camaraHistory(row.external_id,data.dados);const collected=new Date().toISOString();
  const keys=['historico_institucional_camara','filiacao_camara'];const fields=keys.map((campo,index)=>({campo,valor:String(index?history.filiacao.itens.length:data.dados.length),label:index?'Partidos nos registros institucionais':'Histórico institucional da Câmara',fonteNome:'Câmara dos Deputados · histórico',fonteUrl:url,fonteTipo:'oficial',statusVerificacao:'parcial',coletadoEm:collected}));
  await pool.query(`UPDATE politicians SET detail_json=(coalesce(detail_json,'{}'::jsonb)||$1::jsonb)||jsonb_build_object('camposEstruturados',coalesce((SELECT jsonb_agg(field) FROM jsonb_array_elements(coalesce(detail_json->'camposEstruturados','[]'::jsonb)) field WHERE NOT(field->>'campo'=ANY($2::text[]))),'[]'::jsonb)||$3::jsonb),updated_at=now() WHERE id=$4`,[JSON.stringify(history),keys,JSON.stringify(fields),row.id]);success++;records+=data.dados.length;
 }catch(error){failed++;failures.push(`${row.slug}: ${error instanceof Error?error.message:'Fonte indisponível'}`);}if((success+failed)%50===0)console.log(JSON.stringify({processed:success+failed,total:result.rows.length,success,failed}));}}));
 await bumpCacheNamespaceVersion('politicians');const report={collectedAt:new Date().toISOString(),profiles:result.rows.length,success,failed,records,failures};await fs.writeFile('reports/camara-history-import.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(failed)process.exitCode=1;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(closePgPool);

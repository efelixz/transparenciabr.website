import "dotenv/config";
import { createHash } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import fs from 'node:fs/promises';
import { getPgPool,closePgPool } from './client';
import { officialRequest } from './officialRequest';
import { senadoExpenseRecord } from './senadoExpenses';
import { sumCents } from './camaraActivity';
import type { OfficialProfileRecord } from '../../shared/official-profile';
import { bumpCacheNamespaceVersion } from '../cache/redis';
const year=Number(process.argv[2]||new Date().getFullYear());
if(!Number.isInteger(year)||year<2008||year>new Date().getFullYear())throw new Error('Ano CEAPS inválido');
async function main(){
 const source=`https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/despesas_ceaps/${year}/csv`;
 const response=await officialRequest(source);if(!response.ok)throw new Error(`CEAPS HTTP ${response.status}`);const buffer=Buffer.from(await response.arrayBuffer());if(buffer.length>100*1024*1024)throw new Error('Arquivo CEAPS acima do limite');
 const file={url:source,sha256:createHash('sha256').update(buffer).digest('hex'),modified:response.headers.get('last-modified')};
 const rows=parse(buffer,{bom:true,delimiter:';',skip_empty_lines:true,max_record_size:1024*1024,columns:(header:string[])=>{for(const key of ['ID','ANO','MÊS','COD_SENADOR','VALOR_REEMBOLSADO'])if(!header.includes(key))throw new Error(`Coluna CEAPS ausente: ${key}`);return header;}}) as Record<string,string>[];
 if(!rows.length)throw new Error('Arquivo CEAPS vazio');
 const ids=new Set<string>();for(const row of rows){if(ids.has(row.ID))throw new Error('ID de lançamento CEAPS duplicado');ids.add(row.ID);if(Number(row.ANO)!==year)throw new Error('Arquivo CEAPS com ano divergente');}
 const pool=getPgPool();const people=await pool.query<{id:number;external_id:string}>(`SELECT p.id,p.external_id FROM politicians p WHERE p.source_house='senado' AND EXISTS(SELECT 1 FROM elected_offices_current e WHERE e.politician_id=p.id AND e.is_active=1)`);
 const targets=new Map<string,number>(people.rows.map(row=>[String(row.external_id),Number(row.id)]));const grouped=new Map<string,OfficialProfileRecord[]>();
 for(const row of rows){if(!targets.has(row.COD_SENADOR))continue;const records=grouped.get(row.COD_SENADOR)||[];records.push(senadoExpenseRecord(row,year,source));grouped.set(row.COD_SENADOR,records);}
 let count=0;const client=await pool.connect();try{await client.query('BEGIN');for(const [code,id]of targets){const records=(grouped.get(code)||[]).sort((a,b)=>(b.date||'').localeCompare(a.date||''));count+=records.length;const dates=records.flatMap(row=>row.date?[row.date]:[]).sort();
  const metadata={count:records.length,totalCents:sumCents(records),documentCount:records.length,documentLabel:'identificadores de lançamento CEAPS distintos',countLabel:'Lançamentos de reembolso CEAPS',totalLabel:'Soma dos reembolsos publicados',sourceName:'Senado Federal · CEAPS',firstDate:dates[0]||null,lastDate:dates[dates.length-1]||null,files:[file],note:'Reembolsos publicados no arquivo anual CEAPS do Senado, por código parlamentar. Não equivalem ao custo total do mandato nem a indicadores de irregularidade. A ausência de correspondências neste arquivo não comprova ausência de despesas.'};
  await client.query(`INSERT INTO politician_official_snapshots(politician_id,kind,period,source_urls,metadata_json,records_json) VALUES($1,'expenses',$2,$3::jsonb,$4::jsonb,$5::jsonb) ON CONFLICT(politician_id,kind,period) DO UPDATE SET source_urls=excluded.source_urls,metadata_json=excluded.metadata_json,records_json=excluded.records_json,collected_at=now()`,[id,year,JSON.stringify([source]),JSON.stringify(metadata),JSON.stringify(records)]);
 }await client.query('COMMIT');}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 await bumpCacheNamespaceVersion('politicians');const report={collectedAt:new Date().toISOString(),year,source,profiles:targets.size,profilesWithRecords:grouped.size,importedRecords:count,sourceRecords:rows.length,file};await fs.writeFile(`reports/senado-expenses-${year}.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(closePgPool);

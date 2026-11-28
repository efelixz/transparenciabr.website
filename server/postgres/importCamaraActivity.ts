import "dotenv/config";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import AdmZip from "adm-zip";
import { parse } from "csv-parse/sync";
import { getPgPool, closePgPool } from "./client";
import { officialRequest } from "./officialRequest";
import { bumpCacheNamespaceVersion } from "../cache/redis";
import { closedPlenaryEvents, expenseRecord, sumCents, type Row } from "./camaraActivity";
import type { OfficialProfileRecord, OfficialProfileKind } from "../../shared/official-profile";
const year=Number(process.argv[2]||new Date().getFullYear());
if(!Number.isInteger(year)||year<2008||year>new Date().getFullYear())throw new Error('Ano inválido');
const base='https://dadosabertos.camara.leg.br/arquivos';
const urls={expenses:`https://www.camara.leg.br/cotas/Ano-${year}.csv.zip`,attendance:`${base}/eventosPresencaDeputados/csv/eventosPresencaDeputados-${year}.csv`,events:`${base}/eventos/csv/eventos-${year}.csv`,organs:`${base}/eventosOrgaos/csv/eventosOrgaos-${year}.csv`,occupations:`${base}/deputadosOcupacoes/csv/deputadosOcupacoes.csv`,professions:`${base}/deputadosProfissoes/csv/deputadosProfissoes.csv`};
type FileMeta={url:string;sha256:string;modified:string|null};
async function download(url:string,required:string[]) {
  const response=await officialRequest(url);if(!response.ok)throw new Error(`Fonte HTTP ${response.status}`);
  const buffer=Buffer.from(await response.arrayBuffer());if(buffer.length>100*1024*1024)throw new Error('Fonte acima do limite');
  let content:Buffer=buffer;
  if(url.endsWith('.zip')){const zip=new AdmZip(buffer);const entry=zip.getEntries().find(item=>item.entryName===`Ano-${year}.csv`);if(!entry||entry.header.size>200*1024*1024)throw new Error('CSV anual ausente ou acima do limite');content=entry.getData();}
  const rows=parse(content,{columns:(header:string[])=>{for(const column of required)if(!header.includes(column))throw new Error(`Coluna ausente: ${column}`);return header;},bom:true,delimiter:';',skip_empty_lines:true,max_record_size:1024*1024}) as Row[];
  if(!rows.length)throw new Error('Arquivo oficial vazio');
  return {rows,file:{url,sha256:createHash('sha256').update(buffer).digest('hex'),modified:response.headers.get('last-modified')} as FileMeta};
}
async function main(){
  const pool=getPgPool();const people=await pool.query<{id:number;external_id:string}>(`SELECT p.id,p.external_id FROM politicians p WHERE p.source_house='camara' AND EXISTS(SELECT 1 FROM elected_offices_current e WHERE e.politician_id=p.id AND e.is_active=1)`);
  const targets=new Map<string,number>(people.rows.map(row=>[String(row.external_id),Number(row.id)] as const));
  const [expenses,attendance,events,organs,occupations,professions]=await Promise.all([
    download(urls.expenses,['ideCadastro','numAno','numMes','vlrLiquido','vlrDocumento','vlrGlosa','ideDocumento']),
    download(urls.attendance,['idEvento','idDeputado']),download(urls.events,['id','situacao','dataHoraFim']),download(urls.organs,['idEvento','siglaOrgao']),
    download(urls.occupations,['id','titulo','entidade','anoInicio','anoFim']),download(urls.professions,['id','titulo']),
  ]);
  const maps:Record<OfficialProfileKind,Map<string,OfficialProfileRecord[]>>={expenses:new Map(),attendance:new Map(),work:new Map()};
  const docs=new Map<string,Set<string>>();const push=(kind:OfficialProfileKind,id:string,record:OfficialProfileRecord)=>{const items=maps[kind].get(id)||[];items.push(record);maps[kind].set(id,items);};
  for(const row of expenses.rows){if(!targets.has(row.ideCadastro))continue;push('expenses',row.ideCadastro,expenseRecord(row,year,urls.expenses));if(row.ideDocumento){const ids=docs.get(row.ideCadastro)||new Set();ids.add(row.ideDocumento);docs.set(row.ideCadastro,ids);}}
  const closed=closedPlenaryEvents(events.rows,organs.rows);const seen=new Set<string>();
  for(const row of attendance.rows){const event=closed.get(row.idEvento);if(!event||!targets.has(row.idDeputado))continue;const key=`${row.idDeputado}:${row.idEvento}`;if(seen.has(key))continue;seen.add(key);push('attendance',row.idDeputado,{title:event.descricaoTipo||'Sessão de plenário',date:event.dataHoraInicio.slice(0,10),url:`https://dadosabertos.camara.leg.br/api/v2/eventos/${row.idEvento}/deputados`,detail:`Presença registrada no evento ${row.idEvento}; órgão PLEN; situação Encerrada. Início: ${event.dataHoraInicio}. Encerramento: ${event.dataHoraFim}. Não informa ausência ou justificativa em outras sessões.`});}
  for(const row of occupations.rows){if(!targets.has(row.id)||!row.titulo?.trim())continue;push('work',row.id,{title:`Ocupação declarada: ${row.titulo}`,date:null,url:urls.occupations,detail:`Entidade: ${row.entidade||'não informada'}. UF: ${row.entidadeUF||'não informada'}. País: ${row.entidadePais||'não informado'}. Período declarado: ${row.anoInicio||'início não informado'} a ${row.anoFim||'fim não informado'}. Declaração biográfica à Câmara; não é comprovação trabalhista independente.`});}
  for(const row of professions.rows){if(!targets.has(row.id)||!row.titulo?.trim())continue;push('work',row.id,{title:`Profissão declarada: ${row.titulo}`,date:null,url:urls.professions,detail:'Informação declarada à Câmara. Formação/profissão não comprova vínculo de emprego, instituição ou período de trabalho.'});}
  const fileMap={expenses:[expenses.file],attendance:[attendance.file,events.file,organs.file],work:[occupations.file,professions.file]};
  const notes={expenses:'Lançamentos líquidos da CEAP publicados no arquivo anual; ajustes negativos preservados. Não somar valor documental e líquido. Um documento pode ter vários lançamentos. Não representa toda verba pública ou indício de irregularidade.',attendance:'Presenças do arquivo oficial cruzadas com órgão PLEN e eventos encerrados antes da coleta; eventos futuros excluídos. Sem denominador de sessões elegíveis ou justificativas, não calculamos frequência nem ausências.',work:'Ocupações e profissões declaradas à Câmara. Não representam histórico completo nem comprovação trabalhista independente.'};
  const client=await pool.connect();const counts={expenses:0,attendance:0,work:0};
  try{await client.query('BEGIN');
    for(const [externalId,politicianId] of targets){for(const kind of ['expenses','attendance','work'] as const){
      const records=(maps[kind].get(externalId)||[]).sort((a,b)=>(b.date||'').localeCompare(a.date||''));const dates=records.flatMap(record=>record.date?[record.date]:[]).sort();
      const metadata={count:records.length,...(kind==='expenses'?{totalCents:sumCents(records),documentCount:docs.get(externalId)?.size||0}:{}),firstDate:dates[0]||null,lastDate:dates[dates.length-1]||null,note:notes[kind],files:fileMap[kind]};
      await client.query(`INSERT INTO politician_official_snapshots(politician_id,kind,period,source_urls,metadata_json,records_json) VALUES($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb) ON CONFLICT(politician_id,kind,period) DO UPDATE SET source_urls=excluded.source_urls,metadata_json=excluded.metadata_json,records_json=excluded.records_json,collected_at=now()`,[politicianId,kind,kind==='work'?0:year,JSON.stringify(fileMap[kind].map(file=>file.url)),JSON.stringify(metadata),JSON.stringify(records)]);counts[kind]+=records.length;
    }}
    await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  await bumpCacheNamespaceVersion('politicians');
  const report={collectedAt:new Date().toISOString(),year,profiles:targets.size,counts,closedPlenaryEvents:closed.size,files:Object.values(fileMap).flat()};
  await fs.mkdir('reports',{recursive:true});await fs.writeFile(`reports/camara-activity-${year}.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(closePgPool);

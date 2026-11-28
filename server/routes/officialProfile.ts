import type { RequestHandler } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";
const schema=z.object({kind:z.enum(['expenses','attendance','work']).default('expenses'),year:z.coerce.number().int().min(2008).max(new Date().getFullYear()).default(new Date().getFullYear()),page:z.coerce.number().int().min(1).max(100000).default(1),pageSize:z.coerce.number().int().min(1).max(50).default(20)});
export const getOfficialProfileSnapshot:RequestHandler=async(req,res,next)=>{
  const parsed=schema.safeParse(req.query);if(!parsed.success){res.status(400).json({error:'Filtros de evidência inválidos.'});return;}
  const {kind,year,page,pageSize}=parsed.data;const period=kind==='work'?0:year;const slug=req.params.slug;
  try{
    const pool=getPgPool();const snapshot=await pool.query(`SELECT s.id,s.metadata_json AS metadata,s.source_urls AS sources,s.collected_at AS "collectedAt",jsonb_array_length(s.records_json) AS total FROM politician_official_snapshots s JOIN politicians p ON p.id=s.politician_id WHERE p.slug=$1 AND s.kind=$2 AND s.period=$3`,[slug,kind,period]);
    const row=snapshot.rows[0];
    if(!row){res.json({available:false,kind,period,items:[],pagination:{page,pageSize,total:0,totalPages:1}});return;}
    const records=await pool.query(`SELECT record FROM politician_official_snapshots s CROSS JOIN LATERAL jsonb_array_elements(s.records_json) WITH ORDINALITY AS entries(record,position) WHERE s.id=$1 ORDER BY position LIMIT $2 OFFSET $3`,[row.id,pageSize,(page-1)*pageSize]);
    res.setHeader('Cache-Control','public, max-age=30');res.json({available:true,kind,period,metadata:row.metadata,sources:row.sources,collectedAt:row.collectedAt,items:records.rows.map(row=>row.record),pagination:{page,pageSize,total:row.total,totalPages:Math.max(1,Math.ceil(row.total/pageSize))}});
  }catch(error){next(error);}
};

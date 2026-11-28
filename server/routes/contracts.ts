import type { RequestHandler } from "express";
import { z } from "zod";
import { getPgPool } from "../postgres/client";
import { normalizeCnpj } from "../postgres/publicIdentifiers";

const querySchema = z.object({
  search:z.string().trim().max(200).default(""), state:z.string().regex(/^[A-Z]{2}$/).optional(),
  city:z.string().trim().min(1).max(200).optional(), cnpj:z.string().max(32).optional(), page:z.coerce.number().int().min(1).max(10000).default(1), pageSize:z.coerce.number().int().min(1).max(100).default(20),
});
export const getPublicContracts: RequestHandler = async (req,res,next) => {
  const parsed=querySchema.safeParse(req.query);
  if(!parsed.success) {res.status(400).json({error:"Filtros de contratos inválidos."});return;}
  let cnpj: string|undefined;
  try{cnpj=parsed.data.cnpj?normalizeCnpj(parsed.data.cnpj):undefined;}catch{res.status(400).json({error:"CNPJ inválido."});return;}
  const {search,state,city,page,pageSize}=parsed.data;
  const params:unknown[]=[];const filters:string[]=[];
  if(search){params.push(`%${search}%`);filters.push(`(contract_object ILIKE $${params.length} OR organization_name ILIKE $${params.length} OR supplier_name ILIKE $${params.length})`);}
  if(state){params.push(state);filters.push(`state=$${params.length}`);}
  if(city){params.push(city);filters.push(`lower(city)=lower($${params.length})`);}
  if(cnpj){params.push(cnpj);filters.push(`supplier_cnpj=$${params.length}`);}
  const where=filters.length?`WHERE ${filters.join(" AND ")}`:"";
  try{
    const pool=getPgPool();
    const [count,data,coverage]=await Promise.all([
      pool.query(`SELECT count(*)::int AS total FROM public_contracts ${where}`,params),
      pool.query(`SELECT pncp_id AS id,organization_name AS "organization",supplier_name AS "supplier",supplier_cnpj AS "supplierCnpj",contract_object AS "object",global_value::text AS "value",state,city,publication_date::text AS "publicationDate",source_url AS "sourceUrl",collected_at AS "collectedAt" FROM public_contracts ${where} ORDER BY publication_date DESC,pncp_id LIMIT $${params.length+1} OFFSET $${params.length+2}`,[...params,pageSize,(page-1)*pageSize]),
      pool.query("SELECT min(publication_date)::text AS start,max(publication_date)::text AS end,max(collected_at) AS collected FROM public_contracts"),
    ]);
    res.setHeader("Cache-Control","public, max-age=30, stale-while-revalidate=60");
    res.json({items:data.rows,pagination:{page,pageSize,total:count.rows[0].total,totalPages:Math.max(1,Math.ceil(count.rows[0].total/pageSize))},coverage:coverage.rows[0],source:"Portal Nacional de Contratações Públicas — PNCP"});
  }catch(error){next(error);}
};

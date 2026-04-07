import axios from "axios";
import { getPgPool } from "./client";

const assemblies = [
  { uf: "AC", type: "html", url: "https://app.al.ac.leg.br/legisla-e/legislacao/busca-por-deputado" },
  { uf: "AL", type: "html", url: "https://www.al.al.leg.br/transparencia/deputados" },
  { uf: "AM", type: "html", url: "https://sapl.al.am.leg.br/parlamentar" },
  { uf: "AP", type: "html", url: "https://www.al.ap.gov.br/parlamento/deputados" },
  { uf: "BA", type: "html", url: "https://www.al.ba.gov.br/deputados/atual-legislatura" },
  { uf: "CE", type: "html", url: "https://www.al.ce.gov.br/deputados" },
  { uf: "DF", type: "html", url: "https://www.cl.df.gov.br/deputados" },
  { uf: "ES", type: "html", url: "https://www.al.es.gov.br/Deputado" },
  { uf: "GO", type: "html", url: "https://portal.al.go.leg.br/deputados" },
  { uf: "MA", type: "html", url: "https://www.al.ma.leg.br/sitealema/deputado" },
  { uf: "MG", type: "api_almg", url: "http://dadosabertos.almg.gov.br/ws/deputados/em_exercicio?formato=json" },
  { uf: "MS", type: "html", url: "https://assembleia.ms.gov.br/Deputados" },
  { uf: "MT", type: "html", url: "https://www.al.mt.gov.br/parlamento/deputados" },
  { uf: "PA", type: "html", url: "https://www.alepa.pa.gov.br/Institucional/Deputado" },
  { uf: "PB", type: "html", url: "https://www.al.pb.leg.br/deputados" },
  { uf: "PE", type: "html", url: "https://www.alepe.pe.gov.br/parlamentar" },
  { uf: "PI", type: "html", url: "https://www.al.pi.leg.br/deputados" },
  { uf: "PR", type: "html", url: "https://www.assembleia.pr.leg.br/deputados/" },
  { uf: "RJ", type: "html", url: "https://www.alerj.rj.gov.br/Deputados/QuemSao" },
  { uf: "RN", type: "html", url: "https://www.al.rn.leg.br/deputado" },
  { uf: "RO", type: "html", url: "https://www.al.ro.leg.br/deputados" },
  { uf: "RR", type: "html", url: "https://www.al.rr.leg.br/deputados/" },
  { uf: "RS", type: "html", url: "https://al.rs.gov.br/agencia/deputados" },
  { uf: "SC", type: "html", url: "https://agencias.alesc.sc.gov.br/deputados" },
  { uf: "SE", type: "html", url: "https://aleselegis.al.se.leg.br/spl/parlamentar.aspx" },
  { uf: "SP", type: "html", url: "https://www.al.sp.gov.br/alesp/deputados-estaduais/" },
  { uf: "TO", type: "html", url: "https://www.al.to.leg.br/deputados" },
];

export async function processAssembly(uf: string, type: string, url: string) {
  console.log(`[SCRAPER] Iniciando extração para ${uf} (${type}) na URL ${url}...`);

  if (type === "api_almg") {
    await fetchALMG(uf, url);
  } else {
    console.log(`[SCRAPER] Parser ${type} ainda não totalmente implementado para ${uf}.`);
  }
}

async function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchALMG(uf: string, baseUrl: string) {
  try {
    const listResponse = await axios.get(baseUrl);
    const deputadosBasicos = listResponse.data.list;

    if (!Array.isArray(deputadosBasicos)) {
       console.error("[ERRO ALMG] O payload inicial da API não é um array válido.");
       return;
    }

    console.log(`[ALMG] Foram encontrados ${deputadosBasicos.length} deputados estaduais em exercício.`);
    const dataExtraida = [];

    let count = 0;
    for (const basico of deputadosBasicos) {
       count++;
       console.log(`[ALMG] Buscando detalhes do deputado ${count}/${deputadosBasicos.length} (ID ALMG: ${basico.id})...`);
       
       try {
         // Consulta base detalhada da Assembleia
         const detailUrl = `http://dadosabertos.almg.gov.br/ws/deputados/${basico.id}?formato=json`;
         const detailRes = await axios.get(detailUrl);
         const depDetail = detailRes.data?.deputado;
         
         if (depDetail) {
           dataExtraida.push(depDetail);
         }
       } catch (err: any) {
         console.warn(`[ALMG] Falha ao buscar detalhes do deputado ID ${basico.id}: ${err.message}`);
       }
       
       // Respeito ao Rate Limit da ALMG (1 seg)
       await delay(1200);
    }

    await syncALMGToDatabase(uf, dataExtraida);

  } catch (error: any) {
    console.error(`[ERRO ALMG] Erro ao buscar lista principal:`, error.message);
  }
}

async function syncALMGToDatabase(uf: string, deputados: any[]) {
  const pool = getPgPool();
  let matched = 0;

  for (const dep of deputados) {
    // 1. Achar o político
    const nomeLimpo = dep.nome.trim();
    
    // Tenta exatidão
    const res = await pool.query(
      `SELECT id FROM politicians WHERE state = $1 AND office_title ILIKE '%Deputado Estadual%' AND (display_name ILIKE $2 OR full_name ILIKE $2) LIMIT 1`,
      [uf, `%${nomeLimpo}%`]
    );

    if (res.rows.length === 0) continue;
    const polId = res.rows[0].id;
    matched++;

    // 2. Extrair dados
    const bioText = dep.vidaProfissionalPolitica || "";
    const telefones = dep.enderecos?.[0]?.telefones?.map((t: any) => `(${t.ddd}) ${t.numero}`).join(" / ");
    const email = dep.emails?.[0]?.endereco ? `${dep.emails[0].endereco}@almg.gov.br` : null;
    const redesSociais = dep.redesSociais?.map((r: any) => r.url).join(" | ");

    // 3. Atualizar politician_field_values para o dossiê textual
    await safeUpsertField(pool, polId, "biografia", bioText, "ALMG-Oficial");
    if (telefones) await safeUpsertField(pool, polId, "telefones", telefones, "ALMG-Oficial");
    if (email) await safeUpsertField(pool, polId, "email", email, "ALMG-Oficial");
    if (redesSociais) await safeUpsertField(pool, polId, "redes_sociais", redesSociais, "ALMG-Oficial");
    
    // Atualiza naturalidade
    if (dep.naturalidadeMunicipio) {
       await pool.query(
         `UPDATE politicians SET birthplace = $1, updated_at = now() WHERE id = $2 AND birthplace IS NULL`,
         [dep.naturalidadeMunicipio + " - " + (dep.naturalidadeUf || ""), polId]
       );
    }
  }

  console.log(`[SCRAPER] ${matched} deputados de ${uf} devidamente atualizados com bio e contatos da ALMG.`);
}

async function safeUpsertField(pool: any, pId: string, fieldKey: string, val: string, source: string) {
  if (!val || val.length < 2) return;
  
  await pool.query(
    `INSERT INTO politician_field_values (politician_id, field_key, value_text, source_publisher, trust_level, extracted_at)
     VALUES ($1, $2, $3, $4, 90, now())
     ON CONFLICT (politician_id, field_key, source_publisher) 
     DO UPDATE SET value_text = EXCLUDED.value_text, extracted_at = now()`,
    [pId, fieldKey, val, source]
  );
}

async function run() {
  console.log("[SCRAPER] Iniciando rotina de integração em APIs e sites de Assembleias Regionais...");
  for (const assembly of assemblies) {
     await processAssembly(assembly.uf, assembly.type, assembly.url);
  }
}

run().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});

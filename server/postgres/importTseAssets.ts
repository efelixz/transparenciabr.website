import { getPgPool } from "./client";

const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT",
  "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"
];

// Helper to normalize names for comparison
function normalizeName(name: string | null | undefined): string {
  if (!name) return "";
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

async function fetchJsonSafely(url: string, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' // bypass simple blocks
        }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (i === retries) {
        console.warn(`[TSE] Failed to fetch ${url}: ${e}`);
        return null;
      }
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

export async function runTseAssetsImport() {
  console.log(`[TSE Import] Starting TSE Assets sync for 2022 Federal Elections...`);
  const pool = getPgPool();
  let matchedCount = 0;
  let updatedCount = 0;

  for (const uf of UFS) {
    console.log(`\n[TSE Import] Processing State: ${uf}`);
    
    // Fetch Federal Deputies (6) and Senators (5)
    const [deputadosReq, senadoresReq] = await Promise.all([
      fetchJsonSafely(`https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura/listar/2022/${uf}/2040602022/6/candidatos`),
      fetchJsonSafely(`https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura/listar/2022/${uf}/2040602022/5/candidatos`)
    ]);

    const candidates = [
      ...(deputadosReq?.candidatos || []),
      ...(senadoresReq?.candidatos || [])
    ];

    if (candidates.length === 0) {
      console.log(`[TSE Import] No candidates found or API error for ${uf}. Skipping...`);
      continue;
    }

    // Build a lookup map of normalized name -> candidate
    const candidateMap = new Map();
    for (const cand of candidates) {
      const normFull = normalizeName(cand.nomeCompleto);
      const normUrna = normalizeName(cand.nomeUrna);
      if (normFull) candidateMap.set(normFull, cand);
      if (normUrna && normUrna !== normFull) candidateMap.set(normUrna, cand);
    }

    // Fetch politicians in our DB for this UF
    const pgPoliticiansRes = await pool.query(
      `SELECT id, display_name, full_name, slug 
       FROM politicians 
       WHERE state = $1 AND source_house IN ('camara', 'senado')`,
      [uf]
    );

    const ufPoliticians = pgPoliticiansRes.rows;
    console.log(`[TSE Import] Found ${ufPoliticians.length} politicians in DB for ${uf}. Matching...`);

    for (const pol of ufPoliticians) {
      const normFull = normalizeName(pol.full_name);
      const normUrna = normalizeName(pol.display_name);

      let matchedCand = candidateMap.get(normFull) || candidateMap.get(normUrna);

      // If strict match fails, try a fuzzy match:
      // (sometimes DB full_name is truncated or missing Middle Names, so we check if DB name is contained in TSE name)
      if (!matchedCand && normFull.length > 10) {
        for (const [key, cand] of candidateMap.entries()) {
          if (key.includes(normFull) || normFull.includes(key)) {
            matchedCand = cand;
            break;
          }
        }
      }

      if (matchedCand) {
        matchedCount++;
        
        // Let's fetch the detail for this candidate (which includes assets/bens)
        const detailUrl = `https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura/buscar/2022/${uf}/2040602022/candidato/${matchedCand.id}`;
        const candDetail = await fetchJsonSafely(detailUrl);

        if (candDetail && candDetail.bens && candDetail.totalDeBens !== undefined) {
          
          let resumoTse = `Declarou ao TSE um total de ${formatCurrency(candDetail.totalDeBens)} em bens no ano de 2022.`;
          if (candDetail.totalDeBens === 0) {
             resumoTse = "Declarou ao TSE que não possui bens a declarar no ano de 2022.";
          }

          const bensTop = candDetail.bens
            .sort((a: any, b: any) => b.valor - a.valor)
            .slice(0, 10);

          const itensPatrimonio = bensTop.map((bem: any) => ({
            label: bem.descricaoDeTipoDeBem || "Ativo financeiro / Bem patrimonial",
            descricao: bem.descricao?.substring(0, 150) || "Sem descrição",
            value: formatCurrency(bem.valor),
            origemDados: "TSE - DivulgaCandContas",
            confiabilidade: "alta"
          }));

          const patrimonioDeclaradoPayload = {
            status: "available",
            resumo: resumoTse,
            itens: itensPatrimonio
          };

          // Also pull Campaign Donations if we easily can (TSE endpoint for donations exists, but let's stick to the main detail data given this is Assets backfill. If they have 'gastoCampanha' or similar in candDetail we can use it)
          const updateQuery = `
            UPDATE politicians 
            SET
               detail_json = jsonb_set(
                  COALESCE(detail_json, '{}'::jsonb), 
                  '{patrimonioDeclarado}', 
                  $1::jsonb
               ),
               external_id = COALESCE(external_id, $2)
            WHERE id = $3
          `;

          await pool.query(updateQuery, [
            JSON.stringify(patrimonioDeclaradoPayload),
            String(matchedCand.id),
            pol.id
          ]);
          
          updatedCount++;
          process.stdout.write("."); // progress indicator
        } else {
           process.stdout.write("v"); // value empty
        }
      } else {
         process.stdout.write("x"); // miss
      }
      // slight delay to not kill TSE
      await new Promise(r => setTimeout(r, 100));
    }
  }

  console.log(`\n\n[TSE Import] Sync complete!`);
  console.log(`Matched politicians: ${matchedCount}`);
  console.log(`Successfully updated with assets: ${updatedCount}`);
  process.exit(0);
}

// Auto-run if executed directly
runTseAssetsImport().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});

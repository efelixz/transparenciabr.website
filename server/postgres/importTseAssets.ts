import "dotenv/config";
import axios from "axios";
import AdmZip from "adm-zip";
import { parseTseMoney, splitTseCsvLine } from "./tseCsv";
import { closePgPool, getPgPool } from "./client";

const [electionYearRaw] = process.argv.slice(2);
const electionYear = electionYearRaw || "2022";
const TSE_ZIP_URL = `https://cdn.tse.jus.br/estatistica/sead/odsele/bem_candidato/bem_candidato_${electionYear}.zip`;

async function importAssets() {
  console.log(`[TSE] Iniciando importação de patrimônios para o ano ${electionYear}...`);
  console.log(`[TSE] Baixando ${TSE_ZIP_URL}`);

  const pool = await getPgPool().connect();
  try {
    await pool.query("BEGIN");
    const res = await axios.get(TSE_ZIP_URL, {
      responseType: "arraybuffer",
      timeout: 120000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)",
        Accept: "*/*",
      },
    });

    console.log(`[TSE] Download concluído. Processando arquivo ZIP...`);
    const zip = new AdmZip(res.data);
    const entries = zip.getEntries();
    
    const targetFile = `bem_candidato_${electionYear}_BRASIL.csv`;
    const csvEntry = entries.find((e) => e.entryName === targetFile);

    if (!csvEntry) {
      throw new Error(`Arquivo ${targetFile} não encontrado no ZIP do TSE.`);
    }

    const content = csvEntry.getData().toString("latin1");
    const lines = content.split(/\r?\n/);
    
    if (lines.length < 2) {
      console.log(`[TSE] Arquivo CSV vazio.`);
      return;
    }

    const headerParts = splitTseCsvLine(lines[0]);
    const sqCandidatoIndex = headerParts.indexOf("SQ_CANDIDATO");
    const vrBemIndex = headerParts.indexOf("VR_BEM_CANDIDATO");

    if (sqCandidatoIndex === -1 || vrBemIndex === -1) {
      throw new Error(`Índices esperados (SQ_CANDIDATO, VR_BEM_CANDIDATO) não encontrados no CSV.`);
    }

    // Accumulate value per candidate
    const assetsBySq = new Map<string, number>();

    let processedCount = 0;
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const parts = splitTseCsvLine(line);
      const sqCandidato = parts[sqCandidatoIndex];
      const vrBemStr = parts[vrBemIndex];
      
      if (!sqCandidato || !vrBemStr) continue;

      // VR_BEM_CANDIDATO is typically "150000,00"
      const vrBem = parseTseMoney(vrBemStr);
      if (isNaN(vrBem)) continue;

      const current = assetsBySq.get(sqCandidato) || 0;
      assetsBySq.set(sqCandidato, current + vrBem);
      processedCount++;
    }

    console.log(`[TSE] ${processedCount} itens patrimoniais processados, agrupados em ${assetsBySq.size} candidatos.`);
    
    // Now bulk import into DB for politicians that map to these external_ids
    const sqs = Array.from(assetsBySq.keys());
    console.log(`[TSE] Mapeando contra políticos do nosso banco de dados...`);
    
    // Limit to chunks because of SQL param limit (65535 parameters max)
    const chunkSize = 2000;
    let mappedCount = 0;
    const mappedToInsert: { polId: number; total: number; sourceUrl: string }[] = [];

    for (let i = 0; i < sqs.length; i += chunkSize) {
      const chunkSqs = sqs.slice(i, i + chunkSize);
      
      const politiciansRes = await pool.query<{id: number, external_id: string}>(`
        SELECT id, external_id FROM politicians 
        WHERE source = $2
        AND external_id = ANY($1)
      `, [chunkSqs, `tse_consulta_cand_${electionYear}`]);

      for (const row of politiciansRes.rows) {
        if (row.external_id) {
          const total = assetsBySq.get(row.external_id) || 0;
          mappedToInsert.push({
            polId: row.id,
            total,
            sourceUrl: `${TSE_ZIP_URL}#${row.external_id}`
          });
        }
      }
    }

    console.log(`[TSE] Foram encontrados ${mappedToInsert.length} políticos correspondentes.`);

    if (mappedToInsert.length > 0) {
      // First clean old assets for these politicians + year
      const polIds = mappedToInsert.map(m => m.polId);
      await pool.query(`DELETE FROM politician_assets WHERE asset_year = $1 AND politician_id = ANY($2)`, [Number(electionYear), polIds]);
      
      // Bulk insert
      const insertVals: any[] = [];
      const insertParams: any[] = [];
      let paramCounter = 1;
      
      // PostgreSQL limit is 65535, we use 4 params per row = 16383 rows max per batch
      const maxRowsPerBatch = 15000;
      for (let i = 0; i < mappedToInsert.length; i++) {
        const p = mappedToInsert[i];
        insertVals.push(`($${paramCounter}, $${paramCounter+1}, $${paramCounter+2}, $${paramCounter+3})`);
        insertParams.push(p.polId, Number(electionYear), p.total, p.sourceUrl);
        paramCounter += 4;
        
        if (insertVals.length === maxRowsPerBatch || i === mappedToInsert.length - 1) {
          await pool.query(`
            INSERT INTO politician_assets (politician_id, asset_year, declared_total, source_url)
            VALUES ${insertVals.join(", ")}
          `, insertParams);
          
          insertVals.length = 0;
          insertParams.length = 0;
          paramCounter = 1;
        }
      }
      mappedCount = mappedToInsert.length;
    }

    await pool.query("COMMIT");
    console.log(`[TSE] Importação finalizada com sucesso! Salvos dados de bens de ${mappedCount} políticos.`);
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  } finally {
    pool.release();
    await closePgPool();
    const end = performance.now();
    console.log(`Tempo de execução: ${(end / 1000).toFixed(2)}s`);
  }
}

importAssets().catch((err) => {
  console.error("Unhandeled falha na importacao do TSE:", err);
  process.exit(1);
});

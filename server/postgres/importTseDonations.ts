import "dotenv/config";
import axios from "axios";
import AdmZip from "adm-zip";
import { getPgPool } from "./client";

const [electionYearRaw] = process.argv.slice(2);
const electionYear = electionYearRaw || "2022";
const TSE_ZIP_URL = `https://cdn.tse.jus.br/estatistica/sead/odsele/prestacao_contas/prestacao_de_contas_eleitorais_candidatos_${electionYear}.zip`;

async function importDonations() {
  console.log(`[TSE] Iniciando importacao de doacoes (Receitas) para o ano ${electionYear}...`);
  console.log(`[TSE] Baixando ${TSE_ZIP_URL} (Isso pode levar alguns minutos devido ao tamanho)...`);

  const pool = getPgPool();
  try {
    const res = await axios.get(TSE_ZIP_URL, {
      responseType: "arraybuffer",
      timeout: 300000, // 5 minutos
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)",
        Accept: "*/*",
      },
    });

    console.log(`[TSE] Download concluido. Processando arquivo ZIP...`);
    const zip = new AdmZip(res.data);
    const entries = zip.getEntries();
    
    // Procura o arquivo de receitas nacional
    const csvEntry = entries.find((e) => e.entryName.includes('receitas_candidatos') && e.entryName.includes('BRASIL.csv'));

    if (!csvEntry) {
      console.log(`[TSE] Arquivo nacional (BRASIL) nao encontrado. Procurando arquivos estaduais...`);
      // Fallback: se nao tiver BRASIL.csv consolidado, vamos processar todos os estaduais
      const stateEntries = entries.filter(e => e.entryName.includes('receitas_candidatos') && e.entryName.endsWith('.csv'));
      if (stateEntries.length === 0) {
        throw new Error(`Nenhum arquivo de receitas_candidatos encontrado no ZIP do TSE.`);
      }
      
      const combinedDonationsBySq = new Map<string, Map<string, number>>();
      for (const entry of stateEntries) {
        console.log(`[TSE] Processando ${entry.entryName}...`);
        processCsvContent(entry.getData().toString("latin1"), combinedDonationsBySq);
      }
      
      await saveDonationsToDb(combinedDonationsBySq, pool);
      return;
    }

    console.log(`[TSE] Arquivo ${csvEntry.entryName} encontrado! Processando...`);
    const content = csvEntry.getData().toString("latin1");
    
    const donationsBySq = new Map<string, Map<string, number>>(); // sq -> donor_name -> total_amount
    processCsvContent(content, donationsBySq);

    await saveDonationsToDb(donationsBySq, pool);
  } catch (error) {
    console.error("[TSE] Erro critico:", error);
  } finally {
    const end = performance.now();
    console.log(`Tempo de execucao: ${(end / 1000).toFixed(2)}s`);
  }
}

function processCsvContent(content: string, donationsBySq: Map<string, Map<string, number>>) {
    const lines = content.split(/\r?\n/);
    if (lines.length < 2) return;

    const headerParts = lines[0].split(";").map((h) => h.replace(/^"|"$/g, ""));
    const sqCandidatoIndex = headerParts.indexOf("SQ_CANDIDATO");
    // Pode vir como NM_DOADOR ou NM_DOADOR_RFB dependendo da eleicao
    const nmDoadorIndex = headerParts.indexOf("NM_DOADOR_RFB") !== -1 ? headerParts.indexOf("NM_DOADOR_RFB") : headerParts.indexOf("NM_DOADOR");
    const vrReceitaIndex = headerParts.indexOf("VR_RECEITA");

    if (sqCandidatoIndex === -1 || nmDoadorIndex === -1 || vrReceitaIndex === -1) {
      throw new Error(`Indices esperados (SQ_CANDIDATO, NM_DOADOR/RFB, VR_RECEITA) nao encontrados no CSV.`);
    }

    let processedCount = 0;
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      // Fast CSV split respecting quotes can be tricky, but usually TSE uses semicolon uniformly
      // If donor names contain semicolons, this might break. Assuming they don't for now, or using a basic regex
      const parts = line.split(';"'); // simplified approach, but let's stick to safe split
      
      // Proper CSV parse is safer
      let safeParts: string[] = [];
      let inQuotes = false;
      let currentVal = "";
      for(let char of line) {
        if(char === '"') inQuotes = !inQuotes;
        else if(char === ';' && !inQuotes) {
            safeParts.push(currentVal);
            currentVal = "";
        } else {
            currentVal += char;
        }
      }
      safeParts.push(currentVal);

      const sqCandidato = safeParts[sqCandidatoIndex]?.replace(/^"|"$/g, "");
      let nmDoador = safeParts[nmDoadorIndex]?.replace(/^"|"$/g, "");
      const vrReceitaStr = safeParts[vrReceitaIndex]?.replace(/^"|"$/g, "");
      
      if (!sqCandidato || !nmDoador || !vrReceitaStr) continue;

      if (nmDoador.includes("DIRECAO NACIONAL")) nmDoador = "Fundo Partidário/Direção Nacional";
      if (nmDoador.includes("DIRECAO ESTADUAL")) nmDoador = "Direção Estadual do Partido";
      
      const vrReceita = parseFloat(vrReceitaStr.replace(",", "."));
      if (isNaN(vrReceita) || vrReceita <= 0) continue;

      if (!donationsBySq.has(sqCandidato)) {
          donationsBySq.set(sqCandidato, new Map());
      }
      const donorMap = donationsBySq.get(sqCandidato)!;
      const current = donorMap.get(nmDoador) || 0;
      donorMap.set(nmDoador, current + vrReceita);
      processedCount++;
    }
    console.log(`[TSE] ${processedCount} receitas processadas nesta particao.`);
}

async function saveDonationsToDb(donationsBySq: Map<string, Map<string, number>>, pool: any) {
    const sqs = Array.from(donationsBySq.keys());
    console.log(`[TSE] Mapeando contra politicos do nosso banco de dados...`);
    
    const chunkSize = 2000;
    let mappedCount = 0;
    const mappedToInsert: { polId: number; donationsJson: any; sourceUrl: string }[] = [];

    for (let i = 0; i < sqs.length; i += chunkSize) {
      const chunkSqs = sqs.slice(i, i + chunkSize);
      
      const politiciansRes = await pool.query(`
        SELECT id, external_id FROM politicians 
        WHERE source IN ('tse_consulta_cand_${electionYear}', 'tse_consulta_cand_2024') 
        AND external_id = ANY($1)
      `, [chunkSqs]);

      for (const row of politiciansRes.rows) {
        if (row.external_id) {
          const donorMap = donationsBySq.get(row.external_id);
          if (!donorMap) continue;

          // Extrair top 10 maiores doadores
          const sortedDonors = Array.from(donorMap.entries())
            .map(([donor, amount]) => ({ donor, amount }))
            .sort((a, b) => b.amount - a.amount)
            .slice(0, 10);
            
          const topDonationsJson = { sumarioTop10: sortedDonors };

          mappedToInsert.push({
            polId: row.id,
            donationsJson: JSON.stringify(topDonationsJson),
            sourceUrl: `${TSE_ZIP_URL}#${row.external_id}`
          });
        }
      }
    }

    console.log(`[TSE] Foram encontrados ${mappedToInsert.length} politicos correspondentes.`);

    if (mappedToInsert.length > 0) {
      const polIds = mappedToInsert.map(m => m.polId);
      // Remove campos antigos de doacoes para evitar duplos
      await pool.query(`DELETE FROM politician_field_values WHERE field_key = 'doacoesRecebidas' AND politician_id = ANY($1)`, [polIds]);
      
      const insertVals: any[] = [];
      const insertParams: any[] = [];
      let paramCounter = 1;
      
      const maxRowsPerBatch = 10000;
      for (let i = 0; i < mappedToInsert.length; i++) {
        const p = mappedToInsert[i];
        // politician_id, field_key, field_value_json, source_name, source_url
        insertVals.push(`($${paramCounter}, $${paramCounter+1}, $${paramCounter+2}::jsonb, $${paramCounter+3}, $${paramCounter+4})`);
        insertParams.push(p.polId, 'doacoesRecebidas', p.donationsJson, 'TSE Prestações PC', p.sourceUrl);
        paramCounter += 5;
        
        if (insertVals.length === maxRowsPerBatch || i === mappedToInsert.length - 1) {
          await pool.query(`
            INSERT INTO politician_field_values (politician_id, field_key, field_value_json, source_name, source_url)
            VALUES ${insertVals.join(", ")}
          `, insertParams);
          
          insertVals.length = 0;
          insertParams.length = 0;
          paramCounter = 1;
        }
      }
      mappedCount = mappedToInsert.length;
    }

    console.log(`[TSE] Importacao de receitas finalizada! Salvos dados pra ${mappedCount} politicos.`);
}

importDonations().catch((err) => {
  console.error("Critical error in TSE Donations Importer:", err);
  process.exit(1);
});

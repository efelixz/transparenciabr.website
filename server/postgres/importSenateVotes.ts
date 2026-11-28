import "dotenv/config";
import axios from "axios";
import { closePgPool, getPgPool } from "./client";

async function run() {
  const end = new Date();
  const start = new Date(end.getTime() - 90 * 86400000);
  const sourceUrl = `https://legis.senado.leg.br/dadosabertos/votacao?dataInicio=${start.toISOString().slice(0, 10)}&dataFim=${end.toISOString().slice(0, 10)}`;
  const response = await axios.get(sourceUrl, { timeout: 60000, headers: { Accept: "application/json" } });
  if (!Array.isArray(response.data)) throw new Error("Formato inesperado na API de votações do Senado");
  const client = await getPgPool().connect();
  let imported = 0;
  try {
    await client.query("BEGIN");
    for (const voting of response.data) {
      if (!voting.codigoMateria || !voting.codigoSessaoVotacao || !Array.isArray(voting.votos)) continue;
      const externalId = String(voting.codigoMateria);
      const source = `https://legis.senado.leg.br/dadosabertos/votacao?codigoMateria=${externalId}`;
      await client.query(`INSERT INTO legislative_matters (slug, external_id, house, matter_type, matter_number, matter_year, summary, presentation_date, source_url)
        VALUES ($1, $2, 'senado', $3, $4, $5, $6, $7, $8) ON CONFLICT (house, external_id) DO NOTHING`,
        [`senado-${externalId}`, externalId, voting.sigla || "Não informado", String(voting.numero || ""), String(voting.ano || ""), voting.ementa || null, voting.dataApresentacao || null, source]);
      const matterId = (await client.query("SELECT id FROM legislative_matters WHERE house = 'senado' AND external_id = $1", [externalId])).rows[0].id;
      for (const vote of voting.votos) {
        if (!vote.nomeParlamentar || !vote.siglaVotoParlamentar) continue;
        await client.query(`INSERT INTO legislative_votes (matter_id, politician_id, voter_name, vote_choice, voted_at, external_vote_id, source_url)
          VALUES ($1, (SELECT id FROM politicians WHERE source_house = 'senado' AND external_id = $2 LIMIT 1), $3, $4, $5, $6, $7)
          ON CONFLICT (matter_id, external_vote_id, voter_name) DO UPDATE SET vote_choice = EXCLUDED.vote_choice, voted_at = EXCLUDED.voted_at, source_url = EXCLUDED.source_url`,
          [matterId, String(vote.codigoParlamentar), vote.nomeParlamentar, vote.siglaVotoParlamentar, voting.dataSessao, String(voting.codigoSessaoVotacao), source]);
        imported++;
      }
    }
    await client.query("COMMIT");
    console.log(`[senado] ${response.data.length} votações consultadas, ${imported} votos nominais importados (90 dias).`);
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
run().catch((error) => { console.error("[senado-votes]", error.message); process.exitCode = 1; }).finally(closePgPool);

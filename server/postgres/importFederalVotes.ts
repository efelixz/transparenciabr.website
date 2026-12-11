import "dotenv/config";
import { pathToFileURL } from "node:url";
import axios from "axios";
import { closePgPool, getPgPool } from "./client";

async function fetchCamaraVotosParaMateria(matterIdDb: string | number, proposicaoId: string) {
  const pool = getPgPool();
  try {
    const votacoesResp = await axios.get(`https://dadosabertos.camara.leg.br/api/v2/proposicoes/${proposicaoId}/votacoes`, {
      timeout: 15000,
      headers: { "User-Agent": "TransBrasil/1.0", Accept: "application/json" }
    });
    const votacoes = votacoesResp.data?.dados ?? [];
    
    for (const v of votacoes) {
      if (!v.id) continue;
      
      const votosResp = await axios.get(`https://dadosabertos.camara.leg.br/api/v2/votacoes/${v.id}/votos`, {
        timeout: 15000,
        headers: { "User-Agent": "TransBrasil/1.0", Accept: "application/json" }
      });
      const votos = votosResp.data?.dados ?? [];
      
      for (const voto of votos) {
        const politicoNome = voto.deputado_nome ?? voto.deputado?.nome;
        const politicoId = voto.deputado_id ?? voto.deputado?.id;
        const escolha = voto.tipoVoto; // SIM, NAO, ABSTENCAO
        const dataVoto = v.dataHoraRegistro ? new Date(v.dataHoraRegistro) : null;
        if (!politicoNome || !escolha) continue;

        // Try to associate with politician_id if possible
        const client = await pool.connect();
        try {
           let polIdToInsert = null;
           if (politicoId) {
             const res = await client.query("SELECT id FROM politicians WHERE source_house = 'camara' AND external_id = $1", [String(politicoId)]);
             if (res.rows.length > 0) {
                polIdToInsert = res.rows[0].id;
             }
           }
           
           await client.query(`
             INSERT INTO legislative_votes (matter_id, politician_id, voter_name, vote_choice, voted_at, external_vote_id, source_url)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (matter_id, external_vote_id, voter_name) DO UPDATE SET
               vote_choice = EXCLUDED.vote_choice,
               voted_at = EXCLUDED.voted_at,
               politician_id = COALESCE(EXCLUDED.politician_id, legislative_votes.politician_id)
           `, [matterIdDb, polIdToInsert, politicoNome, escolha, dataVoto, String(v.id), `https://dadosabertos.camara.leg.br/api/v2/votacoes/${v.id}/votos`]);
        } finally {
          client.release();
        }
      }
      await new Promise(r => setTimeout(r, 200)); // sleep after each votacao
    }
  } catch(e: any) {
    if (e?.response?.status !== 404) {
      console.error(`[camara] falha ao buscar votos da proposicao ${proposicaoId}`);
    }
  }
}

async function fetchSenadoVotosParaMateria(matterIdDb: string | number, codigoMateria: string) {
  const pool = getPgPool();
  try {
    const votacoesResp = await axios.get(`https://legis.senado.leg.br/dadosabertos/votacao?codigoMateria=${codigoMateria}`, {
      timeout: 15000,
      headers: { "User-Agent": "TransBrasil/1.0", Accept: "application/json" }
    });
    
    const tree = Array.isArray(votacoesResp.data) ? votacoesResp.data : [];
    if (!tree) return;
    
    const votacoes = Array.isArray(tree) ? tree : [tree];
    
    for (const v of votacoes) {
      const votingId = v.codigoSessaoVotacao;
      if (!votingId) { console.warn(`[senado] votacao sem identificador na materia ${codigoMateria}; ignorada`); continue; }
      const votosTree = v.votos;
      if (!votosTree) continue;
      const votos: any[] = Array.isArray(votosTree) ? votosTree : [votosTree];
      
      for (const voto of votos) {
        const politicoNome = voto.nomeParlamentar;
        const politicoId = voto.codigoParlamentar;
        const escolha = voto.siglaVotoParlamentar;
        if (!politicoNome || !escolha) continue;

        const client = await pool.connect();
        try {
           let polIdToInsert = null;
           if (politicoId) {
             const res = await client.query("SELECT id FROM politicians WHERE source_house = 'senado' AND external_id = $1", [String(politicoId)]);
             if (res.rows.length > 0) {
                polIdToInsert = res.rows[0].id;
             }
           }
           
           await client.query(`
             INSERT INTO legislative_votes (matter_id, politician_id, voter_name, vote_choice, voted_at, external_vote_id, source_url)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (matter_id, external_vote_id, voter_name) DO UPDATE SET
               vote_choice = EXCLUDED.vote_choice,
               politician_id = COALESCE(EXCLUDED.politician_id, legislative_votes.politician_id)
           `, [matterIdDb, polIdToInsert, politicoNome, escolha, v.dataSessao || null, String(votingId), `https://legis.senado.leg.br/dadosabertos/votacao?codigoMateria=${codigoMateria}`]);
        } finally {
          client.release();
        }
      }
    }
  } catch(e: any) {
    if (e?.response?.status !== 404) {
      console.error(`[senado] falha ao buscar votos da materia ${codigoMateria}`);
    }
  }
}

export async function importFederalVotes(limit = 50) {
  const pool = getPgPool();
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const res = await pool.query(
    `
      SELECT id, house, external_id 
      FROM legislative_matters 
      ORDER BY updated_at DESC LIMIT $1
    `,
    [safeLimit],
  );

  const matters = res.rows;
  console.log(`[postgres] buscando votos para ${matters.length} matérias...`);

  for (const mat of matters) {
    if (mat.house === "camara") {
      await fetchCamaraVotosParaMateria(mat.id, mat.external_id);
    } else if (mat.house === "senado") {
      await fetchSenadoVotosParaMateria(mat.id, mat.external_id);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  console.log("[postgres] finalizou a importação de votos.");
  return { mattersChecked: matters.length };
}

async function run() {
  try {
    await importFederalVotes(200);
  } catch (e) {
    console.error("[postgres] erro importando votos:", e);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

if (process.argv[1]?.endsWith("importFederalVotes.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void run();
}

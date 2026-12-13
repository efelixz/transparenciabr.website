import "dotenv/config";
import { pathToFileURL } from "node:url";
import axios from "axios";
import { closePgPool, getPgPool } from "./client";
import { cappedAxiosConfig } from "../security/safeUrl";

type CamaraProposicao = {
  id: number;
  uri: string;
  siglaTipo: string;
  numero: number;
  ano: number;
  ementa: string;
};

type CamaraDetalhe = CamaraProposicao & {
  dataApresentacao?: string;
  uriAutores?: string;
  statusProposicao?: {
    siglaOrgao?: string;
    despacho?: string;
    url?: string;
  };
};

type SenadoMateria = {
  IdentificacaoMateria?: {
    CodigoMateria: string;
    SiglaSubtipoMateria: string;
    NumeroMateria: string;
    AnoMateria: string;
  };
  DadosBasicosMateria?: {
    EmentaMateria?: string;
    DataApresentacao?: string;
    Autor?: string;
  };
  SituacaoAtual?: {
    Autuacoes?: {
      Autuacao?: {
        Situacao?: {
          DescricaoSituacao?: string;
        };
        Local?: {
          SiglaLocal?: string;
        };
      }
    }
  };
};

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

// ============== CAMARA =========================
async function fetchCamaraProposicoes(): Promise<CamaraDetalhe[]> {
  const all: CamaraDetalhe[] = [];
  const startPeriod = new Date();
  startPeriod.setMonth(startPeriod.getMonth() - 2); // get last 2 months of proposals
  
  try {
    let pagina = 1;
    let keepFetching = true;

    while (keepFetching) {
      const listResponse = await axios.get("https://dadosabertos.camara.leg.br/api/v2/proposicoes", {
        params: {
          itens: 100,
          pagina,
          dataInicio: startPeriod.toISOString().slice(0, 10),
          ordem: "DESC",
          ordenarPor: "id"
        },
        timeout: 30000, ...cappedAxiosConfig(25 * 1024 * 1024),
        headers: { "User-Agent": "TransBrasil/1.0", Accept: "application/json" }
      });

      const proposicoes = (listResponse.data?.dados ?? []) as CamaraProposicao[];
      if (proposicoes.length === 0) break;
      
      console.log(`[camara] fetched ${proposicoes.length} proposicoes (pagina ${pagina}) for detail mapping...`);
      
      for (let offset = 0; offset < proposicoes.length; offset += 4) {
        const batch = await Promise.all(proposicoes.slice(offset, offset + 4).map(async (p) => {
          const detailResp = await axios.get(`https://dadosabertos.camara.leg.br/api/v2/proposicoes/${p.id}`, {
            timeout: 20000, headers: { Accept: "application/json" }, ...cappedAxiosConfig(10 * 1024 * 1024)
          });
          return detailResp.data?.dados as CamaraDetalhe;
        }));
        all.push(...batch.filter(Boolean));
        await new Promise((resolve) => setTimeout(resolve, 200));
      }

      const links = listResponse.data?.links as Array<{ rel?: string }> | undefined;
      const hasNext = Array.isArray(links) && links.some((link) => link.rel === "next");
      if (!hasNext || pagina >= 10) { // Limit to 10 pages (~1000 items) to prevent infinite loops in initial sync
        keepFetching = false;
      } else {
        pagina++;
      }
    }
  } catch (err) {
    console.error("[camara] Failed to list proposicoes");
    throw err;
  }
  return all;
}

// ============== SENADO =========================
async function fetchSenadoMaterias(): Promise<SenadoMateria[]> {
  const all: SenadoMateria[] = [];
  const startPeriod = new Date().getFullYear();
  
  try {
    const listResponse = await axios.get("https://legis.senado.leg.br/dadosabertos/materia/pesquisa/lista", {
      params: { ano: startPeriod },
      timeout: 30000, ...cappedAxiosConfig(25 * 1024 * 1024),
      headers: { "User-Agent": "TransBrasil/1.0", Accept: "application/json" }
    });
    
    const tree = listResponse.data?.PesquisaBasicaMateria?.Materias?.Materia;
    const materias = Array.isArray(tree) ? tree : (tree ? [tree] : []);
    const limited = materias.slice(-500).reverse(); // Aumentado para buscar até 500 das materias mais recentes no ano
    
    console.log(`[senado] fetched ${limited.length} materias from top list for detail mapping...`);
    
    for (let offset = 0; offset < limited.length; offset += 4) {
      const batch = await Promise.all(limited.slice(offset, offset + 4).map(async (m: SenadoMateria) => {
        const detailResp = await axios.get(`https://legis.senado.leg.br/dadosabertos/materia/${(m as SenadoMateria & { Codigo?: string }).Codigo || m.IdentificacaoMateria?.CodigoMateria}`, {
          timeout: 20000, headers: { Accept: "application/json" }, ...cappedAxiosConfig(10 * 1024 * 1024)
        });
        return detailResp.data?.DetalheMateria?.Materia as SenadoMateria | undefined;
      }));
      all.push(...batch.filter((item): item is SenadoMateria => Boolean(item)));
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

  } catch(err) {
    console.error("[senado] Failed to list materias");
    throw err;
  }
  
  return all;
}


// ============== DB =========================
async function upsertMatters(camaraDetails: CamaraDetalhe[], senadoDetails: SenadoMateria[]) {
  const pool = getPgPool();
  const client = await pool.connect();
  let upserted = 0;

  try {
    await client.query("BEGIN");

    // Camara Upsert
    for (const p of camaraDetails) {
      if(!p.id) continue;
      const slug = slugify(`camara-${p.id}-${p.siglaTipo ?? 'req'}-${p.numero ?? '0'}-${p.ano ?? '0'}`);
      
      await client.query(`
        INSERT INTO legislative_matters (
          slug, external_id, house, matter_type, matter_number, matter_year, 
          summary, presentation_date, current_status, current_organ, source_url
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        ON CONFLICT (house, external_id) DO UPDATE SET
          slug = EXCLUDED.slug,
          matter_type = EXCLUDED.matter_type,
          matter_number = EXCLUDED.matter_number,
          matter_year = EXCLUDED.matter_year,
          summary = EXCLUDED.summary,
          presentation_date = EXCLUDED.presentation_date,
          current_status = EXCLUDED.current_status,
          current_organ = EXCLUDED.current_organ,
          source_url = EXCLUDED.source_url,
          updated_at = now()
      `, [
        slug, String(p.id), "camara", p.siglaTipo, String(p.numero), String(p.ano),
        p.ementa, p.dataApresentacao ? new Date(p.dataApresentacao) : null,
        p.statusProposicao?.despacho ?? "Em tramitação", p.statusProposicao?.siglaOrgao ?? "Plenário",
        p.uri
      ]);
      upserted++;
    }

    // Senado Upsert
    for (const m of senadoDetails) {
      const iden = m.IdentificacaoMateria;
      if(!iden?.CodigoMateria) continue;
      const slug = slugify(`senado-${iden.CodigoMateria}-${iden.SiglaSubtipoMateria ?? 'req'}-${iden.NumeroMateria ?? '0'}-${iden.AnoMateria ?? '0'}`);
      
      const autuacao = Array.isArray(m.SituacaoAtual?.Autuacoes?.Autuacao) ? m.SituacaoAtual?.Autuacoes?.Autuacao[0] : m.SituacaoAtual?.Autuacoes?.Autuacao;
      const current_status = autuacao?.Situacao?.DescricaoSituacao ?? "Em tramitação";
      const current_organ = autuacao?.Local?.SiglaLocal ?? "Plenário";

      await client.query(`
        INSERT INTO legislative_matters (
          slug, external_id, house, matter_type, matter_number, matter_year, 
          summary, presentation_date, current_status, current_organ, authors, source_url
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (house, external_id) DO UPDATE SET
          slug = EXCLUDED.slug,
          matter_type = EXCLUDED.matter_type,
          matter_number = EXCLUDED.matter_number,
          matter_year = EXCLUDED.matter_year,
          summary = EXCLUDED.summary,
          presentation_date = EXCLUDED.presentation_date,
          current_status = EXCLUDED.current_status,
          current_organ = EXCLUDED.current_organ,
          authors = EXCLUDED.authors,
          source_url = EXCLUDED.source_url,
          updated_at = now()
      `, [
        slug, String(iden.CodigoMateria), "senado", iden.SiglaSubtipoMateria, String(iden.NumeroMateria), String(iden.AnoMateria),
        m.DadosBasicosMateria?.EmentaMateria, m.DadosBasicosMateria?.DataApresentacao ? new Date(m.DadosBasicosMateria.DataApresentacao) : null,
        current_status, current_organ, m.DadosBasicosMateria?.Autor ? JSON.stringify([{ nome: m.DadosBasicosMateria.Autor }]) : null,
        `https://legis.senado.leg.br/dadosabertos/materia/${iden.CodigoMateria}`
      ]);
      upserted++;
    }

    await client.query("COMMIT");
    return { upserted };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function importFederalLegislative() {
  const [camara, senado] = await Promise.all([
    fetchCamaraProposicoes(),
    fetchSenadoMaterias(),
  ]);

  const result = await upsertMatters(camara, senado);
  const summary = {
    camara: camara.length,
    senado: senado.length,
    upserted: result.upserted,
  };
  console.log("[postgres] importação legislativa concluida", summary);
  return summary;
}

async function run() {
  try {
    await importFederalLegislative();
  } catch (err) {
    console.error("[postgres] falha na importação legislativa:", err);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

if (process.argv[1]?.endsWith("importFederalLegislative.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void run();
}

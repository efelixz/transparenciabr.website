import "dotenv/config";
import { pathToFileURL } from "node:url";
import axios from "axios";
import { closePgPool, getPgPool } from "./client";
import { buildAvatarPhotoUrl } from "./avatarPhoto";
import { cappedAxiosConfig } from "../security/safeUrl";

type CamaraDeputy = {
  id: number;
  nome: string;
  siglaPartido?: string;
  siglaUf?: string;
  urlFoto?: string;
  email?: string;
  uri?: string;
  uriPartido?: string;
};

type SenadoParlamentar = {
  IdentificacaoParlamentar?: {
    CodigoParlamentar?: string | number;
    NomeParlamentar?: string;
    NomeCompletoParlamentar?: string;
    SiglaPartidoParlamentar?: string;
    UfParlamentar?: string;
    UrlFotoParlamentar?: string;
    EmailParlamentar?: string;
    UrlPaginaParlamentar?: string;
  };
  CodigoParlamentar?: string | number;
  NomeParlamentar?: string;
  NomeCompletoParlamentar?: string;
  SiglaPartidoParlamentar?: string;
  UfParlamentar?: string;
  UrlFotoParlamentar?: string;
  EmailParlamentar?: string;
  UrlPaginaParlamentar?: string;
};

type ImportRow = {
  slug: string;
  source: string;
  externalId: string | null;
  sourceHouse: string;
  displayName: string;
  fullName: string | null;
  officeTitle: string;
  partyAcronym: string | null;
  state: string | null;
  photoUrl: string | null;
  email: string | null;
  sourceUrl: string | null;
  currentStatus: string;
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

async function fetchAllCamaraDeputies(): Promise<CamaraDeputy[]> {
  const all: CamaraDeputy[] = [];
  let page = 1;

  while (true) {
    const response = await axios.get("https://dadosabertos.camara.leg.br/api/v2/deputados", {
      params: {
        itens: 100,
        pagina: page,
        ordem: "ASC",
        ordenarPor: "nome",
      },
      timeout: 30000,
      ...cappedAxiosConfig(10 * 1024 * 1024),
      headers: {
        "User-Agent": "TransBrasil/1.0",
        Accept: "application/json",
      },
    });

    const chunk = (response.data?.dados ?? []) as CamaraDeputy[];
    if (chunk.length === 0) {
      break;
    }

    all.push(...chunk);

    const links = response.data?.links as Array<{ rel?: string }> | undefined;
    const hasNext = Array.isArray(links) && links.some((link) => link.rel === "next");
    if (!hasNext) {
      break;
    }

    page += 1;
    if (page > 40) {
      break;
    }
  }

  return all;
}

function normalizeSenadoParlamentares(raw: any): SenadoParlamentar[] {
  const fromTree = raw?.ListaParlamentarEmExercicio?.Parlamentares;
  const possibleList = fromTree?.Parlamentar ?? fromTree;
  if (Array.isArray(possibleList)) {
    return possibleList as SenadoParlamentar[];
  }
  if (possibleList && typeof possibleList === "object") {
    return [possibleList as SenadoParlamentar];
  }
  return [];
}

async function fetchAllSenadoParlamentares(): Promise<SenadoParlamentar[]> {
  const response = await axios.get("https://legis.senado.leg.br/dadosabertos/senador/lista/atual", {
    timeout: 30000,
      ...cappedAxiosConfig(10 * 1024 * 1024),
    headers: {
      "User-Agent": "TransBrasil/1.0",
      Accept: "application/json",
    },
  });

  return normalizeSenadoParlamentares(response.data);
}

function mapCamaraRows(rows: CamaraDeputy[]): ImportRow[] {
  return rows
    .filter((row) => Boolean(row?.nome))
    .map((row) => {
      const displayName = row.nome.trim();
      const id = String(row.id);
      return {
        slug: `dep-${id}-${slugify(displayName)}`,
        source: "camara_api",
        externalId: id,
        sourceHouse: "camara",
        displayName,
        fullName: displayName,
        officeTitle: "Deputado Federal",
        partyAcronym: row.siglaPartido ?? null,
        state: row.siglaUf ?? null,
        photoUrl: row.urlFoto ?? buildAvatarPhotoUrl(displayName),
        email: row.email ?? null,
        sourceUrl: row.uri ?? `https://dadosabertos.camara.leg.br/api/v2/deputados/${id}`,
        currentStatus: "em_exercicio",
      };
    });
}

function mapSenadoRows(rows: SenadoParlamentar[]): ImportRow[] {
  return rows
    .filter((row) => {
      const info = row.IdentificacaoParlamentar ?? row;
      return Boolean(info?.NomeParlamentar || info?.NomeCompletoParlamentar);
    })
    .map((row) => {
      const info = row.IdentificacaoParlamentar ?? row;
      const displayName = (info.NomeParlamentar || info.NomeCompletoParlamentar || "").trim();
      const fullName = info.NomeCompletoParlamentar?.trim() || displayName;
      const id = String(info.CodigoParlamentar || slugify(displayName));
      return {
        slug: `sen-${id}-${slugify(displayName)}`,
        source: "senado_api",
        externalId: info.CodigoParlamentar ? String(info.CodigoParlamentar) : null,
        sourceHouse: "senado",
        displayName,
        fullName,
        officeTitle: "Senador",
        partyAcronym: info.SiglaPartidoParlamentar ?? null,
        state: info.UfParlamentar ?? null,
        photoUrl: info.UrlFotoParlamentar ?? buildAvatarPhotoUrl(displayName),
        email: info.EmailParlamentar ?? null,
        sourceUrl:
          info.UrlPaginaParlamentar ??
          (info.CodigoParlamentar
            ? `https://legis.senado.leg.br/dadosabertos/senador/${info.CodigoParlamentar}`
            : "https://legis.senado.leg.br/dadosabertos/senador/lista/atual"),
        currentStatus: "em_exercicio",
      };
    });
}

async function upsertRows(rows: ImportRow[]) {
  if (rows.length === 0) {
    return { insertedOrUpdated: 0 };
  }

  const pool = getPgPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    for (const row of rows) {
      await client.query(
        `
          INSERT INTO politicians (
            slug,
            source,
            external_id,
            source_house,
            display_name,
            full_name,
            office_title,
            party_acronym,
            state,
            photo_url,
            email,
            source_url,
            current_status,
            updated_at
          )
          VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now()
          )
          ON CONFLICT (slug)
          DO UPDATE SET
            source = EXCLUDED.source,
            external_id = EXCLUDED.external_id,
            source_house = EXCLUDED.source_house,
            display_name = EXCLUDED.display_name,
            full_name = EXCLUDED.full_name,
            office_title = EXCLUDED.office_title,
            party_acronym = EXCLUDED.party_acronym,
            state = EXCLUDED.state,
            photo_url = EXCLUDED.photo_url,
            email = EXCLUDED.email,
            source_url = EXCLUDED.source_url,
            current_status = EXCLUDED.current_status,
            updated_at = now()
        `,
        [
          row.slug,
          row.source,
          row.externalId,
          row.sourceHouse,
          row.displayName,
          row.fullName,
          row.officeTitle,
          row.partyAcronym,
          row.state,
          row.photoUrl,
          row.email,
          row.sourceUrl,
          row.currentStatus,
        ],
      );
    }

    await client.query("COMMIT");
    return { insertedOrUpdated: rows.length };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function importFederalPoliticians() {
  const [camara, senado] = await Promise.all([
    fetchAllCamaraDeputies(),
    fetchAllSenadoParlamentares(),
  ]);

  const rows = [...mapCamaraRows(camara), ...mapSenadoRows(senado)];

  const uniqueBySlug = new Map<string, ImportRow>();
  for (const row of rows) {
    uniqueBySlug.set(row.slug, row);
  }

  const result = await upsertRows([...uniqueBySlug.values()]);
  const summary = {
    camara: camara.length,
    senado: senado.length,
    upserted: result.insertedOrUpdated,
  };
  console.log("[postgres] importacao federal concluida", summary);
  return summary;
}

async function run() {
  try {
    await importFederalPoliticians();
  } catch (error) {
    console.error("[postgres] falha na importacao federal:", error);
    process.exitCode = 1;
  } finally {
    await closePgPool();
  }
}

if (process.argv[1]?.endsWith("importFederalPoliticians.ts") && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void run();
}

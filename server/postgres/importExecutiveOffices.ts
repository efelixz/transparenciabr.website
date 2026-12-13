import "dotenv/config";
import { pathToFileURL } from "node:url";
import AdmZip from "adm-zip";
import axios from "axios";
import { closePgPool, getPgPool } from "./client";
import { buildAvatarPhotoUrl } from "./avatarPhoto";
import { officialRequest } from "./officialRequest";
import { cappedAxiosConfig } from "../security/safeUrl";
import { bumpCacheNamespaceVersion, closeRedisClient } from "../cache/redis";
import {
  BCB_PRESIDENTES_URL,
  CAMARA_API_BASE,
  FUNDO_SOCIAL_SP_LU_ALCKMIN_URL,
  MPF_PGR_URL,
  PLANALTO_AGENDA_PRIMEIRA_DAMA_URL,
  PLANALTO_PRIMEIRA_DAMA_NOME_URL,
  PLANALTO_SEGUNDA_DAMA_URL,
  STF_COMPOSICAO_URL,
  PLANALTO_EX_PRESIDENTES_URL,
  PLANALTO_MINISTROS_URL,
  PLANALTO_PRESIDENTE_URL,
  PLANALTO_VICE_PRESIDENTE_URL,
  SENADO_API_BASE,
  VERIFIED_ALIASES,
  exPresidenteRecord,
  mapTseExecutiveRow,
  normalizeName,
  parseCamaraMesa,
  parseExPresidentesHtml,
  parseMinistrosPlanaltoHtml,
  parseBcbPresidenteHtml,
  parsePgrHtml,
  parsePlanaltoTitularHtml,
  parsePrimeiraDamaHtml,
  parseSegundaDamaHtml,
  parseStfPresidenteHtml,
  parseSenadoCargosPresidencia,
  regionByState,
  tseConsultaCandUrl,
  type ExecutiveOfficeRecord,
} from "./executiveOffices";

/**
 * Importador de cargos ausentes na base (docs/CARGOS_EXECUTIVO.md):
 * presidente/vice e governadores/vices eleitos (TSE consulta_cand),
 * ministros em exercício (Planalto), ex-presidentes (galeria do Planalto)
 * e presidências da Câmara/Senado (Dados Abertos das casas).
 *
 * Vínculo de identidade: ID oficial da fonte ou nome civil completo exato
 * e único. Homônimo/ambíguo nunca é fundido: fica no relatório como gap.
 * Eleito no TSE não vira "em exercício" sem fonte atual que confirme.
 *
 * Uso:
 *   tsx server/postgres/importExecutiveOffices.ts --dry-run
 *   tsx server/postgres/importExecutiveOffices.ts --tse-ano=2026,2022
 *   tsx server/postgres/importExecutiveOffices.ts --sem-tse
 */

export interface ExecutiveImportOptions {
  dryRun?: boolean;
  tseYears?: number[];
  ministros?: boolean;
  exPresidentes?: boolean;
  mesas?: boolean;
  autoridades?: boolean;
}

interface SourceReport {
  fonte: string;
  url: string;
  registros: number;
  detalhe?: string;
  erro?: string;
}

const USER_AGENT = "TransparenciaBR/1.0 (+https://transparenciabr.website)";

async function fetchText(url: string): Promise<string> {
  const response = await officialRequest(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/json" },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`);
  return response.text();
}

async function fetchJson(url: string): Promise<unknown> {
  // Câmara/Senado: mesmo transporte (axios) dos importadores federais
  // existentes; fetch nativo falhou contra as duas APIs neste ambiente.
  const response = await axios.get(url, {
    timeout: 30000,
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    validateStatus: () => true,
    ...cappedAxiosConfig(10 * 1024 * 1024),
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`HTTP ${response.status} em ${url}`);
  }
  return response.data;
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ";" && !inQuotes) {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

async function collectTseExecutive(year: number): Promise<ExecutiveOfficeRecord[]> {
  const url = tseConsultaCandUrl(year);
  const response = await officialRequest(
    url,
    { headers: { "User-Agent": USER_AGENT, Accept: "application/zip" } },
    { attempts: 2, delayMs: 2000 },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`);
  const zip = new AdmZip(Buffer.from(await response.arrayBuffer()));
  const pattern = new RegExp(`^consulta_cand_${year}_[A-Z]{2}\\.csv$`, "i");
  const entries = zip.getEntries().filter((e) => pattern.test(e.entryName));
  if (entries.length === 0) {
    throw new Error(`consulta_cand_${year}.zip sem arquivos por UF; base anterior preservada`);
  }

  const byKey = new Map<string, ExecutiveOfficeRecord>();
  for (const entry of entries) {
    if (entry.header.size > 200 * 1024 * 1024) continue;
    const lines = entry.getData().toString("latin1").split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) continue;
    const header = splitCsvLine(lines[0]).map((f) => f.replace(/^"|"$/g, ""));
    const index = Object.fromEntries(header.map((f, i) => [f, i]));
    for (let i = 1; i < lines.length; i += 1) {
      const record = mapTseExecutiveRow(splitCsvLine(lines[i]), index, year);
      if (record) {
        byKey.set(`${record.officeCode}|${record.jurisdictionCode}|${record.person.externalId}`, record);
      }
    }
  }

  const records = [...byKey.values()];
  const count = (code: string) => records.filter((r) => r.officeCode === code).length;
  // Presidente/vice são únicos: ausência é erro de fonte, não zero válido.
  if (count("presidente") !== 1 || count("vice-presidente") !== 1) {
    throw new Error(
      `TSE ${year}: esperado 1 presidente e 1 vice eleitos, encontrado ${count("presidente")}/${count("vice-presidente")}; base anterior preservada`,
    );
  }
  return records;
}

async function collectMinistros(): Promise<ExecutiveOfficeRecord[]> {
  const html = await fetchText(PLANALTO_MINISTROS_URL);
  const { records } = parseMinistrosPlanaltoHtml(html);
  if (records.length < 10) {
    throw new Error(
      `Página de ministros do Planalto rendeu ${records.length} titulares (<10): estrutura mudou ou fonte indisponível; base anterior preservada`,
    );
  }
  return records;
}

async function collectPresidencia(): Promise<ExecutiveOfficeRecord[]> {
  const [presidenteHtml, viceHtml] = await Promise.all([
    fetchText(PLANALTO_PRESIDENTE_URL),
    fetchText(PLANALTO_VICE_PRESIDENTE_URL),
  ]);
  const presidente = parsePlanaltoTitularHtml(presidenteHtml, "presidente");
  const vice = parsePlanaltoTitularHtml(viceHtml, "vice-presidente");
  if (!presidente || !vice) {
    throw new Error(
      `Planalto: titular não identificado (presidente=${Boolean(presidente)}, vice=${Boolean(vice)}); estrutura da página pode ter mudado`,
    );
  }
  return [presidente, vice];
}

async function collectExPresidentes(): Promise<ExecutiveOfficeRecord[]> {
  const names = new Set<string>();
  // Galeria paginada do Plone/gov.br (b_start). Para quando a página não
  // traz nome novo; teto de segurança contra loop.
  for (let start = 0; start <= 200; start += 15) {
    const url = start === 0
      ? PLANALTO_EX_PRESIDENTES_URL
      : `${PLANALTO_EX_PRESIDENTES_URL}?b_start:int=${start}`;
    const pageNames = parseExPresidentesHtml(await fetchText(url));
    const before = names.size;
    pageNames.forEach((n) => names.add(n));
    if (pageNames.length === 0 || names.size === before) break;
  }
  if (names.size < 5) {
    throw new Error(
      `Galeria de ex-presidentes rendeu ${names.size} nomes (<5); base anterior preservada`,
    );
  }
  return [...names].map(exPresidenteRecord);
}

async function collectMesaCamara(): Promise<ExecutiveOfficeRecord[]> {
  const records: ExecutiveOfficeRecord[] = [];

  // Câmara: legislatura atual -> Mesa Diretora.
  const legislaturas = (await fetchJson(
    `${CAMARA_API_BASE}/legislaturas?itens=1&ordem=DESC&ordenarPor=id`,
  )) as { dados?: Array<{ id: number }> };
  const legislaturaId = legislaturas.dados?.[0]?.id;
  if (!legislaturaId) throw new Error("Câmara: legislatura atual não identificada");
  const mesa = await fetchJson(`${CAMARA_API_BASE}/legislaturas/${legislaturaId}/mesa`);
  const camara = parseCamaraMesa(mesa);
  if (camara.length !== 1) {
    throw new Error(`Câmara: esperado 1 presidente da Mesa, encontrado ${camara.length}`);
  }
  records.push(...camara);
  return records;
}

async function collectMesaSenado(): Promise<ExecutiveOfficeRecord[]> {
  const records: ExecutiveOfficeRecord[] = [];
  // Senado: lista atual -> cargos de cada senador (Comissão Diretora).
  const lista = (await fetchJson(`${SENADO_API_BASE}/senador/lista/atual.json`)) as any;
  const parlamentares: any[] =
    lista?.ListaParlamentarEmExercicio?.Parlamentares?.Parlamentar ?? [];
  if (parlamentares.length === 0) {
    throw new Error("Senado: lista atual vazia; base anterior preservada");
  }
  for (const item of parlamentares) {
    const info = item?.IdentificacaoParlamentar ?? item;
    const codigo = String(info?.CodigoParlamentar || "");
    if (!codigo) continue;
    try {
      const cargos = await fetchJson(`${SENADO_API_BASE}/senador/${codigo}/cargos.json`);
      records.push(
        ...parseSenadoCargosPresidencia(cargos, {
          codigo,
          nome: String(info?.NomeParlamentar || ""),
          nomeCompleto: info?.NomeCompletoParlamentar || null,
          partido: info?.SiglaPartidoParlamentar || null,
          uf: info?.UfParlamentar || null,
        }),
      );
    } catch {
      // Um senador sem resposta não derruba a coleta; se ninguém for
      // identificado como presidente, o erro abaixo falha alto.
    }
  }
  const senado = records.filter((r) => r.officeCode === "presidente-senado");
  if (senado.length !== 1) {
    throw new Error(
      `Senado: esperado 1 presidente da Comissão Diretora vigente, encontrado ${senado.length} (shape de /senador/{codigo}/cargos pode ter mudado; validar em staging)`,
    );
  }
  return records;
}

async function collectPrimeiraDama(): Promise<ExecutiveOfficeRecord[]> {
  const [agenda, nome] = await Promise.all([
    fetchText(PLANALTO_AGENDA_PRIMEIRA_DAMA_URL),
    fetchText(PLANALTO_PRIMEIRA_DAMA_NOME_URL).catch(() => ""),
  ]);
  const record = parsePrimeiraDamaHtml(agenda, nome || undefined);
  if (!record) throw new Error("Planalto: primeira-dama não identificada na agenda oficial; base anterior preservada");
  return [record];
}

async function collectSegundaDama(): Promise<ExecutiveOfficeRecord[]> {
  const [planalto, nome] = await Promise.all([
    fetchText(PLANALTO_SEGUNDA_DAMA_URL),
    fetchText(FUNDO_SOCIAL_SP_LU_ALCKMIN_URL).catch(() => ""),
  ]);
  const record = parseSegundaDamaHtml(planalto, nome || undefined);
  if (!record) throw new Error("Planalto: segunda-dama não identificada na fonte oficial datada; lacuna mantida, nada inventado");
  return [record];
}

async function collectTopAuthority(
  url: string,
  parse: (html: string) => ExecutiveOfficeRecord | null,
  label: string,
): Promise<ExecutiveOfficeRecord[]> {
  const record = parse(await fetchText(url));
  if (!record) throw new Error(`${label}: titular não identificado na página oficial; lacuna mantida, nada inventado`);
  return [record];
}

export async function collectExecutiveOffices(options: ExecutiveImportOptions) {
  const records: ExecutiveOfficeRecord[] = [];
  const fontes: SourceReport[] = [];
  const run = async (fonte: string, url: string, fn: () => Promise<ExecutiveOfficeRecord[]>) => {
    try {
      const found = await fn();
      records.push(...found);
      fontes.push({ fonte, url, registros: found.length });
    } catch (error) {
      fontes.push({
        fonte, url, registros: 0,
        erro: error instanceof Error ? error.message : String(error),
      });
    }
  };

  for (const year of options.tseYears ?? [2026, 2022]) {
    await run(`TSE eleitos Executivo ${year}`, tseConsultaCandUrl(year), () =>
      collectTseExecutive(year),
    );
  }
  if (options.ministros !== false) {
    await run("Planalto presidente/vice em exercício", PLANALTO_PRESIDENTE_URL, collectPresidencia);
    await run("Planalto ministros em exercício", PLANALTO_MINISTROS_URL, collectMinistros);
  }
  if (options.exPresidentes !== false) {
    await run("Planalto galeria de ex-presidentes", PLANALTO_EX_PRESIDENTES_URL, collectExPresidentes);
  }
  if (options.autoridades !== false) {
    // Funções institucionais e autoridades de topo: cada fonte falha
    // sozinha e vira lacuna nomeada no relatório, sem derrubar as demais.
    await run("Planalto primeira-dama (função institucional)", PLANALTO_AGENDA_PRIMEIRA_DAMA_URL, collectPrimeiraDama);
    await run("Planalto segunda-dama (função institucional)", PLANALTO_SEGUNDA_DAMA_URL, collectSegundaDama);
    await run("STF presidente (composição atual)", STF_COMPOSICAO_URL, () =>
      collectTopAuthority(STF_COMPOSICAO_URL, parseStfPresidenteHtml, "STF"));
    await run("MPF procurador-geral da República", MPF_PGR_URL, () =>
      collectTopAuthority(MPF_PGR_URL, parsePgrHtml, "MPF/PGR"));
    await run("BCB presidente", BCB_PRESIDENTES_URL, () =>
      collectTopAuthority(BCB_PRESIDENTES_URL, parseBcbPresidenteHtml, "Banco Central"));
  }
  if (options.mesas !== false) {
    // Casas independentes: falha de uma não apaga a outra; cobertura
    // fica partial e o relatório nomeia a fonte que falhou.
    await run("Mesa Câmara (presidência)", `${CAMARA_API_BASE}/legislaturas`, collectMesaCamara);
    await run("Mesa Senado (presidência)", `${SENADO_API_BASE}/senador/lista/atual.json`, collectMesaSenado);
  }
  return { records, fontes };
}

// ---------------------------------------------------------------------------
// Persistência
// ---------------------------------------------------------------------------

const OFFICE_CATALOG: Array<[string, string, string]> = [
  ["presidente", "Presidente da República", "federal"],
  ["vice-presidente", "Vice-presidente da República", "federal"],
  ["ministro", "Ministro de Estado", "federal"],
  ["governador", "Governador", "estadual"],
  ["vice-governador", "Vice-governador", "estadual"],
  ["ex-presidente", "Ex-presidente da República", "federal"],
  ["presidente-camara", "Presidente da Câmara dos Deputados", "legislativo"],
  ["presidente-senado", "Presidente do Senado Federal", "legislativo"],
  ["primeira-dama", "Primeira-dama do Brasil", "federal"],
  ["segunda-dama", "Segunda-dama do Brasil", "federal"],
  ["presidente-stf", "Presidente do Supremo Tribunal Federal", "judiciario"],
  ["procurador-geral-republica", "Procurador-Geral da República", "federal"],
  ["presidente-banco-central", "Presidente do Banco Central do Brasil", "federal"],
];

const NORMALIZED_FULL_NAME_SQL = `regexp_replace(translate(lower(coalesce(full_name, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', ' ', 'g')`;

type DbClient = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;
};

async function resolvePersonId(
  client: DbClient,
  record: ExecutiveOfficeRecord,
  report: { criados: string[]; vinculados: string[]; ambiguos: string[] },
): Promise<number | null> {
  const person = record.person;

  // 1) Mesmo registro da fonte (slug ou source+external_id oficiais).
  const bySource = await client.query(
    `SELECT id FROM politicians
      WHERE slug = $1
         OR ($3::text IS NOT NULL AND source = $2 AND external_id = $3)
      ORDER BY CASE WHEN slug = $1 THEN 0 ELSE 1 END
      LIMIT 1`,
    [person.preferredSlug, person.source, person.externalId],
  );
  if (bySource.rows[0]) return Number(bySource.rows[0].id);

  // 2) Nome civil completo EXATO e único (nunca parcial/homônimo).
  const byName = await client.query(
    `SELECT id, slug FROM politicians
      WHERE trim(${NORMALIZED_FULL_NAME_SQL}) = $1 AND $1 <> ''`,
    [normalizeName(person.fullName)],
  );
  if (byName.rows.length === 1) {
    report.vinculados.push(`${person.fullName} -> ${byName.rows[0].slug}`);
    return Number(byName.rows[0].id);
  }
  if (byName.rows.length > 1) {
    report.ambiguos.push(
      `${person.fullName} (${record.officeTitle}): ${byName.rows.length} registros com o mesmo nome civil; cargo NÃO vinculado para não casar homônimo`,
    );
    return null;
  }

  // 3) Pessoa nova na base, só com o que a fonte afirma.
  const inserted = await client.query(
    `INSERT INTO politicians (
       slug, source, external_id, source_house, display_name, full_name,
       office_title, party_acronym, party_name, state, region,
       current_status, resumo, source_url, photo_url, updated_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now())
     ON CONFLICT (slug) DO UPDATE SET updated_at = now()
     RETURNING id`,
    [
      person.preferredSlug,
      person.source,
      person.externalId,
      person.sourceHouse,
      person.displayName,
      person.fullName,
      record.officeTitle,
      person.partyAcronym,
      person.partyName,
      person.state,
      regionByState(person.state),
      record.status,
      `Registro criado a partir de fonte oficial (${record.sourceName}): ${record.officeTitle}. ${record.note ?? ""}`.trim(),
      record.sourceUrl,
      buildAvatarPhotoUrl(person.displayName),
    ],
  );
  report.criados.push(person.preferredSlug);
  return Number(inserted.rows[0].id);
}

async function persist(records: ExecutiveOfficeRecord[]) {
  const pool = getPgPool();
  const client = await pool.connect();
  const report = {
    criados: [] as string[],
    vinculados: [] as string[],
    ambiguos: [] as string[],
    cargosGravados: 0,
  };
  try {
    await client.query("BEGIN");

    const officeIds = new Map<string, number>();
    for (const [code, name, scope] of OFFICE_CATALOG) {
      const row = await client.query(
        `INSERT INTO elected_offices (office_code, office_name, scope)
         VALUES ($1,$2,$3)
         ON CONFLICT (office_code) DO UPDATE SET office_name = EXCLUDED.office_name, scope = EXCLUDED.scope
         RETURNING id`,
        [code, name, scope],
      );
      officeIds.set(code, Number(row.rows[0].id));
    }

    // Ministros/presidências de mesa: quem saiu da página oficial deixa de
    // ser "atual" (histórico preservado, is_current=false).
    const refreshedCodes = [...new Set(records.filter((r) => r.isCurrent).map((r) => r.officeCode))];
    for (const code of refreshedCodes) {
      await client.query(
        `UPDATE politician_offices SET is_current = FALSE, updated_at = now()
          WHERE office_id = $1 AND is_current = TRUE`,
        [officeIds.get(code)],
      );
    }

    for (const record of records) {
      const politicianId = await resolvePersonId(client as DbClient, record, report);
      if (!politicianId) continue;
      await client.query(
        `INSERT INTO politician_offices (
           politician_id, office_id, is_current, start_date, end_date,
           electoral_state, source_url, office_title, status,
           jurisdiction_code, jurisdiction_name, election_year,
           source_name, source_updated_at, collected_at, note, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,now(),$15,now())
         ON CONFLICT (politician_id, office_id, COALESCE(jurisdiction_code, ''), COALESCE(election_year, 0), COALESCE(source_url, ''))
         DO UPDATE SET
           is_current = EXCLUDED.is_current,
           start_date = COALESCE(EXCLUDED.start_date, politician_offices.start_date),
           end_date = EXCLUDED.end_date,
           office_title = EXCLUDED.office_title,
           status = EXCLUDED.status,
           jurisdiction_name = EXCLUDED.jurisdiction_name,
           source_name = EXCLUDED.source_name,
           source_updated_at = EXCLUDED.source_updated_at,
           collected_at = now(),
           note = EXCLUDED.note,
           updated_at = now()`,
        [
          politicianId,
          officeIds.get(record.officeCode),
          record.isCurrent,
          record.startDate,
          record.endDate,
          record.person.state,
          record.sourceUrl,
          record.officeTitle,
          record.status,
          record.jurisdictionCode,
          record.jurisdictionName,
          record.electionYear,
          record.sourceName,
          record.sourceUpdatedAt,
          record.note,
        ],
      );
      report.cargosGravados += 1;

      // Apelido verificado gravado na pessoa certa (resolver usa isto).
      for (const alias of VERIFIED_ALIASES) {
        if (normalizeName(alias.fullName) === normalizeName(record.person.fullName)) {
          await client.query(
            `INSERT INTO politician_aliases (politician_id, alias_name, alias_type, source_name)
             VALUES ($1,$2,'apelido_verificado',$3)
             ON CONFLICT (politician_id, lower(alias_name)) DO NOTHING`,
            [politicianId, alias.alias, alias.sourceName],
          );
        }
      }
    }

    await refreshExecutiveCoverage(client as DbClient);
    await client.query("COMMIT");
    return report;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Cargos em exercício + cobertura com metas constitucionais/legais fixas
 * (não autorreferentes): presidente 1, vice 1, governadores 27,
 * vice-governadores 27. Ministro: meta = titulares da página do Planalto
 * na coleta. Governador eleito sem confirmação estadual NÃO entra como
 * em exercício: cobertura mostra o gap.
 */
async function refreshExecutiveCoverage(client: DbClient) {
  await client.query(
    `DELETE FROM elected_offices_current
      WHERE office_code IN ('presidente','vice-presidente','ministro','governador','vice-governador','presidente-camara','presidente-senado','primeira-dama','segunda-dama','presidente-stf','procurador-geral-republica','presidente-banco-central')`,
  );
  await client.query(
    `INSERT INTO elected_offices_current (
       politician_slug, politician_id, source_house, source, office_code,
       office_title, office_scope, office_level, jurisdiction_code,
       jurisdiction_name, state, election_year, election_status, is_active, updated_at
     )
     SELECT p.slug, p.id, p.source_house, p.source, eo.office_code,
            po.office_title,
            CASE WHEN eo.office_code IN ('governador','vice-governador') THEN 'estadual'
                 WHEN eo.office_code = 'presidente-stf' THEN 'judiciario'
                 WHEN eo.office_code LIKE 'presidente-%' THEN 'legislativo'
                 ELSE 'federal' END,
            CASE WHEN eo.office_code = 'presidente-stf' THEN 'judiciario'
                 WHEN eo.office_code IN ('primeira-dama','segunda-dama') THEN 'funcao_institucional'
                 WHEN eo.office_code LIKE 'presidente-%' THEN 'legislativo' ELSE 'executivo' END,
            po.jurisdiction_code, po.jurisdiction_name, po.electoral_state,
            po.election_year, po.status, 1, now()
       FROM politician_offices po
       JOIN elected_offices eo ON eo.id = po.office_id
       JOIN politicians p ON p.id = po.politician_id
      WHERE po.is_current = TRUE AND po.status IN ('em_exercicio','funcao_institucional')
        AND eo.office_code IN ('presidente','vice-presidente','ministro','governador','vice-governador','presidente-camara','presidente-senado','primeira-dama','segunda-dama','presidente-stf','procurador-geral-republica','presidente-banco-central')
     ON CONFLICT (politician_slug, office_code, jurisdiction_code) DO UPDATE SET
       office_title = EXCLUDED.office_title,
       election_status = EXCLUDED.election_status,
       is_active = 1,
       updated_at = now()`,
  );

  const targets: Array<[string, string, string, string, number, string, string]> = [
    ["presidente", "Presidente da República", "federal", "executivo", 1, "TSE eleitos + Planalto", "Exercício confirmado só com fonte atual; registro eleitoral sozinho não entra como em exercício."],
    ["vice-presidente", "Vice-presidente da República", "federal", "executivo", 1, "TSE eleitos + Planalto", "Idem presidente."],
    ["governador", "Governador", "estadual", "executivo", 27, "TSE eleitos (confirmação estadual pendente)", "Eleitos importados do TSE; exercício atual por UF exige fonte oficial estadual — gap explícito, sem estimativa."],
    ["vice-governador", "Vice-governador", "estadual", "executivo", 27, "TSE eleitos (confirmação estadual pendente)", "Idem governador."],
    ["presidente-camara", "Presidente da Câmara dos Deputados", "legislativo", "legislativo", 1, "Câmara Dados Abertos (Mesa)", ""],
    ["presidente-senado", "Presidente do Senado Federal", "legislativo", "legislativo", 1, "Senado Dados Abertos (Comissão Diretora)", ""],
    ["primeira-dama", "Primeira-dama do Brasil", "federal", "funcao_institucional", 1, "Planalto · Agenda da Primeira-Dama", "Função institucional não eletiva, sem mandato; meta 1 é só a função atual, não cargo eletivo."],
    ["segunda-dama", "Segunda-dama do Brasil", "federal", "funcao_institucional", 1, "Planalto · pronunciamento oficial datado", "Função institucional não eletiva, sem mandato e sem página permanente no Planalto; conferir data da fonte."],
    ["presidente-stf", "Presidente do Supremo Tribunal Federal", "judiciario", "judiciario", 1, "STF · Composição Atual", ""],
    ["procurador-geral-republica", "Procurador-Geral da República", "federal", "executivo", 1, "MPF · PGR", ""],
    ["presidente-banco-central", "Presidente do Banco Central do Brasil", "federal", "executivo", 1, "BCB · Presidentes", "AGU já entra pela página de ministros do Planalto."],
  ];
  for (const [code, title, scope, level, target, sourceSummary, notes] of targets) {
    await client.query(
      `INSERT INTO elected_office_coverage (
         office_code, office_title, office_scope, office_level, target_total,
         covered_total, missing_total, status, source_summary, notes, updated_at
       )
       SELECT $1,$2,$3,$4,$5,
              (SELECT COUNT(*) FROM elected_offices_current WHERE office_code = $1 AND is_active = 1),
              GREATEST($5 - (SELECT COUNT(*) FROM elected_offices_current WHERE office_code = $1 AND is_active = 1), 0),
              CASE WHEN (SELECT COUNT(*) FROM elected_offices_current WHERE office_code = $1 AND is_active = 1) >= $5
                   THEN 'complete' ELSE 'partial' END,
              $6,$7,now()
       ON CONFLICT (office_code) DO UPDATE SET
         office_title = EXCLUDED.office_title, target_total = EXCLUDED.target_total,
         covered_total = EXCLUDED.covered_total, missing_total = EXCLUDED.missing_total,
         status = EXCLUDED.status, source_summary = EXCLUDED.source_summary,
         notes = EXCLUDED.notes, updated_at = now()`,
      [code, title, scope, level, target, sourceSummary, notes],
    );
  }

  // Ministros: meta é o número de titulares da página oficial na coleta.
  await client.query(
    `INSERT INTO elected_office_coverage (
       office_code, office_title, office_scope, office_level, target_total,
       covered_total, missing_total, status, source_summary, notes, updated_at
     )
     SELECT 'ministro','Ministro de Estado','federal','executivo',
            (SELECT COUNT(*) FROM elected_offices_current WHERE office_code = 'ministro' AND is_active = 1),
            (SELECT COUNT(*) FROM elected_offices_current WHERE office_code = 'ministro' AND is_active = 1),
            0,'complete','Planalto · Ministros e Ministras',
            'Meta = titulares listados na página oficial do Planalto na última coleta; conferir a data de atualização da fonte no perfil.',now()
     ON CONFLICT (office_code) DO UPDATE SET
       target_total = EXCLUDED.target_total, covered_total = EXCLUDED.covered_total,
       missing_total = 0, status = EXCLUDED.status,
       source_summary = EXCLUDED.source_summary, notes = EXCLUDED.notes, updated_at = now()`,
  );
}

export async function importExecutiveOffices(options: ExecutiveImportOptions = {}) {
  const { records, fontes } = await collectExecutiveOffices(options);
  const falhas = fontes.filter((f) => f.erro);
  const porCargo: Record<string, number> = {};
  for (const r of records) porCargo[r.officeCode] = (porCargo[r.officeCode] ?? 0) + 1;

  const summary: Record<string, unknown> = {
    dryRun: Boolean(options.dryRun),
    fontes,
    totalRegistros: records.length,
    porCargo,
    exemplos: records.slice(0, 5).map((r) => `${r.officeTitle}: ${r.person.fullName} [${r.status}]`),
  };

  if (options.dryRun) {
    console.log("[executivo] dry-run (sem gravar)", JSON.stringify(summary, null, 2));
    return summary;
  }
  if (records.length === 0) {
    throw new Error("Nenhum registro coletado de nenhuma fonte; base anterior preservada");
  }

  const report = await persist(records);
  summary.gravacao = {
    cargosGravados: report.cargosGravados,
    pessoasCriadas: report.criados.length,
    vinculadosPorNomeCivilExato: report.vinculados,
    ambiguosNaoVinculados: report.ambiguos,
  };

  await getPgPool().query(
    `INSERT INTO sync_state (key, value, updated_at) VALUES ('executivo:cargos', $1, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify({ ...summary, collectedAt: new Date().toISOString() })],
  );
  await Promise.allSettled([
    bumpCacheNamespaceVersion("politicians"),
    bumpCacheNamespaceVersion("elected-offices"),
  ]);
  console.log("[executivo] importação concluída", JSON.stringify(summary, null, 2));
  if (falhas.length > 0) {
    console.warn(`[executivo] ${falhas.length} fonte(s) falharam; demais importadas. Ver relatório.`);
  }
  return summary;
}

function parseArgs(argv: string[]): ExecutiveImportOptions {
  const options: ExecutiveImportOptions = {};
  for (const arg of argv) {
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--sem-tse") options.tseYears = [];
    else if (arg === "--sem-ministros") options.ministros = false;
    else if (arg === "--sem-ex-presidentes") options.exPresidentes = false;
    else if (arg === "--sem-mesas") options.mesas = false;
    else if (arg === "--sem-autoridades") options.autoridades = false;
    else if (arg.startsWith("--tse-ano=")) {
      options.tseYears = arg
        .slice("--tse-ano=".length)
        .split(",")
        .map(Number)
        .filter((y) => Number.isInteger(y) && y >= 1994 && y <= 2100);
    }
  }
  return options;
}

async function run() {
  try {
    await importExecutiveOffices(parseArgs(process.argv.slice(2)));
  } catch (error) {
    console.error("[executivo] falha na importação:", error);
    process.exitCode = 1;
  } finally {
    await Promise.allSettled([closePgPool(), closeRedisClient()]);
  }
}

if (
  process.argv[1]?.endsWith("importExecutiveOffices.ts") &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  void run();
}

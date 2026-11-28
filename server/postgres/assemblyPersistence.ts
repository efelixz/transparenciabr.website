import { workSnapshot } from "./workSnapshot";
import type { PoliticianProfileDetail } from "@shared/api";
import { getPgPool } from "./client";
import { bumpCacheNamespaceVersion } from "../cache/redis";

export interface AssemblyMember {
  id: string; slug: string; name: string; fullName: string; party: string | null; email: string | null; sourceUrl: string;
  detail: Partial<PoliticianProfileDetail>; evidence: Record<string, unknown>;
}
export async function saveAssemblySnapshot(config: { state: string; stateName: string; region: string; source: string; sourceName: string; sourceUrl: string }, members: AssemblyMember[]) {
  if (!members.length || new Set(members.map((member) => member.id)).size !== members.length) throw new Error("Snapshot da assembleia vazio ou com IDs duplicados");
  const report = { state: config.state, status: "ok", collectedAt: new Date().toISOString(), sourceUrl: config.sourceUrl, members: members.length, saved: members.length };
  const client = await getPgPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`assembly-${config.state}`]);
    await client.query("UPDATE politicians SET current_status='fora_exercicio',updated_at=now() WHERE source=$1 AND NOT(external_id=ANY($2::text[]))", [config.source,members.map((member) => member.id)]);
    await client.query("UPDATE elected_offices_current SET is_active=0,updated_at=now() WHERE source=$1 AND state=$2",[config.source,config.state]);
    for (const member of members) {
      const result = await client.query(`INSERT INTO politicians (slug,source,external_id,source_house,display_name,full_name,office_title,party_acronym,state,region,email,current_status,source_url,detail_json,updated_at)
        VALUES ($1,$2,$3,'assembleia',$4,$5,'Deputado Estadual',$6,$7,$8,$9,'em_exercicio',$10,$11::jsonb,now())
        ON CONFLICT(slug) DO UPDATE SET display_name=EXCLUDED.display_name,full_name=EXCLUDED.full_name,party_acronym=EXCLUDED.party_acronym,email=EXCLUDED.email,current_status=EXCLUDED.current_status,source_url=EXCLUDED.source_url,detail_json=COALESCE(politicians.detail_json,'{}'::jsonb)||EXCLUDED.detail_json,updated_at=now() RETURNING id`,
        [member.slug,config.source,member.id,member.name,member.fullName,member.party,config.state,config.region,member.email,member.sourceUrl,JSON.stringify(member.detail)]);
      const politicianId = result.rows[0].id;
      const work=workSnapshot(member.detail.historicoDeTrabalho,member.sourceUrl,config.sourceName);
      await client.query(`INSERT INTO politician_official_snapshots(politician_id,kind,period,source_urls,metadata_json,records_json) VALUES($1,'work',0,$2::jsonb,$3::jsonb,$4::jsonb) ON CONFLICT(politician_id,kind,period) DO UPDATE SET source_urls=excluded.source_urls,metadata_json=excluded.metadata_json,records_json=excluded.records_json,collected_at=now()`,[politicianId,JSON.stringify(work.sources),JSON.stringify(work.metadata),JSON.stringify(work.records)]);
      const absent = Object.entries(member.evidence).filter(([, value]) => value === null || value === "").map(([key]) => key);
      if (absent.length) await client.query("DELETE FROM politician_field_values WHERE politician_id=$1 AND source_url=$2 AND field_key=ANY($3::text[])",[politicianId,member.sourceUrl,absent]);
      for (const [key,value] of Object.entries(member.evidence)) {
        if (value === null || value === "") continue;
        await client.query(`INSERT INTO politician_field_values (politician_id,field_key,field_value_json,source_name,source_url,source_type,source_tier,is_verified,collected_at,updated_at)
          VALUES ($1,$2,$3::jsonb,$4,$5,'official','A',true,now(),now())
          ON CONFLICT(politician_id,field_key,source_url) DO UPDATE SET field_value_json=EXCLUDED.field_value_json,collected_at=now(),updated_at=now(),is_verified=true`,[politicianId,key,JSON.stringify(value),config.sourceName,member.sourceUrl]);
      }
      await client.query(`INSERT INTO elected_offices_current (politician_slug,politician_id,source_house,source,office_code,office_title,office_scope,office_level,jurisdiction_code,jurisdiction_name,state,election_status,is_active)
        VALUES ($1,$2,'assembleia',$3,'deputado_estadual','Deputado Estadual','estadual','legislativo',$4,$5,$4,'em_exercicio',1)
        ON CONFLICT(politician_slug,office_code,jurisdiction_code) DO UPDATE SET is_active=1,politician_id=EXCLUDED.politician_id,updated_at=now()`,[member.slug,politicianId,config.source,config.state,config.stateName]);
    }
    await client.query("INSERT INTO sync_state(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()",[`assembly:${config.state}`,JSON.stringify(report)]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  await bumpCacheNamespaceVersion("politicians");
  await bumpCacheNamespaceVersion("elected-offices");
  return report;
}

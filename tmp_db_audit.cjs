const { Client } = require("pg");

const c = new Client({
  connectionString:
    process.env.POSTGRES_URL ||
    "postgresql://transbrasil:transbrasil@127.0.0.1:5432/transbrasil",
});

(async () => {
  await c.connect();

  const total = (await c.query("select count(*)::int as n from politicians")).rows[0].n;
  const byHouse = (
    await c.query(
      "select coalesce(source_house,'sem_origem') as source_house, count(*)::int as total from politicians group by 1 order by total desc"
    )
  ).rows;
  const byOffice = (
    await c.query(
      "select coalesce(office_title,'sem_cargo') as office_title, count(*)::int as total from politicians group by 1 order by total desc limit 20"
    )
  ).rows;

  const checks = (
    await c.query(`
      select
        sum(case when lower(coalesce(office_title,'')) like '%presidente%' then 1 else 0 end)::int as presidentes,
        sum(case when lower(coalesce(office_title,'')) like '%governador%' then 1 else 0 end)::int as governadores,
        sum(case when lower(coalesce(office_title,'')) like '%prefeito%' then 1 else 0 end)::int as prefeitos,
        sum(case when lower(coalesce(office_title,'')) like '%ministro%' then 1 else 0 end)::int as ministros,
        sum(case when lower(coalesce(office_title,'')) like '%senador%' then 1 else 0 end)::int as senadores,
        sum(case when lower(coalesce(office_title,'')) like '%deputado%' then 1 else 0 end)::int as deputados,
        sum(case when lower(coalesce(display_name,'')) like '%primeira dama%' then 1 else 0 end)::int as primeira_dama,
        sum(case when lower(coalesce(display_name,'')) like '%vice-presidente%' then 1 else 0 end)::int as vice_presidente,
        sum(case when lower(coalesce(office_title,'')) like '%stf%' then 1 else 0 end)::int as stf
      from politicians
    `)
  ).rows[0];

  console.log(JSON.stringify({ total, byHouse, topOfficeTitles: byOffice, checks }, null, 2));
  await c.end();
})().catch(async (e) => {
  console.error(e);
  try {
    await c.end();
  } catch {}
  process.exit(1);
});

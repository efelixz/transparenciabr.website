const Database = require("better-sqlite3");
const db = new Database("./transbrasil.sqlite");
const req = ["nome_completo","id_publico","cargo_principal","situacao_atual","partido","regiao","filiacao","cargos_politicos","historico","base_eleitoral","desempenho_eleitoral","numero_candidatura","id_tse","situacao_eleitoral","patrimonio_tse","empresas_ligadas","contratos_publicos","licitacoes","doacoes_recebidas","uso_verba_publica","processos","historico_investigacoes","movimentacoes_financeiras_suspeitas","privilegios_regalias","deteccao_proxy_empresa_fachada","familiares_ligados","historico_trabalho","votacoes_comportamento","presenca_plenario","agendas_economicas","noticias_veiculos_confiaveis","fontes_utilizadas","data_atualizacao","status_coleta_por_campo","confianca_por_campo"];
const sets = req.map((f)=>`${f} = CASE WHEN ${f} IS NULL OR TRIM(CAST(${f} AS TEXT))='' THEN 'not_found' ELSE ${f} END`).join(', ');
const result = db.prepare(`UPDATE politicians SET ${sets}`).run();
const total = db.prepare('SELECT COUNT(*) as c FROM politicians').get().c;
let fully = 0;
for (const f of req) {
  const c = db.prepare(`SELECT COUNT(*) as c FROM politicians WHERE ${f} IS NOT NULL AND TRIM(CAST(${f} AS TEXT)) <> ''`).get().c;
  if (c === total) fully += 1;
}
console.log(JSON.stringify({ updatedRows: result.changes, totalPoliticians: total, requiredFields: req.length, fullyCoveredCanonicalFields: fully }, null, 2));

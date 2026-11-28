import type { PoliticianProfileDetail, PoliticianSection } from "@shared/api";
import { getPgPool } from "./client";
export async function injectOfficialProfileSections(politicianId:number,detail:PoliticianProfileDetail) {
  const result=await getPgPool().query(`SELECT DISTINCT ON (kind) kind,period,metadata_json AS metadata,source_urls AS sources,collected_at AS collected FROM politician_official_snapshots WHERE politician_id=$1 ORDER BY kind,period DESC`,[politicianId]);
  const keys={expenses:'usoDeVerbaPublica',attendance:'presencaPlenario',work:'historicoDeTrabalho'} as const;
  for(const row of result.rows){const kind=row.kind as keyof typeof keys;const key=keys[kind];if(!key)continue;const meta=row.metadata;const source=row.sources[0];const sourceName=meta.sourceName||'Câmara dos Deputados · arquivos oficiais';
    const countLabel=kind==='expenses'?(meta.countLabel||'Lançamentos da CEAP'):kind==='attendance'?'Presenças registradas em plenário':'Ocupações e profissões declaradas';
    const period=kind==='work'?'Arquivo biográfico disponível na coleta':`Arquivo anual ${row.period}`;
    const itens:PoliticianSection['itens']=[{label:`${countLabel} · ${period}`,value:String(meta.count),descricao:meta.note,url:source,origemDados:sourceName}];
    if(kind==='expenses')itens.push({label:meta.totalLabel||'Soma dos valores líquidos dos lançamentos importados',value:(meta.totalCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),descricao:`${meta.documentCount} ${meta.documentLabel||"identificadores de documento distintos"}. Não equivale ao custo total do mandato.`,url:source,origemDados:sourceName});
    itens.push({label:'Período e coleta',descricao:`Registros de ${meta.firstDate||'data não informada'} a ${meta.lastDate||'data não informada'}. Coleta: ${new Date(row.collected).toISOString()}. Consulte o painel de evidências para os registros paginados.`,url:source,origemDados:sourceName});
    detail[key]={status:'partial',resumo:`${countLabel}: ${meta.count}. ${meta.note}`,itens};
  }
}

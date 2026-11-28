import type { PoliticianSection } from "@shared/api";
export function camaraHistory(id:string,records:Record<string,unknown>[]) {
  if(!/^\d+$/.test(id)||records.some(record=>String(record.id)!==id))throw new Error('Histórico com identidade divergente');
  const source=`https://dadosabertos.camara.leg.br/api/v2/deputados/${id}/historico`;
  const text=(value:unknown)=>typeof value==='string'&&value.trim()?value.trim():null;
  const ordered=[...records].sort((a,b)=>String(b.dataHora||'').localeCompare(String(a.dataHora||'')));
  const item=(record:Record<string,unknown>,label:string,value:string)=>({label,value,descricao:`Situação: ${text(record.situacao)||'não informada'}; condição eleitoral: ${text(record.condicaoEleitoral)||'não informada'}; legislatura indicada: ${record.idLegislatura??'não informada'}; UF: ${text(record.siglaUf)||'não informada'}. ${text(record.descricaoStatus)||''}`,url:source,origemDados:'Câmara dos Deputados · histórico institucional'});
  const historical:PoliticianSection={status:records.length?'partial':'unavailable',resumo:'Registros de alteração institucional retornados pela Câmara, com data, situação e legislatura como informadas na fonte. Não reconstituem toda a carreira ou datas de posse.',itens:ordered.map(record=>item(record,text(record.dataHora)||'Data não informada',text(record.descricaoStatus)||'Registro institucional'))};
  const affiliation:PoliticianSection={status:records.some(record=>text(record.siglaPartido))?'partial':'unavailable',resumo:'Partido informado nos registros datados da Câmara. Não corresponde ao histórico integral de filiação do TSE nem prova a data de ingresso ou saída do partido.',itens:ordered.filter(record=>text(record.siglaPartido)).map(record=>item(record,`Partido no registro de ${text(record.dataHora)||'data não informada'}`,String(record.siglaPartido)))};
  return {historico:historical,filiacao:affiliation};
}

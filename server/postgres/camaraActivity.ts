import type { OfficialProfileRecord } from "../../shared/official-profile";
export type Row=Record<string,string>;
export function decimalCents(value:string):number {
  if(!/^-?\d+(?:\.\d{1,2})?$/.test(value.trim())) throw new Error("Valor monetário inválido");
  const negative=value.trim().startsWith("-");const [whole,fraction=""]=value.trim().replace(/^-/,'').split('.');
  const cents=Number(BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0')))*(negative?-1:1);
  if(!Number.isSafeInteger(cents))throw new Error("Valor acima do limite seguro");return cents;
}
export function expenseRecord(row:Row,year:number,sourceUrl:string):OfficialProfileRecord {
  if(Number(row.numAno)!==year || !/^\d+$/.test(row.ideCadastro))throw new Error("Identidade ou ano inválido na despesa");
  const net=decimalCents(row.vlrLiquido);const document=decimalCents(row.vlrDocumento);const withheld=row.vlrGlosa.trim() ? decimalCents(row.vlrGlosa) : null;
  const money=(cents:number)=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const month=Number(row.numMes);if(!Number.isInteger(month)||month<1||month>12)throw new Error("Competência inválida");
  const url=/^https:\/\/www(?:2)?\.camara\.leg\.br\//.test(row.urlDocumento||'')?row.urlDocumento:sourceUrl;
  return {title:row.txtDescricao || "Despesa CEAP",amountCents:net,date:`${year}-${String(month).padStart(2,'0')}-01`,url,
    detail:`Fornecedor: ${row.txtFornecedor || "não informado"}. Competência: ${String(month).padStart(2,'0')}/${year}. Documento: ${row.ideDocumento || "não informado"}; lote ${row.numLote || "não informado"}; parcela ${row.numParcela || "0"}; ressarcimento ${row.numRessarcimento || "não informado"}. Valor do documento: ${money(document)}; glosa: ${withheld === null ? "não informada" : money(withheld)}. Valor líquido deste lançamento: ${money(net)}. Data de emissão: ${row.datEmissao || "não informada"}. Valores negativos são preservados como ajustes.`};
}
export function closedPlenaryEvents(events:Row[],organs:Row[],now=new Date()) {
  const plenary=new Set(organs.filter(row=>row.siglaOrgao==='PLEN').map(row=>row.idEvento));
  return new Map(events.filter(row=>{
    if(!plenary.has(row.id)||row.situacao!=='Encerrada'||!row.dataHoraFim)return false;
    const time=new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(row.dataHoraFim)?row.dataHoraFim:`${row.dataHoraFim}-03:00`).getTime();
    return Number.isFinite(time)&&time<=now.getTime();
  }).map(row=>[row.id,row]));
}
export function sumCents(records:OfficialProfileRecord[]) {
  return records.reduce((sum,item)=>{const result=sum+(item.amountCents??0);if(!Number.isSafeInteger(result))throw new Error('Total monetário acima do limite seguro');return result;},0);
}

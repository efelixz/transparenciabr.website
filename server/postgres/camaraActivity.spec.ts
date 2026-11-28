import { expect, it } from "vitest";
import { decimalCents, sumCents, expenseRecord, closedPlenaryEvents, type Row } from "./camaraActivity";
it("adds exact cents and preserves negative reimbursement adjustments", () => {
  expect(decimalCents('0.10')+decimalCents('0.20')).toBe(30);
  expect(decimalCents('-64')).toBe(-6400);
  expect(()=>decimalCents('1.001')).toThrow();
  expect(()=>decimalCents('NaN')).toThrow();
  const row={ideCadastro:'123',numAno:'2026',numMes:'10',vlrDocumento:'64',vlrLiquido:'-64',vlrGlosa:'',ideDocumento:'10',numLote:'20'} as Row;
  const item=expenseRecord(row,2026,'https://www.camara.leg.br/cotas/Ano-2026.csv.zip');
  expect(item.amountCents).toBe(-6400);expect(item.detail).toContain('glosa: não informada');
  expect(sumCents([item,{...item,amountCents:6400}])).toBe(0);
  expect(()=>expenseRecord({...row,numAno:'2025'},2026,'source')).toThrow();
});
it("excludes expected attendance in future events and non-plenary or cancelled events", () => {
  const events=[{id:'1',situacao:'Encerrada',dataHoraFim:'2026-10-01T16:00:00'},{id:'2',situacao:'Encerrada',dataHoraFim:'2027-01-01T16:00:00'},{id:'3',situacao:'Cancelada',dataHoraFim:'2026-10-01T16:00:00'},{id:'4',situacao:'Encerrada',dataHoraFim:'2026-10-01T16:00:00'}];
  const organs=[{idEvento:'1',siglaOrgao:'PLEN'},{idEvento:'2',siglaOrgao:'PLEN'},{idEvento:'3',siglaOrgao:'PLEN'},{idEvento:'4',siglaOrgao:'CCJC'}];
  expect([...closedPlenaryEvents(events,organs,new Date('2026-11-19T12:00:00Z')).keys()]).toEqual(['1']);
});

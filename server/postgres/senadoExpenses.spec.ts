import {expect,it} from 'vitest';
import { senadoExpenseRecord } from './senadoExpenses';
it('uses the parliamentary ID and reimbursement amount without leaking the supplier tax ID',()=>{
 const row={ID:'123',COD_SENADOR:'6009',ANO:'2026','MÊS':'10',VALOR_REEMBOLSADO:'1.234,56',CPF_CNPJ_FORNECEDOR:'12345678900',NOME_FORNECEDOR:'Fornecedor',DOCUMENTO:'NOTA-1',DATA:'2026-10-01'};
 const result=senadoExpenseRecord(row,2026,'https://adm.senado.gov.br/source.csv');
 expect(result.amountCents).toBe(123456);expect(result.date).toBe('2026-10-01');expect(result.detail).toContain('reembolso publicado');expect(JSON.stringify(result)).not.toContain('12345678900');
 expect(()=>senadoExpenseRecord({...row,COD_SENADOR:'nome'},2026,'source')).toThrow();
 expect(()=>senadoExpenseRecord({...row,ANO:'2025'},2026,'source')).toThrow();
});

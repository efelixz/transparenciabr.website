import {expect,it} from 'vitest';
import {workSnapshot} from './workSnapshot';
it('keeps missing professional declarations distinct from a verified employment history',()=>{
 expect(workSnapshot({status:'unavailable',resumo:'Sem integração',itens:[{label:'Pendente',value:'Em coleta'}]},'https://www.almg.gov.br/source','ALMG').records).toEqual([]);
 const result=workSnapshot({status:'partial',resumo:'Declaração',itens:[{label:'Profissão declarada',value:'Professor',url:'javascript:alert(1)'}]},'https://www.almg.gov.br/source','ALMG');
 expect(result.records[0].url).toBe('https://www.almg.gov.br/source');expect(result.metadata.note).toContain('Não representam histórico completo');
 expect(()=>workSnapshot(undefined,'javascript:alert(1)','Fonte')).toThrow();
});

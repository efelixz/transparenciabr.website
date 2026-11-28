import { expect,it } from 'vitest';
import { camaraHistory } from './camaraHistory';
it('preserves dated party observations without inferring affiliation intervals',()=>{
 expect(()=>camaraHistory('123',[{id:124}])).toThrow(/identidade/);
 const result=camaraHistory('123',[{id:123,dataHora:'2023-02-01',siglaPartido:'PARTIDO',situacao:null}]);
 expect(result.filiacao.status).toBe('partial');expect(result.filiacao.resumo).toContain('nem prova a data de ingresso');
 expect(result.filiacao.itens[0]).toMatchObject({value:'PARTIDO',url:'https://dadosabertos.camara.leg.br/api/v2/deputados/123/historico'});
});

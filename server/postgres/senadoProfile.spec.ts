import {expect,it} from 'vitest';
import { normalizeSenadoProfile } from './senadoProfile';
const source=(root:string,person:Record<string,unknown>)=>({[root]:{Parlamentar:person}});
function fixture(){return {
 biography:source('DetalheParlamentar',{IdentificacaoParlamentar:{CodigoParlamentar:'123'},DadosBasicosParlamentar:{DataNascimento:'1970-01-01',Naturalidade:'Município',UfNaturalidade:'SP'}}),
 affiliations:source('FiliacaoParlamentar',{Codigo:'123',Filiacoes:{Filiacao:{Partido:{NomePartido:'Partido',SiglaPartido:'P'},DataFiliacao:'2020-01-01'}}}),
 mandates:source('MandatoParlamentar',{Codigo:'123',Mandatos:{Mandato:{CodigoMandato:'1',UfParlamentar:'SP',DescricaoParticipacao:'Titular',PrimeiraLegislaturaDoMandato:{DataInicio:'2023-02-01',DataFim:'2027-01-31'},Exercicios:{Exercicio:{CodigoExercicio:'2',DataInicio:'2025-05-01'}}}}}),
 offices:source('CargoParlamentar',{Codigo:'123',Cargos:{Cargo:{DescricaoCargo:'Vice-presidente',DataInicio:'2025-01-01',IdentificacaoComissao:{NomeComissao:'Comissão'}}}}),
 professions:source('HistoricoAcademicoParlamentar',{Codigo:'123',Profissoes:{Profissao:{NomeProfissao:'Professor'}}}),
};}
it('requires exact identity, accepts singleton records and uses actual exercise dates',()=>{
 const payload=fixture();const result=normalizeSenadoProfile('123',payload,'2026-11-19T12:00:00Z');
 expect(result.detail.mandatos?.[0].inicio).toBe('2025-05-01');expect(result.detail.mandatos?.[0].fim).toBeNull();
 expect(result.detail.filiacao?.itens).toHaveLength(1);expect(result.detail.historicoDeTrabalho?.itens).toHaveLength(1);
 expect(result.fields.every(field=>field.fonteUrl?.includes('/123'))).toBe(true);
 expect(()=>normalizeSenadoProfile('999',payload,'2026-11-19')).toThrow(/Identificador/);
});
it('does not turn a legislature calendar into a period of actual exercise',()=>{
 const payload=fixture();payload.mandates=source('MandatoParlamentar',{Codigo:'123',Mandatos:{Mandato:{PrimeiraLegislaturaDoMandato:{DataInicio:'2027-02-01',DataFim:'2031-01-31'}}}});
 const result=normalizeSenadoProfile('123',payload,'2026-11-19');expect(result.detail.mandatos).toEqual([]);expect(result.detail.historico?.status).toBe('unavailable');
});

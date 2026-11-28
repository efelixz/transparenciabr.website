import type { OfficialProfileRecord } from '../../shared/official-profile';
import { moneyToCents } from './tseDonations';
export function senadoExpenseRecord(row:Record<string,string>,year:number,source:string):OfficialProfileRecord {
 if(!/^\d+$/.test(row.COD_SENADOR)||!/^\d+$/.test(row.ID)||Number(row.ANO)!==year)throw new Error('Identidade, lançamento ou ano CEAPS inválido');
 const month=Number(row['MÊS']);if(!Number.isInteger(month)||month<1||month>12)throw new Error('Competência CEAPS inválida');
 return {title:row.TIPO_DESPESA||'Reembolso CEAPS',amountCents:moneyToCents(row.VALOR_REEMBOLSADO),date:`${year}-${String(month).padStart(2,'0')}-01`,url:source,
  detail:`Lançamento CEAPS ${row.ID}. Fornecedor: ${row.NOME_FORNECEDOR||'não informado'}. Documento fiscal: ${row.DOCUMENTO||'não informado'}; tipo: ${row.TIPO_DOCUMENTO||'não informado'}; data informada: ${row.DATA||'não informada'}. Detalhamento da fonte: ${row.DETALHAMENTO||'não informado'}. O valor exibido é o reembolso publicado, sem inferência de irregularidade.`};
}

import type { PoliticianSection } from '@shared/api';
import type { OfficialProfileRecord } from '../../shared/official-profile';
import { meaningful,publicSourceUrl } from '../../shared/profile-evidence';
export function workSnapshot(section:PoliticianSection|undefined,source:string,sourceName:string){
 const fallback=publicSourceUrl(source);if(!fallback)throw new Error('Fonte profissional inválida');
 const records:OfficialProfileRecord[]=(section?.status==='unavailable'?[]:section?.itens||[]).flatMap(item=>{
  if(typeof item==='string'||(!meaningful(item.value)&&!meaningful(item.descricao)))return [];
  return [{title:`${item.label}${meaningful(item.value)?`: ${item.value}`:''}`,detail:item.descricao||'Atividade profissional declarada na fonte. Não comprova vínculo de emprego ou período de trabalho.',date:null,url:publicSourceUrl(item.url)||fallback}];
 });
 return {records,metadata:{count:records.length,firstDate:null,lastDate:null,note:'Profissões ou atividades declaradas na ficha institucional. Não representam histórico completo nem comprovação independente de vínculo trabalhista.',sourceName},sources:[fallback]};
}

import { z } from "zod";
import { birthDate } from "../../shared/profile-evidence";
import type { PoliticianProfileDetail, PoliticianStructuredField, PoliticianSection, PoliticianMandate } from "@shared/api";
const object=z.record(z.string(),z.unknown());
const record=(value:unknown)=>object.parse(value);
const text=(value:unknown)=>typeof value==='string'&&value.trim()?value.trim():null;
const array=(value:unknown):Record<string,unknown>[]=>value===undefined||value===null?[]:(Array.isArray(value)?value:[value]).map(record);
const date=(value:unknown)=>birthDate(text(value));
export const SENADO_BASE='https://legis.senado.leg.br/dadosabertos/senador';
function identity(payload:unknown,root:string,id:string,biography=false){
 if(!/^\d+$/.test(id))throw new Error('Código do Senado inválido');
 const wrapper=record(record(payload)[root]);const person=record(wrapper.Parlamentar);
 const found=biography?record(person.IdentificacaoParlamentar).CodigoParlamentar:person.Codigo;
 if(String(found)!==id)throw new Error('Identificador do Senado não corresponde ao perfil');
 return person;
}
export function normalizeSenadoProfile(id:string,payloads:{biography:unknown;affiliations:unknown;mandates:unknown;offices:unknown;professions?:unknown},collectedAt:string) {
 const biography=identity(payloads.biography,'DetalheParlamentar',id,true);
 const affiliations=identity(payloads.affiliations,'FiliacaoParlamentar',id);
 const mandates=identity(payloads.mandates,'MandatoParlamentar',id);
 const offices=identity(payloads.offices,'CargoParlamentar',id);
 const basic=record(biography.DadosBasicosParlamentar||{});
 const values={dataNascimento:date(basic.DataNascimento),naturalidade:text(basic.Naturalidade),estadoNascimento:text(basic.UfNaturalidade)};
 const fields:PoliticianStructuredField[]=Object.entries(values).filter(([,value])=>value!==null).map(([campo,valor])=>({campo:campo==='dataNascimento'?'data_nascimento':campo,valor,label:campo,fonteNome:'Senado Federal · ficha individual',fonteUrl:`${SENADO_BASE}/${id}`,fonteTipo:'oficial',statusVerificacao:'confirmado',coletadoEm:collectedAt}));
 const affiliationRows=array(record(affiliations.Filiacoes||{}).Filiacao);
 const partyItems:PoliticianSection['itens']=affiliationRows.map(row=>{const party=record(row.Partido||{});return {label:text(party.NomePartido)||'Partido informado',value:text(party.SiglaPartido),descricao:`Filiação informada: ${date(row.DataFiliacao)||'data não informada'}. Desfiliação informada: ${date(row.DataDesfiliacao)||'data não informada'}. Não presume continuidade quando a fonte não informa encerramento.`,url:`${SENADO_BASE}/${id}/filiacoes`,origemDados:'Senado Federal · filiações'};});
 const officeRows=array(record(offices.Cargos||{}).Cargo);
 const officeItems:PoliticianSection['itens']=officeRows.map(row=>{const committee=record(row.IdentificacaoComissao||{});return {label:text(row.DescricaoCargo)||'Cargo registrado',value:text(committee.NomeComissao)||text(committee.SiglaComissao)||'Órgão não informado',descricao:`Início informado: ${date(row.DataInicio)||'não informado'}; fim informado: ${date(row.DataFim)||'não informado'}. Registro histórico, sem presumir que o cargo continua ativo.`,url:`${SENADO_BASE}/${id}/cargos`,origemDados:'Senado Federal · cargos institucionais'};});
 const mandateRows=array(record(mandates.Mandatos||{}).Mandato);const terms:PoliticianMandate[]=[];
 const termItems:PoliticianSection['itens']=[];
 for(const row of mandateRows){for(const exercise of array(record(row.Exercicios||{}).Exercicio)){
  const start=date(exercise.DataInicio);const end=date(exercise.DataFim);
  terms.push({titulo:`Senador · ${text(row.DescricaoParticipacao)||'participação não informada'}`,casa:'Senado Federal',estado:text(row.UfParlamentar),inicio:start,fim:end,status:start&&start>collectedAt.slice(0,10)?'Início futuro informado; não comprova exercício atual':'Período de exercício registrado; fim ausente não comprova continuidade'});
  termItems.push({label:`Exercício ${text(exercise.CodigoExercicio)||'sem código'}`,value:`${start||'início não informado'} a ${end||'fim não informado'}`,descricao:`Mandato ${text(row.CodigoMandato)||'não informado'}; ${text(row.DescricaoParticipacao)||'participação não informada'}; UF ${text(row.UfParlamentar)||'não informada'}. Datas de legislatura não foram convertidas em exercício.`,url:`${SENADO_BASE}/${id}/mandatos`,origemDados:'Senado Federal · mandatos e exercícios'});
 }}
 const professionPerson=payloads.professions?identity(payloads.professions,'HistoricoAcademicoParlamentar',id):null;
 const professionRows=professionPerson?array(record(professionPerson.Profissoes||{}).Profissao):[];
 const professionItems:PoliticianSection['itens']=professionRows.filter(row=>text(row.NomeProfissao)).map(row=>({label:'Profissão declarada',value:text(row.NomeProfissao),descricao:`Atividade principal segundo a fonte: ${text(row.IndicadorAtividadePrincipal)||'não informada'}. Não comprova vínculo empregatício ou período de trabalho.`,url:`${SENADO_BASE}/${id}/profissao`,origemDados:'Senado Federal · profissões declaradas'}));
 const detail:Partial<PoliticianProfileDetail>={...values,mandatos:terms,
  ...(professionPerson?{historicoDeTrabalho:{status:professionItems.length?'partial' as const:'unavailable' as const,resumo:'Profissões declaradas ao Senado. Não equivalem a vínculo trabalhista ou histórico profissional completo.',itens:professionItems}}:{}),
  historico:{status:termItems.length?'partial':'unavailable',resumo:'Períodos de exercício registrados pelo Senado. Não equivalem ao calendário previsto da legislatura nem a toda a carreira.',itens:termItems},
  cargosPoliticos:{status:officeItems.length?'partial':'unavailable',resumo:'Cargos institucionais registrados na fonte, com início/fim quando informados; não presume atividade atual.',itens:officeItems},
  filiacao:{status:partyItems.length?'partial':'unavailable',resumo:'Filiações e datas informadas pelo Senado. Cobertura pode ser parcial e não substitui certidão eleitoral.',itens:partyItems}};
 const groups=[['filiacao_senado',affiliationRows.length,'filiacoes'],['exercicios_senado',terms.length,'mandatos'],['cargos_senado',officeRows.length,'cargos'],['profissoes_senado',professionItems.length,'profissao']] as const;
 for(const [campo,count,path]of groups)fields.push({campo,valor:count,label:campo,fonteNome:'Senado Federal · registros institucionais',fonteUrl:`${SENADO_BASE}/${id}/${path}`,fonteTipo:'oficial',statusVerificacao:'parcial',coletadoEm:collectedAt});
 return {detail,fields,counts:{affiliations:partyItems.length,exercises:terms.length,offices:officeItems.length,professions:professionItems.length}};
}

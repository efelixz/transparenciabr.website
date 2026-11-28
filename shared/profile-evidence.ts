import type { PoliticianDetailResponse, PoliticianProfileDetail, PoliticianSection } from "./api";
export function publicSourceUrl(value: unknown): string | null {
  try { const url = new URL(String(value || "")); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null; } catch { return null; }
}
export function meaningful(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return false;
  const text = String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  return !/^(n\/d|#ne|indefinid|nao (informad|divulgad|integrado|localizad)|sem dados|nao ha|nenhum|sem (registro|presenca|historico|avaliacao)|pendente|em (coleta|triagem)|vinculado)/.test(text);
}
export function birthDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : value.match(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/)?.[0].slice(0, 10);
  if (!iso) return null;
  const date = new Date(`${iso}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}
export function ageAt(value: unknown, now = new Date()): number | null {
  const iso = birthDate(value); if (!iso) return null;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  const reference = `${get("year")}-${get("month")}-${get("day")}`;
  const age = Number(reference.slice(0, 4)) - Number(iso.slice(0, 4)) - (reference.slice(5) < iso.slice(5) ? 1 : 0);
  return age >= 0 && age <= 130 ? age : null;
}
export function maskedCpf(value: unknown): string {
  if (!meaningful(value)) return "Não integrado";
  if (/^\*{3}\.\d{3}\.\d{3}-\*{2}$/.test(String(value))) return String(value);
  const digits = String(value).replace(/\D/g, "");
  return digits.length === 11 ? `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**` : "Identificador não exibido";
}
type Definition = { key: keyof PoliticianProfileDetail | "estadoCadastro"; label: string; fields: string[]; rule: string; section?: boolean };
export const PROFILE_REVIEW_FIELDS: Definition[] = [
  {key:"naturalidade",label:"Naturalidade",fields:["naturalidade","municipio_nascimento"],rule:"Município de nascimento; não confundir com residência ou base eleitoral."},
  {key:"estadoNascimento",label:"UF de nascimento",fields:["estadoNascimento","estado_nascimento","uf_nascimento"],rule:"UF informada para o nascimento; não substitui a UF eleitoral ou de exercício."},
  {key:"idade",label:"Idade",fields:["data_nascimento","dataNascimento"],rule:"Calculada pela data de nascimento válida, com referência ao dia em São Paulo. Sem nascimento válido, não há idade calculada."},
  {key:"estadoCadastro",label:"Estado",fields:["estado","uf"],rule:"UF do cadastro de origem; não comprova local de nascimento ou residência atual."},
  {key:"dataNascimento",label:"Data de nascimento",fields:["data_nascimento","dataNascimento"],rule:"Exige data de calendário válida e fonte identificada; versões divergentes precisam de revisão."},
  {key:"cpf",label:"CPF",fields:["cpf"],rule:"Identificador exibido parcialmente. Não usar homonímia como prova de identidade ou vínculo."},
  {key:"ideologiaEstimada",label:"Ideologia estimada",fields:["ideologia"],rule:"A filiação partidária isolada não estabelece a ideologia individual. Não há classificação individual validada nesta auditoria."},
  {key:"sumarioIA",label:"Sumário de Inteligência (IA)",fields:["sumario_ia"],rule:"Síntese gerada não é evidência independente. Cada afirmação precisa remeter aos registros de origem e à data da geração."},
  ...([
    ["patrimonioDeclarado","Patrimônio declarado ao TSE","Declarações por eleição, data e candidato. Não correspondem a patrimônio atual, saldo bancário ou enriquecimento ilícito."],
    ["historico","Histórico","Eventos datados e documentados; separar cadastro de candidatura de exercício efetivo."],
    ["cargosPoliticos","Cargos políticos","Distinguir candidatura, eleição, posse, suplência e exercício; informar início e fim quando conhecidos."],
    ["filiacao","Filiação","Partido declarado na data da fonte; não presumir histórico completo ou filiação atual."],
    ["presencaPlenario","Presença em plenário","Informar casa, período, sessões elegíveis e justificativas antes de calcular frequência."],
    ["desempenhoEleitoral","Desempenho eleitoral","Ano, cargo, turno, território, total de votos e situação oficial; candidatura não é mandato."],
    ["agendasEconomicas","Agendas econômicas","Exige proposta, voto ou declaração datada. Não inferir posição pessoal do partido."],
    ["votacoesEComportamento","Votações e comportamento político","Voto individual, sessão, proposição e data. Ausência e abstenção não são voto contrário."],
    ["empresasLigadas","Empresas ligadas","CNPJ, tipo de vínculo, vigência e documento de identidade verificada. Contratar com um órgão não vincula uma empresa ao político."],
    ["doacoesRecebidas","Doações recebidas","Eleição, recebedor, doador, tipo e valor; receitas eleitorais não equivalem a patrimônio pessoal."],
    ["familiaresLigados","Familiares ligados","Parentesco só com fonte documental explícita e relevância pública. Sobrenome igual não prova vínculo."],
    ["contratosPublicos","Contratos públicos","Identificador, órgão, fornecedor, objeto, vigência e valor. Necessária evidência separada da relação com a pessoa."],
    ["licitacoes","Licitações","Identificar edital, etapa, participantes e resultado. Licitação e contrato são registros distintos."],
    ["historicoDeTrabalho","Histórico de trabalho","Organização, função, período e fonte; distinguir declaração biográfica e vínculo comprovado."],
    ["movimentacoesSuspeitas","Movimentações financeiras suspeitas","Exige registro de autoridade competente, contexto e estágio. Volume financeiro não prova ilícito."],
    ["historicoProcessosEInvestigacoes","Histórico de processos e investigações","Número processual, tribunal, identidade verificada, papel, datas e estágio. Investigação não é condenação."],
    ["processos","Processos","Preservar decisões, recursos e desfecho. Ausência na base não comprova inexistência de processos."],
    ["usoDeVerbaPublica","Uso de verba pública","Despesa, período, órgão, beneficiário e documento. Gasto autorizado não é irregularidade."],
    ["privilegiosERegalias","Benefícios e prerrogativas","Informar fundamento normativo, elegibilidade, período e eventual pagamento, sem juízo automático."],
    ["deteccaoProxyEmpresaFachada","Indicadores societários para revisão","Sinais indiretos não classificam uma empresa como fachada. Não há detector validado nesta auditoria."],
    ["analiseNoticiasEscandalos","Análise de notícias e escândalos","Separar reportagem, opinião e documento primário. Citação jornalística não confirma acusação."],
  ] as const).map(([key,label,rule]) => ({key,label,rule,fields:[key],section:true})),
];
export function reviewProfile(profile: PoliticianDetailResponse) {
  const structured = profile.detalhe.camposEstruturados || [];
  const rows = PROFILE_REVIEW_FIELDS.map((definition) => {
    const fields = structured.filter((field) => definition.fields.includes(field.campo) && meaningful(field.valor) && (!["idade","dataNascimento"].includes(definition.key) || birthDate(field.valor) !== null));
    const distinctValues = new Set(fields.map((field) => ["idade","dataNascimento"].includes(definition.key) ? birthDate(field.valor) : String(field.valor).trim().toLocaleLowerCase("pt-BR")));
    const value = definition.key === "estadoCadastro" ? profile.estado : profile.detalhe[definition.key];
    const section = definition.section ? value as PoliticianSection | undefined : undefined;
    const items = section?.itens || [];
    const evidence = fields.flatMap((field) => { const url = publicSourceUrl(field.fonteUrl); return url ? [{url, name:field.fonteNome, date:field.coletadoEm, status:field.statusVerificacao}] : []; });
    const sectionEvidence = (section?.status === "unavailable" ? [] : items).flatMap((item) => { if (typeof item === "string") return []; const url = publicSourceUrl(item.url); return url && (meaningful(item.value) || meaningful(item.descricao)) ? [{url,name:item.origemDados || "Referência do item",date:"",status:"Referência cadastrada; revisão necessária"}] : []; });
    const sources = [...evidence, ...sectionEvidence];
    const present = definition.section ? section?.status !== "unavailable" && items.some((item) => typeof item === "string" ? meaningful(item) : meaningful(item.value) || meaningful(item.descricao)) : definition.key === "ideologiaEstimada" ? meaningful(profile.detalhe.ideologiaEstimada?.classificacao) : meaningful(value);
    const assessmentOnly = ["ideologiaEstimada","sumarioIA","deteccaoProxyEmpresaFachada"].includes(definition.key);
    const status = distinctValues.size > 1 ? "Divergência entre registros" : assessmentOnly ? "Interpretação não validada" : sources.length ? "Com referência documental" : present ? "Sem referência por campo" : "Não integrado";
    return {...definition,status,sources};
  });
  return { rows, documented: rows.filter((row) => row.status === "Com referência documental").length, total: rows.length };
}

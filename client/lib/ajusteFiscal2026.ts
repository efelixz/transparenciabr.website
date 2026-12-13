import type { ComoIssoTeAfetaData } from "@/components/ComoIssoTeAfeta";

/**
 * Fichas "Como isso te afeta?" do pacote de ajuste fiscal de dezembro/2026:
 * EC 143/2026 (PEC 26/2026) e PL 6155/2026 (Cide-Digital, CSLL, IR sobre
 * títulos). Verificação de fatos e divergências em
 * docs/EC143_2026_AJUSTE_FISCAL.md. Nada aqui estima impacto em reais:
 * estimativas fiscais divergem entre as fontes e ficam nas incertezas.
 */
const GOV_SRI_EC143 = {
  name: "gov.br · Secretaria de Relações Institucionais (promulgação da EC 143/2026)",
  url: "https://www.gov.br/sri/pt-br/noticias/congresso-nacional-promulga-emenda-constitucional-143-e-fortalece-a-governanca-fiscal-e-o-equilibrio-das-contas-publicas",
  date: "11/12/2026",
};
const AGENCIAS = { name: "Agência Câmara e Agência Senado (placares e tramitação)", date: "10–11/12/2026" };
const DADOS_ABERTOS = { name: "Dados Abertos da Câmara e do Senado (votações nominais importadas)" };
const IMPRENSA_ESTIMATIVAS = {
  name: "Estimativas preliminares de imprensa especializada (não oficiais; variam por fonte e momento da tramitação)",
  date: "07–12/12/2026",
};

export function impactoEc143(): ComoIssoTeAfetaData {
  return {
    completeness: "parcial",
    status: "EC 143/2026 promulgada em 11/12/2026",
    confidence: "media",
    oQueAconteceu: [
      {
        text: "A PEC 26/2026 foi aprovada pelo Senado em 10/12/2026 (68x7 no 1º turno e 66x8 no 2º) e pela Câmara em 1º turno por 356x116 e em 2º turno por 362x121, com 2 abstenções, em 11/12/2026. O Congresso promulgou a Emenda Constitucional 143/2026 no mesmo dia 11/12/2026.",
        evidence: "fato",
        source: GOV_SRI_EC143,
      },
      {
        text: "A Câmara só suprimiu trechos do texto do Senado — o limite aos repasses de FPE, FPM e complementação da União ao Fundeb; o teto de 30% às doações empresariais e a condição de só valer no ano de gatilho fiscal; e a regra de conciliação de precatórios. Como só houve supressão, a parte comum foi promulgada sem voltar ao Senado.",
        evidence: "fato",
        source: AGENCIAS,
      },
      {
        text: "Quando a dívida pública crescer em relação ao PIB, são acionados gatilhos: despesas primárias federais com crescimento real inferior a 1,8% ao ano; custeio administrativo -30% (saúde e educação preservados); benefícios tributários -20%; Fundo Eleitoral -30%; emendas parlamentares -10% (valores de referência: Orçamento de 2026 corrigido pela inflação).",
        evidence: "fato",
        source: GOV_SRI_EC143,
      },
    ],
    quemDecidiu: [
      {
        text: "Senado (autor: líder do governo, Jaques Wagner; relator: Camilo Santana) e Câmara (relator: Mauro Benevides Filho), com promulgação pelas Mesas das duas Casas, presididas por Davi Alcolumbre e Hugo Motta.",
        evidence: "fato",
        source: GOV_SRI_EC143,
      },
      {
        text: "O destaque que derrubou o teto de 30% às doações empresariais teve 212 votos pela manutenção das restrições e 174 contra — abaixo dos 308 votos (3/5) necessários para manter o dispositivo numa PEC, por isso ele foi suprimido.",
        evidence: "fato",
        source: AGENCIAS,
      },
      {
        text: "Emenda constitucional não depende de sanção presidencial: quem decide é o Congresso em dois turnos em cada Casa.",
        evidence: "fato",
        source: { name: "Constituição Federal, art. 60" },
      },
    ],
    quemPagou: [
      {
        text: "Nos anos de gatilho, paga-se com contenção: menos custeio administrativo, menos benefícios tributários, fundo eleitoral menor e emendas menores — não com imposto novo criado por esta emenda.",
        evidence: "inferencia",
        source: GOV_SRI_EC143,
      },
      {
        text: "A despesa de pessoal de cada Poder só pode crescer pela inflação do ano anterior nesses anos, com a reposição de quadro fora da trava — ou seja, concurso para repor pessoal não é proibido pela regra.",
        evidence: "fato",
        source: AGENCIAS,
      },
    ],
    quemGanhou: [
      {
        text: "O Tesouro, se os gatilhos contiverem a trajetória da dívida — esse é o objetivo declarado da emenda, não um resultado já comprovado.",
        evidence: "hipotese",
        source: GOV_SRI_EC143,
      },
      {
        text: "Empresas voltam a poder financiar campanhas eleitorais: a EC 143 retomou a permissão para pessoas jurídicas, vedada desde 2015 pelo STF, e critérios e limites serão definidos por lei específica.",
        evidence: "fato",
        source: GOV_SRI_EC143,
      },
    ],
    paraEmpresas: [
      {
        text: "A emenda prevê Cide sobre grandes empresas de serviços digitais, com alíquota a ser definida em legislação específica (o detalhamento está no PL 6155/2026, ainda aguardando sanção).",
        evidence: "fato",
        source: GOV_SRI_EC143,
      },
      {
        text: "Doações empresariais a campanhas voltam a ser permitidas pela Constituição, mas só com a lei que regulamentar critérios e limites — até lá, não há regra operacional para doar.",
        evidence: "fato",
        source: GOV_SRI_EC143,
      },
    ],
    noSeuBolso: [
      {
        text: "Efeito direto no bolso não nasce da emenda: ela muda regras de gasto futuro. Se custeio e benefícios forem reduzidos nos anos de gatilho, o efeito aparece em serviços e renúncias concretas — a acompanhar ano a ano, sem estimativa aqui.",
        evidence: "inferencia",
      },
    ],
    compare: [
      {
        text: "Estimativas de economia divergem: o governo fala em até R$ 1 trilhão em dez anos; reportagens com técnicos do Congresso estimaram cerca de R$ 59 bilhões em 2027 após as concessões. São projeções de fontes diferentes — não somamos nem escolhemos uma como fato.",
        evidence: "fato",
        source: GOV_SRI_EC143,
      },
    ],
    fiscalizar: [
      {
        text: "Acompanhe o texto publicado no Diário Oficial, a lei que regulamentar o financiamento por pessoas jurídicas, se o gatilho dívida/PIB foi acionado em cada ano e a execução das reduções (Fundo Eleitoral, custeio, benefícios tributários).",
        evidence: "fato",
        source: DADOS_ABERTOS,
      },
    ],
    incertezas: [
      "Na consulta de 12/12/2026, o texto da EC 143/2026 ainda não constava do quadro de emendas do Planalto nem a data de publicação no DOU estava confirmada nas fontes consultadas — vigência e artigos devem ser conferidos no texto oficial publicado.",
      "A lista nominal de votos da Câmara na PEC ainda não estava publicada nos Dados Abertos na consulta de 11/12/2026; os placares acima são das agências oficiais das Casas.",
      "A regulamentação do financiamento empresarial por lei específica ainda não existe: sem ela, critérios e limites são desconhecidos.",
    ],
    sources: [GOV_SRI_EC143, AGENCIAS, DADOS_ABERTOS],
  };
}

export function impactoPl6155(): ComoIssoTeAfetaData {
  return {
    completeness: "parcial",
    status: "Aprovado pelo Congresso em 11/12/2026 — aguardando sanção presidencial",
    confidence: "media",
    oQueAconteceu: [
      {
        text: "O PL 6155/2026 foi aprovado pela Câmara em 09/12/2026 por 361x122 (2 abstenções), pelo Senado em 10/12/2026 por 47x25 com mudanças, e a Câmara concluiu a reanálise na madrugada de 11/12/2026; o texto seguiu para sanção presidencial. Até a sanção, nada está em vigor.",
        evidence: "fato",
        source: AGENCIAS,
      },
      {
        text: "Cide-Digital: contribuição de 5% sobre a receita bruta mensal de grandes empresas de tecnologia com serviços digitais no Brasil. Vigência separada: a partir do primeiro dia do quarto mês após a publicação da lei (abril de 2027 se publicada em dezembro de 2026, pela anterioridade). A alíquota pode cair até 75% (para 1,25%) em critérios como emprego intensivo de mão de obra no Brasil; se o critério de essencialidade do Senado ficou no texto final só se confirma na redação sancionada.",
        evidence: "fato",
        source: AGENCIAS,
      },
      {
        text: "CSLL dos bancos sobe de 20% para 25%, também a partir do quarto mês após a publicação da lei (abril de 2027 se publicada em dezembro de 2026) — mesma vigência da Cide-Digital, diferente da do IR abaixo.",
        evidence: "fato",
        source: AGENCIAS,
      },
      {
        text: "IR de 5% retido na fonte sobre rendimentos de pessoas físicas em títulos hoje isentos (LCI, LCA, CRI, CRA, LIG e correlatos conforme o texto aprovado). Vigência própria: títulos novos emitidos a partir de 01/01/2027. Títulos emitidos e integralizados até 31/12/2026 preservam a isenção, mesmo se negociados depois no mercado secundário.",
        evidence: "fato",
        source: AGENCIAS,
      },
    ],
    quemPagou: [
      {
        text: "Quem paga na origem: grandes plataformas digitais (Cide-Digital), bancos via CSLL sobre o lucro e investidores pessoa física em títulos novos. Repasse a preços, tarifas bancárias ou rendimento líquido é efeito provável, não fato comprovado.",
        evidence: "hipotese",
      },
    ],
    quemGanhou: [
      {
        text: "A União, se o texto for sancionado. Estimativas preliminares para 2027 (não oficiais, variam por fonte): do lado da receita, cerca de R$ 10 bilhões na conta pós-aprovação e até cerca de R$ 17,5 bilhões após os destaques da Câmara; a estimativa original do governo, antes das mudanças no Congresso, era de R$ 22 bilhões. Do lado do corte de gastos do pacote (EC 143), a conta pós-Congresso caiu para cerca de R$ 60 bilhões em 2027, contra R$ 78,4 bilhões na estimativa original do governo — cenários preliminares citados na tramitação variam em faixa, por isso mostramos a faixa e a fonte de cada número, nunca um valor único fechado.",
        evidence: "fato",
        source: IMPRENSA_ESTIMATIVAS,
      },
    ],
    quemDecidiu: [
      {
        text: "Câmara (relator Cláudio Cajado) e Senado (relator Renan Filho); falta a sanção ou veto do Presidente da República, que pode alterar trechos.",
        evidence: "fato",
        source: AGENCIAS,
      },
    ],
    fiscalizar: [
      {
        text: "Acompanhe a sanção e eventuais vetos, a redação publicada no Diário Oficial (lista exata de títulos e regra de vigência) e o decreto que regulamentar as reduções da Cide-Digital.",
        evidence: "fato",
        source: DADOS_ABERTOS,
      },
    ],
    incertezas: [
      "As estimativas de 2027 são preliminares e divergem entre fontes (receita: ~R$ 10 bilhões a ~R$ 17,5 bilhões nas contas pós-Congresso; corte do pacote: ~R$ 60 bilhões na conta pós-Congresso, contra R$ 78,4 bilhões originais do governo). Nenhuma é arrecadação ou economia realizada.",
      "O placar da votação final da Câmara na madrugada de 11/12/2026 não foi informado nas fontes consultadas — não inventamos esse número.",
      "As fontes divergem sobre a lista completa de títulos alcançados (incluem ou não RCA/RCI e fundos): vale a redação sancionada publicada.",
      "Se o Presidente vetar trechos, alíquotas e vigência mudam; por isso os percentuais acima são do texto aprovado pelo Congresso, não de lei em vigor.",
    ],
    sources: [AGENCIAS, DADOS_ABERTOS, IMPRENSA_ESTIMATIVAS],
  };
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export type AjusteFiscalMatterRef = {
  codigoExibivel?: string | null;
  tipoMateria?: string | null;
  ementaOficial?: string | null;
  resumoFiel?: string | null;
};

/** Ficha de impacto quando a matéria é a PEC 26/2026/EC 143 ou o PL 6155/2026. */
export function impactoAjusteFiscal(matter: AjusteFiscalMatterRef): ComoIssoTeAfetaData | null {
  const text = normalize([matter.codigoExibivel, matter.tipoMateria, matter.ementaOficial, matter.resumoFiel].filter(Boolean).join(" "));
  if (/\bpl\s*6155\/2026\b|\bprojeto de lei\s*6155\b/.test(text)) return impactoPl6155();
  if (/\bpec\s*26\/2026\b|\bemenda constitucional\s*143\b|\bec\s*143\/2026\b/.test(text)) return impactoEc143();
  return null;
}

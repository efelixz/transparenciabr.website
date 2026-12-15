import type { ComoIssoTeAfetaData } from "@/components/ComoIssoTeAfeta";

/**
 * Fichas de pauta do radar de 14/12/2026, atualizadas em 15/12/2026: LDO 2027
 * (PLN 2/2026), LOA 2027 (PLN 24/2026), vetos presidenciais e PEC da maioridade
 * penal. A sessão conjunta prevista para terça-feira, 15/12/2026, às 10h, foi
 * adiada para quinta-feira, 17/12/2026, às 12h (agenda oficial do Congresso
 * Nacional conferida em 15/12/2026). Nenhuma votação de plenário tinha
 * ocorrido na conferência: nenhum placar é exibido antes da votação, e número
 * sem confirmação na página primária oficial fica nomeado como "a verificar"
 * nas incertezas. Detalhes, fontes e checklist pós-votação em
 * docs/RADAR_2026-12-15_ATUALIZACAO.md (histórico em RADAR_2026-12-14_PAUTAS.md).
 */
const REPRO_AGENCIA = {
  name: "Agência Câmara / Agência Senado (texto reproduzido em veículos consultados em 14/12/2026; página primária oficial a verificar)",
  date: "08–12/12/2026",
};
const DADOS_ABERTOS = { name: "Dados Abertos da Câmara e do Senado (placar nominal só após a votação)" };
const AGENDA_OFICIAL = {
  name: "Agenda oficial do Congresso Nacional (congressonacional.leg.br, sessão conjunta de 17/12/2026 conferida em 15/12/2026)",
  date: "15/12/2026",
};

export type PautaDez2026 = {
  codigo: string;
  titulo: string;
  status: string;
  sessaoPrevista?: string;
  relator?: string;
  confirmacaoPrimaria: "pendente" | "confirmada";
  lacunas: string[];
};

/** Vetos na pauta da sessão conjunta adiada para quinta-feira 17/12/2026, 12h. */
export const PAUTA_VETOS_17_12_2026 = {
  totalAnunciado: 36,
  parciais: 30,
  totais: 6,
  destaquesParciais: ["VET 14/2023 (Lei Geral do Esporte)", "VET 32/2025 (Estatuto Digital da Criança e do Adolescente)", "VET 30/2026 (marco legal do transporte público coletivo urbano)"],
  destaquesTotais: ["VET 24/2024 (uso do vale-cultura em atividades esportivas)", "VET 1/2026 (idades máximas para ingresso nas polícias militares e corpos de bombeiros)"],
  confirmacaoPrimaria: "pendente" as const,
  lacuna: "A agenda oficial de 17/12/2026 foi conferida em 15/12/2026 e lista os vetos por número; a classificação parciais/totais (30+6) e a ordem efetiva de deliberação seguem a verificar item a item antes de qualquer exibição detalhada.",
};

/** @deprecated Nome da pauta anterior (15/12). Mantido só para compatibilidade de import; usar PAUTA_VETOS_17_12_2026. */
export const PAUTA_VETOS_15_12_2026 = PAUTA_VETOS_17_12_2026;

export const PAUTAS_DEZ_2026: PautaDez2026[] = [
  {
    codigo: "PLN 2/2026",
    titulo: "LDO 2027 — Lei de Diretrizes Orçamentárias",
    status: "Aguardando votação em sessão conjunta do Congresso",
    sessaoPrevista: "Quinta-feira, 17/12/2026, às 12h (sessão conjunta adiada de terça-feira, 15/12/2026, 10h; agenda oficial conferida em 15/12/2026)",
    relator: "Senador Eduardo Gomes (PL-TO) na CMO — a verificar na fonte primária",
    confirmacaoPrimaria: "pendente",
    lacunas: [
      "Agenda oficial do Congresso Nacional conferida em 15/12/2026 confirma a sessão conjunta de 17/12/2026, às 12h, com o PLN 2/2026 na pauta; ordem dos itens e destaques seguem a verificar na sessão.",
      "Números da meta (superávit, tolerância, estatais, limite de despesas) vêm de reproduções do texto das agências: conferir no relatório final do PLN 2/2026 antes de tratar como fato.",
      "Placar nominal só existe depois da votação: conferir nos Dados Abertos das duas Casas (contagem separada Câmara/Senado).",
    ],
  },
  {
    codigo: "PLN 24/2026",
    titulo: "LOA 2027 — Lei Orçamentária Anual (Orçamento da União)",
    status: "Aguardando relatório-geral na CMO e votação em sessão conjunta",
    sessaoPrevista: "Relatório-geral na CMO em 16/12/2026 (a verificar) e plenário na sessão conjunta de 17/12/2026, às 12h (agenda oficial conferida em 15/12/2026)",
    relator: "Senador Eduardo Braga (MDB-AM), relator-geral — a verificar na fonte primária",
    confirmacaoPrimaria: "pendente",
    lacunas: [
      "Valores de receita e despesa da LOA 2027 não confirmados em fonte primária nesta conferência: nenhum total é exibido antes do relatório-geral publicado.",
      "Relatório-geral de 16/12 (CMO) segue a verificar no calendário/texto oficial da CMO; a sessão conjunta de 17/12, às 12h, com o PLN 24/2026 consta da agenda oficial do Congresso Nacional conferida em 15/12/2026.",
      "Placar nominal só após a votação, nos Dados Abertos das duas Casas.",
    ],
  },
  {
    codigo: "PEC maioridade penal",
    titulo: "Redução da maioridade penal de 18 para 16 anos (PECs 32/2015, 8/2026 e 9/2026 reunidas)",
    status: "Aprovada na comissão especial da Câmara em 08/12/2026 — aguarda pauta do Plenário (depende de acordo de líderes)",
    relator: "Deputado Mendonça Filho (PL-PE) na comissão especial — a verificar na fonte primária",
    confirmacaoPrimaria: "pendente",
    lacunas: [
      "A notícia primária da Agência Câmara de 08/12/2026 foi localizada por citação, mas a página não abriu nesta conferência: placar da comissão (22x7) e texto aprovado a verificar na fonte primária.",
      "Sem data de Plenário confirmada em fonte primária: inclusão na pauta depende do presidente da Câmara e dos líderes — a verificar.",
      "Nada está em vigor: a maioridade penal segue aos 18 anos (art. 228 da Constituição) até promulgação de emenda e lei de regulamentação.",
    ],
  },
];

export function impactoLdo2027(): ComoIssoTeAfetaData {
  return {
    completeness: "parcial",
    status: "PLN 2/2026 — aguardando votação em sessão conjunta adiada para quinta-feira, 17/12/2026, às 12h",
    confidence: "baixa",
    oQueAconteceu: [
      {
        text: "Segundo reprodução do texto da Agência Câmara consultada em 14/12/2026, o relatório final da LDO 2027 (PLN 2/2026), relatado na CMO pelo senador Eduardo Gomes (PL-TO), foi aprovado na comissão em 09/12/2026 e seguiu para o Plenário do Congresso. Em 15/12/2026, a agenda oficial do Congresso Nacional passou a listar a sessão conjunta para quinta-feira, 17/12/2026, às 12h, com o PLN 2/2026 na pauta — a sessão prevista para terça-feira, 15/12/2026, às 10h, foi adiada.",
        source: REPRO_AGENCIA,
      },
      {
        text: "A agenda oficial do Congresso Nacional conferida em 15/12/2026 lista a sessão conjunta de 17/12/2026, às 12h, no Plenário da Câmara dos Deputados, destinada à deliberação dos vetos e dos PLNs nºs 2 (PLDO 2027) e 24 (PLOA 2027), entre outros itens. Isso confirma pauta e horário; não é placar nem aprovação.",
        evidence: "fato",
        source: AGENDA_OFICIAL,
      },
      {
        text: "A LDO fixa as regras e a meta fiscal para elaborar o Orçamento de 2027. Nas reproduções consultadas, a meta é superávit primário de R$ 73,22 bilhões (0,5% do PIB), com tolerância de R$ 36,61 bilhões, déficit primário de R$ 7,56 bilhões para as estatais federais e limite de despesas primárias de R$ 2,56 trilhões — números a verificar no relatório final antes de serem tratados como fato.",
        source: REPRO_AGENCIA,
      },
    ],
    quemDecidiu: [
      {
        text: "A votação é em sessão conjunta de Câmara e Senado, com contagem de votos separada por Casa. Placar nominal só será exibido depois da votação, a partir dos Dados Abertos oficiais — nenhum placar é mostrado antes.",
        evidence: "fato",
        source: DADOS_ABERTOS,
      },
    ],
    fiscalizar: [
      {
        text: "Confira a pauta oficial da sessão conjunta de 17/12/2026, o relatório final do PLN 2/2026 na CMO e, depois da votação, o placar nominal de cada Casa. Se houver mudança de mérito entre as Casas, a matéria volta para a outra Casa deliberar.",
        evidence: "fato",
        source: DADOS_ABERTOS,
      },
    ],
    incertezas: PAUTAS_DEZ_2026[0].lacunas,
    sources: [REPRO_AGENCIA, AGENDA_OFICIAL, DADOS_ABERTOS],
  };
}

export function impactoLoa2027(): ComoIssoTeAfetaData {
  return {
    completeness: "parcial",
    status: "PLN 24/2026 — aguardando relatório-geral na CMO (previsto para 16/12/2026) e plenário na sessão conjunta de 17/12/2026, às 12h",
    confidence: "baixa",
    oQueAconteceu: [
      {
        text: "Segundo reproduções consultadas em 14/12/2026, o relator-geral do Orçamento de 2027 é o senador Eduardo Braga (MDB-AM) e o calendário da CMO prevê o relatório-geral em 16/12/2026. A agenda oficial do Congresso Nacional conferida em 15/12/2026 lista o PLN 24/2026 (PLOA 2027) na sessão conjunta de quinta-feira, 17/12/2026, às 12h. O relatório-geral e seus valores seguem a verificar no texto oficial da CMO.",
        source: REPRO_AGENCIA,
      },
      {
        text: "A LOA estima a receita e fixa a despesa da União para 2027 (ministérios, programas, investimentos, emendas). Nenhum valor total é exibido aqui: sem o relatório-geral publicado em fonte oficial, qualquer número seria cópia de imprensa.",
        evidence: "fato",
        source: REPRO_AGENCIA,
      },
    ],
    quemDecidiu: [
      {
        text: "Sessão conjunta de Câmara e Senado, com contagem separada por Casa, após o relatório-geral na Comissão Mista de Orçamento. Placar nominal só depois da votação.",
        evidence: "fato",
        source: DADOS_ABERTOS,
      },
    ],
    fiscalizar: [
      {
        text: "Acompanhe o relatório-geral na página da CMO, os relatórios setoriais por área e, após a votação, a execução no Portal da Transparência por órgão, programa e município.",
        evidence: "fato",
        source: DADOS_ABERTOS,
      },
    ],
    incertezas: PAUTAS_DEZ_2026[1].lacunas,
    sources: [REPRO_AGENCIA, AGENDA_OFICIAL, DADOS_ABERTOS],
  };
}

export function impactoMaioridadePenal(): ComoIssoTeAfetaData {
  return {
    completeness: "parcial",
    status: "PEC da maioridade penal — aprovada na comissão especial da Câmara em 08/12/2026; aguarda pauta do Plenário",
    confidence: "baixa",
    oQueAconteceu: [
      {
        text: "Segundo reproduções do texto da Agência Câmara consultadas em 14/12/2026, a comissão especial da Câmara aprovou em 08/12/2026, por 22 votos a 7, o parecer do relator Mendonça Filho (PL-PE) que reúne as PECs 32/2015, 8/2026 e 9/2026 e reduz a maioridade penal de 18 para 16 anos para todos os crimes, com tratamento diferenciado e estabelecimentos separados dos adultos. A página primária não abriu nesta conferência — ver incertezas.",
        source: REPRO_AGENCIA,
      },
      {
        text: "Aprovada na comissão não muda a lei: a maioridade penal continua aos 18 anos. Para virar emenda constitucional, o texto precisa de 308 votos (3/5 dos deputados) em dois turnos no Plenário da Câmara e, depois, de 49 votos (3/5 dos senadores) em dois turnos no Senado.",
        evidence: "fato",
        source: { name: "Constituição Federal, art. 60" },
      },
    ],
    quemDecidiu: [
      {
        text: "A inclusão na pauta do Plenário depende do presidente da Câmara e de acordo entre líderes partidários. Sem data confirmada em fonte primária, nenhum calendário é exibido como fato.",
        source: REPRO_AGENCIA,
      },
    ],
    noSeuBolso: [
      {
        text: "O texto aprovado na comissão prevê fontes para reforçar o Fundo Nacional de Segurança Pública e o Fundo Penitenciário Nacional. Valores, percentuais e cronograma são premissas do parecer — não são receita realizada nem despesa aprovada.",
        evidence: "hipotese",
        source: REPRO_AGENCIA,
      },
    ],
    fiscalizar: [
      {
        text: "Acompanhe a tramitação da PEC 32/2015 (e apensadas) nos Dados Abertos da Câmara, a pauta do Plenário e, se aprovada, a lei que detalhará a aplicação das penas antes de qualquer efeito prático.",
        evidence: "fato",
        source: DADOS_ABERTOS,
      },
    ],
    incertezas: PAUTAS_DEZ_2026[2].lacunas,
    sources: [REPRO_AGENCIA, DADOS_ABERTOS],
  };
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export type PautaMatterRef = {
  codigoExibivel?: string | null;
  tipoMateria?: string | null;
  ementaOficial?: string | null;
  resumoFiel?: string | null;
};

/** Ficha de impacto das pautas de dezembro/2026 quando a matéria é LDO, LOA ou PEC da maioridade penal. */
export function impactoPautasDez2026(matter: PautaMatterRef): ComoIssoTeAfetaData | null {
  const text = normalize([matter.codigoExibivel, matter.tipoMateria, matter.ementaOficial, matter.resumoFiel].filter(Boolean).join(" "));
  if (/\bpln\s*2\/2026\b/.test(text)) return impactoLdo2027();
  if (/\bpln\s*24\/2026\b/.test(text)) return impactoLoa2027();
  if (/\bpec\s*(32\/2015|8\/2026|9\/2026)\b/.test(text) || /maioridade penal/.test(text)) return impactoMaioridadePenal();
  return null;
}

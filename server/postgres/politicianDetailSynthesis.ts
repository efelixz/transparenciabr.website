import { ageAt, birthDate } from "../../shared/profile-evidence";
import type {
  PoliticianDossierMeta,
  PoliticianFieldAttempt,
  PoliticianMandate,
  PoliticianNewsItem,
  PoliticianProfileDetail,
  PoliticianSection,
  PoliticianSocialProfile,
  PoliticianSourceRegistryItem,
  PoliticianStructuredField,
} from "@shared/api";

export type PoliticianDetailSynthesisRow = {
  id?: number | null;
  slug: string;
  source?: string | null;
  external_id?: string | null;
  source_house?: string | null;
  display_name?: string | null;
  full_name?: string | null;
  office_title?: string | null;
  party_acronym?: string | null;
  party_name?: string | null;
  state?: string | null;
  region?: string | null;
  electoral_state?: string | null;
  photo_url?: string | null;
  email?: string | null;
  website?: string | null;
  current_status?: string | null;
  source_url?: string | null;
  score_risco?: string | number | null;
  nivel_risco?: string | null;
  ideologia?: string | null;
  resumo?: string | null;
  social_profiles_json?: unknown;
  latest_news_json?: unknown;
  detail_json?: Partial<PoliticianProfileDetail> | null;
  updated_at?: Date | string | null;
};

type SectionItem = PoliticianSection["itens"][number];


function toStringValue(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function toNumberValue(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toIsoString(value: Date | string | null | undefined) {
  if (!value) {
    return new Date().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(value).toISOString();
}

function parseSupportedDate(value: string | null | undefined) {
  const raw = toStringValue(value);
  if (!raw) {
    return null;
  }

  const brMatch = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    const [, day, month, year] = brMatch;
    const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function deriveAgeFromBirthDate(value: string | null | undefined) {
  const birthDate = parseSupportedDate(value);
  if (!birthDate) {
    return null;
  }

  const now = new Date();
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthDelta = now.getUTCMonth() - birthDate.getUTCMonth();
  const dayDelta = now.getUTCDate() - birthDate.getUTCDate();
  if (monthDelta < 0 || (monthDelta === 0 && dayDelta < 0)) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? age : null;
}

function hostLabel(url: string | null | undefined) {
  if (!url) {
    return null;
  }

  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function normalizePartyKey(value: string | null | undefined) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "")
    .toUpperCase();
}

function inferIdeology(_row: PoliticianDetailSynthesisRow) {
  return "não aferida individualmente";
}

function sourceKind(row: PoliticianDetailSynthesisRow) {
  if (row.source?.startsWith("tse_consulta_cand_")) {
    const year = row.source.match(/(\d{4})$/)?.[1];
    return {
      nome: `TSE${year ? ` ${year}` : ""}`,
      tipo: "oficial" as const,
      categoria: "eleitoral_justica" as const,
    };
  }

  if (row.source_house === "camara") {
    return {
      nome: "Câmara dos Deputados",
      tipo: "oficial" as const,
      categoria: "legislativo" as const,
    };
  }

  if (row.source_house === "senado") {
    return {
      nome: "Senado Federal",
      tipo: "oficial" as const,
      categoria: "legislativo" as const,
    };
  }

  const host = hostLabel(row.source_url);
  const isOfficial =
    host?.endsWith(".gov.br") ||
    host?.endsWith(".jus.br") ||
    host?.endsWith(".leg.br") ||
    host === "gov.br" ||
    host === "tse.jus.br";

  return {
    nome: host ? host.toUpperCase() : "Base consolidada",
    tipo: isOfficial ? ("oficial" as const) : ("nao_oficial" as const),
    categoria: isOfficial ? ("federal" as const) : ("intermediaria" as const),
  };
}

function hasFilledSection(section: PoliticianSection | null | undefined) {
  if (!section?.itens?.length) {
    return false;
  }

  const isPlaceholderLike = (value: string | null) => {
    const normalized = value?.trim().toLowerCase() ?? "";
    return (
      normalized === "" ||
      normalized === "pendente" ||
      normalized.includes("pendente") ||
      normalized.startsWith("sem ") ||
      normalized.includes(" nao ") ||
      normalized.includes("ainda nao") ||
      normalized.includes("nao ha") ||
      normalized.includes("nao existe") ||
      normalized.includes("nao foi materializada") ||
      normalized.includes("nao foi materializado") ||
      normalized.includes("nao foi importado") ||
      normalized.includes("nao foi integrado")
    );
  };

  return section.itens.some((item) => {
    if (typeof item === "string") {
      const normalized = item.trim().toLowerCase();
      return normalized.length > 0 && normalized !== "pendente";
    }

    const value = toStringValue(item.value);
    const descricao = toStringValue(item.descricao);
    const label = toStringValue(item.label);
    const hasUsefulValue = value && !isPlaceholderLike(value);
    const hasUsefulDescription = descricao && !isPlaceholderLike(descricao);
    const hasUsefulLabel = label && !isPlaceholderLike(label);
    return Boolean(hasUsefulValue || hasUsefulDescription || hasUsefulLabel);
  });
}

function makeSection(
  resumo: string,
  items: SectionItem[],
  fallback: { label: string; descricao: string; url?: string | null; origemDados?: string | null },
): PoliticianSection {
  if (items.length > 0) {
    return {
      status: "available",
      resumo,
      itens: items,
    };
  }

  return {
    status: "unavailable",
    resumo: "Dados não disponíveis nesta base integrada.",
    itens: [],
  };
}

function makeAuditItem(
  label: string,
  descricao: string,
  options?: {
    value?: string | null;
    url?: string | null;
    origemDados?: string | null;
    confiabilidade?: "alta" | "media" | "baixa";
  },
): SectionItem {
  return {
    label,
    value: options?.value ?? null,
    descricao,
    url: options?.url ?? null,
    origemDados: options?.origemDados ?? null,
    confiabilidade: options?.confiabilidade ?? "media",
  };
}

function uniqueByKey<T>(items: T[], keyFn: (item: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyFn(item);
    if (!key || seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function parseSocialProfiles(
  raw: unknown,
  website: string | null | undefined,
  email: string | null | undefined,
  sourceUrl?: string | null | undefined,
): PoliticianSocialProfile[] {
  const collected: PoliticianSocialProfile[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") {
        continue;
      }

      const profile = item as Record<string, unknown>;
      const url = toStringValue(profile.url ?? profile.link);
      if (!url) {
        continue;
      }

      collected.push({
        label: toStringValue(profile.label ?? profile.nome ?? profile.rede) ?? "Perfil público",
        url,
      });
    }
  } else if (raw && typeof raw === "object") {
    for (const [label, urlValue] of Object.entries(raw as Record<string, unknown>)) {
      const url = toStringValue(urlValue);
      if (!url) {
        continue;
      }

      collected.push({
        label,
        url,
      });
    }
  }

  const site = toStringValue(website);
  if (site) {
    collected.push({
      label: "Site oficial",
      url: site,
    });
  }

  const mail = toStringValue(email);
  if (mail && mail.includes("@")) {
    collected.push({
      label: "E-mail público",
      url: `mailto:${mail}`,
    });
  }

  const profileUrl = toStringValue(sourceUrl);
  if (profileUrl) {
    collected.push({
      label: "Ficha pública",
      url: profileUrl,
    });
  }

  return uniqueByKey(collected, (item) => item.url);
}

function parseNewsItems(raw: unknown): PoliticianNewsItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const items: PoliticianNewsItem[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const news = item as Record<string, unknown>;
    const title = toStringValue(news.title ?? news.titulo);
    const link = toStringValue(news.link ?? news.url);

    if (!title || !link) {
      continue;
    }

    items.push({
      title,
      link,
      // latest_news_json gravado a partir de politician_news usa
      // publisher/published_at; sem aceitar essas chaves a notícia
      // aparecia como "Fonte não identificada" e sem data.
      source: toStringValue(news.source ?? news.fonte ?? news.publisher) ?? "Fonte não identificada",
      publishedAt: toStringValue(news.publishedAt ?? news.publicadoEm ?? news.date ?? news.published_at),
    });
  }

  return uniqueByKey(items, (item) => `${item.link}|${item.title}`).slice(0, 10);
}

function buildStructuredFields(
  row: PoliticianDetailSynthesisRow,
  updatedAt: string,
): PoliticianStructuredField[] {
  const source = sourceKind(row);
  const fields: PoliticianStructuredField[] = [];

  const push = (campo: string, label: string, valor: string | number | boolean | null) => {
    if (valor === null || valor === undefined || valor === "") {
      return;
    }

    fields.push({
      campo,
      valor,
      label,
      fonteNome: source.nome,
      fonteUrl: row.source_url ?? null,
      fonteTipo: source.tipo,
      statusVerificacao: source.tipo === "oficial" ? "confirmado" : "parcial",
      coletadoEm: updatedAt,
    });
  };

  push("nome_completo", "Nome completo", toStringValue(row.full_name) ?? toStringValue(row.display_name));
  push("nome_exibicao", "Nome público", toStringValue(row.display_name));
  push("cargo_principal", "Cargo principal", toStringValue(row.office_title));
  push("situacao_atual", "Situação atual", toStringValue(row.current_status));
  push("partido", "Partido", toStringValue(row.party_acronym));
  push("partido_nome", "Nome do partido", toStringValue(row.party_name));
  push("estado", "Estado", toStringValue(row.state));
  push("regiao", "Região", toStringValue(row.region));
  push("email", "E-mail público", toStringValue(row.email));
  push("site", "Site oficial", toStringValue(row.website));
  push("id_publico", "Identificador público", toStringValue(row.external_id) ?? row.slug);
  push(
    "id_tse",
    "ID TSE",
    row.source?.startsWith("tse_consulta_cand_") ? toStringValue(row.external_id) : null,
  );
  push("resumo", "Resumo", toStringValue(row.resumo));

  return uniqueByKey(fields, (item) => `${item.campo}|${item.valor}`);
}

function buildAttempt(
  fieldKey: string,
  value: unknown,
  row: PoliticianDetailSynthesisRow,
  updatedAt: string,
): PoliticianFieldAttempt {
  const source = sourceKind(row);
  const printable =
    value === null || value === undefined || value === ""
      ? null
      : typeof value === "string"
        ? value
        : JSON.stringify(value);

  return {
    campo: fieldKey,
    consulta: toStringValue(row.full_name) ?? toStringValue(row.display_name) ?? row.slug,
    fonteNome: source.nome,
    fonteUrl: row.source_url ?? null,
    metodo: source.tipo === "oficial" ? "fonte_estruturada" : "multifonte",
    resultado: printable ? "preenchido" : "vazio",
    detalhe: printable
      ? "Campo materializado a partir dos dados estruturados já integrados ao perfil."
      : "Ainda não existe valor estruturado importado para este campo nesta leitura.",
    confidence: source.tipo === "oficial" ? 0.86 : 0.62,
    coletadoEm: updatedAt,
  };
}

function buildDossierMeta(
  row: PoliticianDetailSynthesisRow,
  fields: PoliticianStructuredField[],
  updatedAt: string,
): PoliticianDossierMeta {
  const requiredFields = [
    "nome_completo",
    "cargo_principal",
    "situacao_atual",
    "partido",
    "estado",
    "regiao",
    "id_publico",
    "resumo",
    "site",
    "email",
  ];

  const filledFields = new Set(fields.map((item) => item.campo));
  const camposPreenchidos = requiredFields.filter((field) => filledFields.has(field)).length;
  const camposFaltantes = requiredFields.length - camposPreenchidos;
  const source = sourceKind(row);

  const fontesObrigatorias: PoliticianSourceRegistryItem[] = row.source_url
    ? [
        {
          chave: row.source ?? row.source_house ?? "base_consolidada",
          nome: source.nome,
          url: row.source_url,
          tipo: source.tipo,
          categoria: source.categoria,
          obrigatoria: true,
        },
      ]
    : [];

  const tentativasPorCampo = Object.fromEntries(
    requiredFields.map((fieldKey) => {
      const fieldValue = fields.find((field) => field.campo === fieldKey)?.valor ?? null;
      return [fieldKey, [buildAttempt(fieldKey, fieldValue, row, updatedAt)]];
    }),
  );

  return {
    fontesObrigatorias,
    camposObrigatorios: requiredFields,
    camposPreenchidos,
    camposFaltantes,
    completudePercentual:
      requiredFields.length > 0 ? Math.round((camposPreenchidos / requiredFields.length) * 100) : 0,
    observacaoColeta:
      "Dossiê materializado a partir das bases públicas já integradas ao Postgres. Campos externos ainda não conectados permanecem como parciais.",
    tentativasPorCampo,
  };
}

function mandateLabel(row: PoliticianDetailSynthesisRow) {
  if (row.source_house === "camara") {
    return "Câmara dos Deputados";
  }
  if (row.source_house === "senado") {
    return "Senado Federal";
  }
  if (row.source_house === "tse") {
    return "Justiça Eleitoral";
  }
  if (row.source_house === "editorial") {
    return "Curadoria editorial";
  }
  return "Base consolidada";
}

function buildSectionValues(
  row: PoliticianDetailSynthesisRow,
  socialProfiles: PoliticianSocialProfile[],
  newsItems: PoliticianNewsItem[],
) {
  const source = sourceKind(row);
  const mainSummary =
    toStringValue(row.resumo) ??
    `${toStringValue(row.display_name) ?? "Este perfil"} aparece na base integrada como ${toStringValue(row.office_title) ?? "agente político"}${row.party_acronym ? ` pelo ${row.party_acronym}` : ""}.`;

  const historyItems: SectionItem[] = [
    {
      label: "Resumo consolidado",
      descricao: mainSummary,
      url: row.source_url ?? null,
      origemDados: source.nome,
      confiabilidade: source.tipo === "oficial" ? "alta" : "media",
    },
  ];

  const officeItems: SectionItem[] = [
    {
      label: toStringValue(row.office_title) ?? "Cargo principal",
      value: toStringValue(row.current_status) ?? "registrado",
      descricao: [toStringValue(row.party_acronym), toStringValue(row.state), mandateLabel(row)]
        .filter(Boolean)
        .join(" | "),
      url: row.source_url ?? null,
      origemDados: source.nome,
      confiabilidade: source.tipo === "oficial" ? "alta" : "media",
    },
  ];

  const partyItems: SectionItem[] = row.party_acronym
    ? [
        {
          label: row.party_acronym,
          value: toStringValue(row.party_name),
          descricao: "Filiação partidária atual consolidada na base.",
          url: row.source_url ?? null,
          origemDados: source.nome,
          confiabilidade: source.tipo === "oficial" ? "alta" : "media",
        },
      ]
    : [];

  const electionItems: SectionItem[] =
    row.source?.startsWith("tse_consulta_cand_") || toStringValue(row.current_status)
      ? [
          {
            label: "Situação eleitoral consolidada",
            value: toStringValue(row.current_status) ?? "registrada",
            descricao: [
              toStringValue(row.office_title),
              toStringValue(row.state) ?? toStringValue(row.electoral_state),
              toStringValue(row.external_id) ? `ID ${row.external_id}` : null,
            ]
              .filter(Boolean)
              .join(" | "),
            url: row.source_url ?? null,
            origemDados: source.nome,
            confiabilidade: source.tipo === "oficial" ? "alta" : "media",
          },
        ]
      : [];

  const workItems: SectionItem[] = row.website || row.email
    ? [
        {
          label: "Canais públicos do gabinete/perfil",
          descricao: [toStringValue(row.website), toStringValue(row.email)].filter(Boolean).join(" | "),
          url: row.website ?? null,
          origemDados: source.nome,
          confiabilidade: source.tipo === "oficial" ? "alta" : "media",
        },
      ]
    : [];

  if (workItems.length === 0) {
    workItems.push(
      makeAuditItem(
        "Atuação pública atual identificada",
        [toStringValue(row.office_title), toStringValue(row.current_status), toStringValue(row.party_acronym), toStringValue(row.state)]
          .filter(Boolean)
          .join(" | ") || "Presença pública identificada na base integrada atual.",
        {
          url: row.source_url ?? null,
          origemDados: source.nome,
          confiabilidade: source.tipo === "oficial" ? "alta" : "media",
        },
      ),
    );
  }

  const newsSectionItems: SectionItem[] = newsItems.map((item) => ({
    label: item.title,
    descricao: [item.source, item.publishedAt].filter(Boolean).join(" | "),
    url: item.link,
    origemDados: item.source,
    confiabilidade: "media",
  }));

  // Descriptions of unimplemented collection steps are not evidence or data items.
  const auditOnlyItem = (_label: string, _descricao: string): SectionItem[] => [];


  const sourceAuditLabel =
    source.tipo === "oficial"
      ? `${source.nome} já integrado nesta leitura`
      : `${source.nome} utilizado como base consolidada desta leitura`;
  const electoralAudit =
    row.source?.startsWith("tse_consulta_cand_") || row.source_house === "tse"
      ? [
          toStringValue(row.office_title),
          toStringValue(row.current_status),
          toStringValue(row.state) ?? toStringValue(row.electoral_state),
          toStringValue(row.external_id) ? `ID ${row.external_id}` : null,
        ]
          .filter(Boolean)
          .join(" | ")
      : null;
  const legislativeAudit =
    row.source_house === "camara" || row.source_house === "senado"
      ? [toStringValue(row.office_title), toStringValue(row.state), mandateLabel(row)].filter(Boolean).join(" | ")
      : null;

  return {
    historico: makeSection("Panorama político consolidado a partir da base integrada.", historyItems, {
      label: "Resumo ainda não estruturado",
      descricao: "A fonte principal foi identificada, mas o resumo desta seção ainda não foi expandido.",
      url: row.source_url ?? null,
      origemDados: source.nome,
    }),
    cargosPoliticos: makeSection("Cargo principal e contexto institucional desta leitura.", officeItems, {
      label: "Cargo ainda em consolidação",
      descricao: "A pessoa já existe na base, mas a ficha institucional desta seção ainda não foi expandida.",
      url: row.source_url ?? null,
      origemDados: source.nome,
    }),
    filiacao: makeSection("Filiação partidária visível na base consolidada.", partyItems, {
      label: "Filiação não encontrada",
      descricao: "Não há sigla partidária estruturada para este perfil na base atual.",
      url: row.source_url ?? null,
      origemDados: source.nome,
    }),
    patrimonioDeclarado: makeSection(
      "Patrimônio declarado em bases eleitorais oficiais quando integrado.",
      auditOnlyItem(
        "Cobertura patrimonial da rodada",
        row.source?.startsWith("tse_consulta_cand_")
          ? `A candidatura já está vinculada a ${source.nome}${electoralAudit ? ` (${electoralAudit})` : ""}; a carga detalhada de bens e valores ainda não foi anexada a este perfil.`
          : `A pessoa já está integrada por ${source.nome}, mas o detalhamento patrimonial depende de uma base declaratória complementar ainda não conectada.`,
      ),
      {
        label: "Patrimônio em consolidação",
        descricao: "A trilha patrimonial desta pessoa está identificada, mas a materialização detalhada ainda não terminou.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    presencaPlenario: makeSection(
      "Dados de presença parlamentar dependem de integração legislativa adicional.",
      row.source_house === "camara" || row.source_house === "senado"
        ? auditOnlyItem(
            "Origem legislativa oficial identificada",
            `O perfil já está conectado a ${mandateLabel(row)}${legislativeAudit ? ` (${legislativeAudit})` : ""}; a estatística de presença em plenário ainda não foi resumida por sessão.`,
          )
        : [],
      {
        label: "Sem presença parlamentar estruturada",
        descricao: "Esta seção só ganha dados quando a fonte legislativa detalhada estiver conectada.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    desempenhoEleitoral: makeSection(
      "Situação eleitoral e desempenho consolidado a partir das bases disponíveis.",
      electionItems,
      {
        label: "Desempenho eleitoral não materializado",
        descricao: "A ficha eleitoral ainda não foi expandida com votos, turnos e patrimônio nesta base.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    agendasEconomicas: makeSection(
      "Leitura econômica depende de histórico legislativo, executivos ou entrevistas materializadas.",
      auditOnlyItem(
        "Agenda econômica em triagem",
        `Já existe identificação pública consolidada por ${source.nome}, mas ainda não há corpus suficiente de proposições, entrevistas ou programas para resumir agendas econômicas com segurança.`,
      ),
      {
        label: "Agenda econômica pendente",
        descricao: "Não há base estruturada suficiente para resumir agendas econômicas deste perfil ainda.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    empresasLigadas: makeSection(
      "Empresas relacionadas dependem de cruzamento societario externo.",
      auditOnlyItem(
        "Triagem societária inicial concluida",
        `Nenhum vinculo societario estruturado foi anexado a partir das fontes integradas desta rodada. ${sourceAuditLabel}. O aprofundamento depende de Receita, Sintegra ou juntas comerciais.`,
      ),
      {
        label: "Empresas em verificação",
        descricao: "A consulta societária desta pessoa ficou registrada, mas ainda não retornou entidades estruturadas.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    doacoesRecebidas: makeSection(
      "Doações recebidas aparecem quando a camada eleitoral detalhada estiver conectada.",
      auditOnlyItem(
        "Camada financeira eleitoral em triagem",
        row.source?.startsWith("tse_consulta_cand_")
          ? `A candidatura já está amarrada ao ${source.nome}${electoralAudit ? ` (${electoralAudit})` : ""}, mas a carga detalhada de receitas e doadores ainda não foi materializada neste perfil.`
          : "O conector financeiro eleitoral detalhado segue desconectado para está pessoa nesta rodada.",
      ),
      {
        label: "Doações em consolidação",
        descricao: "Esta base ainda não trouxe as doações eleitorais detalhadas para o perfil.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    familiaresLigados: makeSection(
      "Relacoes familiares exigem fonte adicional e validacao manual.",
      auditOnlyItem(
        "Triagem relacional pendente de confirmacao",
        `Nenhum vinculo familiar estruturado foi confirmado nas fontes integradas desta rodada. ${sourceAuditLabel}.`,
      ),
      {
        label: "Relacoes familiares pendentes",
        descricao: "Não há cruzamento familiar estruturado disponível nesta leitura.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    contratosPublicos: makeSection(
      "Contratos públicos dependem de integração com transparência e compras.",
      auditOnlyItem(
        "Triagem de contratos registrada",
        `Nenhum contrato público estruturado foi agregado a partir das fontes integradas desta rodada. ${sourceAuditLabel}.`,
      ),
      {
        label: "Contratos em consolidação",
        descricao: "A camada de contratos públicos para este perfil ainda não foi materializada.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    licitacoes: makeSection(
      "Histórico de licitações exige cruzamento externo por CPF/CNPJ ou entidade relacionada.",
      auditOnlyItem(
        "Triagem de licitações registrada",
        "Nenhuma licitacao estruturada foi associada a este perfil nas fontes integradas desta rodada. O cruzamento completo depende de entidades relacionadas e bases de compras.",
      ),
      {
        label: "Licitações em consolidação",
        descricao: "Não há licitações estruturadas associadas a este perfil na base atual.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    historicoDeTrabalho: makeSection(
      "Canais institucionais e fonte principal indicam a trilha pública hoje conhecida.",
      workItems,
      {
        label: "Histórico profissional pendente",
        descricao: "A base atual ainda não materializou ocupações anteriores ou biografia profissional.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    movimentacoesSuspeitas: makeSection(
      "Sinais financeiros dependem de cruzamentos externos e bases judiciais/administrativas.",
      auditOnlyItem(
        "Triagem financeira inicial registrada",
        "Não há ocorrências financeiras estruturadas anexadas a este perfil nas fontes integradas desta rodada. Isso não substitui verificação em bases de controle e processos.",
      ),
      {
        label: "Sem sinal financeiro materializado",
        descricao: "Não há leitura estruturada de movimentações suspeitas para este perfil até agora.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    votacoesEComportamento: makeSection(
      "Comportamento político exige histórico nominal de votações ou posicionamentos estruturados.",
      row.source_house === "camara" || row.source_house === "senado"
        ? auditOnlyItem(
            "Origem legislativa pronta para agregacao",
            `O perfil já possui origem legislativa oficial em ${mandateLabel(row)}${legislativeAudit ? ` (${legislativeAudit})` : ""}, mas o histórico nominal de votações ainda não foi resumido por matéria.`,
          )
        : auditOnlyItem(
            "Escopo legislativo fora da rodada atual",
            "Este perfil está fora da malha legislativa federal integrada nesta rodada; o histórico nominal de votações não entra nesta consolidação.",
          ),
      {
        label: "Votações em consolidação",
        descricao: "O histórico de votações ou posicionamentos ainda não foi integrado para este perfil.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    historicoProcessosEInvestigacoes: makeSection(
      "Histórico de investigações depende de base judicial ou de controle conectada.",
      auditOnlyItem(
        "Triagem jurídica inicial registrada",
        `Nenhum evento estruturado de investigação foi anexado a este perfil nas fontes integradas desta rodada. ${sourceAuditLabel}.`,
      ),
      {
        label: "Investigações em consolidação",
        descricao: "Ainda não existe cruzamento processual estruturado nesta leitura.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    processos: makeSection(
      "Processos judiciais e administrativos aparecem quando a base for conectada.",
      auditOnlyItem(
        "Triagem processual registrada",
        "Nenhum processo estruturado foi agregado a este perfil nas fontes integradas desta rodada. O aprofundamento depende de conectores judiciais e administrativos dedicados.",
      ),
      {
        label: "Processos em consolidação",
        descricao: "Não há relação de processos estruturados para este perfil no momento.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    usoDeVerbaPublica: makeSection(
      "Uso de verba pública depende de integração legislativa e de transparência por rubrica.",
      row.source_house === "camara" || row.source_house === "senado"
        ? auditOnlyItem(
            "Origem de gasto público identificada",
            `Ha base legislativa oficial conectada em ${mandateLabel(row)}${legislativeAudit ? ` (${legislativeAudit})` : ""}, mas os gastos por rubrica ainda não foram resumidos neste perfil.`,
          )
        : auditOnlyItem(
            "Triagem de verba pública registrada",
            "A leitura de gasto público segue em consolidação por falta de base legislativa ou de transparência detalhada nesta rodada.",
          ),
      {
        label: "Uso de verba em consolidação",
        descricao: "Os dados detalhados de verba pública ainda não foram materializados nesta base.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    privilegiosERegalias: makeSection(
      "Benefícios e regalias exigem cruzamento normativo e financeiro adicional.",
      auditOnlyItem(
        "Triagem de benefícios registrada",
        `Nenhuma leitura estruturada de privilégios ou regalias foi anexada nesta rodada. ${sourceAuditLabel}.`,
      ),
      {
        label: "Privilégios em consolidação",
        descricao: "Não há leitura estruturada de regalias para este perfil nesta rodada.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    deteccaoProxyEmpresaFachada: makeSection(
      "Proxy societario depende de camada de compliance e empresas relacionadas.",
      auditOnlyItem(
        "Triagem de proxy societario registrada",
        "Nenhum indicio estruturado de proxy societario foi anexado a este perfil nas fontes integradas desta rodada.",
      ),
      {
        label: "Proxy societario em consolidação",
        descricao: "Ainda não existe avaliação estruturada de empresa de fachada para este perfil.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    analiseNoticiasEscandalos: makeSection(
      "Leitura de notícias depende de fontes jornalísticas integradas.",
      newsSectionItems.length > 0
        ? newsSectionItems
        : auditOnlyItem(
            "Cobertura jornalistica ainda vazia",
            `Nenhuma notícia estruturada foi salva para este perfil até a rodada atual. ${sourceAuditLabel}.`,
          ),
      {
        label: "Notícias em consolidação",
        descricao: "Não há notícias estruturadas salvas para este perfil nesta leitura.",
        url: row.source_url ?? null,
        origemDados: source.nome,
      },
    ),
    mainSummary,
    source,
  };
}

function mergeSection(
  existing: PoliticianSection | undefined,
  fallback: PoliticianSection,
): PoliticianSection {
  if (hasFilledSection(existing)) {
    return existing as PoliticianSection;
  }
  return fallback;
}

export function synthesizePoliticianDetail(
  row: PoliticianDetailSynthesisRow,
): Partial<PoliticianProfileDetail> {
  const existing = (row.detail_json ?? {}) as Partial<PoliticianProfileDetail>;
  const updatedAt = toIsoString(row.updated_at);
  const structuredFields = buildStructuredFields(row, updatedAt);
  const socialProfiles =
    existing.redesSociais && existing.redesSociais.length > 0
      ? existing.redesSociais
      : parseSocialProfiles(row.social_profiles_json, row.website, row.email, row.source_url);
  const newsItems =
    existing.ultimasNoticias && existing.ultimasNoticias.length > 0
      ? existing.ultimasNoticias
      : parseNewsItems(row.latest_news_json);
  const ideology = inferIdeology(row);
  const synthesizedSections = buildSectionValues(row, socialProfiles, newsItems);
  const scoreValue = toNumberValue(row.score_risco) ?? 0;
  const publicId = toStringValue(existing.identificadoresPublicos?.idPublico) ?? toStringValue(row.external_id) ?? row.slug;
  const idNoTse =
    toStringValue(existing.identificadoresPublicos?.idNoTse) ??
    (row.source?.startsWith("tse_consulta_cand_") ? toStringValue(row.external_id) : null);
  const sourceName = synthesizedSections.source.nome;
  const dossierMeta =
    existing.dossieMeta && existing.dossieMeta.camposObrigatorios?.length
      ? existing.dossieMeta
      : buildDossierMeta(row, structuredFields, updatedAt);

  const mergedStructuredFields = uniqueByKey(
    [...(existing.camposEstruturados ?? []), ...structuredFields],
    (item) => `${item.campo}|${item.valor}|${item.fonteNome}`,
  );

  const mandates: PoliticianMandate[] =
    existing.mandatos && existing.mandatos.length > 0
      ? existing.mandatos
      : [
          {
            titulo: toStringValue(row.office_title) ?? "Cargo político registrado",
            casa: mandateLabel(row),
            estado: toStringValue(row.state),
            inicio: null,
            fim: null,
            status: toStringValue(row.current_status) ?? "registrado",
          },
        ];

  return {
    ...existing,
    idade: ageAt(existing.dataNascimento),
    dataNascimento: birthDate(existing.dataNascimento),
    estadoNascimento: toStringValue(existing.estadoNascimento) ?? "Não informado na base integrada",
    naturalidade: toStringValue(existing.naturalidade) ?? "Não informada na base integrada",
    cpf: toStringValue(existing.cpf) ?? "Não divulgado em base pública integrada",
    identificadoresPublicos: {
      idNoTse,
      numeroCandidatura: toStringValue(existing.identificadoresPublicos?.numeroCandidatura),
      situacaoEleitoral:
        toStringValue(existing.identificadoresPublicos?.situacaoEleitoral) ??
        toStringValue(row.current_status),
      referenciasSituacao:
        existing.identificadoresPublicos?.referenciasSituacao && existing.identificadoresPublicos.referenciasSituacao.length > 0
          ? existing.identificadoresPublicos.referenciasSituacao
          : row.source_url
            ? [row.source_url]
            : [],
      idPublico: publicId,
    },
    mandatos: mandates,
    carreiraPolitica:
      toStringValue(existing.carreiraPolitica) ??
      [toStringValue(row.office_title), toStringValue(row.current_status), toStringValue(row.party_acronym), toStringValue(row.state) ?? toStringValue(row.region)]
        .filter(Boolean)
        .join(" | "),
    sumarioIA:
      toStringValue(existing.sumarioIA) ??
      `${synthesizedSections.mainSummary} A ficha atual foi consolidada a partir de ${sourceName}, com campos complementares ainda em expansão quando a base externa correspondente não está conectada.`,
    patrimonioDeclarado: mergeSection(existing.patrimonioDeclarado, synthesizedSections.patrimonioDeclarado),
    historico: mergeSection(existing.historico, synthesizedSections.historico),
    empresasLigadas: mergeSection(existing.empresasLigadas, synthesizedSections.empresasLigadas),
    doacoesRecebidas: mergeSection(existing.doacoesRecebidas, synthesizedSections.doacoesRecebidas),
    familiaresLigados: mergeSection(existing.familiaresLigados, synthesizedSections.familiaresLigados),
    contratosPublicos: mergeSection(existing.contratosPublicos, synthesizedSections.contratosPublicos),
    licitacoes: mergeSection(existing.licitacoes, synthesizedSections.licitacoes),
    movimentacoesSuspeitas: mergeSection(existing.movimentacoesSuspeitas, synthesizedSections.movimentacoesSuspeitas),
    votacoesEComportamento: mergeSection(existing.votacoesEComportamento, synthesizedSections.votacoesEComportamento),
    historicoProcessosEInvestigacoes: mergeSection(existing.historicoProcessosEInvestigacoes, synthesizedSections.historicoProcessosEInvestigacoes),
    processos: mergeSection(existing.processos, synthesizedSections.processos),
    usoDeVerbaPublica: mergeSection(existing.usoDeVerbaPublica, synthesizedSections.usoDeVerbaPublica),
    privilegiosERegalias: mergeSection(existing.privilegiosERegalias, synthesizedSections.privilegiosERegalias),
    presencaPlenario: mergeSection(existing.presencaPlenario, synthesizedSections.presencaPlenario),
    deteccaoProxyEmpresaFachada: mergeSection(existing.deteccaoProxyEmpresaFachada, synthesizedSections.deteccaoProxyEmpresaFachada),
    analiseNoticiasEscandalos: mergeSection(existing.analiseNoticiasEscandalos, synthesizedSections.analiseNoticiasEscandalos),
    scoreDeRisco: existing.scoreDeRisco ?? {
      score: scoreValue,
      nivel: toStringValue(row.nivel_risco) ?? "indefinido",
      explicacao:
        scoreValue > 0
          ? "Score calculado automaticamente com base na cobertura de campos obrigatorios, qualidade de fonte e sinais de integridade atualmente materializados."
          : "Score ainda depende de sinais adicionais; por enquanto a leitura reflete sobretudo cobertura de dados e qualidade de fonte.",
    },
    ideologiaEstimada: {
      classificacao: "Não aferida individualmente",
      baseadoEmPartido: "Filiação partidária isolada não estabelece ideologia individual.",
      baseadoEmVotacoes: "Sem metodologia individual validada e série de votos auditada para está classificação.",
      baseadoEmDiscursos: "Sem corpus auditado de discursos para está classificação.",
    },
    cargosPoliticos: mergeSection(existing.cargosPoliticos, synthesizedSections.cargosPoliticos),
    historicoDeTrabalho: mergeSection(existing.historicoDeTrabalho, synthesizedSections.historicoDeTrabalho),
    filiacao: mergeSection(existing.filiacao, synthesizedSections.filiacao),
    estado: toStringValue(existing.estado) ?? toStringValue(row.state),
    regiao: toStringValue(existing.regiao) ?? toStringValue(row.region),
    baseEleitoral: toStringValue(existing.baseEleitoral) ?? toStringValue(row.state) ?? toStringValue(row.electoral_state) ?? toStringValue(row.region) ?? "",
    desempenhoEleitoral: mergeSection(existing.desempenhoEleitoral, synthesizedSections.desempenhoEleitoral),
    agendasEconomicas: mergeSection(existing.agendasEconomicas, synthesizedSections.agendasEconomicas),
    redesSociais: socialProfiles,
    ultimasNoticias: newsItems,
    dossieMeta: dossierMeta,
    camposEstruturados: mergedStructuredFields,
  };
}

export function inferPoliticianIdeologyLabel(row: Pick<PoliticianDetailSynthesisRow, "ideologia" | "party_acronym">) {
  return inferIdeology({
    slug: "tmp",
    ideologia: row.ideologia ?? null,
    party_acronym: row.party_acronym ?? null,
  });
}

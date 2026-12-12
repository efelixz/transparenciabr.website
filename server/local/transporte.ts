/**
 * Adaptador de transporte público municipal — piloto São Paulo/SP.
 *
 * Não há fonte pública única nacional (docs/CAMADA_LOCAL.md §2): cada cidade
 * tem seu órgão gestor. Este módulo é o núcleo testável do piloto: modelo
 * mínimo, parse/validação das fontes oficiais mapeadas, cálculo com regra de
 * mesmo período e handler exportável. Sem rede e sem banco — importação
 * agendada grava registros validados e injeta no handler (ver
 * docs/TRANSPORTE_SP.md).
 *
 * Regras que o código impõe (não são só texto de UI):
 * - tarifa/subsídio/passageiros só entram com fonte oficial por campo
 *   (nome + URL https + data de coleta); sem fonte, o registro é rejeitado;
 * - subsídio por passageiro só é calculado com numerador e denominador
 *   oficiais do MESMO período e do mesmo sistema; períodos diferentes viram
 *   lacuna explícita, nunca divisão;
 * - valor publicado arredondado (ex.: "R$ 7,12 bilhões") gera resultado
 *   rotulado aproximado — a precisão da fonte limita a precisão exibida;
 * - despesa da função Transporte do SICONFI NÃO é subsídio ao ônibus: o
 *   parse devolve o valor com esse escopo nomeado, para não ser confundido;
 * - cidade sem registro validado responde estado honesto sem dado, não zero.
 */
import type { RequestHandler } from "express";

export type FonteCampo = {
  nome: string;
  url: string;
  /** Data em que o valor foi coletado/conferido na fonte (ISO yyyy-mm-dd). */
  coletadoEm: string;
  /** Atualização declarada pela própria fonte, quando ela declara (ISO). */
  atualizadoNaFonteEm?: string;
};

export type Periodo = {
  /** ISO yyyy-mm-dd, inclusive. */
  inicio: string;
  fim: string;
  rotulo: string;
};

export type PrecisaoValor = "exato" | "arredondado";

export type TarifaTransporte = {
  /** Tarifa básica do ônibus municipal (crédito comum/dinheiro), em R$. */
  basicaOnibus: number;
  valeTransporteOnibus?: number;
  estudanteOnibus?: number;
  integracaoOnibusTrilhosComum?: number;
  vigenciaInicio: string;
  ato: string;
  fonte: FonteCampo;
};

export type ValorPeriodo = {
  valor: number;
  precisao: PrecisaoValor;
  periodo: Periodo;
  /** O que o valor é, nas palavras da fonte (ex.: "Compensações Tarifárias"). */
  descricao: string;
  fonte: FonteCampo;
};

export type PassageirosPeriodo = {
  total: number;
  periodo: Periodo;
  /** Passageiros transportados (embarques), não pessoas únicas nem pagantes. */
  definicao: string;
  fonte: FonteCampo;
};

export type ConcessionariaTransporte = {
  nome: string;
  lote?: string;
  contrato?: string;
  fonte: FonteCampo;
};

export type RegistroTransporteCidade = {
  uf: string;
  municipioNome: string;
  codigoIbge?: string;
  orgaoGestor: string;
  tarifa: TarifaTransporte | null;
  subsidio: ValorPeriodo | null;
  passageiros: PassageirosPeriodo | null;
  /** Quantidade declarada pela fonte, mesmo sem a lista nominal importada. */
  concessionariasQuantidade?: { total: number; periodo: Periodo; fonte: FonteCampo };
  concessionarias: ConcessionariaTransporte[];
  /** Referência de custo da planilha tarifária, se houver — denominador próprio. */
  custoReferencia?: {
    custoPorPassageiroEquivalente: number;
    tarifaTecnica?: number;
    base: string;
    fonte: FonteCampo;
  };
};

export type SubsidioPorPassageiro =
  | {
      status: "ok";
      aproximado: boolean;
      porPassageiro: number;
      subsidio: number;
      passageiros: number;
      periodo: Periodo;
      formula: string;
    }
  | { status: "sem-subsidio" | "sem-passageiros" }
  | { status: "periodos-diferentes"; subsidioPeriodo: Periodo; passageirosPeriodo: Periodo };

/**
 * Subsídio por passageiro transportado. Só divide com os dois lados oficiais
 * do mesmo período; arredondamento de qualquer lado marca o resultado como
 * aproximado. Não é o custo total do sistema por passageiro.
 */
export function calcularSubsidioPorPassageiro(
  subsidio: ValorPeriodo | null,
  passageiros: PassageirosPeriodo | null,
): SubsidioPorPassageiro {
  if (!subsidio) return { status: "sem-subsidio" };
  if (!passageiros) return { status: "sem-passageiros" };
  if (subsidio.periodo.inicio !== passageiros.periodo.inicio || subsidio.periodo.fim !== passageiros.periodo.fim) {
    return { status: "periodos-diferentes", subsidioPeriodo: subsidio.periodo, passageirosPeriodo: passageiros.periodo };
  }
  return {
    status: "ok",
    aproximado: subsidio.precisao === "arredondado",
    porPassageiro: subsidio.valor / passageiros.total,
    subsidio: subsidio.valor,
    passageiros: passageiros.total,
    periodo: subsidio.periodo,
    formula: "subsídio do período ÷ passageiros transportados do mesmo período",
  };
}

export type TransporteCidadeResponse = {
  estado: "parcial" | "sem-dado";
  uf: string;
  municipioNome: string;
  codigoIbge: string | null;
  orgaoGestor: string | null;
  tarifa: TarifaTransporte | null;
  subsidio: ValorPeriodo | null;
  passageiros: PassageirosPeriodo | null;
  subsidioPorPassageiro: SubsidioPorPassageiro;
  concessionariasQuantidade: RegistroTransporteCidade["concessionariasQuantidade"] | null;
  concessionarias: ConcessionariaTransporte[];
  custoReferencia: RegistroTransporteCidade["custoReferencia"] | null;
  lacunas: string[];
};

export function montarTransporteCidade(
  registro: RegistroTransporteCidade | null,
  recorte: { uf: string; municipioNome: string; codigoIbge?: string },
): TransporteCidadeResponse {
  if (!registro) {
    return {
      estado: "sem-dado",
      uf: recorte.uf,
      municipioNome: recorte.municipioNome,
      codigoIbge: recorte.codigoIbge ?? null,
      orgaoGestor: null,
      tarifa: null,
      subsidio: null,
      passageiros: null,
      subsidioPorPassageiro: { status: "sem-subsidio" },
      concessionariasQuantidade: null,
      concessionarias: [],
      custoReferencia: null,
      lacunas: [
        "Ainda não há adaptador validado do órgão gestor desta cidade: tarifa, subsídio e passageiros não são estimados a partir de outras cidades.",
        "Próximo passo: mapear ato tarifário oficial, passageiros do órgão gestor e subsídio orçamentário do mesmo período (docs/TRANSPORTE_SP.md).",
      ],
    };
  }
  const lacunas: string[] = [];
  if (!registro.tarifa) lacunas.push("Tarifa vigente ainda não importada de ato oficial.");
  if (!registro.subsidio) lacunas.push("Subsídio do período ainda não importado de fonte oficial.");
  if (registro.subsidio?.precisao === "arredondado") {
    lacunas.push("O subsídio foi publicado arredondado pela fonte; o valor por passageiro é aproximado até a importação do valor exato (orçamento/portal de transparência).");
  }
  if (!registro.passageiros) lacunas.push("Passageiros transportados do período ainda não importados do órgão gestor.");
  if (!registro.concessionarias.length) {
    lacunas.push("Lista nominal de concessionárias e contratos de concessão ainda não importada (PNCP/órgão gestor); quantidade declarada não substitui a lista.");
  }
  return {
    estado: "parcial",
    uf: registro.uf,
    municipioNome: registro.municipioNome,
    codigoIbge: registro.codigoIbge ?? recorte.codigoIbge ?? null,
    orgaoGestor: registro.orgaoGestor,
    tarifa: registro.tarifa,
    subsidio: registro.subsidio,
    passageiros: registro.passageiros,
    subsidioPorPassageiro: calcularSubsidioPorPassageiro(registro.subsidio, registro.passageiros),
    concessionariasQuantidade: registro.concessionariasQuantidade ?? null,
    concessionarias: registro.concessionarias,
    custoReferencia: registro.custoReferencia ?? null,
    lacunas,
  };
}

/* ------------------------------------------------------------------ */
/* Parse/validação                                                     */
/* ------------------------------------------------------------------ */

/** "5,30" / "R$ 5,30" / "2.114.696.164" → número; inválido → null (nunca zero). */
export function parseNumeroBr(texto: string | undefined | null): number | null {
  const limpo = (texto || "").replace(/R\$\s*/g, "").trim();
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(limpo)) return null;
  const numero = Number(limpo.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(numero) ? numero : null;
}

const ISO_DATA = /^\d{4}-\d{2}-\d{2}$/;

function fonteValida(fonte: FonteCampo | undefined): fonte is FonteCampo {
  return Boolean(
    fonte &&
      fonte.nome.trim() &&
      /^https:\/\//.test(fonte.url) &&
      ISO_DATA.test(fonte.coletadoEm),
  );
}

function periodoValido(periodo: Periodo | undefined): periodo is Periodo {
  return Boolean(periodo && ISO_DATA.test(periodo.inicio) && ISO_DATA.test(periodo.fim) && periodo.inicio <= periodo.fim && periodo.rotulo.trim());
}

/**
 * Valida um registro antes de ele virar resposta pública. Devolve a lista de
 * problemas; vazia = pode publicar. Campo sem fonte oficial é problema, não
 * detalhe: é o que separa dado de número solto.
 */
export function validarRegistroTransporte(registro: RegistroTransporteCidade): string[] {
  const problemas: string[] = [];
  if (!/^[A-Z]{2}$/.test(registro.uf)) problemas.push("UF inválida.");
  if (!registro.municipioNome.trim()) problemas.push("Município não identificado.");
  if (!registro.orgaoGestor.trim()) problemas.push("Órgão gestor não identificado.");
  if (registro.tarifa) {
    if (!(registro.tarifa.basicaOnibus > 0)) problemas.push("Tarifa básica deve ser positiva.");
    if (!ISO_DATA.test(registro.tarifa.vigenciaInicio)) problemas.push("Vigência da tarifa sem data ISO.");
    if (!registro.tarifa.ato.trim()) problemas.push("Tarifa sem ato oficial citado.");
    if (!fonteValida(registro.tarifa.fonte)) problemas.push("Tarifa sem fonte oficial (nome, URL https e data de coleta).");
  }
  if (registro.subsidio) {
    if (!(registro.subsidio.valor >= 0)) problemas.push("Subsídio negativo ou inválido.");
    if (!periodoValido(registro.subsidio.periodo)) problemas.push("Subsídio sem período válido.");
    if (!fonteValida(registro.subsidio.fonte)) problemas.push("Subsídio sem fonte oficial (nome, URL https e data de coleta).");
  }
  if (registro.passageiros) {
    if (!Number.isInteger(registro.passageiros.total) || registro.passageiros.total <= 0) {
      problemas.push("Passageiros deve ser inteiro positivo.");
    }
    if (!periodoValido(registro.passageiros.periodo)) problemas.push("Passageiros sem período válido.");
    if (!fonteValida(registro.passageiros.fonte)) problemas.push("Passageiros sem fonte oficial (nome, URL https e data de coleta).");
  }
  for (const concessionaria of registro.concessionarias) {
    if (!concessionaria.nome.trim() || !fonteValida(concessionaria.fonte)) {
      problemas.push("Concessionária sem nome ou sem fonte oficial.");
      break;
    }
  }
  return problemas;
}

const MESES_BR: Record<string, number> = {
  jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6,
  jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
};

/**
 * Extrai os totais mensais da tabela "Passageiros Transportados" da
 * Prefeitura de São Paulo (linhas "Jan/25 | ... | 161.312.563", em HTML ou
 * texto). Só aceita linha com mês/ano e ao menos um inteiro formatado; o
 * total do mês é o último número da linha. Linha que não casa é ignorada e
 * contada — importador deve registrar, não adivinhar.
 */
export function parsePassageirosMensaisSp(texto: string): {
  meses: { ano: number; mes: number; total: number }[];
  ignoradas: number;
} {
  const semTags = texto.replace(/<[^>]+>/g, " | ");
  const meses: { ano: number; mes: number; total: number }[] = [];
  let ignoradas = 0;
  for (const linha of semTags.split(/\r?\n/)) {
    const rotulo = /\b(Jan|Fev|Mar|Abr|Mai|Jun|Jul|Ago|Set|Out|Nov|Dez)\/(\d{2})\b/i.exec(linha);
    if (!rotulo) continue;
    const numeros = linha.match(/\d{1,3}(?:\.\d{3})+/g) || [];
    const total = numeros.length ? parseNumeroBr(numeros[numeros.length - 1]) : null;
    if (total === null || !Number.isInteger(total)) {
      ignoradas += 1;
      continue;
    }
    meses.push({ ano: 2000 + Number(rotulo[2]), mes: MESES_BR[rotulo[1].toLowerCase()], total });
  }
  return { meses: meses.sort((a, b) => a.ano - b.ano || a.mes - b.mes), ignoradas };
}

/** Soma um ano fechado só com os 12 meses presentes; ano incompleto → null. */
export function totalAnualPassageiros(
  meses: { ano: number; mes: number; total: number }[],
  ano: number,
): number | null {
  const doAno = meses.filter((item) => item.ano === ano);
  if (new Set(doAno.map((item) => item.mes)).size !== 12) return null;
  return doAno.reduce((soma, item) => soma + item.total, 0);
}

export type DespesaFuncaoTransporteSiconfi = {
  valor: number;
  coluna: string;
  conta: string;
  /** Escopo nomeado para nunca ser lido como subsídio ao ônibus. */
  escopo: "despesa da função Transporte (todas as subfunções), não é o subsídio ao sistema de ônibus";
};

/**
 * Lê a linha da função Transporte do RREO Anexo 02 (despesa por função) da
 * API de dados abertos do SICONFI. Serve como contexto orçamentário do
 * município; NÃO substitui as Compensações Tarifárias do órgão gestor.
 */
export function parseSiconfiFuncaoTransporte(payload: unknown): DespesaFuncaoTransporteSiconfi | null {
  const items = (payload as { items?: unknown[] })?.items;
  if (!Array.isArray(items)) return null;
  for (const item of items) {
    const linha = item as Record<string, unknown>;
    const conta = String(linha.conta ?? "").trim();
    const coluna = String(linha.coluna ?? "").trim();
    if (!/^transporte$/i.test(conta)) continue;
    if (!/liquidadas/i.test(coluna) || /intra/i.test(conta)) continue;
    const valor = typeof linha.valor === "number" ? linha.valor : parseNumeroBr(String(linha.valor ?? ""));
    if (valor === null || !Number.isFinite(valor)) continue;
    return {
      valor,
      coluna,
      conta,
      escopo: "despesa da função Transporte (todas as subfunções), não é o subsídio ao sistema de ônibus",
    };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Registro verificado do piloto (coleta manual conferida, 2026-12-12) */
/* ------------------------------------------------------------------ */

export const FONTES_TRANSPORTE_SP = {
  tarifasSptrans: "https://www.sptrans.com.br/tarifas",
  portaria2026DiarioOficial:
    "https://diariooficial.prefeitura.sp.gov.br/md_epubli_visualizar.php?iXQUOtSXdIwQCaUZtD7JIYLshP0xhni1JZ3TJUczgXH3cysqdRAzU43PqRLzduZKY6zlwILxyOoW39jFFSxdBXT-0Aue2jBwXJtP1-wYoY-6pG7J3H6ZTUNdTQRSp4M4",
  passageirosPrefeitura: "https://prefeitura.sp.gov.br/web/mobilidade/w/institucional/sptrans/acesso_a_informacao/245234",
  relatorioIntegrado2025: "https://www.sptrans.com.br/relatorio-integrado-da-administracao-2025/",
  relatorioTecnicoDez2025: "https://prefeitura.sp.gov.br/documents/d/mobilidade/relatorio-com-planilha-pdf",
  dadosAbertosPrefeitura: "https://dados.prefeitura.sp.gov.br/pt_BR/dataset?tags=detalhamento&organization=sptrans&license_id=cc-zero&tags=planilha+tarif%C3%A1ria",
  olhoVivoGuia: "https://www.sptrans.com.br/desenvolvedores/api-do-olho-vivo-guia-de-referencia/",
  siconfiApiDocs: "https://apidatalake.tesouro.gov.br/docs/siconfi/",
} as const;

const PERIODO_2025: Periodo = { inicio: "2025-01-01", fim: "2025-12-31", rotulo: "2025" };

/**
 * Valores conferidos em fonte primária em 2026-12-12 (docs/TRANSPORTE_SP.md).
 * Subsídio entra arredondado porque é assim que o Relatório Integrado 2025 o
 * publica ("R$ 7,12 bilhões"); o relatório técnico de dez/2025 estimava
 * R$ 7,3 bilhões com dezembro projetado e NÃO foi usado. Passageiros 2025 é o
 * total anual fechado da tabela da Prefeitura (soma dos 12 meses confere).
 */
export const TRANSPORTE_SAO_PAULO_SP: RegistroTransporteCidade = {
  uf: "SP",
  municipioNome: "São Paulo",
  codigoIbge: "3550308",
  orgaoGestor: "SPTrans — São Paulo Transporte S/A (Secretaria Municipal de Mobilidade Urbana e Transporte)",
  tarifa: {
    basicaOnibus: 5.3,
    valeTransporteOnibus: 5.82,
    estudanteOnibus: 2.65,
    integracaoOnibusTrilhosComum: 9.38,
    vigenciaInicio: "2026-01-06",
    ato: "Portaria SMT.GAB nº 005/2026, de 02/01/2026 (Diário Oficial do Município, documento 148802066)",
    fonte: {
      nome: "Diário Oficial do Município de São Paulo · Portaria SMT.GAB nº 005/2026; tabela vigente da SPTrans",
      url: FONTES_TRANSPORTE_SP.portaria2026DiarioOficial,
      coletadoEm: "2026-12-12",
      atualizadoNaFonteEm: "2026-01-06",
    },
  },
  subsidio: {
    valor: 7_120_000_000,
    precisao: "arredondado",
    periodo: PERIODO_2025,
    descricao: "Compensações Tarifárias repassadas pela Prefeitura ao sistema de ônibus (valor publicado arredondado: R$ 7,12 bilhões)",
    fonte: {
      nome: "SPTrans · Relatório Integrado da Administração 2025",
      url: FONTES_TRANSPORTE_SP.relatorioIntegrado2025,
      coletadoEm: "2026-12-12",
    },
  },
  passageiros: {
    total: 2_114_696_164,
    periodo: PERIODO_2025,
    definicao: "Passageiros transportados no sistema municipal de ônibus (embarques, incluindo gratuidades e integrações; sujeitos a reprocessamento da bilhetagem)",
    fonte: {
      nome: "Prefeitura de São Paulo · SPTrans — Passageiros Transportados (tabela mensal por grupo)",
      url: FONTES_TRANSPORTE_SP.passageirosPrefeitura,
      coletadoEm: "2026-12-12",
      atualizadoNaFonteEm: "2026-01-09",
    },
  },
  concessionariasQuantidade: {
    total: 39,
    periodo: PERIODO_2025,
    fonte: {
      nome: "SPTrans · Relatório Integrado da Administração 2025 (IQT das 39 concessionárias)",
      url: FONTES_TRANSPORTE_SP.relatorioIntegrado2025,
      coletadoEm: "2026-12-12",
    },
  },
  concessionarias: [],
  custoReferencia: {
    custoPorPassageiroEquivalente: 13.55,
    tarifaTecnica: 13.49,
    base: "Planilha tarifária de dezembro/2025 (base novembro/2025, projeção para 2026); denominador é passageiro pagante/equivalente, não passageiro transportado",
    fonte: {
      nome: "Prefeitura de São Paulo · Relatório Técnico — Aspectos Econômico-financeiros, dezembro/2025",
      url: FONTES_TRANSPORTE_SP.relatorioTecnicoDez2025,
      coletadoEm: "2026-12-12",
    },
  },
};

/* ------------------------------------------------------------------ */
/* Handler exportável (coordenador registra a rota)                    */
/* ------------------------------------------------------------------ */

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

/**
 * Handler de `GET /api/local/transporte?state=SP&city=São Paulo` (ou
 * `&codigoIbge=3550308`). Registros injetáveis: hoje só o piloto verificado;
 * importador futuro passa a lista validada sem mudar a rota.
 */
export function createTransporteCidadeHandler(
  registros: RegistroTransporteCidade[] = [TRANSPORTE_SAO_PAULO_SP],
): RequestHandler {
  return (req, res) => {
    const uf = String(req.query.state ?? req.query.uf ?? "").trim().toUpperCase();
    const cidade = String(req.query.city ?? req.query.cidade ?? "").trim();
    const codigoIbge = String(req.query.codigoIbge ?? "").trim() || undefined;
    if (uf && !/^[A-Z]{2}$/.test(uf)) {
      res.status(400).json({ error: "Parâmetro state deve ser a sigla da UF (2 letras)." });
      return;
    }
    if (!codigoIbge && (!uf || !cidade)) {
      res.status(400).json({ error: "Informe state e city, ou codigoIbge." });
      return;
    }
    const registro =
      registros.find((item) =>
        codigoIbge
          ? item.codigoIbge === codigoIbge
          : item.uf === uf && normalizar(item.municipioNome) === normalizar(cidade),
      ) ?? null;
    if (registro) {
      const problemas = validarRegistroTransporte(registro);
      if (problemas.length) {
        // Registro inválido não vira número público: lacuna honesta + log do motivo.
        res.json(
          montarTransporteCidade(null, {
            uf: registro.uf,
            municipioNome: registro.municipioNome,
            codigoIbge: registro.codigoIbge,
          }),
        );
        return;
      }
    }
    res.json(
      montarTransporteCidade(registro, {
        uf: registro?.uf ?? uf,
        municipioNome: registro?.municipioNome ?? cidade,
        codigoIbge,
      }),
    );
  };
}

export const handleTransporteCidade: RequestHandler = createTransporteCidadeHandler();

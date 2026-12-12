/**
 * Item 11 — Judiciário STF/STJ: ministros, decisões relevantes e custo de
 * estrutura, sempre com fonte oficial e custo SEPARADO de pessoa.
 *
 * Guardas de código:
 * - ministro/decisão/custo sem fonte oficial válida é rejeitado na validação;
 * - decisão só entra como "relevante" com critério explícito registrado
 *   (repercussão geral, controle concentrado etc.) — nada de curadoria muda;
 * - custo é da estrutura do tribunal num período; não existe campo de pessoa
 *   no tipo e a validação rejeita registro com ministro/pessoa. Dividir custo
 *   de estrutura por nº de ministros NÃO é calculado (seria atribuir à pessoa
 *   um custo que é do órgão) — devolve lacuna explicada;
 * - falha de coleta (403, página só-JS, timeout) vira lacuna explícita,
 *   nunca lista vazia que pareça "não há ministros/decisões".
 *
 * Fonte primária mapeada (conferida em 2026-12-12 via busca):
 * STF "Composição Atual" —
 * https://portal.stf.jus.br/textos/verTexto.asp?servico=bibliotecaConsultaProdutoBibliotecaPastaMinistro&pagina=ComposicaoAtual
 * O portal do STF já respondeu 403/JS a coletor automatizado (rodadas
 * anteriores); por isso o parser recebe HTML já obtido e a coleta em si fica
 * para o importador do coordenador, com classificarFalhaColeta().
 * STJ: composição/decisões no portal stj.jus.br (mesma regra de fonte).
 * NENHUM nome de ministro é semeado neste módulo: composição muda (vaga,
 * aposentadoria) e nome fixo no código viraria dado vencido.
 */
import type { RequestHandler } from "express";
import { dataIsoValida, problemasDaFonte, textoLimpo, type FonteOficial, type Lacuna } from "./fonte";

export type TribunalSuperior = "STF" | "STJ";

export type Ministro = {
  nome: string;
  tribunal: TribunalSuperior;
  cargo: "presidente" | "vice-presidente" | "decano" | "ministro";
  /** Posse no tribunal (ISO), só quando a fonte oficial informa. */
  posseEm?: string;
  fonte: FonteOficial;
};

export type CriterioRelevancia =
  | "repercussao-geral"
  | "controle-concentrado"
  | "sumula-vinculante-ou-repetitivo"
  | "julgamento-de-autoridade"
  | "outro-registrado";

export type DecisaoRelevante = {
  tribunal: TribunalSuperior;
  /** Classe processual como na fonte (ADI, RE, HC, AREsp...). */
  classe: string;
  numero: string;
  relator?: string;
  dataJulgamento: string;
  /** Tema/ementa resumida nas palavras da fonte oficial, sem editorializar. */
  tema: string;
  resultado?: string;
  criterioRelevancia: CriterioRelevancia;
  /** Obrigatório quando criterioRelevancia = "outro-registrado". */
  criterioDetalhe?: string;
  fonte: FonteOficial;
};

/** Custo da ESTRUTURA do tribunal num período. Sem pessoa, por desenho. */
export type CustoEstruturaTribunal = {
  tribunal: TribunalSuperior;
  periodo: { inicio: string; fim: string; rotulo: string };
  valor: number;
  /** Escopo nas palavras da fonte (ex.: "despesa total executada"). */
  escopo: string;
  fonte: FonteOficial;
};

export function validarMinistro(m: Ministro): string[] {
  const p = problemasDaFonte(m.fonte);
  if (!m.nome?.trim()) p.push("ministro sem nome");
  if (m.posseEm !== undefined && !dataIsoValida(m.posseEm)) p.push("posseEm inválida");
  return p;
}

export function validarDecisao(d: DecisaoRelevante): string[] {
  const p = problemasDaFonte(d.fonte);
  if (!d.classe?.trim() || !d.numero?.trim()) p.push("decisão sem classe/número do processo");
  if (!dataIsoValida(d.dataJulgamento)) p.push("decisão sem data de julgamento válida");
  if (!d.tema?.trim()) p.push("decisão sem tema da fonte");
  if (d.criterioRelevancia === "outro-registrado" && !d.criterioDetalhe?.trim()) {
    p.push("critério de relevância 'outro' exige detalhe registrado");
  }
  return p;
}

export function validarCustoEstrutura(c: CustoEstruturaTribunal): string[] {
  const p = problemasDaFonte(c.fonte);
  if (!Number.isFinite(c.valor) || c.valor < 0) p.push("custo de estrutura sem valor válido");
  if (!dataIsoValida(c.periodo?.inicio) || !dataIsoValida(c.periodo?.fim)) p.push("custo sem período válido");
  if (!c.escopo?.trim()) p.push("custo sem escopo declarado pela fonte");
  // Guarda dura: custo de estrutura não pode ser amarrado a uma pessoa.
  const bruto = c as unknown as Record<string, unknown>;
  if ("ministro" in bruto || "pessoa" in bruto || "nome" in bruto) {
    p.push("custo de estrutura não pode referenciar pessoa/ministro");
  }
  return p;
}

/** Custo por ministro: propositalmente NÃO calculado. */
export function custoPorMinistro(): Lacuna {
  return {
    status: "nao-calculado",
    motivo:
      "O custo publicado é da estrutura do tribunal (pessoal, custeio, investimento do órgão). " +
      "Dividi-lo pelo número de ministros atribuiria a cada pessoa um valor que não é remuneração " +
      "nem gasto pessoal dela; por isso não calculamos essa razão.",
  };
}

/**
 * Parser da página "Composição Atual" do STF (HTML já obtido pelo coletor).
 * Formato observado: "Ministro <strong>Nome</strong> (Presidente)" /
 * "Ministra <strong>Nome</strong>". Sem casamento => lista vazia + o chamador
 * deve tratar como lacuna (ver classificarFalhaColeta), não como composição.
 */
export function parseComposicaoStfHtml(html: string, fonte: FonteOficial): Ministro[] {
  const ministros: Ministro[] = [];
  const vistos = new Set<string>();
  const re =
    /Ministr[oa]\s*(?:<[^>]*>\s*)*([A-ZÀ-Ú][\p{L}'-]+(?:\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ú][\p{L}'-]+)+)\s*(?:<[^>]*>\s*)*(?:\((Presidente|Vice-Presidente|Decano)\))?/gu;
  for (const match of html.matchAll(re)) {
    const nome = textoLimpo(match[1]);
    if (!nome || vistos.has(nome.toLowerCase())) continue;
    // Evita capturar texto corrido: nome de ministro tem 2+ palavras capitalizadas.
    if (!/^([A-ZÀ-Ú][\p{L}'-]+)(\s+(d[aeo]s?\s+)?[A-ZÀ-Ú][\p{L}'-]+)+$/u.test(nome)) continue;
    vistos.add(nome.toLowerCase());
    const cargoBruto = match[2]?.toLowerCase();
    ministros.push({
      nome,
      tribunal: "STF",
      cargo:
        cargoBruto === "presidente"
          ? "presidente"
          : cargoBruto === "vice-presidente"
            ? "vice-presidente"
            : cargoBruto === "decano"
              ? "decano"
              : "ministro",
      fonte,
    });
  }
  return ministros;
}

/** Adaptador genérico p/ JSON de decisões já coletado da fonte oficial. */
export function parseDecisoesJson(
  payload: unknown,
  tribunal: TribunalSuperior,
  fonte: FonteOficial,
): { decisoes: DecisaoRelevante[]; rejeitadas: number } {
  const linhas = Array.isArray(payload) ? payload : [];
  const decisoes: DecisaoRelevante[] = [];
  let rejeitadas = 0;
  for (const linha of linhas) {
    const r = (linha ?? {}) as Record<string, unknown>;
    const decisao: DecisaoRelevante = {
      tribunal,
      classe: String(r.classe ?? ""),
      numero: String(r.numero ?? ""),
      relator: textoLimpo(r.relator) ?? undefined,
      dataJulgamento: String(r.dataJulgamento ?? r.data ?? ""),
      tema: textoLimpo(r.tema ?? r.ementa) ?? "",
      resultado: textoLimpo(r.resultado) ?? undefined,
      criterioRelevancia: (r.criterioRelevancia as CriterioRelevancia) ?? "outro-registrado",
      criterioDetalhe: textoLimpo(r.criterioDetalhe) ?? undefined,
      fonte,
    };
    if (validarDecisao(decisao).length === 0) decisoes.push(decisao);
    else rejeitadas += 1;
  }
  return { decisoes, rejeitadas };
}

/** Falha de coleta vira lacuna nomeada — nunca "zero ministros". */
export function classificarFalhaColeta(entrada: {
  tribunal: TribunalSuperior;
  statusHttp?: number;
  paginaSoJs?: boolean;
  erroRede?: boolean;
}): Lacuna {
  const base = `Não foi possível coletar a fonte oficial do ${entrada.tribunal} nesta rodada`;
  if (entrada.statusHttp === 403) {
    return { status: "indisponivel", motivo: `${base}: o portal respondeu 403 ao coletor automatizado. Lacuna de coleta, não ausência de dado.` };
  }
  if (entrada.paginaSoJs) {
    return { status: "indisponivel", motivo: `${base}: a página exige JavaScript e não expôs os dados no HTML. Lacuna de coleta, não ausência de dado.` };
  }
  if (entrada.erroRede) {
    return { status: "indisponivel", motivo: `${base}: erro de rede na coleta. Lacuna de coleta, não ausência de dado.` };
  }
  return { status: "indisponivel", motivo: `${base} (status ${entrada.statusHttp ?? "desconhecido"}).` };
}

export type JudiciarioDados = {
  ministros: Ministro[];
  decisoes: DecisaoRelevante[];
  custosEstrutura: CustoEstruturaTribunal[];
  lacunas: Lacuna[];
};

/** Só registros validados saem; inválidos são contados, não exibidos. */
export function montarJudiciario(dados: JudiciarioDados) {
  const ministros = dados.ministros.filter((m) => validarMinistro(m).length === 0);
  const decisoes = dados.decisoes.filter((d) => validarDecisao(d).length === 0);
  const custosEstrutura = dados.custosEstrutura.filter((c) => validarCustoEstrutura(c).length === 0);
  return {
    ministros,
    decisoes,
    // Custo fica em bloco próprio, separado da lista de pessoas.
    custosEstrutura,
    custoPorMinistro: custoPorMinistro(),
    lacunas: dados.lacunas,
    descartadosSemFonte:
      dados.ministros.length - ministros.length +
      (dados.decisoes.length - decisoes.length) +
      (dados.custosEstrutura.length - custosEstrutura.length),
    nota: "Ministros e decisões vêm de fonte oficial do tribunal. Custo é da estrutura do órgão, não de uma pessoa.",
  };
}

export function createJudiciarioHandler(carregar: () => JudiciarioDados | Promise<JudiciarioDados>): RequestHandler {
  return async (_req, res, next) => {
    try {
      res.json(montarJudiciario(await carregar()));
    } catch (error) {
      next(error);
    }
  };
}

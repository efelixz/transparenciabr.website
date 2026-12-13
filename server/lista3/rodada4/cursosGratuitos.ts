/**
 * Lista 3, item 16 — Cursos gratuitos do governo.
 *
 * Catálogo só com curso coletado de fonte oficial (nome + URL https em
 * domínio oficial + data de coleta, via server/rodada3/fonte.ts). Nenhum
 * curso é semeado aqui: sem loader, a rota responde lacuna explícita.
 *
 * Guardas de código:
 * - `gratuito` precisa ser true declarado na coleta; curso pago ou sem
 *   essa declaração é rejeitado (o catálogo não presume gratuidade);
 * - link de inscrição precisa ser https em domínio oficial — link de
 *   terceiro/agregador não entra (risco de golpe com curso "grátis");
 * - carga horária/certificado só aparecem se a fonte declarou; ausência
 *   vira "não informado na fonte", nunca um valor presumido;
 * - prazo de inscrição vencido => curso rotulado EXPIRADO e fora da lista
 *   de vigentes; sem prazo na fonte => "sem prazo informado", nunca
 *   "inscrições abertas" presumido.
 */
import type { RequestHandler } from "express";
import {
  dataIsoValida,
  parseDataBr,
  parseNumeroBr,
  problemasDaFonte,
  textoLimpo,
  urlOficial,
  type FonteOficial,
  type Lacuna,
} from "../../rodada3/fonte";
import { hojeIso, linhasCsv } from "./csv";

export type ModalidadeCurso = "online" | "presencial" | "hibrido";
export type CertificadoCurso = "sim" | "nao" | "nao-informado-na-fonte";
export type SituacaoCurso = "vigente" | "expirado" | "sem-prazo-informado";

export type CursoGratuito = {
  titulo: string;
  /** Órgão/instituição pública ofertante, como publicado na fonte. */
  orgaoOfertante: string;
  modalidade?: ModalidadeCurso;
  area?: string;
  publicoAlvo?: string;
  /** Só quando a fonte declara; ausente = não informado. */
  cargaHorariaHoras?: number;
  certificado: CertificadoCurso;
  /** Link oficial de inscrição (https, domínio oficial). */
  inscricaoUrl: string;
  gratuito: true;
  /** Prazo final de inscrição (ISO), só quando a fonte declara. */
  inscricoesAte?: string;
  inicioEm?: string;
  fonte: FonteOficial;
};

export function validarCurso(c: CursoGratuito): string[] {
  const p = problemasDaFonte(c.fonte);
  if (!c.titulo?.trim()) p.push("curso sem título");
  if (!c.orgaoOfertante?.trim()) p.push("curso sem órgão ofertante");
  if (c.gratuito !== true) p.push("curso sem gratuidade declarada na fonte não entra no catálogo");
  if (!urlOficial(c.inscricaoUrl)) {
    p.push("link de inscrição sem URL https em domínio oficial (.gov.br/.jus.br/.leg.br)");
  }
  if (c.modalidade !== undefined && !["online", "presencial", "hibrido"].includes(c.modalidade)) {
    p.push("modalidade inválida");
  }
  if (!["sim", "nao", "nao-informado-na-fonte"].includes(c.certificado)) {
    p.push("certificado deve ser sim, nao ou nao-informado-na-fonte");
  }
  if (
    c.cargaHorariaHoras !== undefined &&
    (!Number.isFinite(c.cargaHorariaHoras) || c.cargaHorariaHoras <= 0 || c.cargaHorariaHoras > 10_000)
  ) {
    p.push("carga horária inválida");
  }
  if (c.inscricoesAte !== undefined && !dataIsoValida(c.inscricoesAte)) {
    p.push("prazo de inscrição inválido (ISO yyyy-mm-dd obrigatório)");
  }
  if (c.inicioEm !== undefined && !dataIsoValida(c.inicioEm)) {
    p.push("data de início inválida (ISO yyyy-mm-dd obrigatório)");
  }
  return p;
}

export function situacaoCurso(c: CursoGratuito, hoje: string): SituacaoCurso {
  if (!c.inscricoesAte) return "sem-prazo-informado";
  return c.inscricoesAte < hoje ? "expirado" : "vigente";
}

export type CursoExibido = CursoGratuito & { situacao: SituacaoCurso };

export type CatalogoCursos = {
  /** Prazo de inscrição ainda não vencido na data de referência. */
  vigentes: CursoExibido[];
  /** Sem prazo declarado na fonte: conferir no link oficial. */
  semPrazoInformado: CursoExibido[];
  /** Prazo vencido: rotulados, nunca apresentados como oportunidade atual. */
  expirados: CursoExibido[];
  lacuna: Lacuna | null;
  descartadosInvalidos: number;
  referenciaEm: string;
  nota: string;
};

export function montarCatalogoCursos(
  cursos: CursoGratuito[],
  hoje: string = hojeIso(),
  filtro: { modalidade?: string; area?: string } = {},
): CatalogoCursos {
  const validos = cursos.filter((c) => validarCurso(c).length === 0);
  const filtrados = validos.filter(
    (c) =>
      (!filtro.modalidade || c.modalidade === filtro.modalidade) &&
      (!filtro.area || (c.area ?? "").toLowerCase() === filtro.area.toLowerCase()),
  );
  const exibidos: CursoExibido[] = filtrados
    .map((c) => ({ ...c, situacao: situacaoCurso(c, hoje) }))
    .sort((a, b) => (a.inscricoesAte ?? "9999").localeCompare(b.inscricoesAte ?? "9999") || a.titulo.localeCompare(b.titulo));
  return {
    vigentes: exibidos.filter((c) => c.situacao === "vigente"),
    semPrazoInformado: exibidos.filter((c) => c.situacao === "sem-prazo-informado"),
    expirados: exibidos.filter((c) => c.situacao === "expirado"),
    lacuna:
      exibidos.length === 0
        ? {
            status: "sem-dado",
            motivo:
              "Nenhum curso gratuito de fonte oficial foi coletado para este filtro ainda. Isso não significa que não existam cursos gratuitos do governo — significa que este catálogo ainda não os coletou.",
          }
        : null,
    descartadosInvalidos: cursos.length - validos.length,
    referenciaEm: hoje,
    nota: "Curso expirado aparece rotulado e separado. Carga horária e certificado só aparecem quando a fonte oficial declarou; confirme prazo e requisitos no link oficial de inscrição antes de se inscrever.",
  };
}

/**
 * Parser CSV de exportação oficial já coletada. Colunas (cabeçalho sem
 * acento): titulo; orgao; modalidade; area; publico_alvo;
 * carga_horaria_horas; certificado (sim/nao/vazio); inscricao_url;
 * gratuito (sim obrigatório); inscricoes_ate; inicio.
 * Datas aceitam ISO ou dd/mm/aaaa. Linha inválida é rejeitada e contada.
 */
export function parseCursosCsv(
  csv: string,
  fonte: FonteOficial,
): { cursos: CursoGratuito[]; rejeitados: number } {
  const cursos: CursoGratuito[] = [];
  let rejeitados = 0;
  for (const linha of linhasCsv(csv)) {
    const modalidadeBruta = (linha.modalidade ?? "").toLowerCase();
    const certificadoBruto = (linha.certificado ?? "").toLowerCase();
    const carga = linha.carga_horaria_horas ? parseNumeroBr(linha.carga_horaria_horas) : null;
    const curso: CursoGratuito = {
      titulo: textoLimpo(linha.titulo) ?? "",
      orgaoOfertante: textoLimpo(linha.orgao ?? linha.orgao_ofertante) ?? "",
      ...(modalidadeBruta ? { modalidade: modalidadeBruta as ModalidadeCurso } : {}),
      ...(textoLimpo(linha.area) ? { area: textoLimpo(linha.area)! } : {}),
      ...(textoLimpo(linha.publico_alvo) ? { publicoAlvo: textoLimpo(linha.publico_alvo)! } : {}),
      ...(carga !== null ? { cargaHorariaHoras: carga } : {}),
      certificado:
        certificadoBruto === "sim" ? "sim" : certificadoBruto === "nao" || certificadoBruto === "não" ? "nao" : "nao-informado-na-fonte",
      inscricaoUrl: (linha.inscricao_url ?? "").trim(),
      gratuito: (linha.gratuito ?? "").toLowerCase() === "sim" ? true : (false as unknown as true),
      ...(linha.inscricoes_ate ? { inscricoesAte: parseDataBr(linha.inscricoes_ate) ?? "invalida" } : {}),
      ...(linha.inicio ? { inicioEm: parseDataBr(linha.inicio) ?? "invalida" } : {}),
      fonte,
    };
    if (validarCurso(curso).length === 0) cursos.push(curso);
    else rejeitados += 1;
  }
  return { cursos, rejeitados };
}

export function createCursosGratuitosHandler(
  carregar: () => CursoGratuito[] | Promise<CursoGratuito[]>,
  hoje: () => string = () => hojeIso(),
): RequestHandler {
  return async (req, res, next) => {
    try {
      res.json(
        montarCatalogoCursos(await carregar(), hoje(), {
          modalidade: typeof req.query.modalidade === "string" ? req.query.modalidade : undefined,
          area: typeof req.query.area === "string" ? req.query.area : undefined,
        }),
      );
    } catch (error) {
      next(error);
    }
  };
}

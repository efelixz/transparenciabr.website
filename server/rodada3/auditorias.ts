/**
 * Item 12 — Auditorias TCU/CGU ligadas a órgão/gestor só com documento
 * primário, status e contraditório. Auditoria NÃO é acusação nem condenação.
 *
 * Guardas de código:
 * - vínculo com gestor só existe se houver documento primário E o documento
 *   nomear o gestor no período (vinculoNoDocumento=true, conferido por quem
 *   importa — o código recusa gestor "de contexto");
 * - status "julgada" exige documento primário da decisão;
 * - resumo com linguagem de condenação ("culpado", "desviou", "fraudou"...)
 *   é rejeitado enquanto o status não for "julgada" com documento;
 * - contraditório é campo obrigatório (apresentado/aguardando/não localizado)
 *   — ausência de manifestação é dita, não escondida;
 * - rótulo público gerado é neutro e carrega o aviso.
 *
 * Relação com o existente (lido, não editado): server/postgres/importCguData.ts
 * trata de sanções CEIS/CNEP de doadores (cadastro de punidos), NÃO de
 * relatórios de auditoria; não reusar aquele fluxo nem seu severity_score aqui.
 * Auditorias CGU: sistema e-Aud/e-CGU (eaud.cgu.gov.br, catálogo gov.br
 * conferido em 2026-12-12). TCU: acórdãos/relatórios em tcu.gov.br.
 */
import type { RequestHandler } from "express";
import { dataIsoValida, problemasDaFonte, textoLimpo, urlOficial, type FonteOficial } from "./fonte";

export type OrgaoAuditor = "TCU" | "CGU";

export type StatusAuditoria =
  | "em-andamento"
  | "relatorio-publicado"
  | "recomendacoes-em-monitoramento"
  | "encerrada"
  | "julgada";

export type DocumentoPrimario = {
  titulo: string;
  /** URL oficial do relatório/acórdão (documento, não notícia sobre ele). */
  url: string;
  data: string;
};

export type GestorVinculado = {
  nome: string;
  cargo: string;
  periodoGestao?: { inicio: string; fim?: string };
  /** true somente se o documento primário nomeia esta pessoa neste cargo/período. */
  vinculoNoDocumento: boolean;
};

export type Contraditorio = {
  status: "apresentado" | "aguardando" | "nao-localizado";
  resumo?: string;
  url?: string;
};

export type Auditoria = {
  id: string;
  orgaoAuditor: OrgaoAuditor;
  /** Nº do processo (TCU) ou do relatório/tarefa (CGU), como na fonte. */
  numero: string;
  titulo: string;
  orgaoAuditado: string;
  gestor?: GestorVinculado;
  status: StatusAuditoria;
  /** Achados nas palavras do documento, sem linguagem de condenação. */
  achadosResumo?: string;
  contraditorio: Contraditorio;
  documentoPrimario?: DocumentoPrimario;
  fonte: FonteOficial;
};

const TERMOS_CONDENDACAO = [
  "culpado", "culpada", "condenado", "condenada", "desviou", "fraudou",
  "roubou", "corrupto", "corrupta", "criminoso", "criminosa",
];

export function contemLinguagemDeCondenacao(texto: string): string | null {
  const normalizado = texto.toLowerCase();
  return TERMOS_CONDENDACAO.find((t) => new RegExp(`\\b${t}\\b`).test(normalizado)) ?? null;
}

export function validarAuditoria(a: Auditoria): string[] {
  const p = problemasDaFonte(a.fonte);
  if (!a.id?.trim() || !a.numero?.trim()) p.push("auditoria sem id/número do processo ou relatório");
  if (!a.titulo?.trim() || !a.orgaoAuditado?.trim()) p.push("auditoria sem título/órgão auditado");
  if (!a.contraditorio?.status) p.push("auditoria sem campo de contraditório");

  if (a.documentoPrimario) {
    if (!urlOficial(a.documentoPrimario.url)) p.push("documento primário sem URL oficial");
    if (!dataIsoValida(a.documentoPrimario.data)) p.push("documento primário sem data válida");
  }
  if (a.gestor) {
    if (!a.documentoPrimario) p.push("gestor vinculado sem documento primário");
    if (!a.gestor.vinculoNoDocumento) p.push("gestor não nomeado no documento primário — vínculo recusado");
    if (!a.gestor.nome?.trim() || !a.gestor.cargo?.trim()) p.push("gestor sem nome/cargo");
  }
  if (a.status === "julgada" && !a.documentoPrimario) {
    p.push("status 'julgada' exige documento primário da decisão");
  }
  if (a.achadosResumo && a.status !== "julgada") {
    const termo = contemLinguagemDeCondenacao(a.achadosResumo);
    if (termo) p.push(`resumo usa linguagem de condenação ("${termo}") sem julgamento — auditoria não é condenação`);
  }
  if (a.contraditorio?.status === "apresentado" && !a.contraditorio.resumo?.trim() && !a.contraditorio.url) {
    p.push("contraditório 'apresentado' exige resumo ou URL da manifestação");
  }
  return p;
}

const ROTULO_STATUS: Record<StatusAuditoria, string> = {
  "em-andamento": "em andamento",
  "relatorio-publicado": "relatório publicado",
  "recomendacoes-em-monitoramento": "recomendações em monitoramento",
  encerrada: "encerrada",
  julgada: "julgada",
};

/** Rótulo público neutro; nunca transforma achado em acusação. */
export function rotuloPublicoAuditoria(a: Auditoria): string {
  const gestor = a.gestor ? ` Gestão citada no documento: ${a.gestor.nome} (${a.gestor.cargo}).` : "";
  const contraditorio =
    a.contraditorio.status === "apresentado"
      ? " Manifestação do auditado registrada."
      : a.contraditorio.status === "aguardando"
        ? " Manifestação do auditado ainda aguardada."
        : " Manifestação do auditado não localizada na fonte.";
  return (
    `Auditoria do ${a.orgaoAuditor} sobre ${a.orgaoAuditado} — status: ${ROTULO_STATUS[a.status]}.` +
    `${gestor}${contraditorio} Auditoria é fiscalização: achado não é condenação.`
  );
}

/**
 * Adaptador p/ JSON já coletado (e-Aud CGU ou pesquisa TCU). O formato de
 * entrada é o mínimo esperado; campo ausente vira rejeição contada, não
 * preenchimento inventado. Gestor só entra com vinculoNoDocumento explícito.
 */
export function parseAuditoriasJson(
  payload: unknown,
  orgaoAuditor: OrgaoAuditor,
  fonte: FonteOficial,
): { auditorias: Auditoria[]; rejeitadas: number } {
  const linhas = Array.isArray(payload) ? payload : [];
  const auditorias: Auditoria[] = [];
  let rejeitadas = 0;
  for (const linha of linhas) {
    const r = (linha ?? {}) as Record<string, any>;
    const auditoria: Auditoria = {
      id: String(r.id ?? ""),
      orgaoAuditor,
      numero: String(r.numero ?? r.numeroProcesso ?? r.numeroRelatorio ?? ""),
      titulo: textoLimpo(r.titulo) ?? "",
      orgaoAuditado: textoLimpo(r.orgaoAuditado ?? r.unidadeAuditada) ?? "",
      gestor: r.gestor
        ? {
            nome: textoLimpo(r.gestor.nome) ?? "",
            cargo: textoLimpo(r.gestor.cargo) ?? "",
            vinculoNoDocumento: r.gestor.vinculoNoDocumento === true,
          }
        : undefined,
      status: (r.status as StatusAuditoria) ?? "em-andamento",
      achadosResumo: textoLimpo(r.achadosResumo) ?? undefined,
      contraditorio: {
        status: r.contraditorio?.status ?? "nao-localizado",
        resumo: textoLimpo(r.contraditorio?.resumo) ?? undefined,
        url: typeof r.contraditorio?.url === "string" ? r.contraditorio.url : undefined,
      },
      documentoPrimario: r.documentoPrimario
        ? {
            titulo: textoLimpo(r.documentoPrimario.titulo) ?? "",
            url: String(r.documentoPrimario.url ?? ""),
            data: String(r.documentoPrimario.data ?? ""),
          }
        : undefined,
      fonte,
    };
    if (validarAuditoria(auditoria).length === 0) auditorias.push(auditoria);
    else rejeitadas += 1;
  }
  return { auditorias, rejeitadas };
}

export function montarAuditorias(auditorias: Auditoria[], filtroOrgao?: string) {
  const validas = auditorias.filter((a) => validarAuditoria(a).length === 0);
  const filtradas = filtroOrgao
    ? validas.filter((a) => a.orgaoAuditado.toLowerCase().includes(filtroOrgao.toLowerCase()))
    : validas;
  return {
    auditorias: filtradas.map((a) => ({ ...a, rotuloPublico: rotuloPublicoAuditoria(a) })),
    descartadasInvalidas: auditorias.length - validas.length,
    nota: "Auditoria é fiscalização do TCU/CGU. Achado, recomendação ou processo em andamento não é condenação; o status e o contraditório acompanham cada item.",
  };
}

export function createAuditoriasHandler(
  carregar: () => Auditoria[] | Promise<Auditoria[]>,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const orgao = typeof req.query.orgao === "string" ? req.query.orgao : undefined;
      res.json(montarAuditorias(await carregar(), orgao));
    } catch (error) {
      next(error);
    }
  };
}

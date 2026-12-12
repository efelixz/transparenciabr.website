/**
 * Lista 2 · Rodada 2 · Item 7 — Licitações da cidade (editais PNCP abertos).
 *
 * Reutiliza o modelo de contratos PNCP existente (server/postgres/pncp.ts):
 * mesmo padrão de validação com zod, identificador de controle conferido
 * contra órgão/ano/sequencial e URL pública do PNCP. Contratação usa o
 * marcador "-1-" no numeroControlePNCP (contrato usa "-2-").
 *
 * Guardas:
 * - vencedor SÓ quando há resultado publicado com fonte; situação
 *   "homologada" ou valor homologado sozinhos não nomeiam vencedor;
 * - valor/prazo/modalidade ausentes viram lacuna (null), nunca zero/estimativa;
 * - alerta é modelo + outbox local (canal interno, opt-in), sem envio externo;
 * - o loader recebe fetch e URL injetados: o endpoint exato da API de
 *   consulta do PNCP deve ser confirmado em staging antes de ligar (não
 *   afirmamos aqui um endpoint não verificado neste ambiente).
 */
import { z } from "zod";
import { dataIsoValida, urlHttpValida, type FonteDocumental } from "../../rodada2/fonte";

const contratacaoSchema = z.object({
  numeroControlePNCP: z.string().min(1),
  anoCompra: z.number().int().positive(),
  sequencialCompra: z.number().int().positive(),
  objetoCompra: z.string().min(1),
  modalidadeNome: z.string().nullable().optional(),
  valorTotalEstimado: z.number().finite().nonnegative().nullable().optional(),
  valorTotalHomologado: z.number().finite().nonnegative().nullable().optional(),
  dataPublicacaoPncp: z.string(),
  dataAberturaProposta: z.string().nullable().optional(),
  dataEncerramentoProposta: z.string().nullable().optional(),
  situacaoCompraNome: z.string().nullable().optional(),
  orgaoEntidade: z.object({ cnpj: z.string(), razaoSocial: z.string() }),
  unidadeOrgao: z
    .object({
      ufSigla: z.string(),
      municipioNome: z.string(),
      codigoIbge: z.union([z.string(), z.number()]).nullable().optional(),
    })
    .nullable()
    .optional(),
});

export interface ResultadoPublicado {
  fornecedorNome: string;
  /** CNPJ do fornecedor quando publicado; null = não consta no resultado. */
  fornecedorCnpj: string | null;
  valorHomologado: number | null;
  fonte: FonteDocumental;
}

export interface Licitacao {
  id: string;
  objeto: string;
  modalidade: string | null;
  valorEstimado: number | null;
  valorHomologado: number | null;
  dataPublicacao: string;
  aberturaPropostas: string | null;
  encerramentoPropostas: string | null;
  situacaoPublicada: string | null;
  orgao: string;
  orgaoCnpj: string;
  uf: string | null;
  municipioNome: string | null;
  municipioIbgeId: number | null;
  fonteUrl: string;
  vencedor: ResultadoPublicado | null;
  lacunas: string[];
}

function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

function dataOuNull(valor: string | null | undefined, campo: string, lacunas: string[]): string | null {
  if (!valor) {
    lacunas.push(`${campo} não publicado neste registro`);
    return null;
  }
  const raw = valor.slice(0, 10);
  if (!dataIsoValida(raw)) {
    lacunas.push(`${campo} publicado em formato inválido ("${valor}"): tratado como ausente`);
    return null;
  }
  return raw;
}

/** Erros fatais lançam (registro descartado); campos ausentes viram lacuna. */
export function parseContratacaoPncp(
  value: unknown,
  resultadoPublicado?: ResultadoPublicado | null,
): Licitacao {
  const record = contratacaoSchema.parse(value);
  const orgCnpj = somenteDigitos(record.orgaoEntidade.cnpj);
  const esperado = `${orgCnpj}-1-${String(record.sequencialCompra).padStart(6, "0")}/${record.anoCompra}`;
  if (record.numeroControlePNCP !== esperado) {
    throw new Error("Identificador PNCP da contratação diverge do órgão, ano ou sequencial");
  }
  const lacunas: string[] = [];
  const publicacao = dataOuNull(record.dataPublicacaoPncp, "data de publicação", lacunas);
  if (!publicacao) throw new Error("Contratação PNCP sem data de publicação válida");
  const ibgeBruto = record.unidadeOrgao?.codigoIbge;
  const ibge = ibgeBruto != null && /^\d{7}$/.test(String(ibgeBruto)) ? Number(ibgeBruto) : null;
  if (record.valorTotalEstimado == null) lacunas.push("valor estimado não publicado neste registro");
  if (!record.modalidadeNome) lacunas.push("modalidade não publicada neste registro");

  let vencedor: ResultadoPublicado | null = null;
  if (resultadoPublicado) {
    if (
      resultadoPublicado.fornecedorNome?.trim() &&
      urlHttpValida(resultadoPublicado.fonte?.url) &&
      resultadoPublicado.fonte?.tipo !== "noticia"
    ) {
      vencedor = resultadoPublicado;
    } else {
      lacunas.push("resultado informado sem fornecedor ou sem fonte oficial: vencedor não exibido");
    }
  } else {
    lacunas.push("vencedor só aparece quando o resultado é publicado; nenhum resultado consta nesta coleta");
  }

  return {
    id: record.numeroControlePNCP,
    objeto: record.objetoCompra,
    modalidade: record.modalidadeNome ?? null,
    valorEstimado: record.valorTotalEstimado ?? null,
    valorHomologado: record.valorTotalHomologado ?? null,
    dataPublicacao: publicacao,
    aberturaPropostas: dataOuNull(record.dataAberturaProposta, "abertura de propostas", lacunas),
    encerramentoPropostas: dataOuNull(record.dataEncerramentoProposta, "encerramento de propostas", lacunas),
    situacaoPublicada: record.situacaoCompraNome ?? null,
    orgao: record.orgaoEntidade.razaoSocial,
    orgaoCnpj: orgCnpj,
    uf: record.unidadeOrgao?.ufSigla?.toUpperCase() ?? null,
    municipioNome: record.unidadeOrgao?.municipioNome ?? null,
    municipioIbgeId: ibge,
    fonteUrl: `https://pncp.gov.br/app/editais/${orgCnpj}/${record.anoCompra}/${record.sequencialCompra}`,
    vencedor,
    lacunas,
  };
}

export type EstadoLicitacao = "aberta" | "encerrada" | "sem_prazo_publicado";

export function estadoLicitacao(licitacao: Licitacao, hoje: string): EstadoLicitacao {
  if (!dataIsoValida(hoje)) throw new Error("hoje deve ser AAAA-MM-DD válido");
  if (!licitacao.encerramentoPropostas) return "sem_prazo_publicado";
  return licitacao.encerramentoPropostas >= hoje ? "aberta" : "encerrada";
}

function normalizarTexto(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

export interface LicitacaoDaCidade {
  licitacao: Licitacao;
  /** "ibge" = código oficial casado; "nome" = nome+UF (mais fraco, rotulado). */
  correspondencia: "ibge" | "nome";
}

export function filtrarLicitacoesDaCidade(
  licitacoes: Licitacao[],
  cidade: { uf: string; municipioIbgeId?: number | null; municipioNome?: string | null },
): LicitacaoDaCidade[] {
  const uf = cidade.uf.toUpperCase();
  const resultado: LicitacaoDaCidade[] = [];
  for (const licitacao of licitacoes) {
    if (licitacao.uf !== uf) continue;
    if (cidade.municipioIbgeId != null && licitacao.municipioIbgeId === cidade.municipioIbgeId) {
      resultado.push({ licitacao, correspondencia: "ibge" });
    } else if (
      licitacao.municipioIbgeId == null &&
      cidade.municipioNome &&
      licitacao.municipioNome &&
      normalizarTexto(licitacao.municipioNome) === normalizarTexto(cidade.municipioNome)
    ) {
      resultado.push({ licitacao, correspondencia: "nome" });
    }
  }
  return resultado;
}

const paginaSchema = z.object({ data: z.array(z.unknown()) });

/**
 * Loader com fetch/URL injetados (testável, sem rede nos testes).
 * Registros inválidos são contados e descartados, nunca corrigidos.
 */
export async function carregarLicitacoesPncp(deps: {
  fetchJson: (url: string) => Promise<unknown>;
  url: string;
  resultadosPorId?: Map<string, ResultadoPublicado>;
}): Promise<{ licitacoes: Licitacao[]; descartados: number }> {
  const pagina = paginaSchema.parse(await deps.fetchJson(deps.url));
  const licitacoes: Licitacao[] = [];
  let descartados = 0;
  for (const item of pagina.data) {
    try {
      const id = (item as { numeroControlePNCP?: string })?.numeroControlePNCP;
      licitacoes.push(parseContratacaoPncp(item, id ? deps.resultadosPorId?.get(id) : null));
    } catch {
      descartados += 1;
    }
  }
  return { licitacoes, descartados };
}

// --- Alerta local (modelo + outbox, sem envio externo) ---

export interface AssinaturaLicitacao {
  id: string;
  usuarioId: string;
  uf: string;
  municipioIbgeId: number;
  palavraChave?: string | null;
  canal: "interno";
  status: "ativa" | "pausada" | "cancelada";
  optInEm: string;
}

export interface AlertaLicitacaoOutbox {
  id: string;
  usuarioId: string;
  assinaturaId: string;
  licitacaoId: string;
  titulo: string;
  fonteUrl: string;
  status: "pendente-interna";
  envioExterno: "nenhum";
  chaveDeduplicacao: string;
  criadaEm: string;
}

export function gerarAlertasLicitacoes(entrada: {
  assinaturas: AssinaturaLicitacao[];
  licitacoes: Licitacao[];
  hoje: string;
  existentes?: AlertaLicitacaoOutbox[];
}): AlertaLicitacaoOutbox[] {
  const jaExistem = new Set((entrada.existentes ?? []).map((a) => a.chaveDeduplicacao));
  const novos: AlertaLicitacaoOutbox[] = [];
  for (const assinatura of entrada.assinaturas) {
    if (assinatura.status !== "ativa" || !dataIsoValida(assinatura.optInEm?.slice(0, 10))) continue;
    const daCidade = filtrarLicitacoesDaCidade(entrada.licitacoes, {
      uf: assinatura.uf,
      municipioIbgeId: assinatura.municipioIbgeId,
    });
    for (const { licitacao } of daCidade) {
      if (estadoLicitacao(licitacao, entrada.hoje) !== "aberta") continue;
      if (
        assinatura.palavraChave &&
        !normalizarTexto(licitacao.objeto).includes(normalizarTexto(assinatura.palavraChave))
      ) {
        continue;
      }
      const chave = `${assinatura.usuarioId}|licitacao:${licitacao.id}`;
      if (jaExistem.has(chave)) continue;
      jaExistem.add(chave);
      novos.push({
        id: `alerta-${chave}`,
        usuarioId: assinatura.usuarioId,
        assinaturaId: assinatura.id,
        licitacaoId: licitacao.id,
        titulo: `Edital aberto na sua cidade: ${licitacao.objeto}`,
        fonteUrl: licitacao.fonteUrl,
        status: "pendente-interna",
        envioExterno: "nenhum",
        chaveDeduplicacao: chave,
        criadaEm: entrada.hoje,
      });
    }
  }
  return novos;
}

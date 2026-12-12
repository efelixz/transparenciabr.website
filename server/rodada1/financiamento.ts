import type { DonationDonorKind, DonationSummary } from "../postgres/tseDonations";

/**
 * Rodada 1 · item 5 — Quem financia quem (doações TSE existentes).
 *
 * Entrada: DonationSummary já produzido por server/postgres/tseDonations.ts
 * (agregação da prestação de contas do TSE, um resumo por eleição), com
 * extensão opcional de hash do doador quando o importador passar a
 * persistir o hash que ele já calcula internamente.
 *
 * Privacidade (anti-vazamento):
 * - Documento do doador (CPF/CNPJ) NUNCA sai daqui: campos com esse nome
 *   são removidos de qualquer entrada, e nome que seja só documento
 *   formatado é substituído por rótulo genérico.
 * - Identificação estável do doador é só hash (truncado na exibição) +
 *   tipo PF/PJ/não identificado. Nome é o declarado ao TSE (dado público
 *   da prestação de contas), exibido como na ficha atual.
 * - Vínculo doador ↔ político/empresa só existe com verificação explícita
 *   injetada (fonte https + flag). Nome parecido não cria vínculo.
 *
 * Honestidade:
 * - byDonorKind ausente numa eleição = não coletado naquela edição do
 *   arquivo; o total PF/PJ vira parcial, nunca zero presumido.
 * - Top 10 é recorte das maiores fontes, não a lista completa.
 * - Inclui recursos estimáveis, como na fonte.
 */

export interface DoadorTopEntrada {
  donor?: string;
  amount?: number; // reais, como em DonationSummary.sumarioTop10
  amountCents?: number;
  donorKind?: DonationDonorKind;
  donorHash?: string;
  // Campos perigosos podem vir de payloads antigos; são removidos.
  [chave: string]: unknown;
}

export interface FinanciamentoEntrada extends Omit<DonationSummary, "sumarioTop10"> {
  sumarioTop10: DoadorTopEntrada[];
  sourceUrl?: string | null;
}

export interface VinculoVerificado {
  slug: string;
  rotulo: string;
  verificado: true;
  fonteUrl: string;
}

export interface DoadorTop {
  nomeDeclarado: string;
  tipo: DonationDonorKind;
  totalCents: number;
  eleicoes: number[];
  /** Hash truncado para exibição (12 hex) ou null quando a base não o tem. */
  hashExibicao: string | null;
  vinculo: VinculoVerificado | null;
}

export interface FinanciamentoResumo {
  eleicoes: number[];
  totalDeclaradoCents: number;
  porTipoDoador: Array<{
    tipo: DonationDonorKind;
    rotulo: string;
    totalCents: number;
    receiptCount: number;
    /** Participação no total geral (inclui não identificado). */
    percentualDoTotal: number | null;
  }>;
  /** true quando alguma eleição não tem byDonorKind (PF/PJ parcial). */
  porTipoParcial: boolean;
  topDoadores: DoadorTop[];
  lacunas: string[];
  limitacoes: string[];
}

const ROTULOS: Record<DonationDonorKind, string> = {
  pessoaFisica: "Pessoas físicas",
  pessoaJuridica: "Pessoas jurídicas (empresas)",
  naoIdentificado: "Tipo não identificável pelo documento na fonte",
};

const CHAVE_DOCUMENTO = /cpf|cnpj|documento|doc_doador|nr_cpf/i;
const SO_DOCUMENTO = /^[\d.\-/ ]{11,18}$/;

export function nomeSeguro(nome: unknown): string {
  if (typeof nome !== "string" || !nome.trim()) return "Doador não informado pelo TSE";
  const limpo = nome.trim();
  const digitos = limpo.replace(/\D/g, "");
  if (SO_DOCUMENTO.test(limpo) && (digitos.length === 11 || digitos.length === 14)) {
    return "Doador identificado só por hash/tipo (documento não exibido)";
  }
  return limpo;
}

function hashSeguro(hash: unknown): string | null {
  return typeof hash === "string" && /^[a-f0-9]{64}$/i.test(hash) ? hash.toLowerCase() : null;
}

/** Remove recursivamente qualquer campo de documento de um payload. */
export function removerDocumentos<T>(valor: T): T {
  if (Array.isArray(valor)) return valor.map((item) => removerDocumentos(item)) as T;
  if (valor && typeof valor === "object") {
    const saida: Record<string, unknown> = {};
    for (const [chave, item] of Object.entries(valor as Record<string, unknown>)) {
      if (CHAVE_DOCUMENTO.test(chave)) continue;
      saida[chave] = removerDocumentos(item);
    }
    return saida as T;
  }
  return valor;
}

export function buildFinanciamentoResumo(
  entradas: FinanciamentoEntrada[],
  opcoes: {
    /** Chave: hash completo do doador OU nome declarado exato. Só entra com verificado+fonte. */
    vinculosVerificados?: Record<string, VinculoVerificado>;
    limiteTop?: number;
  } = {},
): FinanciamentoResumo {
  const lacunas: string[] = [];
  const limitacoes = [
    "Receitas declaradas na prestação de contas ao TSE, incluindo recursos financeiros e estimáveis.",
    "A lista de maiores doadores é um recorte (até 10 por eleição na fonte), não a relação completa de receitas.",
    "Documento do doador (CPF/CNPJ) não é exibido; identificação estável é só hash e tipo PF/PJ.",
  ];

  const porAno = new Map<number, FinanciamentoEntrada>();
  for (const entrada of entradas) {
    if (!Number.isInteger(entrada.electionYear)) continue;
    const atual = porAno.get(entrada.electionYear);
    if (!atual || (entrada.sourceGeneratedAt ?? "") > (atual.sourceGeneratedAt ?? "")) {
      porAno.set(entrada.electionYear, entrada);
    }
  }
  const resumos = [...porAno.values()].sort((a, b) => a.electionYear - b.electionYear);
  const eleicoes = resumos.map((r) => r.electionYear);
  const total = resumos.reduce((soma, r) => soma + r.totalCents, 0);
  if (!Number.isSafeInteger(total)) throw new Error("Total de doações acima do limite seguro");

  const tipos = new Map<DonationDonorKind, { totalCents: number; receiptCount: number }>();
  let porTipoParcial = false;
  for (const resumo of resumos) {
    if (!resumo.byDonorKind?.length) {
      porTipoParcial = true;
      lacunas.push(
        `Eleição de ${resumo.electionYear} sem separação PF/PJ coletada; o total por tipo não inclui esse ano e não deve ser lido como zero.`,
      );
      continue;
    }
    for (const bucket of resumo.byDonorKind) {
      const atual = tipos.get(bucket.kind) ?? { totalCents: 0, receiptCount: 0 };
      atual.totalCents += bucket.totalCents;
      atual.receiptCount += bucket.receiptCount;
      tipos.set(bucket.kind, atual);
    }
  }
  const totalPorTipo = [...tipos.values()].reduce((soma, b) => soma + b.totalCents, 0);

  const doadores = new Map<string, DoadorTop & { hashCompleto: string | null }>();
  for (const resumo of resumos) {
    for (const bruto of resumo.sumarioTop10 ?? []) {
      const limpo = removerDocumentos(bruto);
      const nome = nomeSeguro(limpo.donor);
      const tipo: DonationDonorKind = limpo.donorKind ?? "naoIdentificado";
      const hash = hashSeguro(limpo.donorHash);
      const cents =
        typeof limpo.amountCents === "number" && Number.isSafeInteger(limpo.amountCents)
          ? limpo.amountCents
          : typeof limpo.amount === "number" && Number.isFinite(limpo.amount)
            ? Math.round(limpo.amount * 100)
            : null;
      if (cents === null) continue;
      const chave = hash ?? `nome:${nome.toLowerCase()}:${tipo}`;
      const atual = doadores.get(chave) ?? {
        nomeDeclarado: nome,
        tipo,
        totalCents: 0,
        eleicoes: [],
        hashExibicao: hash ? hash.slice(0, 12) : null,
        hashCompleto: hash,
        vinculo: null,
      };
      atual.totalCents += cents;
      if (!atual.eleicoes.includes(resumo.electionYear)) atual.eleicoes.push(resumo.electionYear);
      doadores.set(chave, atual);
    }
  }

  const vinculos = opcoes.vinculosVerificados ?? {};
  const topDoadores = [...doadores.values()]
    .sort((a, b) => b.totalCents - a.totalCents || a.nomeDeclarado.localeCompare(b.nomeDeclarado))
    .slice(0, opcoes.limiteTop ?? 10)
    .map(({ hashCompleto, ...doador }) => {
      const candidato =
        (hashCompleto ? vinculos[hashCompleto] : undefined) ?? vinculos[doador.nomeDeclarado];
      const vinculo =
        candidato?.verificado === true && /^https:\/\//.test(candidato.fonteUrl) && candidato.slug
          ? candidato
          : null;
      return { ...doador, vinculo };
    });

  if (!resumos.length) {
    lacunas.push("Nenhuma prestação de contas do TSE importada para este perfil; ausência de dado não significa receita zero.");
  }
  if (resumos.some((r) => r.missingDonorNameCount > 0)) {
    lacunas.push("Há itens de receita sem identificação nominal do doador na fonte oficial.");
  }
  if (topDoadores.some((d) => !d.hashExibicao)) {
    lacunas.push("A base atual não persiste o hash do doador no top 10; a agregação entre eleições usa nome declarado + tipo e pode juntar homônimos.");
  }

  return {
    eleicoes,
    totalDeclaradoCents: total,
    porTipoDoador: (Object.keys(ROTULOS) as DonationDonorKind[])
      .filter((tipo) => tipos.has(tipo))
      .map((tipo) => ({
        tipo,
        rotulo: ROTULOS[tipo],
        totalCents: tipos.get(tipo)!.totalCents,
        receiptCount: tipos.get(tipo)!.receiptCount,
        percentualDoTotal:
          totalPorTipo > 0 ? Math.round((tipos.get(tipo)!.totalCents / totalPorTipo) * 1000) / 10 : null,
      })),
    porTipoParcial,
    topDoadores,
    lacunas,
    limitacoes,
  };
}

/**
 * Lista 2 · Rodada 2 · Item 8 — Diário Oficial traduzido.
 *
 * Guardas:
 * - fato e interpretação são campos separados: o fato é o ato publicado
 *   (órgão, tipo, número, data, título, link oficial); o resumo em linguagem
 *   simples é gerado por REGRAS determinísticas (templates por tipo de ato,
 *   só com campos estruturados presentes) e rotulado como interpretação;
 * - resumo nunca é fonte: toda saída carrega o link oficial e o aviso;
 * - sem os campos estruturados do tipo de ato, não há resumo específico —
 *   lacuna explícita em vez de "traduzir" texto livre por chute;
 * - publicação sem URL oficial válida ou com fonte que não seja oficial é
 *   rejeitada na coleta (notícia não entra como Diário Oficial).
 */
import { dataIsoValida, errosDaFonte, type FonteDocumental } from "../../rodada2/fonte";

export type TipoAto =
  | "lei" | "decreto" | "portaria" | "nomeacao" | "exoneracao"
  | "licitacao" | "contrato" | "outro";

export interface PublicacaoDiario {
  id: string;
  orgao: string;
  tipoAto: TipoAto;
  numero: string | null;
  dataPublicacao: string;
  titulo: string;
  /** Trecho do texto oficial, como publicado (não resumido). */
  textoOficial: string | null;
  fonte: FonteDocumental;
  /** Campos estruturados extraídos do ato, quando constam. */
  campos?: {
    pessoa?: string | null;
    cargo?: string | null;
    valor?: number | null;
    objeto?: string | null;
    dataEfeito?: string | null;
  };
}

export const ROTULO_INTERPRETACAO =
  "Interpretação automática por regras, em linguagem simples — não é a fonte. Vale o texto oficial no link.";

export interface PublicacaoTraduzida {
  fato: {
    id: string;
    orgao: string;
    tipoAto: TipoAto;
    numero: string | null;
    dataPublicacao: string;
    titulo: string;
    textoOficial: string | null;
    fonteNome: string;
    fonteUrl: string;
  };
  interpretacao: {
    rotulo: string;
    /** null quando faltam campos estruturados: lacuna, não chute. */
    resumoSimples: string | null;
    regrasAplicadas: string[];
    lacuna: string | null;
  };
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function resumirPorRegras(pub: PublicacaoDiario): { resumo: string | null; regras: string[]; lacuna: string | null } {
  const c = pub.campos ?? {};
  const regras: string[] = [`template:${pub.tipoAto}`];
  switch (pub.tipoAto) {
    case "nomeacao":
      if (c.pessoa && c.cargo) {
        return { resumo: `${c.pessoa} foi nomeado(a) para o cargo de ${c.cargo} em ${pub.orgao}.`, regras, lacuna: null };
      }
      return { resumo: null, regras, lacuna: "Ato de nomeação sem pessoa/cargo estruturados nesta coleta: leia o texto oficial." };
    case "exoneracao":
      if (c.pessoa && c.cargo) {
        return { resumo: `${c.pessoa} foi exonerado(a) do cargo de ${c.cargo} em ${pub.orgao}.`, regras, lacuna: null };
      }
      return { resumo: null, regras, lacuna: "Ato de exoneração sem pessoa/cargo estruturados nesta coleta: leia o texto oficial." };
    case "licitacao":
      if (c.objeto) {
        const valor = c.valor != null ? ` Valor publicado: ${BRL.format(c.valor)}.` : " Valor não estruturado nesta coleta.";
        return { resumo: `${pub.orgao} publicou uma licitação para: ${c.objeto}.${valor}`, regras, lacuna: null };
      }
      return { resumo: null, regras, lacuna: "Licitação sem objeto estruturado nesta coleta: leia o edital oficial." };
    case "contrato":
      if (c.objeto) {
        const valor = c.valor != null ? ` Valor publicado: ${BRL.format(c.valor)}.` : " Valor não estruturado nesta coleta.";
        return { resumo: `${pub.orgao} publicou um contrato sobre: ${c.objeto}.${valor}`, regras, lacuna: null };
      }
      return { resumo: null, regras, lacuna: "Contrato sem objeto estruturado nesta coleta: leia o texto oficial." };
    case "lei":
    case "decreto":
    case "portaria": {
      const efeito = c.dataEfeito && dataIsoValida(c.dataEfeito)
        ? ` Data de efeito estruturada na coleta: ${c.dataEfeito} (confirme no texto oficial; vigência não é presumida aqui).`
        : " A data em que passa a valer deve ser conferida no texto oficial — não presumimos vigência.";
      return {
        resumo: `${pub.orgao} publicou ${pub.tipoAto}${pub.numero ? ` nº ${pub.numero}` : ""}: ${pub.titulo}.${efeito}`,
        regras,
        lacuna: null,
      };
    }
    default:
      return { resumo: null, regras, lacuna: "Tipo de ato sem regra de tradução: exibimos só o fato e o link oficial." };
  }
}

export function errosDaPublicacao(pub: Partial<PublicacaoDiario> | null | undefined): string[] {
  if (!pub) return ["publicação ausente"];
  const erros: string[] = [];
  if (!pub.id?.trim()) erros.push("id ausente");
  if (!pub.orgao?.trim()) erros.push("órgão ausente");
  if (!pub.titulo?.trim()) erros.push("título ausente");
  if (!dataIsoValida(pub.dataPublicacao)) erros.push("dataPublicacao deve ser AAAA-MM-DD válida");
  erros.push(...errosDaFonte(pub.fonte, "fonte da publicação"));
  if (pub.fonte && pub.fonte.tipo !== "oficial") {
    erros.push("Diário Oficial exige fonte oficial: notícia/documento não oficial não entra como publicação oficial");
  }
  return erros;
}

export function traduzirPublicacao(pub: PublicacaoDiario): PublicacaoTraduzida {
  const erros = errosDaPublicacao(pub);
  if (erros.length) throw new Error(`Publicação inválida: ${erros.join("; ")}`);
  const { resumo, regras, lacuna } = resumirPorRegras(pub);
  return {
    fato: {
      id: pub.id,
      orgao: pub.orgao,
      tipoAto: pub.tipoAto,
      numero: pub.numero,
      dataPublicacao: pub.dataPublicacao,
      titulo: pub.titulo,
      textoOficial: pub.textoOficial,
      fonteNome: pub.fonte.nome,
      fonteUrl: pub.fonte.url,
    },
    interpretacao: { rotulo: ROTULO_INTERPRETACAO, resumoSimples: resumo, regrasAplicadas: regras, lacuna },
  };
}

/** Coletor/parser de lote: inválidas são rejeitadas com motivos, nunca corrigidas. */
export function coletarPublicacoes(entrada: unknown): {
  publicacoes: PublicacaoTraduzida[];
  rejeitadas: { id: string; motivos: string[] }[];
} {
  if (!Array.isArray(entrada)) throw new Error("Lote do Diário Oficial deve ser uma lista de publicações");
  const publicacoes: PublicacaoTraduzida[] = [];
  const rejeitadas: { id: string; motivos: string[] }[] = [];
  const vistos = new Set<string>();
  for (const item of entrada as Partial<PublicacaoDiario>[]) {
    const motivos = errosDaPublicacao(item);
    if (!motivos.length && vistos.has(item.id!)) motivos.push("publicação duplicada neste lote");
    if (motivos.length) {
      rejeitadas.push({ id: item?.id ?? "(sem id)", motivos });
    } else {
      vistos.add(item.id!);
      publicacoes.push(traduzirPublicacao(item as PublicacaoDiario));
    }
  }
  publicacoes.sort((a, b) => b.fato.dataPublicacao.localeCompare(a.fato.dataPublicacao));
  return { publicacoes, rejeitadas };
}

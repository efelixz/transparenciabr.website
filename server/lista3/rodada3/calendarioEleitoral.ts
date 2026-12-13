/**
 * Lista 3 · Rodada 3 · Item 12 — Calendário eleitoral personalizado (TSE).
 *
 * Guardas:
 * - prazo/documento/data só com fonte oficial da Justiça Eleitoral
 *   (domínio .jus.br); data sem fonte oficial NÃO é afirmada — vira lacuna
 *   em "sem data confirmada", fora da lista datada;
 * - personalização é só por UF/município (informação pública do lugar);
 *   título de eleitor, CPF, nome ou qualquer dado pessoal são RECUSADOS —
 *   nada disso é coletado, guardado ou repassado;
 * - local de votação: apenas orientação de como consultar no canal oficial
 *   do TSE/TRE (o portal não consulta nem conhece o local de ninguém).
 */
import { z } from "zod";
import { dataIsoValida, urlHttpValida, type FonteDocumental } from "../../rodada2/fonte";

export type TipoEventoEleitoral = "prazo" | "documento" | "votacao" | "outro";

export interface EventoEleitoral {
  id: string;
  titulo: string;
  tipo: TipoEventoEleitoral;
  /** Null = data não confirmada em fonte oficial; nunca presumida. */
  data: string | null;
  descricao: string;
  documentosNecessarios: string[];
  uf: string | null;
  fonte: FonteDocumental;
  lacunas: string[];
}

const eventoSchema = z.object({
  id: z.string().min(1),
  titulo: z.string().min(1),
  tipo: z.enum(["prazo", "documento", "votacao", "outro"]),
  data: z.string().nullable().optional(),
  descricao: z.string().min(1),
  documentosNecessarios: z.array(z.string()).default([]),
  uf: z.string().nullable().optional(),
  fonte: z.object({
    nome: z.string().min(1),
    url: z.string().min(1),
    tipo: z.enum(["oficial", "documento_publico", "noticia"]),
    publicadoEm: z.string().nullable().optional(),
    coletadoEm: z.string().min(1),
  }),
});

function hostJusticaEleitoral(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "jus.br" || host.endsWith(".jus.br");
  } catch {
    return false;
  }
}

export function parseEventoEleitoral(value: unknown): EventoEleitoral {
  const record = eventoSchema.parse(value);
  if (record.fonte.tipo !== "oficial" || !urlHttpValida(record.fonte.url) || !hostJusticaEleitoral(record.fonte.url)) {
    throw new Error("Evento eleitoral sem fonte oficial da Justiça Eleitoral (.jus.br) não é exibido");
  }
  const lacunas: string[] = [];
  let data: string | null = null;
  if (record.data && dataIsoValida(record.data)) {
    data = record.data;
  } else {
    lacunas.push("data não confirmada em fonte oficial do TSE/TRE: não afirmamos prazo aqui");
  }
  const uf = record.uf?.toUpperCase() ?? null;
  return {
    ...record,
    data,
    uf: uf && /^[A-Z]{2}$/.test(uf) ? uf : null,
    fonte: { ...record.fonte, publicadoEm: record.fonte.publicadoEm ?? null },
    lacunas,
  };
}

export function montarCalendarioEleitoral(
  eventos: EventoEleitoral[],
  opcoes: { hoje: string; uf?: string | null },
) {
  if (!dataIsoValida(opcoes.hoje)) throw new Error("hoje deve ser AAAA-MM-DD válido");
  const doLugar = eventos.filter(
    (evento) => !opcoes.uf || evento.uf === null || evento.uf === opcoes.uf.toUpperCase(),
  );
  const datados = doLugar
    .filter((evento): evento is EventoEleitoral & { data: string } => evento.data !== null)
    .sort((a, b) => a.data.localeCompare(b.data));
  const documentos = [...new Set(datados.flatMap((evento) => evento.documentosNecessarios))];
  return {
    proximos: datados.filter((evento) => evento.data >= opcoes.hoje),
    passados: datados.filter((evento) => evento.data < opcoes.hoje),
    semDataConfirmada: doLugar.filter((evento) => evento.data === null),
    documentosCitadosNasFontes: documentos,
    aviso:
      "Prazos e documentos valem somente como publicados pelo TSE/TRE na fonte citada. Confira sempre no site oficial antes de agir; este calendário não substitui a Justiça Eleitoral.",
    lacuna: doLugar.length
      ? null
      : "Nenhum evento do calendário eleitoral oficial coletado nesta base ainda. Confira os prazos no site do TSE.",
  };
}

const CAMPOS_PESSOAIS = ["tituloEleitor", "titulo_de_eleitor", "cpf", "nome", "nomeCompleto", "dataNascimento", "zona", "secao"];

/**
 * Orientação de local de votação sem coletar dado pessoal: aceita só UF e
 * nome do município (lugar, não pessoa) e recusa qualquer campo pessoal.
 */
export function orientacaoLocalVotacao(entrada: Record<string, unknown>) {
  const pessoais = CAMPOS_PESSOAIS.filter((campo) => entrada[campo] != null && entrada[campo] !== "");
  if (pessoais.length) {
    throw new Error(
      `Não coletamos dado pessoal para isso (campo recusado: ${pessoais.join(", ")}). Consulte seu local de votação direto no canal oficial do TSE/TRE.`,
    );
  }
  const uf = typeof entrada.uf === "string" ? entrada.uf.toUpperCase() : null;
  if (uf !== null && !/^[A-Z]{2}$/.test(uf)) throw new Error("UF inválida");
  const municipio = typeof entrada.municipio === "string" ? entrada.municipio.trim().slice(0, 120) : null;
  return {
    uf,
    municipio: municipio || null,
    passos: [
      "Acesse o site oficial do TSE (tse.jus.br) e procure o serviço de consulta ao local de votação, ou use o aplicativo oficial e-Título.",
      "A consulta do seu local é feita por você, direto na Justiça Eleitoral — este portal não pede seu título de eleitor nem guarda dado pessoal.",
      uf
        ? `Para prazos e serviços do seu estado, o canal oficial é o TRE-${uf} (site em domínio .jus.br).`
        : "Para prazos e serviços do seu estado, o canal oficial é o TRE da sua UF (site em domínio .jus.br).",
      "Leve um documento oficial com foto no dia da votação, conforme a orientação vigente do TSE citada no calendário acima.",
    ],
    fonteOficial: { nome: "Tribunal Superior Eleitoral (TSE)", url: "https://www.tse.jus.br" },
    lacuna:
      "Não exibimos o local de votação de ninguém: essa informação é pessoal e só a Justiça Eleitoral a fornece, no canal oficial.",
  };
}

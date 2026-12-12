import type {
  CuratedScandalDossier,
  ScandalPersonStatus,
} from "@shared/api";

/**
 * Gate editorial de dossiê de escândalo.
 *
 * Monitoramento não é acusação e manchete nunca promove item a dossiê.
 * Um dossiê só está pronto para "dossiê confirmado" quando TODOS os itens
 * abaixo passam; caso contrário continua em monitoramento/em curadoria,
 * com as lacunas listadas explicitamente.
 */

export const PRESUNCAO_INOCENCIA_DOSSIE =
  "Presunção de inocência: ser citado, investigado, indiciado ou denunciado " +
  "não significa culpa. Só há condenação quando uma decisão judicial assim " +
  "o declarar, e decisões podem ser revistas em recurso ou anuladas.";

export const PERSON_STATUS_LABELS: Record<ScandalPersonStatus, string> = {
  citado: "Citado — sem confirmação de envolvimento",
  investigado: "Investigado — sem conclusão",
  indiciado: "Indiciado pela polícia — sem denúncia/julgamento",
  denunciado: "Denunciado pelo Ministério Público — sem julgamento",
  reu: "Réu — denúncia recebida, sem julgamento",
  condenado: "Condenação registrada em decisão judicial",
  absolvido: "Absolvido em decisão judicial",
  anulado: "Decisão/condenação anulada pelo Judiciário",
  arquivado: "Arquivado",
  nao_informado: "Status não informado na fonte",
};

const ACCUSATORY_STATUSES: ScandalPersonStatus[] = [
  "investigado",
  "indiciado",
  "denunciado",
  "reu",
  "condenado",
];

function isIsoDate(value: string | null | undefined): boolean {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export interface DossierReadiness {
  ready: boolean;
  /** Lacunas que impedem "dossiê confirmado" (vazio = pronto). */
  missing: string[];
}

/**
 * Avalia se um dossiê curado pode sair de monitoramento/em curadoria.
 * Não promove nada sozinho: apenas reporta o que falta.
 */
export function evaluateDossierReadiness(
  dossier: CuratedScandalDossier,
): DossierReadiness {
  const missing: string[] = [];
  const primaryDocs = dossier.documentos.filter((doc) => doc.primario);
  const primaryById = new Map(primaryDocs.map((doc) => [doc.id, doc]));
  const allDocIds = new Set(dossier.documentos.map((doc) => doc.id));

  if (primaryDocs.length === 0) {
    missing.push("nenhum documento primário oficial vinculado");
  }
  for (const doc of dossier.documentos) {
    if (!isHttpUrl(doc.url)) missing.push(`documento ${doc.id} sem URL válida`);
    if (!isIsoDate(doc.data)) missing.push(`documento ${doc.id} sem data do fato`);
    if (!isIsoDate(doc.dataColeta)) missing.push(`documento ${doc.id} sem data de coleta`);
    if (!doc.sustenta?.trim()) missing.push(`documento ${doc.id} sem registro do que sustenta`);
  }

  if (!dossier.presuncaoInocencia?.trim()) {
    missing.push("presunção de inocência não registrada");
  }

  for (const event of dossier.linhaDoTempo) {
    if (!isIsoDate(event.data)) {
      missing.push(`marco "${event.titulo}" sem data`);
    }
    if (!allDocIds.has(event.documentId)) {
      missing.push(`marco "${event.titulo}" sem documento vinculado`);
    }
  }

  const contradictoryFor = new Set(
    dossier.contraditorio.map((item) => item.referenteA.trim().toLowerCase()),
  );

  for (const person of dossier.pessoas) {
    const linkedPrimary = person.documentIds.filter((id) => primaryById.has(id));
    if (ACCUSATORY_STATUSES.includes(person.status) && linkedPrimary.length === 0) {
      missing.push(
        `${person.nome}: status "${person.status}" sem documento primário que o sustente`,
      );
    }
    // Status forte exige documento primário do tipo certo: notícia de que
    // houve denúncia/indiciamento não substitui a peça/relatório oficial.
    const requiredDocTypes: Partial<Record<ScandalPersonStatus, string[]>> = {
      indiciado: ["relatorio_policial", "nota_oficial"],
      // Decisão de prisão cautelar não prova denúncia: exige a peça do MP.
      denunciado: ["denuncia"],
      reu: ["decisao_judicial"],
      condenado: ["decisao_judicial"],
      absolvido: ["decisao_judicial"],
      anulado: ["decisao_judicial"],
    };
    const required = requiredDocTypes[person.status];
    if (required) {
      const hasRequired = linkedPrimary.some((id) =>
        required.includes(primaryById.get(id)?.tipo ?? ""),
      );
      if (!hasRequired) {
        missing.push(
          `${person.nome}: status "${person.status}" sem documento primário do tipo ${required.join("/")}`,
        );
      }
    }
    if (
      ACCUSATORY_STATUSES.includes(person.status) &&
      !contradictoryFor.has(person.nome.trim().toLowerCase())
    ) {
      missing.push(`${person.nome}: contraditório/resposta ou tentativa de contato não registrado`);
    }
  }

  const { revisao } = dossier;
  if (!revisao.autor || !isIsoDate(revisao.autorData)) {
    missing.push("autoria da curadoria não assinada/datada");
  }
  if (!revisao.revisor || !isIsoDate(revisao.revisorData)) {
    missing.push("revisão dupla pendente: segundo revisor não assinou");
  } else if (
    revisao.autor &&
    revisao.revisor.trim().toLowerCase() === revisao.autor.trim().toLowerCase()
  ) {
    missing.push("revisão dupla inválida: quem monta não pode aprovar o próprio dossiê");
  }
  const unchecked = Object.entries(revisao.itens)
    .filter(([, ok]) => !ok)
    .map(([item]) => item);
  if (unchecked.length > 0) {
    missing.push(`checklist de revisão incompleto: ${unchecked.join(", ")}`);
  }

  return { ready: missing.length === 0, missing };
}

/**
 * Um dossiê só pode ser rotulado "dossiê confirmado"/publicável se o gate
 * passar. Usar antes de qualquer promoção editorial ou exposição pública.
 */
export function assertDossierPublishable(dossier: CuratedScandalDossier): void {
  const { ready, missing } = evaluateDossierReadiness(dossier);
  if (!ready) {
    throw new Error(
      `Dossiê ${dossier.id} não pode ser publicado como confirmado: ${missing.join("; ")}`,
    );
  }
  if (dossier.reviewStatus !== "dossie_confirmado" || !dossier.publicavelComoDossie) {
    throw new Error(
      `Dossiê ${dossier.id} passou no gate mas não foi promovido editorialmente ` +
        `(reviewStatus=${dossier.reviewStatus}).`,
    );
  }
}

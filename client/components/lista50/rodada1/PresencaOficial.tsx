import type { ResumoPresenca } from "./contratos";

/**
 * Item 8 — presença oficial. Percentual só aparece quando o servidor
 * calculou com denominador oficial; falta nunca é inferida.
 */
export default function PresencaOficial({ resumo }: { resumo: ResumoPresenca }) {
  return (
    <section aria-label="Presença oficial" className="space-y-2 text-sm">
      <h3 className="font-semibold">Presença registrada oficialmente</h3>
      <p>
        {resumo.presencasRegistradas.toLocaleString("pt-BR")} presença(s) registrada(s) pela
        casa legislativa
        {resumo.percentualPresenca != null
          ? ` — ${resumo.percentualPresenca.toLocaleString("pt-BR")}% das sessões elegíveis oficiais do período`
          : ""}
        .
      </p>
      {resumo.ausenciasRegistradas != null ? (
        <p>
          Ausências registradas oficialmente:{" "}
          {resumo.ausenciasRegistradas.toLocaleString("pt-BR")}
          {resumo.ausenciasJustificadas != null
            ? ` (${resumo.ausenciasJustificadas.toLocaleString("pt-BR")} justificada(s))`
            : ""}
          .
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">{resumo.nota}</p>
      {resumo.lacunas.map((lacuna) => (
        <p key={lacuna.codigo} className="text-xs text-muted-foreground">
          {lacuna.descricao}
        </p>
      ))}
    </section>
  );
}

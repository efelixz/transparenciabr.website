import { safeHref } from "@shared/safe-url";
/** Lista 2 · Rodada 2 · Item 8 — Diário Oficial traduzido (fato × interpretação). */
export interface PublicacaoTraduzidaDados {
  fato: {
    id: string; orgao: string; tipoAto: string; numero: string | null;
    dataPublicacao: string; titulo: string; fonteNome: string; fonteUrl: string;
  };
  interpretacao: { rotulo: string; resumoSimples: string | null; lacuna: string | null };
}

export function DiarioOficialTraduzido({
  publicacoes,
  lacuna,
}: {
  publicacoes: PublicacaoTraduzidaDados[];
  lacuna: string | null;
}) {
  return (
    <section aria-label="Diário Oficial em linguagem simples" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Diário Oficial traduzido</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        O resumo em linguagem simples é uma interpretação automática por regras — nunca é a fonte. Vale o texto oficial.
      </p>
      {lacuna ? <p className="mt-2 text-sm text-muted-foreground">{lacuna}</p> : null}
      <ul className="mt-3 space-y-4">
        {publicacoes.map(({ fato, interpretacao }) => (
          <li key={fato.id} className="border-t border-border/50 pt-3">
            <p className="text-sm">
              <strong>Fato publicado:</strong> {fato.orgao} · {fato.tipoAto}
              {fato.numero ? ` nº ${fato.numero}` : ""} · {fato.dataPublicacao} — {fato.titulo}{" "}
              <a className="text-primary underline" href={safeHref(fato.fonteUrl)} target="_blank" rel="noreferrer">
                Texto oficial ({fato.fonteNome})
              </a>
            </p>
            <p className="mt-1 text-sm leading-6">
              <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">{interpretacao.rotulo}</span>{" "}
              {interpretacao.resumoSimples ?? interpretacao.lacuna}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

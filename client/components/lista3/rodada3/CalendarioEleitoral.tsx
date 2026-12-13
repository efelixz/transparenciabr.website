import { safeHref } from "@shared/safe-url";
/** Lista 3 · Rodada 3 · Item 12 — Calendário eleitoral (só TSE/TRE). */
export interface EventoEleitoralDados {
  id: string;
  titulo: string;
  tipo: "prazo" | "documento" | "votacao" | "outro";
  data: string | null;
  descricao: string;
  documentosNecessarios: string[];
  fonte: { nome: string; url: string };
  lacunas: string[];
}

export interface CalendarioEleitoralDados {
  proximos: EventoEleitoralDados[];
  semDataConfirmada: EventoEleitoralDados[];
  documentosCitadosNasFontes: string[];
  aviso: string;
  lacuna: string | null;
  orientacaoLocalVotacao?: { passos: string[]; lacuna: string } | null;
}

export function CalendarioEleitoral({ dados }: { dados: CalendarioEleitoralDados }) {
  return (
    <section aria-label="Calendário eleitoral" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Calendário eleitoral (TSE/TRE)</h3>
      <p role="note" className="mt-2 text-sm text-muted-foreground">{dados.aviso}</p>
      {dados.lacuna ? <p className="mt-2 text-sm text-muted-foreground">{dados.lacuna}</p> : null}
      {dados.proximos.length ? (
        <ol className="mt-3 space-y-3">
          {dados.proximos.map((evento) => (
            <li key={evento.id} className="rounded-lg border border-border/50 p-3">
              <p className="font-semibold">
                {evento.data ? <time dateTime={evento.data}>{evento.data}</time> : null} — {evento.titulo}
              </p>
              <p className="text-sm">{evento.descricao}</p>
              {evento.documentosNecessarios.length ? (
                <p className="text-sm">Documentos citados na fonte: {evento.documentosNecessarios.join("; ")}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Fonte oficial:{" "}
                <a className="text-primary underline" href={safeHref(evento.fonte.url)} target="_blank" rel="noreferrer">
                  {evento.fonte.nome}
                </a>
              </p>
            </li>
          ))}
        </ol>
      ) : null}
      {dados.semDataConfirmada.length ? (
        <>
          <h4 className="mt-4 font-semibold">Sem data confirmada em fonte oficial (não afirmamos prazo)</h4>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {dados.semDataConfirmada.map((evento) => (
              <li key={evento.id}>{evento.titulo} — {evento.lacunas.join(" ")}</li>
            ))}
          </ul>
        </>
      ) : null}
      {dados.orientacaoLocalVotacao ? (
        <>
          <h4 className="mt-4 font-semibold">Seu local de votação (sem coletar dado pessoal)</h4>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            {dados.orientacaoLocalVotacao.passos.map((passo) => (
              <li key={passo}>{passo}</li>
            ))}
          </ol>
          <p className="mt-1 text-xs text-muted-foreground">{dados.orientacaoLocalVotacao.lacuna}</p>
        </>
      ) : null}
    </section>
  );
}

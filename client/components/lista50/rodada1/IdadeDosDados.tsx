import type { EstadoIdadeDados, IdadeDadosFonte } from "./contratos";

/**
 * Item 10 — idade dos dados por fonte, visível ao cidadão.
 * Sem data de coleta, mostra a lacuna; nunca finge atualidade.
 */

const SELO: Record<EstadoIdadeDados, { texto: string; classe: string }> = {
  atual: { texto: "atualizado", classe: "bg-emerald-100 text-emerald-900" },
  envelhecendo: { texto: "atualização atrasada", classe: "bg-amber-100 text-amber-900" },
  desatualizado: { texto: "desatualizado", classe: "bg-red-100 text-red-900" },
  sem_data_coleta: { texto: "sem data de coleta", classe: "bg-zinc-200 text-zinc-800" },
  data_invalida: { texto: "data inválida", classe: "bg-zinc-200 text-zinc-800" },
};

export default function IdadeDosDados({ fontes }: { fontes: IdadeDadosFonte[] }) {
  if (fontes.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma fonte oficial coletada ainda para esta seção — lacuna, não dado zerado.
      </p>
    );
  }
  return (
    <section aria-label="Idade dos dados por fonte" className="space-y-2">
      <h3 className="text-sm font-semibold">De quando são estes dados</h3>
      <ul className="space-y-2">
        {fontes.map((fonte) => (
          <li
            key={`${fonte.fonte}-${fonte.coletadoEm ?? "sem-data"}`}
            className="rounded-lg border p-3 text-sm"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{fonte.fonte}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SELO[fonte.estado].classe}`}>
                {SELO[fonte.estado].texto}
              </span>
              <span className="text-muted-foreground">{fonte.rotulo}</span>
            </div>
            {fonte.fonteUrl ? (
              <a
                href={fonte.fonteUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs underline"
              >
                Fonte oficial
              </a>
            ) : null}
            {fonte.lacuna ? (
              <p className="mt-1 text-xs text-muted-foreground">{fonte.lacuna.descricao}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

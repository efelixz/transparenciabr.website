import { safeHref } from "@shared/safe-url";
/** Rodada 1 — helpers compartilhados dos componentes novos. */
export const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const moeda = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? "não informado" : BRL.format(cents / 100);
export const percentual = (valor: number | null | undefined) =>
  valor === null || valor === undefined
    ? "não calculado"
    : `${valor.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export function Lacunas({ itens, titulo = "O que falta / limites" }: { itens: string[]; titulo?: string }) {
  if (!itens.length) return null;
  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
      <p className="font-semibold">{titulo}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {itens.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function FonteLink({ nome, url }: { nome: string; url?: string | null }) {
  return (
    <p className="text-xs text-muted-foreground">
      Fonte oficial:{" "}
      {url ? (
        <a className="underline" href={safeHref(url)} target="_blank" rel="noreferrer">
          {nome}
        </a>
      ) : (
        nome
      )}
    </p>
  );
}

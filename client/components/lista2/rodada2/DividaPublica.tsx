import { safeHref } from "@shared/safe-url";
/** Lista 2 · Rodada 2 · Item 10 — Dívida pública e juros, com fórmula visível. */
export interface ResumoDividaDados {
  estoque: {
    valorReais: number; ano: number; porHabitante: number | null; formulaPorHabitante: string | null;
    fonte: { nome: string; url: string };
  } | null;
  jurosPeriodo: {
    valorReais: number; ano: number; diasPeriodo: number; custoPorDia: number; formulaPorDia: string;
    porHabitante: number | null; formulaPorHabitante: string | null;
    fonte: { nome: string; url: string };
  } | null;
  lacunas: string[];
  aviso: string;
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });

function Fonte({ fonte }: { fonte: { nome: string; url: string } }) {
  return (
    <a className="text-primary underline" href={safeHref(fonte.url)} target="_blank" rel="noreferrer">
      {fonte.nome}
    </a>
  );
}

export function DividaPublica({ dados }: { dados: ResumoDividaDados }) {
  return (
    <section aria-label="Dívida pública e juros" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Dívida pública e juros</h3>
      <p role="note" className="mt-2 rounded-lg bg-secondary/60 p-3 text-sm leading-6">{dados.aviso}</p>
      {dados.estoque ? (
        <p className="mt-3 text-sm leading-6">
          <strong>Estoque da dívida ({dados.estoque.ano}):</strong> {BRL.format(dados.estoque.valorReais)} — fonte:{" "}
          <Fonte fonte={dados.estoque.fonte} />.
          {dados.estoque.porHabitante != null ? (
            <> Isso dá {BRL.format(dados.estoque.porHabitante)} por habitante ({dados.estoque.formulaPorHabitante}).</>
          ) : null}
        </p>
      ) : null}
      {dados.jurosPeriodo ? (
        <p className="mt-2 text-sm leading-6">
          <strong>Juros no período ({dados.jurosPeriodo.ano}, {dados.jurosPeriodo.diasPeriodo} dias):</strong>{" "}
          {BRL.format(dados.jurosPeriodo.valorReais)} — fonte: <Fonte fonte={dados.jurosPeriodo.fonte} />. Custo por dia:{" "}
          <strong>{BRL.format(dados.jurosPeriodo.custoPorDia)}</strong> ({dados.jurosPeriodo.formulaPorDia}).
          {dados.jurosPeriodo.porHabitante != null ? (
            <> Por habitante no período: {BRL.format(dados.jurosPeriodo.porHabitante)} ({dados.jurosPeriodo.formulaPorHabitante}).</>
          ) : null}
        </p>
      ) : null}
      {dados.lacunas.length ? (
        <>
          <h4 className="mt-3 font-semibold">O que falta (lacunas)</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {dados.lacunas.map((lacuna) => (
              <li key={lacuna}>{lacuna}</li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

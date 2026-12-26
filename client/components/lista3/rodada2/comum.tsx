import { safeHref } from "@shared/safe-url";
/** Lista 3 · Rodada 2 — peças comuns. Tipos espelham server/lista3/rodada2/*
 * (cliente não importa de server/; padrão das rodadas anteriores). */
export type FonteIdentificada = {
  nome: string; url: string; coletadoEm: string;
  natureza: "oficial" | "pesquisa-identificada"; metodologiaUrl?: string;
};
export type Lacuna = { status: "indisponivel" | "sem-dado" | "nao-calculado"; motivo: string };
export type Faixa = { minimo: number; maximo: number };

export const reais = (v: number, casas = 2) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: casas, maximumFractionDigits: casas });
export const dataBr = (iso: string) => { const [a, m, d] = iso.split("-"); return d ? `${d}/${m}/${a}` : iso; };
export const instanteBr = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
};
export const faixaReais = (f: Faixa) => `${reais(f.minimo)} a ${reais(f.maximo)}`;

export function LinhaFonte({ fonte }: { fonte: FonteIdentificada }) {
  return (
    <p className="text-xs text-muted-foreground">
      {fonte.natureza === "oficial" ? "Fonte oficial: " : "Pesquisa identificada (não é dado do governo): "}
      <a className="underline" href={safeHref(fonte.url)} target="_blank" rel="noreferrer">{fonte.nome}</a>
      {" "}· coletado em {dataBr(fonte.coletadoEm)}
      {fonte.metodologiaUrl ? <> · <a className="underline" href={safeHref(fonte.metodologiaUrl)} target="_blank" rel="noreferrer">metodologia</a></> : null}
    </p>
  );
}
export function BlocoLacuna({ lacuna }: { lacuna: Lacuna }) {
  return (
    <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground" role="note">
      <span className="font-medium text-foreground">Sem dado aqui. </span>{lacuna.motivo}
    </div>
  );
}
export function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-3 rounded-lg border p-4">
      <h3 className="text-base font-semibold">{titulo}</h3>{children}
    </section>
  );
}
export function PremissasLimitacoes({ premissas, limitacoes }: { premissas: string[]; limitacoes: string[] }) {
  return (
    <div className="text-xs text-muted-foreground">
      <p>Premissas: {premissas.join(" ")}</p>
      <p>Limitações: {limitacoes.join(" ")}</p>
    </div>
  );
}
export const campoCls = "mt-1 min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm";
export const botaoCls = "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground sm:col-span-2 sm:w-fit";

import { safeHref } from "@shared/safe-url";
/** Lista 2 · Rodada 3 — peças comuns. Tipos espelham server/lista2/rodada3/*
 * (cliente não importa de server/; padrão de CombustivelCidade). */
export type FonteIdentificada = {
  nome: string; url: string; coletadoEm: string;
  natureza: "oficial" | "pesquisa-identificada"; metodologiaUrl?: string;
};
export type Lacuna = { status: "indisponivel" | "sem-dado" | "nao-calculado"; motivo: string };

export const reais = (v: number, casas = 2) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: casas, maximumFractionDigits: casas });
export const dataBr = (iso: string) => { const [a, m, d] = iso.split("-"); return d ? `${d}/${m}/${a}` : iso; };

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

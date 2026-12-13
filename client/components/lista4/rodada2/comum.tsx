import { safeHref } from "@shared/safe-url";
/** Lista 4 · Rodada 2 — peças comuns. Tipos espelham server/lista4/rodada2/*
 * (cliente não importa de server/; padrão das rodadas anteriores). */
export type FonteOficial = { nome: string; url: string; coletadoEm: string; atualizadoNaFonteEm?: string };
export type Lacuna = { status: "indisponivel" | "sem-dado" | "nao-calculado"; motivo: string };

export const reais = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataBr = (iso: string) => { const [a, m, d] = iso.split("-"); return d ? `${d}/${m}/${a}` : iso; };
export const pct = (v: number) =>
  `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;

export function LinhaFonte({ fonte }: { fonte: FonteOficial }) {
  return (
    <p className="text-xs text-muted-foreground">
      Fonte oficial:{" "}
      <a className="underline" href={safeHref(fonte.url)} target="_blank" rel="noreferrer">{fonte.nome}</a>
      {" "}· coletado em {dataBr(fonte.coletadoEm)}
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

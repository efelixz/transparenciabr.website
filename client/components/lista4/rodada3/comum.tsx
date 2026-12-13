import { safeHref } from "@shared/safe-url";
/** Lista 4 · Rodada 3 — peças comuns (fonte, lacuna, formatação). */
export interface FonteDados { nome: string; url: string; coletadoEm?: string }
export interface LacunaDados { status: string; motivo: string }
export interface MunicipioDados { codigoIbge: string; nome: string; uf: string }

export const fmtNumero = (v: number, casas = 1) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
export const fmtReais = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function FonteLinha({ fonte }: { fonte: FonteDados | null }) {
  if (!fonte) return <span>Fonte: sem dado oficial importado (lacuna).</span>;
  return (
    <span>
      Fonte oficial:{" "}
      <a className="text-primary underline" href={safeHref(fonte.url)} target="_blank" rel="noreferrer">{fonte.nome}</a>
      {fonte.coletadoEm ? <> · coletado em {fonte.coletadoEm}</> : null}
    </span>
  );
}

export function Lacunas({ lacunas }: { lacunas: LacunaDados[] }) {
  if (!lacunas?.length) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
      {lacunas.map((l, i) => <li key={i}>Lacuna: {l.motivo}</li>)}
    </ul>
  );
}

export const classeSecao = "min-w-0 rounded-xl border border-border/60 bg-card/70 p-4";
export const classeTabelaWrap = "mt-3 overflow-x-auto";
export const classeTabela = "w-full min-w-[520px] text-left text-sm";

/**
 * Lista 50 · Rodada 3 (21–30) — envelope de seção da ligação no cliente.
 * Espelha server/lista50/rodada3/tipos.ts: status honesto + lacunas
 * nomeadas. Lacuna/indisponível nunca renderiza número no lugar.
 */
import type { ReactNode } from "react";

export interface LacunaDados { status: string; motivo: string }
export interface SecaoDados<T> {
  status: "ok" | "parcial" | "lacuna" | "indisponivel";
  dados: T | null;
  lacunas: LacunaDados[];
}
export interface MunicipioDados { codigoIbge: string; nome: string; uf: string }

export const fmtReais = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const fmtNumero = (v: number, casas = 2) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const classeSecao = "min-w-0 rounded-xl border border-border/60 bg-card/70 p-4";

const ROTULO_STATUS: Record<SecaoDados<unknown>["status"], string> = {
  ok: "com dado oficial",
  parcial: "parcial — parte em lacuna",
  lacuna: "lacuna — sem dado oficial nesta base",
  indisponivel: "indisponível nesta consulta",
};

export function LacunasLista({ lacunas }: { lacunas: LacunaDados[] }) {
  if (!lacunas?.length) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
      {lacunas.map((l, i) => (
        <li key={i}>Lacuna: {l.motivo}</li>
      ))}
    </ul>
  );
}

/**
 * Moldura de seção: título + estado honesto. Sem dados (lacuna/
 * indisponível), mostra só as lacunas — o conteúdo filho nem é chamado.
 */
export function SecaoLigada<T>({
  titulo, secao, children,
}: {
  titulo: string;
  secao: SecaoDados<T>;
  children: (dados: T) => ReactNode;
}) {
  return (
    <section aria-label={titulo} className={classeSecao}>
      <h3 className="text-base font-semibold">{titulo}</h3>
      <p className="text-xs text-muted-foreground">Estado: {ROTULO_STATUS[secao.status]}.</p>
      {secao.dados !== null ? children(secao.dados) : null}
      <LacunasLista lacunas={secao.lacunas} />
    </section>
  );
}

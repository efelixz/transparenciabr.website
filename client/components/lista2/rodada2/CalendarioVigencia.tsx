/**
 * Lista 2 · Rodada 2 · Item 9 — Calendário de leis que entram em vigor.
 * Reutiliza o componente ComoIssoTeAfeta existente para o detalhe de cada lei
 * quando o payload vem junto; lei sem vigência confirmada fica fora das
 * datas, em seção própria com estado honesto.
 */
import { safeHref } from "@shared/safe-url";
import ComoIssoTeAfeta, { type ComoIssoTeAfetaData } from "@/components/ComoIssoTeAfeta";

export interface ItemCalendarioDados {
  lei: { id: string; rotulo: string; ementa: string; dataPublicacao: string; fonte: { nome: string; url: string } };
  vigencia:
    | { estado: "confirmada"; dataVigencia: string; comoCalculado: string }
    | { estado: "vigencia_nao_confirmada"; dataVigencia: null; lacuna: string };
  quemAfeta: { grupo: string; descricao: string }[];
  lacunas: string[];
  comoIssoTeAfeta?: ComoIssoTeAfetaData;
}

function ItemLei({ item }: { item: ItemCalendarioDados }) {
  return (
    <li className="border-t border-border/50 pt-3">
      <p className="text-sm leading-6">
        <strong>{item.lei.rotulo}</strong> — {item.lei.ementa}{" "}
        <a className="text-primary underline" href={safeHref(item.lei.fonte.url)} target="_blank" rel="noreferrer">
          Texto oficial ({item.lei.fonte.nome})
        </a>
      </p>
      {item.vigencia.estado === "confirmada" ? (
        <p className="mt-1 text-sm">
          Entra em vigor em <strong>{item.vigencia.dataVigencia}</strong>. {item.vigencia.comoCalculado}
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">Vigência não confirmada: {item.vigencia.lacuna}</p>
      )}
      {item.quemAfeta.length ? (
        <p className="mt-1 text-sm">Quem afeta: {item.quemAfeta.map((g) => `${g.grupo} (${g.descricao})`).join("; ")}.</p>
      ) : null}
      {item.lacunas.length ? (
        <p className="mt-1 text-xs text-muted-foreground">Lacunas: {item.lacunas.join(" ")}</p>
      ) : null}
      {item.comoIssoTeAfeta ? (
        <div className="mt-3">
          <ComoIssoTeAfeta data={item.comoIssoTeAfeta} />
        </div>
      ) : null}
    </li>
  );
}

export function CalendarioVigencia({
  proximas,
  jaEmVigor,
  semVigenciaConfirmada,
  lacuna,
}: {
  proximas: ItemCalendarioDados[];
  jaEmVigor: ItemCalendarioDados[];
  semVigenciaConfirmada: ItemCalendarioDados[];
  lacuna: string | null;
}) {
  return (
    <section aria-label="Calendário de leis que entram em vigor" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Leis que entram em vigor</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Data de vigência só aparece quando consta no texto oficial publicado. Sem confirmação, a lei fica na seção própria, sem data presumida.
      </p>
      {lacuna ? <p className="mt-2 text-sm text-muted-foreground">{lacuna}</p> : null}
      {proximas.length ? (
        <>
          <h4 className="mt-4 font-semibold">Próximas a entrar em vigor</h4>
          <ul className="space-y-3">{proximas.map((item) => <ItemLei key={item.lei.id} item={item} />)}</ul>
        </>
      ) : null}
      {jaEmVigor.length ? (
        <>
          <h4 className="mt-4 font-semibold">Já em vigor (nesta coleta)</h4>
          <ul className="space-y-3">{jaEmVigor.map((item) => <ItemLei key={item.lei.id} item={item} />)}</ul>
        </>
      ) : null}
      {semVigenciaConfirmada.length ? (
        <>
          <h4 className="mt-4 font-semibold">Vigência ainda não confirmada</h4>
          <ul className="space-y-3">{semVigenciaConfirmada.map((item) => <ItemLei key={item.lei.id} item={item} />)}</ul>
        </>
      ) : null}
    </section>
  );
}

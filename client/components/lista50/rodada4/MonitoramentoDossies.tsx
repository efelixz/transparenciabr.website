import { Aviso, ListaFontes, type FonteCliente } from "./comum";

/**
 * Itens 39–40 — Monitoramento sem promover (presunção de inocência) e
 * dossiês seed com gate: segundo revisor pendente nomeado, zero
 * confirmados por desenho enquanto ele não existir.
 */

export interface ItemMonitoramentoCliente {
  slug: string;
  titulo: string;
  rotulo: string;
  presuncaoInocencia: string;
  fontes: FonteCliente[];
  motivoNaoPromove: string;
}

export function MonitoramentoSemPromover({
  itens,
  estadoVazio = null,
}: {
  itens: ItemMonitoramentoCliente[];
  estadoVazio?: string | null;
}) {
  return (
    <section aria-label="Monitoramento (não confirmado)" className="space-y-3 rounded-lg border p-4">
      <h3 className="text-base font-semibold">Monitoramento — não confirmado ({itens.length})</h3>
      <Aviso
        tom="alerta"
        texto="Monitoramento não é acusação e não vira dossiê por repetição de manchete. Presunção de inocência até decisão judicial."
      />
      {itens.length === 0 && (
        <Aviso texto={estadoVazio ?? "Nenhum item em monitoramento agora."} />
      )}
      {itens.map((item) => (
        <article key={item.slug} className="space-y-2 rounded-md border p-3">
          <h4 className="text-sm font-semibold">{item.titulo}</h4>
          <p className="text-sm font-medium">{item.rotulo}</p>
          <p className="text-sm">{item.presuncaoInocencia}</p>
          <ListaFontes fontes={item.fontes} />
          <p className="text-xs text-muted-foreground">{item.motivoNaoPromove}</p>
        </article>
      ))}
    </section>
  );
}

export interface DossieSeedCliente {
  id: string;
  titulo: string;
  reviewStatus: string;
  publicavelComoDossie: boolean;
  gatePronto: boolean;
  lacunasGate: string[];
  confirmado: boolean;
}

export function DossiesSeedGate({
  dossies,
  confirmados,
  segundoRevisor,
  presuncaoInocencia,
  lacuna,
}: {
  dossies: DossieSeedCliente[];
  confirmados: number;
  segundoRevisor: string;
  presuncaoInocencia: string;
  lacuna: string;
}) {
  return (
    <section aria-label="Dossiês em curadoria (gate editorial)" className="space-y-3 rounded-lg border p-4">
      <h3 className="text-base font-semibold">
        Dossiês em curadoria — confirmados: {confirmados} de {dossies.length}
      </h3>
      <Aviso tom="alerta" texto={segundoRevisor} />
      <p className="text-sm">{presuncaoInocencia}</p>
      <Aviso texto={lacuna} />
      {dossies.map((dossie) => (
        <article key={dossie.id} className="space-y-1 rounded-md border p-3">
          <h4 className="text-sm font-semibold">{dossie.titulo}</h4>
          <p className="text-sm">
            Estado: {dossie.reviewStatus} ·{" "}
            {dossie.confirmado
              ? "dossiê confirmado"
              : "não confirmado (não publicar como dossiê)"}
          </p>
          {dossie.lacunasGate.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {dossie.lacunasGate.map((lacunaGate) => (
                <li key={lacunaGate}>{lacunaGate}</li>
              ))}
            </ul>
          )}
        </article>
      ))}
    </section>
  );
}

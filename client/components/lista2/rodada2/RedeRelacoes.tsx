import { safeHref } from "@shared/safe-url";
/**
 * Lista 2 · Rodada 2 · Item 6 — Rede de relações documentadas.
 * Grafo visual (SVG, decorativo para leitores de tela) + lista equivalente
 * acessível com tipo, data e fonte de cada aresta. Aviso visível sempre:
 * relação registrada não é acusação.
 */
export interface RedeRelacoesDados {
  aviso: string;
  nos: { id: string; tipo: string; rotulo: string }[];
  arestas: { id: string; deId: string; paraId: string; tipo: string; data: string }[];
  nosSemRelacaoDocumentada?: { id: string; tipo: string; rotulo: string }[];
  listaAcessivel: { arestaId: string; texto: string; fonteNome: string; fonteUrl: string; data: string }[];
  lacuna: string | null;
}

export function RedeRelacoes({ dados }: { dados: RedeRelacoesDados }) {
  const posicoes = new Map(
    dados.nos.map((no, i) => {
      const angulo = dados.nos.length > 1 ? (2 * Math.PI * i) / dados.nos.length : 0;
      return [no.id, { x: 200 + 140 * Math.cos(angulo), y: 140 + 100 * Math.sin(angulo) }] as const;
    }),
  );
  return (
    <section aria-label="Rede de relações documentadas" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Relações registradas em documento</h3>
      <p role="note" className="mt-2 rounded-lg bg-secondary/60 p-3 text-sm leading-6">
        {dados.aviso}
      </p>
      {dados.lacuna ? (
        <p className="mt-3 text-sm text-muted-foreground">{dados.lacuna}</p>
      ) : (
        <>
          <svg viewBox="0 0 400 280" className="mt-3 w-full max-w-xl" aria-hidden="true" focusable="false">
            {dados.arestas.map((aresta) => {
              const de = posicoes.get(aresta.deId);
              const para = posicoes.get(aresta.paraId);
              if (!de || !para) return null;
              return <line key={aresta.id} x1={de.x} y1={de.y} x2={para.x} y2={para.y} stroke="currentColor" strokeOpacity="0.35" />;
            })}
            {dados.nos.map((no) => {
              const pos = posicoes.get(no.id)!;
              return (
                <g key={no.id}>
                  <circle cx={pos.x} cy={pos.y} r="7" fill="currentColor" fillOpacity="0.7" />
                  <text x={pos.x} y={pos.y - 12} textAnchor="middle" fontSize="11" fill="currentColor">
                    {no.rotulo}
                  </text>
                </g>
              );
            })}
          </svg>
          <h4 className="mt-2 font-semibold">As mesmas relações, em lista</h4>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-6">
            {dados.listaAcessivel.map((item) => (
              <li key={item.arestaId}>
                {item.texto}{" "}
                <a className="text-primary underline" href={safeHref(item.fonteUrl)} target="_blank" rel="noreferrer">
                  Fonte: {item.fonteNome}
                </a>
              </li>
            ))}
          </ol>
        </>
      )}
      {dados.nosSemRelacaoDocumentada?.length ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Sem relação documentada nesta base (nenhuma ligação é inferida por proximidade ou nome parecido):{" "}
          {dados.nosSemRelacaoDocumentada.map((no) => no.rotulo).join(", ")}.
        </p>
      ) : null}
    </section>
  );
}

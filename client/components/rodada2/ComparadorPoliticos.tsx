import type { PoliticianListItem } from "@shared/api";
import { montarComparacao, type CampoExtraComparavel, type CelulaComparacao } from "./comparadorModelo";

function Celula({ celula }: { celula: CelulaComparacao }) {
  return (
    <td className="px-3 py-2 align-top">
      {celula.lacuna ? (
        <span className="italic text-muted-foreground">{celula.texto} (lacuna, não é zero)</span>
      ) : (
        <span>{celula.texto}</span>
      )}
      {(celula.periodo || celula.fonte) && (
        <span className="block text-xs text-muted-foreground">
          {[celula.periodo ? `Período: ${celula.periodo}` : null, celula.fonte ? `Fonte: ${celula.fonte}` : null]
            .filter(Boolean)
            .join(" · ")}
        </span>
      )}
    </td>
  );
}

/**
 * Item 8 — Comparador acessível: tabela com caption e escopos, mesma régua
 * dos dois lados, lacuna visível. Sem ranking e sem vencedor calculado.
 */
export function ComparadorPoliticos({
  politicoA,
  politicoB,
  camposExtras = [],
}: {
  politicoA: PoliticianListItem;
  politicoB: PoliticianListItem;
  camposExtras?: CampoExtraComparavel[];
}) {
  const linhas = montarComparacao(politicoA, politicoB, camposExtras);
  return (
    <section aria-label={`Comparação entre ${politicoA.nome} e ${politicoB.nome}`} className="min-w-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <caption className="py-2 text-left font-semibold">
            {politicoA.nome} × {politicoB.nome} — mesmos campos, mesma régua. Lacuna é ausência de dado na base, não é zero.
          </caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="px-3 py-2 text-left">Campo</th>
              <th scope="col" className="px-3 py-2 text-left">{politicoA.nome}</th>
              <th scope="col" className="px-3 py-2 text-left">{politicoB.nome}</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr key={linha.chave} className="border-b border-border/60">
                <th scope="row" className="px-3 py-2 text-left align-top font-medium">
                  {linha.rotulo}
                  {linha.aviso && <span className="block text-xs font-normal text-muted-foreground">{linha.aviso}</span>}
                </th>
                <Celula celula={linha.a} />
                <Celula celula={linha.b} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Comparação descritiva: o portal não calcula vencedor. Campos com período ou fonte diferentes não devem ser
        comparados diretamente.
      </p>
    </section>
  );
}

export default ComparadorPoliticos;

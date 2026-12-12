import { Card } from "@/components/ui/card";
import { FonteLink, Lacunas, moeda, percentual } from "./comum";

/** Espelha server/rodada1/patrimonio.ts (cliente não importa o servidor). */
export type PatrimonioPontoView = {
  anoEleicao: number;
  totalDeclaradoCents: number;
  itemCount: number | null;
  variacaoAbsolutaCents: number | null;
  variacaoPercentualNominal: number | null;
  variacaoPercentualReal: number | null;
  conflito: boolean;
  sourceUrl: string | null;
};

export type PatrimonioEvolucaoData = {
  pontos: PatrimonioPontoView[];
  variacaoTotalAbsolutaCents: number | null;
  variacaoTotalPercentualNominal: number | null;
  variacaoTotalPercentualReal: number | null;
  limitacoes: string[];
  lacunas: string[];
};

export default function PatrimonioEvolucao({ data }: { data: PatrimonioEvolucaoData }) {
  const maior = Math.max(0, ...data.pontos.map((p) => p.totalDeclaradoCents));
  return (
    <Card className="space-y-4 p-4">
      <div>
        <h3 className="text-lg font-semibold">Evolução do patrimônio declarado</h3>
        <p className="text-sm text-muted-foreground">
          Valor declarado ao TSE em cada candidatura — não é avaliação de mercado nem patrimônio atual.
          {data.variacaoTotalAbsolutaCents !== null
            ? ` Variação entre a primeira e a última declaração importada: ${moeda(data.variacaoTotalAbsolutaCents)} (${percentual(data.variacaoTotalPercentualNominal)} nominal${
                data.variacaoTotalPercentualReal !== null
                  ? `, ${percentual(data.variacaoTotalPercentualReal)} real`
                  : ", sem ajuste pela inflação"
              }).`
            : ""}
        </p>
      </div>

      {data.pontos.length ? (
        <>
          {/* Barras são apoio visual; a tabela abaixo é a fonte acessível dos números. */}
          <div aria-hidden="true" className="space-y-1">
            {data.pontos.map((ponto) => (
              <div key={ponto.anoEleicao} className="flex items-center gap-2 text-xs">
                <span className="w-10">{ponto.anoEleicao}</span>
                <div
                  className="h-3 rounded bg-primary/70"
                  style={{ width: maior > 0 ? `${Math.max(2, (ponto.totalDeclaradoCents / maior) * 100)}%` : "2%" }}
                />
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="pb-2 text-left font-medium">
                Bens declarados por eleição importada
              </caption>
              <thead>
                <tr className="border-b">
                  <th scope="col" className="py-1 pr-2">Eleição</th>
                  <th scope="col" className="py-1 pr-2">Total declarado</th>
                  <th scope="col" className="py-1 pr-2">Itens</th>
                  <th scope="col" className="py-1 pr-2">Variação vs. anterior</th>
                  <th scope="col" className="py-1">Variação real</th>
                </tr>
              </thead>
              <tbody>
                {data.pontos.map((ponto) => (
                  <tr key={ponto.anoEleicao} className="border-b">
                    <th scope="row" className="py-1 pr-2 font-medium">{ponto.anoEleicao}</th>
                    <td className="py-1 pr-2">
                      {moeda(ponto.totalDeclaradoCents)}
                      {ponto.conflito ? " (totais divergentes na base)" : ""}
                    </td>
                    <td className="py-1 pr-2">{ponto.itemCount ?? "não informado"}</td>
                    <td className="py-1 pr-2">
                      {ponto.variacaoAbsolutaCents === null
                        ? "—"
                        : `${moeda(ponto.variacaoAbsolutaCents)} (${percentual(ponto.variacaoPercentualNominal)})`}
                    </td>
                    <td className="py-1">{percentual(ponto.variacaoPercentualReal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="text-sm">
          Nenhuma declaração de bens do TSE importada para este perfil. Ausência de dado não
          significa patrimônio zero.
        </p>
      )}

      <Lacunas itens={[...data.limitacoes, ...data.lacunas]} titulo="Limites desta leitura" />
      <FonteLink nome="TSE — bens declarados em candidatura" url={data.pontos[0]?.sourceUrl} />
    </Card>
  );
}

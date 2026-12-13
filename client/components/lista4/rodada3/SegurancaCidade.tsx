/** Lista 4 · Rodada 3 · Item 14 — Segurança da cidade (sem ranking, sem medo). */
import {
  classeSecao, classeTabela, classeTabelaWrap, fmtNumero, FonteLinha, Lacunas,
  type FonteDados, type LacunaDados, type MunicipioDados,
} from "./comum";

export interface SegurancaIndicadorDados {
  indicadorId: string;
  nome: string;
  ano: number;
  periodoRotulo: string;
  definicao: string;
  ocorrencias: number;
  taxaPor100Mil: number | null;
  formulaTaxa: string;
  fonte: FonteDados;
  lacunas: LacunaDados[];
}
export interface SegurancaCidadeDados {
  status: string;
  municipio: MunicipioDados;
  ano: number;
  indicadores: SegurancaIndicadorDados[];
  ranking: null;
  notaRanking: string;
  lacunas: LacunaDados[];
}

export function SegurancaCidade({ dados }: { dados: SegurancaCidadeDados }) {
  return (
    <section aria-label="Segurança da cidade" className={classeSecao}>
      <h3 className="text-lg font-bold">
        Segurança de {dados.municipio.nome}/{dados.municipio.uf} em indicadores oficiais — {dados.ano}
      </h3>
      <p role="note" className="mt-1 text-sm text-muted-foreground">{dados.notaRanking}</p>
      {dados.indicadores.length ? (
        <div className={classeTabelaWrap}>
          <table className={classeTabela}>
            <thead>
              <tr><th className="py-1 pr-3">Indicador oficial</th><th className="py-1 pr-3">Ocorrências no período</th><th className="py-1">Taxa e definição</th></tr>
            </thead>
            <tbody>
              {dados.indicadores.map((i) => (
                <tr key={i.indicadorId} className="border-t border-border/40 align-top">
                  <td className="py-2 pr-3 font-medium">{i.nome}<br /><span className="text-muted-foreground">{i.periodoRotulo}</span></td>
                  <td className="py-2 pr-3">{i.ocorrencias.toLocaleString("pt-BR")}</td>
                  <td className="py-2 text-muted-foreground">
                    {i.taxaPor100Mil !== null
                      ? <>{fmtNumero(i.taxaPor100Mil)} por 100 mil habitantes. Fórmula: {i.formulaTaxa}</>
                      : <>Taxa por habitante não calculada (sem população oficial do mesmo ano).</>}
                    <br />{i.definicao}
                    <br /><FonteLinha fonte={i.fonte} />
                    <Lacunas lacunas={i.lacunas} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 text-sm">Sem ocorrência oficial importada para este município/ano — lacuna de coleta, não significa zero ocorrências.</p>
      )}
      <Lacunas lacunas={dados.lacunas} />
    </section>
  );
}

/**
 * Lista 4 · Rodada 3 · Itens 12 e 15 — Saúde e saneamento da cidade.
 * Tabela de indicadores oficiais: valor com ano/unidade/definição/fonte, ou
 * lacuna nomeada (ausente ≠ zero). Saneamento exibe o que conta como atendido.
 */
import {
  classeSecao, classeTabela, classeTabelaWrap, fmtNumero, FonteLinha,
  type FonteDados, type LacunaDados, type MunicipioDados,
} from "./comum";

export interface IndicadorCidadeDados {
  indicadorId: string;
  nome: string;
  ano: number;
  valor: number | null;
  unidade: string;
  definicao: string;
  fonte: FonteDados | null;
  lacuna: LacunaDados | null;
  oQueContaComoAtendido?: string;
  menorMelhor?: boolean;
}
export interface IndicadoresCidadeDados {
  status: string;
  municipio: MunicipioDados;
  ano: number;
  indicadores: IndicadorCidadeDados[];
  lacunas: LacunaDados[];
  nota: string;
}

function TabelaIndicadores({ titulo, dados }: { titulo: string; dados: IndicadoresCidadeDados }) {
  return (
    <section aria-label={titulo} className={classeSecao}>
      <h3 className="text-lg font-bold">
        {titulo} — {dados.municipio.nome}/{dados.municipio.uf}, {dados.ano}
      </h3>
      <p role="note" className="mt-1 text-sm text-muted-foreground">{dados.nota}</p>
      <div className={classeTabelaWrap}>
        <table className={classeTabela}>
          <thead>
            <tr><th className="py-1 pr-3">Indicador</th><th className="py-1 pr-3">Valor</th><th className="py-1">Definição e fonte</th></tr>
          </thead>
          <tbody>
            {dados.indicadores.map((i) => (
              <tr key={i.indicadorId} className="border-t border-border/40 align-top">
                <td className="py-2 pr-3 font-medium">{i.nome}</td>
                <td className="py-2 pr-3">
                  {i.valor !== null
                    ? <>{fmtNumero(i.valor)} {i.unidade} ({i.ano})</>
                    : <>Sem dado oficial (lacuna, não zero)</>}
                </td>
                <td className="py-2 text-muted-foreground">
                  {i.definicao}
                  {i.oQueContaComoAtendido ? <> {i.oQueContaComoAtendido}</> : null}
                  <br /><FonteLinha fonte={i.fonte} />
                  {i.lacuna ? <><br />Lacuna: {i.lacuna.motivo}</> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function SaudeCidade({ dados }: { dados: IndicadoresCidadeDados }) {
  return <TabelaIndicadores titulo="Saúde da cidade em indicadores" dados={dados} />;
}

export function SaneamentoCidade({ dados }: { dados: IndicadoresCidadeDados }) {
  return <TabelaIndicadores titulo="Saneamento e água da cidade" dados={dados} />;
}

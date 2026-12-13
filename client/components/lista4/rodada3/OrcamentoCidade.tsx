/** Lista 4 · Rodada 3 · Item 11 — Orçamento da cidade (Siconfi/RREO). */
import {
  classeSecao, classeTabela, classeTabelaWrap, fmtNumero, fmtReais, FonteLinha, Lacunas,
  type FonteDados, type LacunaDados, type MunicipioDados,
} from "./comum";

export interface ParcelaOrcamentoDados {
  rotulo: string;
  valorReais: number | null;
  percentualDoTotal: number | null;
  formula: string;
  lacuna: LacunaDados | null;
}
export interface BlocoOrcamentoDados {
  anexo: string;
  classificacao: string;
  coluna: string;
  totalOficialReais: number | null;
  rotuloTotalOficial: string | null;
  parcelas: ParcelaOrcamentoDados[];
  lacunas: LacunaDados[];
}
export interface OrcamentoCidadeDados {
  status: string;
  ente: MunicipioDados;
  ano: number;
  bimestre: number;
  receita: BlocoOrcamentoDados;
  despesa: BlocoOrcamentoDados;
  formula: string;
  fonte: FonteDados;
  limitacoes: string[];
  lacunas: LacunaDados[];
}

function Bloco({ titulo, bloco }: { titulo: string; bloco: BlocoOrcamentoDados }) {
  return (
    <div className="mt-4">
      <h4 className="font-semibold">{titulo} — {bloco.classificacao}</h4>
      <p className="text-sm text-muted-foreground">
        {bloco.anexo}, coluna “{bloco.coluna}”.{" "}
        {bloco.totalOficialReais !== null
          ? <>Total oficial do anexo ({bloco.rotuloTotalOficial}): <strong>{fmtReais(bloco.totalOficialReais)}</strong>.</>
          : <>Sem total oficial do anexo nesta coluna: valores sem percentual (não somamos parcelas para inventar total).</>}
      </p>
      {bloco.parcelas.length ? (
        <div className={classeTabelaWrap}>
          <table className={classeTabela}>
            <thead><tr><th className="py-1 pr-3">Parcela</th><th className="py-1 pr-3">Valor</th><th className="py-1">% do total oficial</th></tr></thead>
            <tbody>
              {bloco.parcelas.map((p) => (
                <tr key={p.rotulo} className="border-t border-border/40">
                  <td className="py-1 pr-3">{p.rotulo}</td>
                  <td className="py-1 pr-3">{p.valorReais !== null ? fmtReais(p.valorReais) : "Sem valor (lacuna, não R$ 0)"}</td>
                  <td className="py-1">{p.percentualDoTotal !== null ? `${fmtNumero(p.percentualDoTotal)}%` : "Sem percentual (sem total oficial)"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <Lacunas lacunas={bloco.lacunas} />
    </div>
  );
}

export function OrcamentoCidade({ dados }: { dados: OrcamentoCidadeDados }) {
  return (
    <section aria-label="Orçamento da cidade" className={classeSecao}>
      <h3 className="text-lg font-bold">
        Orçamento de {dados.ente.nome}/{dados.ente.uf} em linguagem simples
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Exercício de {dados.ano}, {dados.bimestre}º bimestre (RREO/Siconfi). Receita entra por
        categoria econômica; despesa, por função de governo — receita não tem função.
      </p>
      <p role="note" className="mt-2 text-sm">Fórmula: {dados.formula}</p>
      <Bloco titulo="Receita" bloco={dados.receita} />
      <Bloco titulo="Despesa" bloco={dados.despesa} />
      <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
        {dados.limitacoes.map((l, i) => <li key={i}>{l}</li>)}
      </ul>
      <p className="mt-2 text-sm"><FonteLinha fonte={dados.fonte} /></p>
    </section>
  );
}

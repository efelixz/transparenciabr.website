/** Lista 4 · Rodada 3 · Item 13 — Educação da cidade (IDEB bianual, sem interpolação). */
import {
  classeSecao, classeTabela, classeTabelaWrap, fmtNumero, FonteLinha, Lacunas,
  type FonteDados, type LacunaDados, type MunicipioDados,
} from "./comum";

export interface PontoEducacaoDados {
  ano: number;
  valor: number;
  etapa: string;
  rede: string;
  unidade: string;
  definicao: string;
  fonte: FonteDados;
}
export interface EducacaoCidadeDados {
  status: string;
  municipio: MunicipioDados;
  anoPedido: number;
  etapa: string;
  rede: string;
  ideb: PontoEducacaoDados | null;
  serieIdebObservada: PontoEducacaoDados[];
  matricula: PontoEducacaoDados | null;
  lacunas: LacunaDados[];
  limitacoes: string[];
}

export function EducacaoCidade({ dados }: { dados: EducacaoCidadeDados }) {
  return (
    <section aria-label="Educação da cidade" className={classeSecao}>
      <h3 className="text-lg font-bold">
        Educação de {dados.municipio.nome}/{dados.municipio.uf} — {dados.etapa}, rede {dados.rede}
      </h3>
      <p className="mt-2 text-sm">
        IDEB de {dados.anoPedido}:{" "}
        {dados.ideb
          ? <strong>{fmtNumero(dados.ideb.valor)} ({dados.ideb.unidade})</strong>
          : <>sem IDEB oficial divulgado neste ano (lacuna). IDEB é bianual — não interpolamos nem repetimos outro ano.</>}
      </p>
      {dados.serieIdebObservada.length ? (
        <div className={classeTabelaWrap}>
          <table className={classeTabela}>
            <thead><tr><th className="py-1 pr-3">Ano divulgado</th><th className="py-1 pr-3">IDEB</th><th className="py-1">Fonte</th></tr></thead>
            <tbody>
              {dados.serieIdebObservada.map((p) => (
                <tr key={p.ano} className="border-t border-border/40">
                  <td className="py-1 pr-3">{p.ano}</td>
                  <td className="py-1 pr-3">{fmtNumero(p.valor)}</td>
                  <td className="py-1"><FonteLinha fonte={p.fonte} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-sm text-muted-foreground">
            Série só com anos divulgados pelo INEP; anos intermediários não são estimados.
          </p>
        </div>
      ) : null}
      <p className="mt-2 text-sm">
        Matrículas em {dados.anoPedido}:{" "}
        {dados.matricula
          ? <><strong>{dados.matricula.valor.toLocaleString("pt-BR")}</strong> ({dados.matricula.unidade})</>
          : <>sem dado oficial importado (lacuna, não zero).</>}
      </p>
      <Lacunas lacunas={dados.lacunas} />
      <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
        {dados.limitacoes.map((l, i) => <li key={i}>{l}</li>)}
      </ul>
    </section>
  );
}

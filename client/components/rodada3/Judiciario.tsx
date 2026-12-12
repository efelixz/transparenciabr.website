/**
 * Item 11 — Judiciário STF/STJ (apresentação).
 * Ministros/decisões com fonte oficial; custo de estrutura em bloco separado,
 * nunca por pessoa. Lacuna de coleta (403/JS) aparece como lacuna.
 * Ligação: página busca GET /api/rodada3/judiciario e passa `dados`.
 */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BlocoLacuna, EstadoCarregando, LinhaFonte, formatarData, formatarReais, type FonteOficial, type Lacuna } from "./comum";

export type JudiciarioDados = {
  ministros: Array<{
    nome: string;
    tribunal: "STF" | "STJ";
    cargo: string;
    posseEm?: string;
    fonte: FonteOficial;
  }>;
  decisoes: Array<{
    tribunal: "STF" | "STJ";
    classe: string;
    numero: string;
    relator?: string;
    dataJulgamento: string;
    tema: string;
    resultado?: string;
    criterioRelevancia: string;
    fonte: FonteOficial;
  }>;
  custosEstrutura: Array<{
    tribunal: "STF" | "STJ";
    periodo: { inicio: string; fim: string; rotulo: string };
    valor: number;
    escopo: string;
    fonte: FonteOficial;
  }>;
  custoPorMinistro: Lacuna;
  lacunas: Lacuna[];
  nota: string;
};

const CARGO: Record<string, string> = {
  presidente: "Presidente",
  "vice-presidente": "Vice-presidente",
  decano: "Decano",
  ministro: "Ministro(a)",
};

export default function Judiciario({
  dados,
  carregando,
}: {
  dados?: JudiciarioDados | null;
  carregando?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Judiciário — STF e STJ</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando || !dados ? (
          <EstadoCarregando rotulo="dados do Judiciário" />
        ) : (
          <>
            {dados.lacunas.map((lacuna, i) => (
              <BlocoLacuna key={i} lacuna={lacuna} />
            ))}

            {dados.ministros.length > 0 && (
              <section aria-label="Ministros">
                <h3 className="mb-2 font-medium">Composição (fonte oficial do tribunal)</h3>
                <ul className="space-y-1 text-sm">
                  {dados.ministros.map((m) => (
                    <li key={`${m.tribunal}-${m.nome}`}>
                      {m.nome} — {CARGO[m.cargo] ?? m.cargo} do {m.tribunal}
                      {m.posseEm ? ` · posse em ${formatarData(m.posseEm)}` : ""}
                    </li>
                  ))}
                </ul>
                <LinhaFonte fonte={dados.ministros[0].fonte} />
              </section>
            )}

            {dados.decisoes.length > 0 && (
              <section aria-label="Decisões relevantes">
                <h3 className="mb-2 font-medium">Decisões relevantes</h3>
                <ul className="space-y-3 text-sm">
                  {dados.decisoes.map((d) => (
                    <li key={`${d.tribunal}-${d.classe}-${d.numero}`}>
                      <span className="font-medium">
                        {d.tribunal} · {d.classe} {d.numero}
                      </span>{" "}
                      · julgado em {formatarData(d.dataJulgamento)}
                      {d.relator ? ` · relator(a): ${d.relator}` : ""}
                      <br />
                      {d.tema}
                      {d.resultado ? <><br />Resultado: {d.resultado}</> : null}
                      <br />
                      <span className="text-muted-foreground">Critério de relevância: {d.criterioRelevancia}</span>
                      <LinhaFonte fonte={d.fonte} />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-label="Custo de estrutura" className="rounded-md border p-3">
              <h3 className="mb-1 font-medium">Custo da estrutura do tribunal</h3>
              <p className="mb-2 text-sm text-muted-foreground">
                Este valor é do órgão inteiro no período — não é salário nem gasto de um ministro.
              </p>
              {dados.custosEstrutura.length === 0 ? (
                <BlocoLacuna lacuna={{ status: "sem-dado", motivo: "Nenhum custo de estrutura com fonte oficial carregado ainda." }} />
              ) : (
                <ul className="space-y-2 text-sm">
                  {dados.custosEstrutura.map((c, i) => (
                    <li key={i}>
                      {c.tribunal} · {c.periodo.rotulo}: <span className="font-medium">{formatarReais(c.valor)}</span>{" "}
                      ({c.escopo})
                      <LinhaFonte fonte={c.fonte} />
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2">
                <BlocoLacuna lacuna={dados.custoPorMinistro} />
              </div>
            </section>

            <p className="text-xs text-muted-foreground">{dados.nota}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

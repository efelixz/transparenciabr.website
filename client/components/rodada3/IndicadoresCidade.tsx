/**
 * Item 14 — Saúde/educação/segurança por cidade (apresentação p/ radar local).
 * Cada indicador mostra ano, unidade, definição e fonte. A comparação, quando
 * passada, já vem validada pelo servidor (mesmo indicador/ano) ou recusada
 * com motivos — o componente nunca compara por conta própria.
 * Ligação: GET /api/rodada3/indicadores-cidade?ibge=&ano=
 */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EstadoCarregando, LinhaFonte, type FonteOficial } from "./comum";

export type IndicadorItem = {
  codigoIbge: string;
  municipioNome: string;
  uf: string;
  area: "saude" | "educacao" | "seguranca";
  indicadorId: string;
  indicadorNome: string;
  ano: number;
  valor: number;
  unidade: string;
  definicao: string;
  orgao: string;
  fonte: FonteOficial;
};

export type ComparacaoIndicador =
  | {
      comparavel: true;
      ano: number;
      unidade: string;
      a: { municipioNome: string; uf: string; valor: number };
      b: { municipioNome: string; uf: string; valor: number };
      diferenca: number;
      diferencaPercentualSobreB: number | null;
    }
  | { comparavel: false; motivos: string[] };

export type IndicadoresDados = {
  porArea: Record<"saude" | "educacao" | "seguranca", IndicadorItem[]>;
  nota: string;
};

const AREA: Record<string, string> = {
  saude: "Saúde",
  educacao: "Educação",
  seguranca: "Segurança",
};

export default function IndicadoresCidade({
  dados,
  carregando,
  rotuloCidade,
  comparacao,
}: {
  dados?: IndicadoresDados | null;
  carregando?: boolean;
  rotuloCidade?: string;
  comparacao?: ComparacaoIndicador | null;
}) {
  const areas = dados ? (Object.keys(dados.porArea) as Array<keyof IndicadoresDados["porArea"]>) : [];
  const temAlgum = areas.some((a) => dados!.porArea[a].length > 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Saúde, educação e segurança{rotuloCidade ? ` — ${rotuloCidade}` : ""}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando || !dados ? (
          <EstadoCarregando rotulo="indicadores da cidade" />
        ) : !temAlgum ? (
          <p className="text-sm text-muted-foreground">
            Nenhum indicador oficial (DataSUS/INEP/MJ/IBGE) carregado para esta cidade ainda. Lacuna
            de coleta — nenhum valor é estimado.
          </p>
        ) : (
          areas.map(
            (area) =>
              dados.porArea[area].length > 0 && (
                <section key={area} aria-label={AREA[area]}>
                  <h3 className="mb-2 font-medium">{AREA[area]}</h3>
                  <ul className="space-y-3 text-sm">
                    {dados.porArea[area].map((i) => (
                      <li key={`${i.indicadorId}-${i.ano}`}>
                        {i.indicadorNome} ({i.ano}):{" "}
                        <span className="font-medium">
                          {i.valor.toLocaleString("pt-BR")} {i.unidade}
                        </span>
                        <br />
                        <span className="text-muted-foreground">{i.definicao}</span>
                        <LinhaFonte fonte={i.fonte} />
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )
        )}

        {comparacao && (
          <section aria-label="Comparação entre cidades" className="rounded-md border p-3 text-sm">
            <h3 className="mb-1 font-medium">Comparação entre cidades</h3>
            {comparacao.comparavel ? (
              <p>
                {comparacao.a.municipioNome}/{comparacao.a.uf}: {comparacao.a.valor.toLocaleString("pt-BR")} ×{" "}
                {comparacao.b.municipioNome}/{comparacao.b.uf}: {comparacao.b.valor.toLocaleString("pt-BR")}{" "}
                {comparacao.unidade} ({comparacao.ano}). Diferença:{" "}
                {comparacao.diferenca.toLocaleString("pt-BR")}
                {comparacao.diferencaPercentualSobreB !== null
                  ? ` (${comparacao.diferencaPercentualSobreB.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% sobre a segunda cidade)`
                  : ""}
                .
              </p>
            ) : (
              <p className="text-muted-foreground">
                Não comparamos estes números: {comparacao.motivos.join("; ")}. Comparação entre
                cidades só vale no mesmo indicador e no mesmo ano.
              </p>
            )}
          </section>
        )}
        {dados && <p className="text-xs text-muted-foreground">{dados.nota}</p>}
      </CardContent>
    </Card>
  );
}

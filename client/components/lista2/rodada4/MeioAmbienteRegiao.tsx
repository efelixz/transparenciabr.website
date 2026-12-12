/**
 * Lista 2, item 16 — Meio ambiente da região (apresentação).
 * Cada indicador mostra valor, unidade, período do fato, definição,
 * limitação e fonte oficial com data de coleta. Indicador sem coleta
 * aparece como lacuna explícita — nunca como zero.
 * Ligação: GET /api/lista2/rodada4/meio-ambiente?ibge=&uf=
 */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BlocoLacuna, EstadoCarregando, formatarData, LinhaFonte, type FonteOficial, type Lacuna } from "./comum";

export type IndicadorAmbientalItem = {
  indicadorId: string;
  nome: string;
  unidade: string;
  definicao: string;
  limitacao: string;
  periodoInicio: string;
  periodoFim: string;
  valorTotal: number;
  registrosSomados: number;
  fontes: FonteOficial[];
};

export type MeioAmbienteDados = {
  indicadores: IndicadorAmbientalItem[];
  lacunas: Array<{ indicadorId: string; nome: string; lacuna: Lacuna }>;
  nota: string;
};

export default function MeioAmbienteRegiao({
  dados,
  carregando,
  rotuloRegiao,
}: {
  dados?: MeioAmbienteDados | null;
  carregando?: boolean;
  rotuloRegiao?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Meio ambiente{rotuloRegiao ? ` — ${rotuloRegiao}` : " da região"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando ? <EstadoCarregando rotulo="indicadores ambientais" /> : null}
        {!carregando && !dados ? (
          <BlocoLacuna
            lacuna={{
              status: "indisponivel",
              motivo: "Os indicadores ambientais ainda não foram carregados para esta região.",
            }}
          />
        ) : null}
        {dados?.indicadores.map((indicador) => (
          <section key={`${indicador.indicadorId}-${indicador.periodoInicio}`} aria-label={indicador.nome}>
            <h3 className="font-medium">{indicador.nome}</h3>
            <p className="text-2xl font-semibold">
              {indicador.valorTotal.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}{" "}
              <span className="text-sm font-normal text-muted-foreground">{indicador.unidade}</span>
            </p>
            <p className="text-sm text-muted-foreground">
              Período do fato: {formatarData(indicador.periodoInicio)} a {formatarData(indicador.periodoFim)}.
            </p>
            <p className="text-sm">{indicador.definicao}</p>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Limitação: </span>
              {indicador.limitacao}
            </p>
            {indicador.fontes.map((fonte) => (
              <LinhaFonte key={fonte.url} fonte={fonte} />
            ))}
          </section>
        ))}
        {dados?.lacunas.map((item) => (
          <section key={item.indicadorId} aria-label={item.nome}>
            <h3 className="font-medium">{item.nome}</h3>
            <BlocoLacuna lacuna={item.lacuna} />
          </section>
        ))}
        {dados ? <p className="text-xs text-muted-foreground">{dados.nota}</p> : null}
      </CardContent>
    </Card>
  );
}

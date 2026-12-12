/**
 * Item 13 — Obras paradas (apresentação).
 * Pago/falta/contratante/tempo parada sempre com data-base; "falta" só como
 * publicado pela fonte ou diferença previsto−pago rotulada — nunca estimativa.
 * Ligação: GET /api/rodada3/obras-paradas?uf=&municipio=
 */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BlocoLacuna, EstadoCarregando, LinhaFonte, formatarData, formatarReais, type FonteOficial, type Lacuna } from "./comum";

export type ObraItem = {
  idExterno: string;
  nome: string;
  municipioNome: string;
  uf: string;
  orgaoContratante: string;
  executor?: string;
  situacao: "paralisada" | "inacabada";
  dataBase: string;
  dataParalisacao?: string;
  motivoParalisacao?: string;
  valorPrevisto?: number;
  valorPago?: number;
  percentualExecutado?: number;
  tempoParada: { status: "ok"; dias: number; mesesAproximados: number; de: string; ate: string } | Lacuna;
  quantoFalta:
    | { status: "publicado-pela-fonte"; valor: number; fonte: FonteOficial }
    | { status: "diferenca-previsto-pago"; valor: number; dataBase: string; aviso: string }
    | Lacuna;
  fonte: FonteOficial;
};

export type ObrasDados = {
  obras: ObraItem[];
  agregadosPorDataBase: Array<{
    dataBase: string;
    total: number;
    paralisadas: number;
    inacabadas: number;
    somaPrevisto: number;
    comPrevisto: number;
  }>;
  nota: string;
};

function TextoQuantoFalta({ obra }: { obra: ObraItem }) {
  const q = obra.quantoFalta;
  if (q.status === "publicado-pela-fonte") {
    return <p>Quanto falta (publicado pela fonte): <span className="font-medium">{formatarReais(q.valor)}</span></p>;
  }
  if (q.status === "diferenca-previsto-pago") {
    return (
      <p>
        Previsto − pago em {formatarData(q.dataBase)}: <span className="font-medium">{formatarReais(q.valor)}</span>
        <br />
        <span className="text-muted-foreground">{q.aviso}</span>
      </p>
    );
  }
  return <BlocoLacuna lacuna={q} />;
}

export default function ObrasParadas({
  dados,
  carregando,
  rotuloRecorte,
}: {
  dados?: ObrasDados | null;
  carregando?: boolean;
  rotuloRecorte?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Obras paradas{rotuloRecorte ? ` — ${rotuloRecorte}` : ""}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando || !dados ? (
          <EstadoCarregando rotulo="obras paradas" />
        ) : dados.obras.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma obra paralisada/inacabada com fonte oficial carregada para este recorte. Isso é
            lacuna de coleta, não prova de que não existam obras paradas.
          </p>
        ) : (
          <>
            {dados.agregadosPorDataBase.map((g) => (
              <p key={g.dataBase} className="text-sm text-muted-foreground">
                Posição em {formatarData(g.dataBase)}: {g.total} obra(s) — {g.paralisadas} paralisada(s),{" "}
                {g.inacabadas} inacabada(s)
                {g.comPrevisto > 0
                  ? ` · soma do previsto das ${g.comPrevisto} com valor publicado: ${formatarReais(g.somaPrevisto)}`
                  : ""}
                . Bases com data-base diferente não são somadas juntas.
              </p>
            ))}
            <ul className="space-y-4 text-sm">
              {dados.obras.map((o) => (
                <li key={`${o.idExterno}-${o.dataBase}`} className="rounded-md border p-3">
                  <p className="font-medium">{o.nome}</p>
                  <p className="text-muted-foreground">
                    {o.municipioNome} · {o.uf} · {o.situacao === "paralisada" ? "Paralisada" : "Inacabada"} ·
                    posição em {formatarData(o.dataBase)}
                  </p>
                  <p>
                    Contratante/repassador: {o.orgaoContratante}
                    {o.executor ? ` · Executor: ${o.executor}` : ""}
                  </p>
                  {o.motivoParalisacao && <p>Motivo registrado na fonte: {o.motivoParalisacao}</p>}
                  <p>
                    {o.tempoParada.status === "ok"
                      ? `Parada há ${o.tempoParada.dias} dias (desde ${formatarData(o.tempoParada.de)}, até a data-base).`
                      : o.tempoParada.motivo}
                  </p>
                  <p>
                    {o.valorPrevisto !== undefined && <>Previsto: {formatarReais(o.valorPrevisto)}. </>}
                    {o.valorPago !== undefined && <>Pago: {formatarReais(o.valorPago)}. </>}
                    {o.percentualExecutado !== undefined && <>Executado: {o.percentualExecutado}% (fonte).</>}
                  </p>
                  <TextoQuantoFalta obra={o} />
                  <LinhaFonte fonte={o.fonte} />
                </li>
              ))}
            </ul>
          </>
        )}
        {dados && <p className="text-xs text-muted-foreground">{dados.nota}</p>}
      </CardContent>
    </Card>
  );
}

import { Card } from "@/components/ui/card";
import { FonteLink, Lacunas, moeda, percentual } from "./comum";

/** Espelha server/rodada1/emendas.ts (cliente não importa o servidor). */
export type EmendaView = {
  codigo: string | null;
  ano: number;
  tipo: string | null;
  autorNome: string | null;
  localidadeOriginal: string | null;
  municipio: string | null;
  uf: string | null;
  funcao: string | null;
  orgaoExecutor: string | null;
  empenhadoCents: number | null;
  pagoCents: number | null;
  fonteUrl: string;
};

export type EmendasDestinoData = {
  ano: number;
  fonteUrl?: string;
  totalFiltradas: number;
  notaVinculo?: string | null;
  resumo: {
    execucao: {
      empenhadoCents: number;
      liquidadoCents: number;
      pagoCents: number;
      percentualPagoSobreEmpenhado: number | null;
    };
    porDestino: Array<{ destino: string; registros: number; pagoCents: number }>;
    lacunas: string[];
  };
  emendas: EmendaView[];
};

export default function EmendasDestino({ data }: { data: EmendasDestinoData }) {
  const { execucao } = data.resumo;
  return (
    <Card className="space-y-4 p-4">
      <div>
        <h3 className="text-lg font-semibold">Emendas parlamentares com destino · {data.ano}</h3>
        <p className="text-sm text-muted-foreground">
          {data.totalFiltradas} registro(s) na fonte oficial. Empenhado {moeda(execucao.empenhadoCents)} ·
          liquidado {moeda(execucao.liquidadoCents)} · pago {moeda(execucao.pagoCents)} (
          {percentual(execucao.percentualPagoSobreEmpenhado)} do empenhado). São etapas do mesmo
          recurso: não some os três valores.
        </p>
        {data.notaVinculo ? <p className="text-sm text-muted-foreground">{data.notaVinculo}</p> : null}
      </div>

      {data.resumo.porDestino.length ? (
        <div>
          <h4 className="font-medium">Para onde foi (localidade como a fonte escreve)</h4>
          <ul className="mt-2 space-y-1 text-sm">
            {data.resumo.porDestino.slice(0, 10).map((destino) => (
              <li key={destino.destino} className="flex flex-wrap justify-between gap-2 border-b py-1">
                <span>
                  {destino.destino} · {destino.registros} emenda(s)
                </span>
                <span>pago {moeda(destino.pagoCents)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.emendas.length ? (
        <ul className="space-y-2">
          {data.emendas.map((emenda, indice) => (
            <li key={emenda.codigo ?? indice} className="rounded-md border p-3 text-sm">
              <p className="font-medium">
                {emenda.autorNome ?? "Autor não informado"} · {emenda.localidadeOriginal ?? "destino não informado"}
              </p>
              <p className="text-muted-foreground">
                {emenda.tipo ?? "tipo não informado"}
                {emenda.funcao ? ` · função ${emenda.funcao}` : ""}
                {emenda.orgaoExecutor ? ` · órgão ${emenda.orgaoExecutor}` : " · órgão executor não consta desta fonte"}
              </p>
              <p>
                Empenhado {moeda(emenda.empenhadoCents)} · pago {moeda(emenda.pagoCents)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">Nenhuma emenda retornada pela fonte oficial para este filtro.</p>
      )}

      <Lacunas itens={data.resumo.lacunas} />
      <FonteLink nome="Portal da Transparência (CGU)" url={data.fonteUrl} />
    </Card>
  );
}

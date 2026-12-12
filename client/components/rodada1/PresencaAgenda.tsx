import { Card } from "@/components/ui/card";
import { FonteLink, Lacunas, percentual } from "./comum";

/** Espelha server/rodada1/presencaAgenda.ts (cliente não importa o servidor). */
export type PresencaRegistroView = {
  eventoId: string;
  tipoEvento: string | null;
  descricao: string | null;
  orgaoSigla: string | null;
  local: string | null;
  inicio: string | null;
  situacao: string | null;
  presenca: "registrada" | "ausencia_registrada" | "agenda" | "nao_informada";
  fonteUrl: string;
};

export type PresencaAgendaData = {
  registros: PresencaRegistroView[];
  presencasRegistradas: number;
  ausenciasRegistradas: number;
  eventosAgenda: number;
  eventosSemInformacaoPresenca: number;
  percentualPresenca: number | null;
  denominadorSessoesElegiveis: number | null;
  lacunas: string[];
  fonteUrl?: string;
};

const ROTULO: Record<PresencaRegistroView["presenca"], string> = {
  registrada: "Presença registrada",
  ausencia_registrada: "Ausência registrada na lista oficial",
  agenda: "Na agenda (ainda não é presença)",
  nao_informada: "Presença não informada pela fonte",
};

export default function PresencaAgenda({ data }: { data: PresencaAgendaData }) {
  return (
    <Card className="space-y-4 p-4">
      <div>
        <h3 className="text-lg font-semibold">Presença e agenda</h3>
        <p className="text-sm text-muted-foreground">
          {data.presencasRegistradas} presença(s) registrada(s) em lista oficial ·{" "}
          {data.eventosAgenda} evento(s) de agenda ·{" "}
          {data.percentualPresenca !== null
            ? `${percentual(data.percentualPresenca)} de ${data.denominadorSessoesElegiveis} sessões elegíveis`
            : "percentual de frequência não calculado sem denominador oficial de sessões elegíveis"}
          .
        </p>
      </div>
      {data.registros.length ? (
        <ul className="space-y-2">
          {data.registros.map((registro) => (
            <li key={registro.eventoId} className="rounded-md border p-3 text-sm">
              <p className="font-medium">
                {registro.tipoEvento ?? "Evento parlamentar"}
                {registro.orgaoSigla ? ` · ${registro.orgaoSigla}` : ""}
              </p>
              <p className="text-muted-foreground">
                {registro.inicio ?? "data não informada"}
                {registro.local ? ` · ${registro.local}` : ""}
                {registro.situacao ? ` · ${registro.situacao}` : ""}
              </p>
              <p>{ROTULO[registro.presenca]}</p>
              {registro.descricao ? <p className="text-muted-foreground">{registro.descricao}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">
          Ainda não há lista oficial de presença integrada para este parlamentar. Presença não é
          inferida de votação, discurso ou pauta.
        </p>
      )}
      <Lacunas itens={data.lacunas} />
      <FonteLink nome="Dados abertos da casa legislativa" url={data.fonteUrl ?? data.registros[0]?.fonteUrl} />
    </Card>
  );
}

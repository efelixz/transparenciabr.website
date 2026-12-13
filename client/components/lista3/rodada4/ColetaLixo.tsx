/**
 * Lista 3, item 19 — Coleta de lixo/reciclagem (apresentação).
 * Só registros do município consultado, com fonte da prefeitura e data
 * de coleta. Cidade sem coleta oficial é lacuna — nunca horário de
 * outra cidade.
 * Ligação: GET /api/lista3/rodada4/coleta-lixo?ibge=&municipio=
 */
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BlocoLacuna,
  EstadoCarregando,
  LinhaFonte,
  type FonteOficial,
  type Lacuna,
} from "./comum";

export type RegistroColetaItem = {
  tipo: "domiciliar" | "seletiva-reciclagem" | "ecoponto" | "volumosos-entulho";
  municipioNome: string;
  uf: string;
  bairroOuRegiao?: string;
  dias: string[];
  horarioInicio?: string;
  horarioFim?: string;
  enderecoPublicado?: string;
  observacaoNaFonte?: string;
  fonte: FonteOficial;
};

export type ColetaDados = {
  municipioNome: string | null;
  registros: RegistroColetaItem[];
  lacunas: Lacuna[];
  nota: string;
};

const ROTULO_TIPO: Record<RegistroColetaItem["tipo"], string> = {
  domiciliar: "Coleta domiciliar",
  "seletiva-reciclagem": "Coleta seletiva / reciclagem",
  ecoponto: "Ecoponto",
  "volumosos-entulho": "Volumosos / entulho",
};

const ROTULO_DIA: Record<string, string> = {
  seg: "segunda",
  ter: "terça",
  qua: "quarta",
  qui: "quinta",
  sex: "sexta",
  sab: "sábado",
  dom: "domingo",
};

export default function ColetaLixo({
  dados,
  carregando,
}: {
  dados?: ColetaDados | null;
  carregando?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Coleta de lixo e reciclagem{dados?.municipioNome ? ` — ${dados.municipioNome}` : ""}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando ? <EstadoCarregando rotulo="coleta do município" /> : null}
        {!carregando && !dados ? (
          <BlocoLacuna
            lacuna={{ status: "indisponivel", motivo: "Os dados de coleta ainda não foram carregados." }}
          />
        ) : null}
        {dados?.registros.map((registro, i) => (
          <section
            key={`${registro.tipo}-${registro.bairroOuRegiao ?? registro.enderecoPublicado ?? i}`}
            aria-label={ROTULO_TIPO[registro.tipo]}
            className="space-y-1"
          >
            <h3 className="font-medium">
              {ROTULO_TIPO[registro.tipo]}
              {registro.bairroOuRegiao ? ` — ${registro.bairroOuRegiao}` : ""}
            </h3>
            <p className="text-sm">
              Dias (segundo a prefeitura):{" "}
              {registro.dias.map((d) => ROTULO_DIA[d] ?? d).join(", ")}
              {registro.horarioInicio
                ? ` · a partir das ${registro.horarioInicio}${registro.horarioFim ? ` até ${registro.horarioFim}` : ""}`
                : " · horário não declarado na fonte oficial"}
            </p>
            {registro.enderecoPublicado ? (
              <p className="text-sm">Endereço publicado: {registro.enderecoPublicado}</p>
            ) : null}
            {registro.observacaoNaFonte ? (
              <p className="text-sm text-muted-foreground">{registro.observacaoNaFonte}</p>
            ) : null}
            <LinhaFonte fonte={registro.fonte} />
          </section>
        ))}
        {dados?.lacunas.map((lacuna, i) => (
          <BlocoLacuna key={i} lacuna={lacuna} />
        ))}
        {dados ? <p className="text-xs text-muted-foreground">{dados.nota}</p> : null}
      </CardContent>
    </Card>
  );
}

import { safeHref } from "@shared/safe-url";
import { Card } from "@/components/ui/card";
import { FonteLink, Lacunas, moeda, percentual } from "./comum";

/** Espelha server/rodada1/financiamento.ts. Documento do doador nunca chega aqui. */
export type QuemFinanciaData = {
  eleicoes: number[];
  totalDeclaradoCents: number;
  porTipoDoador: Array<{
    tipo: "pessoaFisica" | "pessoaJuridica" | "naoIdentificado";
    rotulo: string;
    totalCents: number;
    percentualDoTotal: number | null;
  }>;
  porTipoParcial: boolean;
  topDoadores: Array<{
    nomeDeclarado: string;
    tipo: "pessoaFisica" | "pessoaJuridica" | "naoIdentificado";
    totalCents: number;
    eleicoes: number[];
    hashExibicao: string | null;
    vinculo: { slug: string; rotulo: string; fonteUrl: string } | null;
  }>;
  lacunas: string[];
  limitacoes: string[];
};

const TIPO_CURTO = {
  pessoaFisica: "pessoa física",
  pessoaJuridica: "pessoa jurídica",
  naoIdentificado: "tipo não identificado",
} as const;

export default function QuemFinancia({ data }: { data: QuemFinanciaData }) {
  return (
    <Card className="space-y-4 p-4">
      <div>
        <h3 className="text-lg font-semibold">Quem financia</h3>
        <p className="text-sm text-muted-foreground">
          Receitas declaradas ao TSE
          {data.eleicoes.length ? ` nas eleições importadas (${data.eleicoes.join(", ")})` : ""}:{" "}
          {moeda(data.totalDeclaradoCents)}, incluindo recursos estimáveis. Documento do doador
          (CPF/CNPJ) não é exibido.
        </p>
      </div>

      {data.porTipoDoador.length ? (
        <div>
          <h4 className="font-medium">
            Por tipo de doador{data.porTipoParcial ? " (parcial: há eleição sem essa separação)" : ""}
          </h4>
          <ul className="mt-2 space-y-1 text-sm">
            {data.porTipoDoador.map((bucket) => (
              <li key={bucket.tipo} className="flex flex-wrap justify-between gap-2 border-b py-1">
                <span>{bucket.rotulo}</span>
                <span>
                  {moeda(bucket.totalCents)} · {percentual(bucket.percentualDoTotal)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.topDoadores.length ? (
        <div>
          <h4 className="font-medium">Maiores fontes declaradas (recorte, não a lista completa)</h4>
          <ul className="mt-2 space-y-2 text-sm">
            {data.topDoadores.map((doador, indice) => (
              <li key={`${doador.hashExibicao ?? doador.nomeDeclarado}-${indice}`} className="rounded-md border p-3">
                <p className="font-medium">
                  {doador.nomeDeclarado} · {moeda(doador.totalCents)}
                </p>
                <p className="text-muted-foreground">
                  {TIPO_CURTO[doador.tipo]} · eleições {doador.eleicoes.join(", ")}
                  {doador.hashExibicao ? ` · hash ${doador.hashExibicao}…` : " · sem hash persistido na base"}
                </p>
                {doador.vinculo ? (
                  <p>
                    Vínculo verificado: {doador.vinculo.rotulo} (
                    <a className="underline" href={safeHref(doador.vinculo.fonteUrl)} target="_blank" rel="noreferrer">
                      fonte da verificação
                    </a>
                    )
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm">
          Nenhuma prestação de contas do TSE importada para este perfil. Ausência de dado não
          significa receita zero.
        </p>
      )}

      <Lacunas itens={[...data.limitacoes, ...data.lacunas]} titulo="Limites desta leitura" />
      <FonteLink nome="TSE — prestação de contas de campanha" />
    </Card>
  );
}

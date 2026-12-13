import { safeHref } from "@shared/safe-url";
import { Card } from "@/components/ui/card";

/**
 * Transporte público municipal da cidade do recorte (piloto São Paulo/SP).
 * Espelha a resposta de GET /api/local/transporte (server/local/transporte.ts);
 * tipos duplicados aqui para o cliente não importar código de servidor.
 * Regra de exibição: número só com fonte e período; cálculo só com fórmula;
 * o que falta aparece como lacuna, nunca como zero ou estimativa.
 */
export type TransporteFonte = {
  nome: string;
  url: string;
  coletadoEm: string;
  atualizadoNaFonteEm?: string;
};

export type TransportePeriodo = { inicio: string; fim: string; rotulo: string };

export type TransporteCidadeData = {
  estado: "parcial" | "sem-dado";
  uf: string;
  municipioNome: string;
  codigoIbge: string | null;
  orgaoGestor: string | null;
  tarifa: {
    basicaOnibus: number;
    valeTransporteOnibus?: number;
    estudanteOnibus?: number;
    integracaoOnibusTrilhosComum?: number;
    vigenciaInicio: string;
    ato: string;
    fonte: TransporteFonte;
  } | null;
  subsidio: {
    valor: number;
    precisao: "exato" | "arredondado";
    periodo: TransportePeriodo;
    descricao: string;
    fonte: TransporteFonte;
  } | null;
  passageiros: {
    total: number;
    periodo: TransportePeriodo;
    definicao: string;
    fonte: TransporteFonte;
  } | null;
  subsidioPorPassageiro:
    | {
        status: "ok";
        aproximado: boolean;
        porPassageiro: number;
        subsidio: number;
        passageiros: number;
        periodo: TransportePeriodo;
        formula: string;
      }
    | { status: "sem-subsidio" | "sem-passageiros" }
    | { status: "periodos-diferentes"; subsidioPeriodo: TransportePeriodo; passageirosPeriodo: TransportePeriodo };
  concessionariasQuantidade: { total: number; periodo: TransportePeriodo; fonte: TransporteFonte } | null;
  concessionarias: { nome: string; lote?: string; contrato?: string; fonte: TransporteFonte }[];
  custoReferencia: {
    custoPorPassageiroEquivalente: number;
    tarifaTecnica?: number;
    base: string;
    fonte: TransporteFonte;
  } | null;
  lacunas: string[];
};

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUM = new Intl.NumberFormat("pt-BR");

function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  return dia && mes && ano ? `${dia}/${mes}/${ano}` : iso;
}

function FonteLinha({ fonte }: { fonte: TransporteFonte }) {
  return (
    <span className="block text-xs leading-5 text-muted-foreground">
      Fonte:{" "}
      <a className="text-primary underline" href={safeHref(fonte.url)} target="_blank" rel="noreferrer">
        {fonte.nome}
      </a>{" "}
      · coletado em {dataBr(fonte.coletadoEm)}
      {fonte.atualizadoNaFonteEm ? ` · fonte atualizada em ${dataBr(fonte.atualizadoNaFonteEm)}` : ""}
    </span>
  );
}

export default function TransporteCidade({
  data,
  municipioNome,
  uf,
}: {
  /** Resposta da rota; null/undefined = ainda não carregado ou sem adaptador. */
  data?: TransporteCidadeData | null;
  municipioNome?: string;
  uf?: string;
}) {
  const cidade = data?.municipioNome || municipioNome || "esta cidade";
  const sigla = data?.uf || uf;

  // Payload fora do contrato (ex.: rota antiga) não vira número nem quebra a página.
  if (!data || data.estado === "sem-dado" || !data.subsidioPorPassageiro) {
    return (
      <Card className="p-5 md:p-6" aria-label="Transporte público">
        <h3 className="text-lg font-bold">Transporte público{data ? ` em ${cidade}${sigla ? ` (${sigla})` : ""}` : ""}</h3>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Ainda não há dados validados de transporte público para {cidade}: tarifa, subsídio e
          passageiros dependem do órgão gestor de cada cidade e não são estimados a partir de
          outras cidades. Quando houver ato tarifário oficial, passageiros do órgão gestor e
          subsídio do mesmo período, esta seção mostra quanto custa, quem paga e quem opera.
        </p>
        {data?.lacunas?.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-muted-foreground">
            {data.lacunas.map((lacuna) => (
              <li key={lacuna} className="break-words">{lacuna}</li>
            ))}
          </ul>
        ) : null}
      </Card>
    );
  }

  const calculo = data.subsidioPorPassageiro;
  return (
    <Card className="p-5 md:p-6" aria-label="Transporte público">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-bold">
          Transporte público em {cidade} ({data.uf})
        </h3>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">Dados parciais, com fonte por campo</span>
      </div>
      {data.orgaoGestor ? (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Órgão gestor: {data.orgaoGestor}.</p>
      ) : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section aria-label="Tarifa" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
          <h4 className="font-semibold">Tarifa do ônibus municipal</h4>
          {data.tarifa ? (
            <p className="mt-2 text-sm leading-6">
              <strong>{BRL.format(data.tarifa.basicaOnibus)}</strong> (crédito comum/dinheiro) desde{" "}
              {dataBr(data.tarifa.vigenciaInicio)}, pelo ato: {data.tarifa.ato}.
              {data.tarifa.valeTransporteOnibus ? (
                <span className="block">Vale-Transporte: {BRL.format(data.tarifa.valeTransporteOnibus)}.</span>
              ) : null}
              {data.tarifa.estudanteOnibus ? (
                <span className="block">Estudante pagante: {BRL.format(data.tarifa.estudanteOnibus)}.</span>
              ) : null}
              {data.tarifa.integracaoOnibusTrilhosComum ? (
                <span className="block">
                  Integração ônibus + metrô/trem (comum): {BRL.format(data.tarifa.integracaoOnibusTrilhosComum)}.
                </span>
              ) : null}
              <FonteLinha fonte={data.tarifa.fonte} />
            </p>
          ) : (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Tarifa vigente ainda não importada de ato oficial — sem ato, sem número.
            </p>
          )}
        </section>

        <section aria-label="Passageiros e subsídio" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
          <h4 className="font-semibold">Passageiros e subsídio</h4>
          {data.passageiros ? (
            <p className="mt-2 text-sm leading-6">
              <strong>{NUM.format(data.passageiros.total)} passageiros transportados</strong> em{" "}
              {data.passageiros.periodo.rotulo}. {data.passageiros.definicao}.
              <FonteLinha fonte={data.passageiros.fonte} />
            </p>
          ) : (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Passageiros do período ainda não importados do órgão gestor.
            </p>
          )}
          {data.subsidio ? (
            <p className="mt-3 text-sm leading-6">
              <strong>
                {data.subsidio.precisao === "arredondado" ? "≈ " : ""}
                {BRL.format(data.subsidio.valor)}
              </strong>{" "}
              de subsídio em {data.subsidio.periodo.rotulo}: {data.subsidio.descricao}.
              <FonteLinha fonte={data.subsidio.fonte} />
            </p>
          ) : (
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Subsídio do período ainda não importado de fonte oficial.
            </p>
          )}
        </section>
      </div>

      <section aria-label="Subsídio por passageiro" className="mt-4 min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
        <h4 className="font-semibold">Subsídio por passageiro transportado</h4>
        {calculo.status === "ok" ? (
          <p className="mt-2 text-sm leading-6">
            <strong>
              {calculo.aproximado ? "≈ " : ""}
              {BRL.format(calculo.porPassageiro)} por passageiro
            </strong>{" "}
            em {calculo.periodo.rotulo}: {BRL.format(calculo.subsidio)} ÷ {NUM.format(calculo.passageiros)}{" "}
            passageiros transportados ({calculo.formula}).
            <span className="block text-xs leading-5 text-muted-foreground">
              {calculo.aproximado
                ? "Aproximado porque a fonte publica o subsídio arredondado. "
                : ""}
              É só a parte paga pelo orçamento municipal por embarque — não é o custo total do
              sistema nem o que cada pessoa pagou; tarifa, vale-transporte e gratuidades entram
              em outras contas.
            </span>
          </p>
        ) : (
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {calculo.status === "periodos-diferentes"
              ? `Não dá para calcular: o subsídio é de ${calculo.subsidioPeriodo.rotulo} e os passageiros são de ${calculo.passageirosPeriodo.rotulo}. Dividir períodos diferentes distorceria o valor por passageiro.`
              : "Não dá para calcular ainda: falta subsídio ou passageiros oficiais do mesmo período. Sem os dois lados da divisão, não há número."}
          </p>
        )}
        {data.custoReferencia ? (
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Referência da planilha tarifária: custo de{" "}
            {BRL.format(data.custoReferencia.custoPorPassageiroEquivalente)} por passageiro
            equivalente
            {data.custoReferencia.tarifaTecnica
              ? ` e tarifa técnica de ${BRL.format(data.custoReferencia.tarifaTecnica)}`
              : ""}
            . {data.custoReferencia.base} — por isso não se compara direto com o subsídio por
            passageiro transportado acima.
            <FonteLinha fonte={data.custoReferencia.fonte} />
          </p>
        ) : null}
      </section>

      <section aria-label="Quem opera" className="mt-4 min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
        <h4 className="font-semibold">Quem opera</h4>
        {data.concessionarias.length ? (
          <ul className="mt-2 space-y-2 text-sm leading-6">
            {data.concessionarias.map((concessionaria) => (
              <li key={`${concessionaria.nome}-${concessionaria.lote ?? ""}`} className="break-words">
                {concessionaria.nome}
                {concessionaria.lote ? ` · lote ${concessionaria.lote}` : ""}
                {concessionaria.contrato ? ` · contrato ${concessionaria.contrato}` : ""}
                <FonteLinha fonte={concessionaria.fonte} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {data.concessionariasQuantidade
              ? `A fonte declara ${NUM.format(data.concessionariasQuantidade.total)} concessionárias em ${data.concessionariasQuantidade.periodo.rotulo}, mas a lista nominal com lotes e contratos ainda não foi importada — quantidade não substitui a lista de quem recebe.`
              : "Concessionárias e contratos ainda não importados."}
            {data.concessionariasQuantidade ? <FonteLinha fonte={data.concessionariasQuantidade.fonte} /> : null}
          </p>
        )}
      </section>

      {data.lacunas.length ? (
        <div className="mt-4 text-sm leading-6">
          <h4 className="font-semibold">O que ainda falta</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {data.lacunas.map((lacuna) => (
              <li key={lacuna} className="break-words">{lacuna}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

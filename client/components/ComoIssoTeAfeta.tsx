import { safeHref } from "@shared/safe-url";
import { Card } from "@/components/ui/card";
import type { CustoPorHabitante } from "@/lib/localidade";

export type ImpactEvidence = "fato" | "inferencia" | "hipotese";

export type ImpactItem = {
  text: string;
  evidence?: ImpactEvidence;
  source?: { name: string; url?: string; date?: string };
};

export type ComoIssoTeAfetaData = {
  /** suficiente: há fonte para cada seção principal. parcial: faltam dados. insuficiente: não estimar. */
  completeness: "suficiente" | "parcial" | "insuficiente";
  status?: string;
  oQueAconteceu?: ImpactItem[];
  naSuaCidade?: ImpactItem[];
  noSeuBolso?: ImpactItem[];
  paraEmpresas?: ImpactItem[];
  quemGanhou?: ImpactItem[];
  quemPagou?: ImpactItem[];
  quemDecidiu?: ImpactItem[];
  compare?: ImpactItem[];
  fiscalizar?: ImpactItem[];
  /**
   * Custo por habitante já calculado por `custoPorHabitante` (lib/localidade).
   * Só vira número com população oficial IBGE do mesmo ano do fato; nos outros
   * estados o componente mostra a lacuna, nunca uma estimativa substituta.
   */
  custoPorHabitante?: CustoPorHabitante;
  incertezas?: string[];
  sources?: { name: string; url?: string; date?: string }[];
  confidence?: "alta" | "media" | "baixa";
  reviewed?: boolean;
};

const EVIDENCE_LABEL: Record<ImpactEvidence, string> = {
  fato: "Fato com fonte",
  inferencia: "Inferência a partir dos dados",
  hipotese: "Hipótese, ainda sem comprovação",
};

const SECTIONS: { key: keyof ComoIssoTeAfetaData; title: string }[] = [
  { key: "oQueAconteceu", title: "O que aconteceu" },
  { key: "naSuaCidade", title: "Na sua cidade" },
  { key: "noSeuBolso", title: "No seu bolso" },
  { key: "paraEmpresas", title: "Para empresas e setores" },
  { key: "quemGanhou", title: "Quem ganhou" },
  { key: "quemPagou", title: "Quem pagou" },
  { key: "quemDecidiu", title: "Quem decidiu" },
  { key: "compare", title: "Compare" },
  { key: "fiscalizar", title: "O que dá para cobrar e fiscalizar" },
];

/**
 * Explica impacto em linguagem simples sem inventar dado.
 * Beneficiário contratual (quem assinou e recebe) é separado de
 * beneficiário político, que só aparece com evidência própria.
 */
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUM = new Intl.NumberFormat("pt-BR");

function CustoPorHabitanteBloco({ custo }: { custo: CustoPorHabitante }) {
  return (
    <section aria-label="Custo por habitante" className="mt-4 min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h4 className="font-semibold">Custo por habitante</h4>
      {custo.status === "ok" ? (
        <p className="mt-2 text-sm leading-6">
          <strong>{BRL.format(custo.porHabitante)} por habitante</strong> em {custo.ano}
          {custo.municipioNome ? ` (${custo.municipioNome})` : ""}: {BRL.format(custo.valorTotal)} ÷{" "}
          {NUM.format(custo.habitantes)} habitantes estimados pelo IBGE para {custo.ano}.{" "}
          <span className="whitespace-nowrap rounded bg-secondary px-1.5 py-0.5 text-xs">{EVIDENCE_LABEL.inferencia}</span>
          <span className="block text-xs text-muted-foreground">
            Fonte da população:{" "}
            <a className="text-primary underline" href={safeHref(custo.fontePopulacao.url)} target="_blank" rel="noreferrer">
              {custo.fontePopulacao.nome}
            </a>
            . É uma divisão do valor publicado pela população do mesmo ano, não o que cada pessoa pagou.
          </span>
        </p>
      ) : (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {custo.status === "sem-valor"
            ? "Não dá para calcular: o valor publicado não consta neste registro."
            : custo.status === "sem-municipio-identificado"
              ? "Não dá para calcular: o município deste registro não foi identificado no IBGE, então não há população oficial para dividir."
              : `Não dá para calcular para ${custo.ano}: o IBGE não publicou estimativa de população municipal para esse ano${custo.anosDisponiveis.length ? ` (anos disponíveis na série consultada: ${custo.anosDisponiveis.join(", ")})` : ""}. Usar outro ano distorceria o custo por habitante.`}
        </p>
      )}
    </section>
  );
}

export default function ComoIssoTeAfeta({ data }: { data: ComoIssoTeAfetaData }) {
  const hasAnySection = SECTIONS.some(({ key }) => Array.isArray(data[key]) && (data[key] as ImpactItem[]).length > 0);
  return (
    <Card className="border-primary/20 bg-primary/5 p-5 md:p-6" aria-label="Como isso te afeta">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-bold">Como isso te afeta?</h3>
        {data.status ? <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">{data.status}</span> : null}
        {data.confidence ? (
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">Confiança {data.confidence}</span>
        ) : null}
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">
          {data.reviewed ? "Revisado" : "Sem revisão editorial ainda"}
        </span>
      </div>

      {data.completeness === "insuficiente" || !hasAnySection ? (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Ainda não há dados suficientes para estimar o impacto com responsabilidade. Quando houver
          fonte oficial de valor, finalidade, prazo e beneficiário, esta seção mostra o efeito no
          bolso, na cidade e nas empresas, com cálculo e fonte.
        </p>
      ) : (
        <>
          {data.completeness === "parcial" ? (
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Análise parcial: só entra aqui o que já tem fonte. O que falta está listado em
              incertezas, sem estimativa disfarçada de fato.
            </p>
          ) : null}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {SECTIONS.map(({ key, title }) => {
              const items = data[key] as ImpactItem[] | undefined;
              if (!items?.length) return null;
              return (
                <section key={key} aria-label={title} className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
                  <h4 className="font-semibold">{title}</h4>
                  <ul className="mt-2 space-y-2 text-sm leading-6">
                    {items.map((item, index) => (
                      <li key={index} className="break-words">
                        {item.text}{" "}
                        {item.evidence ? (
                          <span className="whitespace-nowrap rounded bg-secondary px-1.5 py-0.5 text-xs">
                            {EVIDENCE_LABEL[item.evidence]}
                          </span>
                        ) : null}
                        {item.source ? (
                          <span className="block text-xs text-muted-foreground">
                            Fonte:{" "}
                            {item.source.url ? (
                              <a className="text-primary underline" href={safeHref(item.source.url)} target="_blank" rel="noreferrer">
                                {item.source.name}
                              </a>
                            ) : (
                              item.source.name
                            )}
                            {item.source.date ? ` · ${item.source.date}` : ""}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
          {data.custoPorHabitante ? <CustoPorHabitanteBloco custo={data.custoPorHabitante} /> : null}
        </>
      )}

      {data.incertezas?.length ? (
        <div className="mt-4 text-sm leading-6">
          <h4 className="font-semibold">Riscos, contrapontos e o que ainda não dá para saber</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {data.incertezas.map((item, index) => (
              <li key={index} className="break-words">{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.sources?.length ? (
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          Fontes:{" "}
          {data.sources.map((source, index) => (
            <span key={index}>
              {index > 0 ? " · " : ""}
              {source.url ? (
                <a className="text-primary underline" href={safeHref(source.url)} target="_blank" rel="noreferrer">
                  {source.name}
                </a>
              ) : (
                source.name
              )}
              {source.date ? ` (${source.date})` : ""}
            </span>
          ))}
        </p>
      ) : null}
    </Card>
  );
}

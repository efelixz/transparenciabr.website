import { safeHref } from "@shared/safe-url";
import { LOCALIDADE_PILOTO } from "@/lib/localidade";
import { prepararMunicipio, type CargoMunicipalExibicao, type DadosMunicipio } from "./municipioModelo";
import { ROTULO_TIPO_FONTE } from "@/components/rodada2/tipos";

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUM = new Intl.NumberFormat("pt-BR");

function LinhaCargo({ cargo }: { cargo: CargoMunicipalExibicao }) {
  return (
    <li className="text-sm">
      <strong>{cargo.nome}</strong>
      {cargo.partido ? ` (${cargo.partido})` : ""}
      {cargo.situacao ? ` — ${cargo.situacao}` : ""}
      {cargo.mandatoInicio ? ` · mandato desde ${cargo.mandatoInicio}` : ""}
      <span className="block text-xs text-muted-foreground">
        {ROTULO_TIPO_FONTE[cargo.fonte.tipo]}:{" "}
        <a className="text-primary underline" href={safeHref(cargo.fonte.url)} target="_blank" rel="noreferrer">
          {cargo.fonte.nome}
        </a>
      </span>
    </li>
  );
}

function Lacuna({ texto }: { texto: string }) {
  return <p className="mt-1 text-sm italic text-muted-foreground">{texto}</p>;
}

/**
 * Item 9 — Página de município. Props-driven: o coordenador liga os dados
 * (TSE eleitos municipais, PNCP, IBGE) e a rota; sem dados, a página abre
 * no piloto SP mostrando lacunas por campo, nunca nomes/valores inventados.
 */
export function MunicipioView({ dados }: { dados: DadosMunicipio }) {
  const municipio = prepararMunicipio(dados);
  const { localidade } = municipio;
  return (
    <main className="mx-auto min-w-0 max-w-5xl px-4 py-6">
      <h1 className="text-2xl font-bold">
        {localidade.municipioNome} · {localidade.uf}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Código IBGE {localidade.municipioIbgeId}. Prefeito, vereadores, contratos e indicadores só aparecem com fonte;
        o que falta é lacuna da base, não ausência na cidade.
      </p>

      <section aria-label="Prefeito" className="mt-6">
        <h2 className="text-lg font-semibold">Prefeito</h2>
        {municipio.prefeito ? (
          <ul className="mt-2"><LinhaCargo cargo={municipio.prefeito} /></ul>
        ) : (
          <Lacuna texto="Sem registro de prefeito com fonte oficial ligado a este município nesta base (lacuna)." />
        )}
      </section>

      <section aria-label="Vereadores" className="mt-6">
        <h2 className="text-lg font-semibold">Vereadores</h2>
        {municipio.vereadores.length ? (
          <ul className="mt-2 grid gap-2">
            {municipio.vereadores.map((vereador) => (
              <LinhaCargo key={`${vereador.nome}-${vereador.mandatoInicio || ""}`} cargo={vereador} />
            ))}
          </ul>
        ) : (
          <Lacuna texto="Sem registros de vereadores com fonte oficial ligados a este município nesta base (lacuna)." />
        )}
      </section>

      <section aria-label="Contratos" className="mt-6">
        <h2 className="text-lg font-semibold">Contratos públicos ligados ao município</h2>
        {municipio.contratos.length ? (
          <ul className="mt-2 grid gap-3">
            {municipio.contratos.map((contrato) => (
              <li key={contrato.id} className="min-w-0 rounded-xl border border-border/60 p-3 text-sm">
                <strong>{contrato.orgao}</strong>
                {contrato.fornecedor ? ` · Fornecedor: ${contrato.fornecedor}` : " · Fornecedor não informado na fonte"}
                <span className="block">
                  {contrato.valor === null
                    ? "Valor não publicado na fonte (não é zero)."
                    : `Valor publicado: ${BRL.format(contrato.valor)}${contrato.anoPublicacao ? ` (${contrato.anoPublicacao})` : ""}.`}
                </span>
                {contrato.custo.status === "ok" ? (
                  <span className="block">
                    Custo por habitante: <strong>{BRL.format(contrato.custo.porHabitante)}</strong> ={" "}
                    {BRL.format(contrato.custo.valorTotal)} ÷ {NUM.format(contrato.custo.habitantes)} habitantes
                    estimados pelo IBGE para {contrato.custo.ano} (mesmo ano do contrato). É divisão do valor
                    publicado, não o que cada pessoa pagou.
                  </span>
                ) : contrato.custo.status === "sem-populacao-do-periodo" ? (
                  <span className="block italic text-muted-foreground">
                    Sem custo por habitante: o IBGE não publicou estimativa de população para {contrato.custo.ano}
                    {contrato.custo.anosDisponiveis.length
                      ? ` (anos disponíveis: ${contrato.custo.anosDisponiveis.join(", ")})`
                      : ""}
                    . Não usamos ano vizinho.
                  </span>
                ) : (
                  <span className="block italic text-muted-foreground">
                    Sem custo por habitante: valor, ano ou município não identificados na fonte.
                  </span>
                )}
                <span className="block text-xs text-muted-foreground">
                  {ROTULO_TIPO_FONTE[contrato.fonte.tipo]}:{" "}
                  <a className="text-primary underline" href={safeHref(contrato.fonte.url)} target="_blank" rel="noreferrer">
                    {contrato.fonte.nome}
                  </a>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Lacuna texto="Nenhum contrato ligado a este município nesta base (lacuna de cobertura da importação)." />
        )}
      </section>

      <section aria-label="Indicadores" className="mt-6">
        <h2 className="text-lg font-semibold">Indicadores</h2>
        {municipio.indicadores.length ? (
          <ul className="mt-2 grid gap-2 text-sm">
            {municipio.indicadores.map((indicador) => (
              <li key={indicador.rotulo}>
                {indicador.rotulo}:{" "}
                {indicador.valor === null ? (
                  <em className="text-muted-foreground">sem valor publicado (lacuna, não é zero)</em>
                ) : (
                  <strong>{NUM.format(indicador.valor)} {indicador.unidade}</strong>
                )}
                {indicador.ano ? ` · ${indicador.ano}` : " · ano não informado"}
                <span className="block text-xs text-muted-foreground">
                  {ROTULO_TIPO_FONTE[indicador.fonte.tipo]}:{" "}
                  <a className="text-primary underline" href={safeHref(indicador.fonte.url)} target="_blank" rel="noreferrer">
                    {indicador.fonte.nome}
                  </a>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Lacuna texto="Nenhum indicador com fonte para este município nesta base (lacuna)." />
        )}
      </section>

      {municipio.lacunas.length > 0 && (
        <section aria-label="Lacunas desta página" className="mt-6 rounded-xl bg-secondary/50 p-4">
          <h2 className="text-base font-semibold">O que falta nesta página</h2>
          <ul className="mt-2 list-disc pl-5 text-sm">
            {municipio.lacunas.map((lacuna) => (
              <li key={lacuna}>{lacuna}</li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

/** Página padrão (piloto SP, sem dados ligados): só lacunas honestas. */
export default function MunicipioPage({ dados }: { dados?: DadosMunicipio }) {
  return <MunicipioView dados={dados ?? { localidade: LOCALIDADE_PILOTO }} />;
}

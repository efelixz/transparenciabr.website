import { safeHref } from "@shared/safe-url";
import { useState } from "react";
import { Card } from "@/components/ui/card";

/**
 * Preço de combustível da ANP no município (camada local).
 *
 * Componente de apresentação: quem busca é a página (coordenador liga no
 * RadarRegional com combustivelCidadeUrl + useQuery, como os outros cards).
 * Os tipos espelham a resposta de GET /api/local/combustivel
 * (server/local/combustivelRota.ts) — duplicados porque o cliente não importa
 * de server/; se a rota mudar, mude aqui também (ou promova p/ shared/api.ts).
 *
 * Regras: média é da amostra (nº de coletas sempre junto), semana e fonte
 * sempre visíveis, decomposição só com fonte própria (hoje: lacuna honesta),
 * impacto por perfil só com premissas visíveis/editáveis e cálculo mostrado.
 * Nada aqui estima preço quando a ANP não coletou o município.
 */

export type CombustivelSemana = {
  semanaInicio: string;
  coletas: number;
  precoMedio: number;
  precoMinimo: number;
  precoMaximo: number;
  primeiraColeta: string;
  ultimaColeta: string;
  arquivoUrl: string;
  coletadoEm: string | null;
};

export type CombustivelComparacao = {
  precoMedioPonderado: number;
  coletas: number;
  municipios: number;
};

export type CombustivelCidadeDados = {
  status: "ok" | "municipio-sem-coleta" | "sem-dados" | "indisponivel";
  detalhe: string;
  municipio: { ibgeId: number; nome: string; uf: string } | null;
  produto: string;
  unidade: string | null;
  serie: CombustivelSemana[];
  comparacao: {
    semanaInicio: string;
    estado: CombustivelComparacao | null;
    nacional: CombustivelComparacao | null;
  } | null;
  cobertura: { semanaMaisRecente: string | null; municipiosNaSemanaMaisRecente: number; coletadoEm: string | null };
  decomposicao: { status: "indisponivel"; motivo: string };
  limitacoes: string[];
  fonte: { nome: string; pagina: string };
};

export type CombustivelCidadeProps = {
  /** Resposta da rota; null/undefined enquanto carrega ou sem município selecionado. */
  dados?: CombustivelCidadeDados | null;
  carregando?: boolean;
  erro?: boolean;
  /** Rótulo do recorte p/ estados sem dado (ex.: "São Paulo · SP"). */
  recorteLabel?: string;
};

/** URL da rota p/ a página buscar (state+city ou ibgeId; produto padrão GASOLINA). */
export function combustivelCidadeUrl(input: {
  state?: string;
  city?: string;
  ibgeId?: number;
  produto?: string;
  semanas?: number;
}): string {
  const params = new URLSearchParams();
  if (input.ibgeId) params.set("ibgeId", String(input.ibgeId));
  else {
    if (input.state) params.set("state", input.state);
    if (input.city) params.set("city", input.city);
  }
  if (input.produto) params.set("produto", input.produto);
  if (input.semanas) params.set("semanas", String(input.semanas));
  return `/api/local/combustivel?${params}`;
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUM = new Intl.NumberFormat("pt-BR");

function dataBr(iso: string | null | undefined): string {
  if (!iso) return "data não informada";
  const parsed = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? "data não informada" : parsed.toLocaleDateString("pt-BR");
}

function produtoLabel(produto: string): string {
  return produto.charAt(0) + produto.slice(1).toLowerCase();
}

/**
 * Perfis de impacto: premissas de exemplo, editáveis na tela — NÃO são média
 * oficial de nenhum grupo. O cálculo é mostrado com os números usados.
 */
const PERFIS = [
  { id: "carro", label: "Quem usa carro no dia a dia", kmMesPadrao: 1000, kmPorLitroPadrao: 10 },
  { id: "entregador", label: "Entregador / motorista de aplicativo", kmMesPadrao: 4000, kmPorLitroPadrao: 10 },
  { id: "moto", label: "Quem usa moto", kmMesPadrao: 1200, kmPorLitroPadrao: 35 },
] as const;

function ImpactoPorPerfil({ dados }: { dados: CombustivelCidadeDados }) {
  const [perfilId, setPerfilId] = useState<(typeof PERFIS)[number]["id"]>("carro");
  const perfil = PERFIS.find((item) => item.id === perfilId) || PERFIS[0];
  const [kmMes, setKmMes] = useState<number>(perfil.kmMesPadrao);
  const [kmPorLitro, setKmPorLitro] = useState<number>(perfil.kmPorLitroPadrao);
  const atual = dados.serie[0];
  const anterior = dados.serie[1];

  if (!atual) return null;
  if (dados.unidade !== "R$ / litro") {
    return (
      <section aria-label="Impacto por perfil" className="mt-4 min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
        <h4 className="font-semibold">Impacto por perfil</h4>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Não calculado para {produtoLabel(dados.produto)}: a unidade publicada é {dados.unidade || "outra"}, e converter
          para custo por km exigiria premissas de consumo que não temos com fonte. Sem premissa verificável, não estimamos.
        </p>
      </section>
    );
  }

  const premissasValidas = Number.isFinite(kmMes) && kmMes > 0 && Number.isFinite(kmPorLitro) && kmPorLitro > 0;
  const litrosMes = premissasValidas ? kmMes / kmPorLitro : null;
  const custoMes = litrosMes !== null ? litrosMes * atual.precoMedio : null;
  const deltaPreco = anterior ? atual.precoMedio - anterior.precoMedio : null;
  const deltaMes = litrosMes !== null && deltaPreco !== null ? litrosMes * deltaPreco : null;

  return (
    <section aria-label="Impacto por perfil" className="mt-4 min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h4 className="font-semibold">
        Impacto por perfil{" "}
        <span className="whitespace-nowrap rounded bg-secondary px-1.5 py-0.5 text-xs font-normal">
          Inferência a partir dos dados
        </span>
      </h4>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Premissas de exemplo, editáveis — não são média oficial de nenhum grupo. Ajuste para o seu uso; o cálculo usa o
        preço médio da amostra da semana de {dataBr(atual.semanaInicio)}.
      </p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Perfil de uso">
        {PERFIS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={perfilId === item.id}
            className={`min-h-11 rounded-xl border px-3 text-sm ${perfilId === item.id ? "border-primary bg-primary/10 font-semibold" : "border-border bg-card"}`}
            onClick={() => {
              setPerfilId(item.id);
              setKmMes(item.kmMesPadrao);
              setKmPorLitro(item.kmPorLitroPadrao);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">
          Km por mês (premissa)
          <input
            aria-label="Km por mês (premissa)"
            type="number"
            min={1}
            value={Number.isFinite(kmMes) ? kmMes : ""}
            onChange={(event) => setKmMes(Number(event.target.value))}
            className="block min-h-11 w-full rounded-xl border border-border bg-card px-3 text-base"
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Consumo do veículo, km por litro (premissa)
          <input
            aria-label="Consumo do veículo, km por litro (premissa)"
            type="number"
            min={1}
            step="0.5"
            value={Number.isFinite(kmPorLitro) ? kmPorLitro : ""}
            onChange={(event) => setKmPorLitro(Number(event.target.value))}
            className="block min-h-11 w-full rounded-xl border border-border bg-card px-3 text-base"
          />
        </label>
      </div>
      {premissasValidas && litrosMes !== null && custoMes !== null ? (
        <p className="mt-3 text-sm leading-6">
          Com essas premissas: {NUM.format(kmMes)} km ÷ {NUM.format(kmPorLitro)} km/l ={" "}
          <strong>{litrosMes.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} litros/mês</strong>;{" "}
          {litrosMes.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} l × {BRL.format(atual.precoMedio)}/l ={" "}
          <strong>{BRL.format(custoMes)} por mês</strong> só de {produtoLabel(dados.produto).toLowerCase()}.
          {deltaMes !== null && anterior && deltaPreco !== null ? (
            <>
              {" "}
              Contra a semana de {dataBr(anterior.semanaInicio)} ({BRL.format(anterior.precoMedio)}/l), a diferença de{" "}
              {BRL.format(deltaPreco)}/l equivale a <strong>{BRL.format(deltaMes)} no mês</strong> nesse perfil.
            </>
          ) : (
            <> Sem semana anterior na série importada, não há variação para comparar.</>
          )}
          <span className="block text-xs text-muted-foreground">
            É o efeito direto no tanque com as premissas acima. Repasse para frete, alimentos ou outros preços é
            hipótese sem fonte nesta página e não é estimado aqui.
          </span>
        </p>
      ) : (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Informe km por mês e consumo maiores que zero para ver o cálculo. Sem premissa, não estimamos.
        </p>
      )}
    </section>
  );
}

export default function CombustivelCidade({ dados, carregando, erro, recorteLabel }: CombustivelCidadeProps) {
  const titulo = dados?.produto ? `${produtoLabel(dados.produto)} no município` : "Combustível no município";
  return (
    <Card className="min-w-0 p-5 md:p-6" aria-label="Preço de combustível da ANP no município">
      <h3 className="text-lg font-bold">{titulo}</h3>
      {carregando ? (
        <p role="status" className="mt-3 text-sm leading-6 text-muted-foreground">
          Consultando preços coletados pela ANP{recorteLabel ? ` em ${recorteLabel}` : ""}…
        </p>
      ) : erro ? (
        <p role="alert" className="mt-3 text-sm leading-6 text-muted-foreground">
          Não foi possível consultar os preços da ANP agora. Isso é falha de consulta, não ausência de coleta no
          município. Tente atualizar.
        </p>
      ) : !dados ? (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Selecione um município para ver o preço médio da amostra de revendas coletada pela ANP, com número de coletas,
          semana e fonte. Sem município selecionado, nenhum preço é mostrado.
        </p>
      ) : dados.status !== "ok" || !dados.serie.length || !dados.municipio ? (
        <>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{dados.detalhe}</p>
          {dados.cobertura.semanaMaisRecente ? (
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Cobertura importada de {produtoLabel(dados.produto).toLowerCase()}: semana mais recente de{" "}
              {dataBr(dados.cobertura.semanaMaisRecente)},{" "}
              {NUM.format(dados.cobertura.municipiosNaSemanaMaisRecente)} municípios na amostra nacional.
            </p>
          ) : null}
          <FonteELimitacoes dados={dados} />
        </>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {dados.municipio.nome} · {dados.municipio.uf} — preço médio da amostra de revendas coletada pela ANP.
          </p>
          <p className="mt-3 text-3xl font-bold">
            {BRL.format(dados.serie[0].precoMedio)}
            <span className="text-base font-normal text-muted-foreground"> {dados.unidade}</span>
          </p>
          <p className="mt-2 text-sm leading-6">
            Semana de {dataBr(dados.serie[0].semanaInicio)} (coletas de {dataBr(dados.serie[0].primeiraColeta)} a{" "}
            {dataBr(dados.serie[0].ultimaColeta)}): média de <strong>{NUM.format(dados.serie[0].coletas)} coletas</strong>{" "}
            na amostra, entre {BRL.format(dados.serie[0].precoMinimo)} e {BRL.format(dados.serie[0].precoMaximo)}.{" "}
            <span className="whitespace-nowrap rounded bg-secondary px-1.5 py-0.5 text-xs">Fato com fonte</span>
          </p>

          {dados.comparacao && (dados.comparacao.estado || dados.comparacao.nacional) ? (
            <p className="mt-3 text-sm leading-6">
              Na mesma semana ({dataBr(dados.comparacao.semanaInicio)}), mesmo produto e unidade, média ponderada pelas
              coletas:{" "}
              {dados.comparacao.estado
                ? `estado ${BRL.format(dados.comparacao.estado.precoMedioPonderado)} (${NUM.format(dados.comparacao.estado.coletas)} coletas em ${NUM.format(dados.comparacao.estado.municipios)} municípios)`
                : "estado sem coleta comparável"}
              {dados.comparacao.nacional
                ? `; Brasil ${BRL.format(dados.comparacao.nacional.precoMedioPonderado)} (${NUM.format(dados.comparacao.nacional.coletas)} coletas em ${NUM.format(dados.comparacao.nacional.municipios)} municípios)`
                : ""}
              . Comparação só dentro da mesma semana/metodologia da ANP.
            </p>
          ) : null}

          {dados.serie.length > 1 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <caption className="pb-2 text-left font-semibold">Semanas importadas (amostra ANP)</caption>
                <thead>
                  <tr className="border-b border-border/60 text-muted-foreground">
                    <th scope="col" className="py-1 pr-3 font-medium">Semana de</th>
                    <th scope="col" className="py-1 pr-3 font-medium">Média da amostra</th>
                    <th scope="col" className="py-1 pr-3 font-medium">Mín–máx</th>
                    <th scope="col" className="py-1 font-medium">Coletas</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.serie.map((semana) => (
                    <tr key={semana.semanaInicio} className="border-b border-border/40">
                      <td className="py-1 pr-3">{dataBr(semana.semanaInicio)}</td>
                      <td className="py-1 pr-3">{BRL.format(semana.precoMedio)}</td>
                      <td className="py-1 pr-3">
                        {BRL.format(semana.precoMinimo)} – {BRL.format(semana.precoMaximo)}
                      </td>
                      <td className="py-1">{NUM.format(semana.coletas)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <section aria-label="Decomposição do preço" className="mt-4 min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
            <h4 className="font-semibold">Do que é feito esse preço?</h4>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{dados.decomposicao.motivo}</p>
          </section>

          <ImpactoPorPerfil dados={dados} />
          <FonteELimitacoes dados={dados} />
        </>
      )}
    </Card>
  );
}

function FonteELimitacoes({ dados }: { dados: CombustivelCidadeDados }) {
  return (
    <>
      {dados.limitacoes.length ? (
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm leading-6 text-muted-foreground">
          {dados.limitacoes.map((item) => (
            <li key={item} className="break-words">
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        Fonte:{" "}
        <a className="text-primary underline" href={safeHref(dados.fonte.pagina)} target="_blank" rel="noreferrer">
          {dados.fonte.nome}
        </a>
        {dados.serie[0]?.arquivoUrl ? (
          <>
            {" · "}
            <a className="text-primary underline" href={safeHref(dados.serie[0].arquivoUrl)} target="_blank" rel="noreferrer">
              arquivo CSV da coleta
            </a>
          </>
        ) : null}
        {dados.cobertura.coletadoEm ? <> · última importação em {dataBr(dados.cobertura.coletadoEm)}</> : null}
      </p>
    </>
  );
}

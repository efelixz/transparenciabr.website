import { safeHref } from "@shared/safe-url";
import { BlocoLacuna, LinhaFonte, Secao, dataBr, reais, type FonteIdentificada, type Lacuna } from "./comum";

/** Itens 12–15 — apresentação pura dos dados das rotas; lacuna nunca vira número. */

export type RankingCombustivel = {
  status: "ok" | "sem-dados"; produto: string; unidade: string | null; semanaInicio: string | null;
  mediaSemanaPonderada: number | null; coletasSemana: number; nota: string; lacunas: Lacuna[];
  fonte: { nome: string; url: string };
  ranking: { municipioNomeAnp: string; uf: string; precoMedio: number; coletas: number;
    primeiraColeta: string; ultimaColeta: string; diferencaParaMediaSemana: number;
    diferencaPercentual: number; amostraPequena: boolean }[];
  postos: { nome: string; bairro: string | null; preco: number; dataColeta: string;
    diferencaParaMediaMunicipio: number | null }[] | null;
};

export function CombustivelRanking({ dados }: { dados: RankingCombustivel }) {
  return (
    <Secao titulo={`Combustível mais barato — ${dados.produto} (ANP)`}>
      {dados.status !== "ok" || !dados.ranking.length
        ? dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)
        : (<>
          <p className="text-sm">Semana de {dataBr(dados.semanaInicio!)} · média da amostra na semana:{" "}
            <strong>{reais(dados.mediaSemanaPonderada!, 4)}/{dados.unidade}</strong> ({dados.coletasSemana} coletas)</p>
          <ol className="space-y-1 text-sm">
            {dados.ranking.map((r) => (
              <li key={`${r.uf}-${r.municipioNomeAnp}`}>
                {r.municipioNomeAnp}/{r.uf}: <strong>{reais(r.precoMedio, 4)}</strong>{" "}
                ({r.diferencaParaMediaSemana >= 0 ? "+" : ""}{reais(r.diferencaParaMediaSemana, 4)} vs. média da semana;{" "}
                {r.coletas} coletas de {dataBr(r.primeiraColeta)} a {dataBr(r.ultimaColeta)})
                {r.amostraPequena ? <span className="ml-1 rounded bg-muted px-1 text-xs">amostra pequena — cautela</span> : null}
              </li>
            ))}
          </ol>
          {dados.postos?.length ? (
            <div className="text-sm"><p className="font-medium">Postos na fonte (município escolhido):</p>
              <ul>{dados.postos.map((p, i) => (
                <li key={i}>{p.nome}{p.bairro ? ` (${p.bairro})` : ""}: {reais(p.preco)} em {dataBr(p.dataColeta)}
                  {p.diferencaParaMediaMunicipio !== null ? ` (${p.diferencaParaMediaMunicipio >= 0 ? "+" : ""}${reais(p.diferencaParaMediaMunicipio)} vs. média do município)` : ""}</li>
              ))}</ul></div>
          ) : null}
          {dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)}
        </>)}
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
      <p className="text-xs text-muted-foreground">Fonte oficial: <a className="underline" href={safeHref(dados.fonte.url)} target="_blank" rel="noreferrer">{dados.fonte.nome}</a></p>
    </Secao>
  );
}

export type CestaBasicaDados = {
  status: "ok" | "sem-pesquisa"; nota: string; lacunas: Lacuna[];
  variacaoMesAnteriorPercentual: number | null;
  comparacaoSalarioMinimo: { salarioMinimo: number; percentualDoSalario: number; fonte: FonteIdentificada } | null;
  registro: { municipioNome: string; uf: string; periodo: string; valorTotal: number; fonte: FonteIdentificada;
    itens: { nome: string; quantidade: number; unidade: string; precoMedio: number | null }[] } | null;
};

export function CestaBasica({ dados }: { dados: CestaBasicaDados }) {
  const r = dados.registro;
  return (
    <Secao titulo="Cesta básica da cidade">
      {!r ? dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />) : (<>
        <p className="text-sm">{r.municipioNome}/{r.uf} · {r.periodo}: <strong>{reais(r.valorTotal)}</strong>
          {dados.variacaoMesAnteriorPercentual !== null
            ? ` (${dados.variacaoMesAnteriorPercentual >= 0 ? "+" : ""}${dados.variacaoMesAnteriorPercentual}% vs. mês anterior, mesma pesquisa)` : ""}</p>
        <ul className="text-sm">{r.itens.map((i) => (
          <li key={i.nome}>{i.nome}: {i.quantidade} {i.unidade}{i.precoMedio !== null ? ` — ${reais(i.precoMedio)}` : ""}</li>))}</ul>
        {dados.comparacaoSalarioMinimo
          ? <p className="text-sm">= {dados.comparacaoSalarioMinimo.percentualDoSalario}% do salário mínimo oficial do mesmo período ({reais(dados.comparacaoSalarioMinimo.salarioMinimo)}).</p>
          : null}
        {dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)}
        <LinhaFonte fonte={r.fonte} />
      </>)}
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}

export type EscolasDados = {
  status: "ok" | "sem-dados"; lacunas: Lacuna[];
  escolas: { codigoInep: string; nome: string; rede?: string;
    indicadores: { chave: string; rotulo: string; valor: number | null; unidade: string;
      ano: number | null; limitacao: string; lacuna: Lacuna | null; fonte: FonteIdentificada | null }[] }[];
};

export function Escolas({ dados }: { dados: EscolasDados }) {
  return (
    <Secao titulo="Escola por escola (INEP)">
      {dados.status !== "ok" ? dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)
        : dados.escolas.map((e) => (
          <article key={e.codigoInep} className="rounded-md border p-3">
            <h4 className="text-sm font-semibold">{e.nome}{e.rede ? ` · rede ${e.rede}` : ""}</h4>
            <ul className="mt-1 space-y-1 text-sm">
              {e.indicadores.map((i) => (
                <li key={i.chave}>{i.rotulo}: {i.valor !== null
                  ? <><strong>{i.valor.toLocaleString("pt-BR")} {i.unidade}</strong> ({i.ano})</>
                  : <span className="text-muted-foreground">sem dado divulgado — {i.lacuna?.motivo}</span>}
                  <span className="block text-xs text-muted-foreground">{i.limitacao}</span></li>
              ))}
            </ul>
          </article>
        ))}
      <p className="text-xs text-muted-foreground">Comparação entre escolas só com o mesmo indicador e o mesmo ano.</p>
    </Secao>
  );
}

export type SaudeDados = {
  status: "ok" | "sem-dados"; lacunas: Lacuna[];
  orientacaoFontes: { rotulo: string; url: string }[];
  unidades: { nome: string; tipo: string; bairro?: string; lacunas: Lacuna[];
    repasses: { periodo: string; valor: number }[];
    indicadores: { rotulo: string; valor: number; unidade: string; periodo: string }[];
    espera: { valor: number; unidade: string; dataReferencia: string } | null }[];
};

export function SaudePerto({ dados }: { dados: SaudeDados }) {
  return (
    <Secao titulo="Saúde perto de você">
      {dados.status !== "ok" ? dados.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)
        : dados.unidades.map((u, idx) => (
          <article key={idx} className="rounded-md border p-3 text-sm">
            <h4 className="font-semibold">{u.nome} · {u.tipo.toUpperCase()}{u.bairro ? ` · ${u.bairro}` : ""}</h4>
            {u.espera
              ? <p>Espera oficial: <strong>{u.espera.valor} {u.espera.unidade}</strong> (referência {dataBr(u.espera.dataReferencia)}).</p>
              : <p className="text-muted-foreground">Sem dado oficial datado de fila/espera — não estimamos.</p>}
            {u.repasses.map((r, i) => <p key={i}>Repasse {r.periodo}: {reais(r.valor, 0)} (repasse não é gasto executado)</p>)}
            {u.indicadores.map((i, k) => <p key={k}>{i.rotulo}: {i.valor} {i.unidade} ({i.periodo})</p>)}
            {u.lacunas.map((l, i) => <BlocoLacuna key={i} lacuna={l} />)}
          </article>
        ))}
      <p className="text-xs text-muted-foreground">Fontes oficiais:{" "}
        {dados.orientacaoFontes.map((f) => (
          <a key={f.url} className="mr-2 underline" href={safeHref(f.url)} target="_blank" rel="noreferrer">{f.rotulo}</a>))}
      </p>
    </Secao>
  );
}

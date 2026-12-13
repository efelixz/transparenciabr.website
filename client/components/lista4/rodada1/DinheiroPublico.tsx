/**
 * Lista 4 · Rodada 1 (itens 1–5) — componentes de apresentação.
 * Recebem o JSON de /api/lista4/rodada1/* (o coordenador liga fetch/rota).
 * Regras na tela: lacuna nomeada nunca vira R$ 0; fórmula/metodologia/
 * critério sempre visíveis; nenhum texto declara irregularidade nem
 * conclui sobre preço; entrega só aparece se documentada.
 */
import { safeHref } from "@shared/safe-url";
import {
  Lacunas, LinhaFonte, Secao, ValorOuLacuna, dataBr, reais,
  type FonteOficial, type Lacuna,
} from "./comum";

// ── Item 1 · Rastro do real ─────────────────────────────────────────────────
export type RastroDados = {
  status: "ok" | "sem-dado"; titulo: string;
  etapas: { tipo: string; rotulo: string; status: "documentada" | "sem-documento";
    registros: { descricao: string; valor: number | null; data: string | null;
                 documentoId?: string | null; fonte: FonteOficial }[];
    totalEtapa: number | null; lacuna: string | null }[];
  registrosDescartados: number; lacunas: Lacuna[]; nota: string;
};

export function RastroDoReal({ dados }: { dados: RastroDados }) {
  return (
    <Secao titulo={`Rastro do real — ${dados.titulo}`}>
      <ol className="space-y-3">
        {dados.etapas.map((e) => (
          <li key={e.tipo} className="rounded-md border p-3">
            <p className="text-sm font-medium">{e.rotulo}
              {e.status === "sem-documento" && <span className="text-muted-foreground"> — sem documento nesta base</span>}
            </p>
            {e.status === "sem-documento"
              ? <p className="text-sm text-muted-foreground">{e.lacuna}</p>
              : <>
                  <ul className="mt-1 space-y-2 text-sm">
                    {e.registros.map((r, i) => (
                      <li key={i}>
                        {r.descricao}
                        {r.data ? ` · ${dataBr(r.data)}` : " · data não informada"}
                        {" · "}<ValorOuLacuna valor={r.valor} lacuna="valor não consta no documento" />
                        <LinhaFonte fonte={r.fonte} />
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-sm">Total da etapa:{" "}
                    <ValorOuLacuna valor={e.totalEtapa} lacuna={e.lacuna ?? "não calculado"} /></p>
                </>}
          </li>
        ))}
      </ol>
      <Lacunas lacunas={dados.lacunas.filter((l) => l.status === "indisponivel")} />
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}

// ── Item 2 · Contrato explicado ─────────────────────────────────────────────
export type ContratoDados = {
  status: "ok" | "invalido" | "sem-dado"; problemas: string[];
  campos: { rotulo: string; valor: string | null; lacuna: string | null }[];
  resumoSimples: string | null;
  aditivos: { quantidade: number | null; totalAcrescimos: number | null;
    totalSupressoes: number | null; lacuna: string | null;
    itens: { numero: string | null; data: string | null; valorAcrescimo: number | null;
             valorSupressao: number | null; objeto: string | null }[] };
  fonte: FonteOficial | null; linkFonte: string | null; lacunas: Lacuna[]; nota: string;
};

export function ContratoExplicado({ dados }: { dados: ContratoDados }) {
  return (
    <Secao titulo="Contrato explicado em 1 página">
      {dados.status !== "ok" ? <Lacunas lacunas={dados.lacunas} /> : <>
        {dados.resumoSimples && <p className="text-sm">{dados.resumoSimples}</p>}
        <dl className="space-y-1 text-sm">
          {dados.campos.map((c) => (
            <div key={c.rotulo} className="flex flex-wrap gap-x-2">
              <dt className="font-medium">{c.rotulo}:</dt>
              <dd>{c.valor ?? <span className="text-muted-foreground">Sem dado (lacuna: {c.lacuna})</span>}</dd>
            </div>
          ))}
        </dl>
        <div className="text-sm">
          <p className="font-medium">Aditivos</p>
          {dados.aditivos.quantidade === null
            ? <p className="text-muted-foreground">Sem dado (lacuna: {dados.aditivos.lacuna})</p>
            : dados.aditivos.quantidade === 0
              ? <p>Nenhum aditivo documentado nesta coleta.</p>
              : <>
                  <ul className="list-inside list-disc">
                    {dados.aditivos.itens.map((a, i) => (
                      <li key={i}>Aditivo {a.numero ?? "sem número"}
                        {a.data ? ` · ${dataBr(a.data)}` : ""} · acréscimo{" "}
                        <ValorOuLacuna valor={a.valorAcrescimo} lacuna="valor não documentado" />
                        {a.objeto ? ` · ${a.objeto}` : ""}</li>
                    ))}
                  </ul>
                  <p>Total de acréscimos:{" "}
                    <ValorOuLacuna valor={dados.aditivos.totalAcrescimos}
                      lacuna={dados.aditivos.lacuna ?? "não calculado"} /></p>
                </>}
        </div>
        {dados.fonte && <LinhaFonte fonte={dados.fonte} />}
        {dados.linkFonte && (
          <p className="text-sm"><a className="underline" href={safeHref(dados.linkFonte)}
            target="_blank" rel="noreferrer">Ver o registro oficial (PNCP)</a></p>
        )}
      </>}
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}

// ── Item 3 · Aditivos que estouram ──────────────────────────────────────────
export type AlertasAditivosDados = {
  status: "ok" | "sem-dado"; limiarPercentual: number; formula: string;
  alertas: { idPncp: string | null; numeroContrato: string | null; orgaoNome: string;
    empresaNome: string; objeto: string | null; valorOriginal: number;
    totalAcrescimos: number; totalSupressoes: number; percentualLiquido: number;
    quantidadeAditivos: number; fonte: FonteOficial }[];
  contratosAvaliados: number;
  naoCalculados: { identificacao: string; lacuna: string }[];
  lacunas: Lacuna[]; nota: string;
};

export function AlertaAditivos({ dados }: { dados: AlertasAditivosDados }) {
  return (
    <Secao titulo={`Aditivos acima de ${dados.limiarPercentual}% do valor original`}>
      <p className="text-xs text-muted-foreground">Fórmula: {dados.formula}</p>
      {dados.status === "sem-dado" ? <Lacunas lacunas={dados.lacunas} /> : <>
        {dados.alertas.length === 0
          ? <p className="text-sm">Nenhum contrato avaliado ({dados.contratosAvaliados}) passou do limiar de {dados.limiarPercentual}%.</p>
          : <ul className="space-y-3 text-sm">
              {dados.alertas.map((a, i) => (
                <li key={i} className="rounded-md border p-3">
                  <p className="font-medium">{a.orgaoNome} × {a.empresaNome}
                    {a.numeroContrato ? ` · contrato ${a.numeroContrato}` : ""}</p>
                  {a.objeto && <p>{a.objeto}</p>}
                  <p>Valor original {reais(a.valorOriginal)} · acréscimos {reais(a.totalAcrescimos)}
                    {a.totalSupressoes ? ` · supressões ${reais(a.totalSupressoes)}` : ""}
                    {" "}· {a.quantidadeAditivos} aditivo(s) · percentual líquido {a.percentualLiquido}%</p>
                  <LinhaFonte fonte={a.fonte} />
                </li>
              ))}
            </ul>}
        {dados.naoCalculados.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">Não calculados (lacuna, não é 0%)</p>
            <ul className="list-inside list-disc text-muted-foreground">
              {dados.naoCalculados.map((n, i) => <li key={i}>{n.identificacao}: {n.lacuna}</li>)}
            </ul>
          </div>
        )}
        <Lacunas lacunas={dados.lacunas} />
      </>}
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}

// ── Item 4 · Empresa que mais recebe da cidade ──────────────────────────────
export type RankingCidadeDados = {
  status: "ok" | "sem-dado" | "nao-calculado";
  municipioNome: string; uf: string; ano: number;
  ranking: { posicao: number; empate: boolean; empresaNome: string;
    totalContratos: number; quantidadeContratos: number; fontes: FonteOficial[] }[];
  metodologia: string; contratosConsiderados: number; contratosSemValor: number;
  lacunas: Lacuna[]; nota: string;
};

export function RankingEmpresasCidade({ dados }: { dados: RankingCidadeDados }) {
  return (
    <Secao titulo={`Empresas com mais contratos de ${dados.municipioNome}/${dados.uf} em ${dados.ano}`}>
      <p className="text-xs text-muted-foreground">Metodologia: {dados.metodologia}</p>
      {dados.ranking.length === 0 ? <Lacunas lacunas={dados.lacunas} /> : <>
        <ol className="space-y-2 text-sm">
          {dados.ranking.map((l, i) => (
            <li key={i} className="rounded-md border p-3">
              <p><span className="font-semibold">{l.posicao}º</span> {l.empresaNome}
                {l.empate && <span className="text-muted-foreground"> (empate no total)</span>}
                {" — "}{reais(l.totalContratos)} em {l.quantidadeContratos} contrato(s)</p>
              {l.fontes.map((f, j) => <LinhaFonte key={j} fonte={f} />)}
            </li>
          ))}
        </ol>
        <Lacunas lacunas={dados.lacunas} />
      </>}
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}

// ── Item 5 · Preço de referência ────────────────────────────────────────────
export type PrecoReferenciaDados = {
  status: "ok" | "amostra-insuficiente" | "sem-dado";
  criterioComparabilidade: string; periodo: { inicio: string; fim: string };
  amostra: number; amostraMinima: number;
  mediana: number | null; minimo: number | null; maximo: number | null;
  desvio: { precoComparado: number; percentualEmRelacaoAMediana: number; leitura: string } | null;
  fontes: FonteOficial[]; lacunas: Lacuna[]; limitacoes: string[]; nota: string;
};

export function PrecoReferencia({ dados }: { dados: PrecoReferenciaDados }) {
  return (
    <Secao titulo="Preço de referência de compra pública">
      <p className="text-xs text-muted-foreground">
        Critério de comparabilidade: {dados.criterioComparabilidade}{" "}
        Amostra: {dados.amostra} compra(s) (mínimo {dados.amostraMinima}).</p>
      {dados.mediana === null ? <Lacunas lacunas={dados.lacunas} /> : <>
        <p className="text-sm">Mediana: <span className="font-semibold">{reais(dados.mediana)}</span>
          {dados.minimo !== null && dados.maximo !== null &&
            <> · faixa da amostra: {reais(dados.minimo)} a {reais(dados.maximo)}</>}</p>
        {dados.desvio && <p className="text-sm">{dados.desvio.leitura}</p>}
        <Lacunas lacunas={dados.lacunas} />
        {dados.fontes.map((f, i) => <LinhaFonte key={i} fonte={f} />)}
      </>}
      <div className="text-xs text-muted-foreground">
        <p>Limitações:</p>
        <ul className="list-inside list-disc">
          {dados.limitacoes.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      </div>
      <p className="text-xs text-muted-foreground">{dados.nota}</p>
    </Secao>
  );
}

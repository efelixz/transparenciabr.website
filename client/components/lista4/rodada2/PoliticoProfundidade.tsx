/** Lista 4 · Rodada 2 (itens 6–10) — político em profundidade.
 * Componentes de apresentação: recebem o resultado já validado do server
 * (server/lista4/rodada2). Lacuna é exibida ao lado do dado, nunca escondida;
 * percentual/decisividade null são ditos em texto, não viram zero nem "não". */
import { BlocoLacuna, LinhaFonte, Secao, dataBr, pct, reais,
         type FonteOficial, type Lacuna } from "./comum";

/* 6 · Ficha em 30 segundos ------------------------------------------------- */
export type CampoFicha =
  | { chave: string; rotulo: string; status: "disponivel"; valor: string; fonte: FonteOficial }
  | { chave: string; rotulo: string; status: "lacuna"; lacuna: Lacuna };
export type IndicadorFicha =
  | { chave: string; rotulo: string; status: "disponivel"; valor: number | string;
      unidade?: string; periodo?: string; fonte: FonteOficial }
  | { chave: string; rotulo: string; status: "lacuna"; lacuna: Lacuna };
export type Ficha30sDados = {
  status: "completa" | "parcial" | "sem-dado";
  campos: CampoFicha[]; indicadores: IndicadorFicha[];
  cobertura: { disponiveis: number; total: number; percentual: number | null; formula: string };
  aviso: string;
};

export function Ficha30Segundos({ dados }: { dados: Ficha30sDados }) {
  const disponiveis = [...dados.campos, ...dados.indicadores].filter((i) => i.status === "disponivel");
  const lacunas = [...dados.campos, ...dados.indicadores].filter((i) => i.status === "lacuna");
  return (
    <Secao titulo="Ficha em 30 segundos">
      <p className="text-sm text-muted-foreground">{dados.aviso}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <h4 className="text-sm font-medium">O que consta em fonte oficial</h4>
          {disponiveis.length === 0
            ? <p className="text-sm text-muted-foreground">Nada carregado ainda para este perfil.</p>
            : disponiveis.map((i) => (
              <div key={i.chave} className="text-sm">
                <span className="font-medium">{i.rotulo}: </span>
                {"valor" in i ? <>{typeof i.valor === "number" ? i.valor.toLocaleString("pt-BR") : i.valor}
                  {"unidade" in i && i.unidade ? ` ${i.unidade}` : ""}
                  {"periodo" in i && i.periodo ? ` (${i.periodo})` : ""}</> : null}
                <LinhaFonte fonte={(i as { fonte: FonteOficial }).fonte} />
              </div>))}
        </div>
        <div className="space-y-2">
          <h4 className="text-sm font-medium">O que falta (lacunas visíveis)</h4>
          {lacunas.length === 0
            ? <p className="text-sm text-muted-foreground">Sem lacunas nos campos esperados.</p>
            : lacunas.map((i) => (
              <div key={i.chave} className="text-sm">
                <span className="font-medium">{i.rotulo}: </span>
                <span className="text-muted-foreground">{(i as { lacuna: Lacuna }).lacuna.motivo}</span>
              </div>))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Cobertura da ficha: {dados.cobertura.disponiveis} de {dados.cobertura.total}
        {dados.cobertura.percentual !== null ? ` (${pct(dados.cobertura.percentual)})` : ""}. {dados.cobertura.formula}
      </p>
    </Secao>
  );
}

/* 7 · Patrimônio entre mandatos -------------------------------------------- */
export type PatrimonioDados = {
  status: "ok" | "bloqueado-sem-vinculo-tse" | "sem-comparacao";
  declaracoes: { anoEleicao: number; cargoPretendido: string | null; totalDeclarado: number;
                 quantidadeBens: number | null; fonte: FonteOficial }[];
  variacoes: { deAno: number; ateAno: number; totalDeclaradoInicial: number; totalDeclaradoFinal: number;
    variacaoNominal: number; variacaoPercentualNominal: number | null;
    correcao: { indiceNome: string; totalInicialCorrigido: number; variacaoCorrigida: number;
                rotulo: string; fonte: FonteOficial } | null;
    correcaoMotivo: string | null }[];
  lacuna: Lacuna | null; limitacoes: string[];
};

export function PatrimonioEntreMandatos({ dados }: { dados: PatrimonioDados }) {
  return (
    <Secao titulo="Patrimônio declarado entre eleições (TSE)">
      {dados.lacuna ? <BlocoLacuna lacuna={dados.lacuna} /> : null}
      {dados.declaracoes.map((d) => (
        <div key={d.anoEleicao} className="text-sm">
          <span className="font-medium">{d.anoEleicao}</span>
          {d.cargoPretendido ? ` · ${d.cargoPretendido}` : ""}: {reais(d.totalDeclarado)} declarados
          {d.quantidadeBens !== null ? ` em ${d.quantidadeBens} bens` : ""}
          <LinhaFonte fonte={d.fonte} />
        </div>))}
      {dados.variacoes.map((v) => (
        <div key={`${v.deAno}-${v.ateAno}`} className="rounded-md border p-3 text-sm">
          <p><span className="font-medium">{v.deAno} → {v.ateAno}:</span>{" "}
            variação nominal declarada de {reais(v.variacaoNominal)}
            {v.variacaoPercentualNominal !== null ? ` (${pct(v.variacaoPercentualNominal)})` : " (percentual não calculado: base zero)"}
            {" "}— valores nominais de cada declaração.</p>
          {v.correcao
            ? <><p>{v.correcao.rotulo} Variação corrigida: {reais(v.correcao.variacaoCorrigida)}.</p>
                <LinhaFonte fonte={v.correcao.fonte} /></>
            : <p className="text-muted-foreground">{v.correcaoMotivo}</p>}
        </div>))}
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        {dados.limitacoes.map((l) => <li key={l}>{l}</li>)}
      </ul>
    </Secao>
  );
}

/* 8 · Quem financia quem ---------------------------------------------------- */
export type QuemFinanciaDados = {
  status: "ok" | "sem-dado"; aviso: string;
  arestas: { doadorNome: string; doadorTipo: "PF" | "PJ"; candidatoNome: string;
             valor: number; ano: number; fonte: FonteOficial }[];
  doadoresPF: { chave: string; nome: string; total: number }[];
  doadoresPJ: { chave: string; nome: string; total: number }[];
  totais: { PF: number; PJ: number; geral: number; arestas: number };
  lacuna: Lacuna | null;
};

export function QuemFinanciaQuem({ dados }: { dados: QuemFinanciaDados }) {
  const lista = (titulo: string, nos: QuemFinanciaDados["doadoresPF"]) => (
    <div className="space-y-1">
      <h4 className="text-sm font-medium">{titulo}</h4>
      {nos.length === 0
        ? <p className="text-sm text-muted-foreground">Nenhuma doação documentada carregada.</p>
        : nos.map((n) => <p key={n.chave} className="text-sm">{n.nome} — {reais(n.total)}</p>)}
    </div>
  );
  return (
    <Secao titulo="Quem financia quem (prestação de contas ao TSE)">
      <p className="rounded-md border p-3 text-sm" role="note">{dados.aviso}</p>
      {dados.lacuna ? <BlocoLacuna lacuna={dados.lacuna} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {lista(`Doadores pessoa física (total ${reais(dados.totais.PF)})`, dados.doadoresPF)}
        {lista(`Doadores pessoa jurídica (total ${reais(dados.totais.PJ)})`, dados.doadoresPJ)}
      </div>
      {dados.arestas.map((a, i) => (
        <div key={i} className="text-sm">
          {a.doadorNome} ({a.doadorTipo}) → {a.candidatoNome}: {reais(a.valor)} em {a.ano}
          <LinhaFonte fonte={a.fonte} />
        </div>))}
      <p className="text-xs text-muted-foreground">
        Doador aparece só com nome e tipo (PF/PJ) — documento nunca é exibido.
      </p>
    </Secao>
  );
}

/* 9 · Presença real por sessão ---------------------------------------------- */
export type PresencaDados = {
  status: "ok" | "sem-dado"; casa: string | null; periodoRotulo: string | null;
  sessoes: { data: string; situacao: string; fonte: FonteOficial }[];
  contagens: Record<string, number>;
  percentualPresenca: number | null; percentualMotivo: string; formula: string;
  lacuna: Lacuna | null; aviso: string;
};
const ROTULO_SITUACAO: Record<string, string> = {
  presente: "Presente", ausente: "Ausente", "ausencia-justificada": "Ausência justificada",
  licenca: "Licença", "missao-oficial": "Missão oficial",
};

export function PresencaReal({ dados }: { dados: PresencaDados }) {
  return (
    <Secao titulo={`Presença por sessão${dados.casa ? ` — ${dados.casa}` : ""}${dados.periodoRotulo ? ` (${dados.periodoRotulo})` : ""}`}>
      <p className="text-sm text-muted-foreground">{dados.aviso}</p>
      {dados.lacuna ? <BlocoLacuna lacuna={dados.lacuna} /> : null}
      {dados.percentualPresenca !== null
        ? <p className="text-sm"><span className="font-medium">Presença: {pct(dados.percentualPresenca)}</span>{" "}
            <span className="text-muted-foreground">{dados.percentualMotivo}</span></p>
        : <p className="text-sm"><span className="font-medium">Percentual de presença não calculado.</span>{" "}
            <span className="text-muted-foreground">{dados.percentualMotivo}</span></p>}
      <ul className="space-y-1 text-sm">
        {Object.entries(dados.contagens).map(([situacao, n]) => (
          <li key={situacao}>{ROTULO_SITUACAO[situacao] ?? situacao}: {n} sessão(ões) na lista oficial carregada</li>))}
      </ul>
      {dados.sessoes.map((s, i) => (
        <div key={i} className="text-sm">
          {dataBr(s.data)} — {ROTULO_SITUACAO[s.situacao] ?? s.situacao}
          <LinhaFonte fonte={s.fonte} />
        </div>))}
      <p className="text-xs text-muted-foreground">{dados.formula}</p>
    </Secao>
  );
}

/* 10 · Voto decisivo --------------------------------------------------------- */
export type VotoDecisivoDados = {
  status: "ok" | "sem-dado"; aviso: string; lacuna: Lacuna | null;
  resumo: { votacoes: number; decisivas: number; naoDecisivas: number; indeterminadas: number };
  avaliacoes: { id: string; titulo: string | null; data: string | null;
    placar: { sim: number; nao: number }; votoParlamentar: string;
    decisivo: boolean | null; motivo: string; formula: string | null; fonte: FonteOficial | null }[];
};

export function VotoDecisivo({ dados }: { dados: VotoDecisivoDados }) {
  return (
    <Secao titulo="Votos matematicamente decisivos">
      <p className="text-sm text-muted-foreground">{dados.aviso}</p>
      {dados.lacuna ? <BlocoLacuna lacuna={dados.lacuna} /> : null}
      <p className="text-sm">
        {dados.resumo.decisivas} decisiva(s), {dados.resumo.naoDecisivas} não decisiva(s) e{" "}
        {dados.resumo.indeterminadas} indeterminada(s) em {dados.resumo.votacoes} votação(ões) avaliadas.
      </p>
      {dados.avaliacoes.map((a) => (
        <div key={a.id} className="rounded-md border p-3 text-sm">
          <p><span className="font-medium">
            {a.decisivo === true ? "Voto decisivo" : a.decisivo === false ? "Voto não decisivo"
              : "Decisividade indeterminada"}</span>
            {a.titulo ? ` — ${a.titulo}` : ""}{a.data ? ` (${dataBr(a.data)})` : ""}:
            placar {a.placar.sim} sim × {a.placar.nao} não, voto do parlamentar: {a.votoParlamentar}.</p>
          <p className="text-muted-foreground">{a.motivo}</p>
          {a.formula ? <p className="text-xs text-muted-foreground">{a.formula}</p> : null}
          {a.fonte ? <LinhaFonte fonte={a.fonte} /> : null}
        </div>))}
    </Secao>
  );
}

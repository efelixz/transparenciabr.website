import { useState } from "react";
import { PremissasLimitacoes, Secao, botaoCls, campoCls, faixaReais, reais,
         type Faixa } from "./comum";

/** Itens 6, 7 e 9 (tempo) — formulários acessíveis de cálculo puro.
 * Resultado sempre rotulado estimativa/simulação, com premissas visíveis. */

async function postJson<T>(rota: string, corpo: unknown): Promise<T> {
  const r = await fetch(rota, { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
  if (!r.ok) throw new Error("Não foi possível calcular; confira os valores informados.");
  return r.json();
}
const num = (v: string) => Number(v.replace(",", "."));

/* ---------- Item 6 · carga de impostos ---------- */

export type EntradaImpostos = { rendaBrutaMensal: number; aliquotaFolhaPercentual: number;
  gastoConsumoMensal: number; aliquotaConsumoMinPercentual: number;
  aliquotaConsumoMaxPercentual: number; impostosPatrimonioAnual?: number };
export type ResultadoImpostos = {
  status: "estimativa"; aviso: string; premissas: string[]; limitacoes: string[];
  componentesMensais: { folha: number; consumo: Faixa; patrimonio: number; total: Faixa };
  totalAnual: Faixa; percentualDaRenda: Faixa; diasEquivalentesAno: Faixa;
  parametros: { nome: string; valor: string; origem: string }[];
};

export function CalculadoraImpostos({ onEstimar = (e: EntradaImpostos) =>
    postJson<ResultadoImpostos>("/api/lista3/rodada2/impostos/estimar", e) }:
  { onEstimar?: (e: EntradaImpostos) => Promise<ResultadoImpostos> }) {
  const [renda, setRenda] = useState(""); const [folha, setFolha] = useState("");
  const [gasto, setGasto] = useState(""); const [consMin, setConsMin] = useState("");
  const [consMax, setConsMax] = useState(""); const [patrimonio, setPatrimonio] = useState("");
  const [resultado, setResultado] = useState<ResultadoImpostos | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault(); setErro(null);
    try {
      setResultado(await onEstimar({ rendaBrutaMensal: num(renda), aliquotaFolhaPercentual: num(folha),
        gastoConsumoMensal: num(gasto), aliquotaConsumoMinPercentual: num(consMin),
        aliquotaConsumoMaxPercentual: num(consMax),
        ...(patrimonio !== "" ? { impostosPatrimonioAnual: num(patrimonio) } : {}) }));
    } catch (e) { setErro((e as Error).message); setResultado(null); }
  }
  const campo = (rotulo: string, valor: string, set: (v: string) => void, obrigatorio = true) => (
    <label className="text-sm font-medium">{rotulo}
      <input className={campoCls} type="number" min={0} step="any" required={obrigatorio}
        value={valor} onChange={(e) => set(e.target.value)} /></label>
  );

  return (
    <Secao titulo="Quanto você paga de imposto? (estimativa em faixa)">
      <p className="text-sm text-muted-foreground">
        Só valores agregados que você informa — sem nome, sem CPF, nada fica salvo.
        O resultado é uma faixa estimada, nunca o seu imposto exato.
      </p>
      <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-2">
        {campo("Renda bruta mensal (R$)", renda, setRenda)}
        {campo("Descontos em folha — alíquota efetiva do holerite (%)", folha, setFolha)}
        {campo("Gasto mensal de consumo (R$)", gasto, setGasto)}
        {campo("Imposto embutido no consumo — mínimo estimado (%)", consMin, setConsMin)}
        {campo("Imposto embutido no consumo — máximo estimado (%)", consMax, setConsMax)}
        {campo("IPTU + IPVA por ano (R$, opcional)", patrimonio, setPatrimonio, false)}
        <button type="submit" className={botaoCls}>Estimar carga de impostos</button>
      </form>
      {erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null}
      <div aria-live="polite">
        {resultado ? (
          <div className="space-y-3 text-sm">
            <p className="font-medium">{resultado.aviso}</p>
            <ul className="space-y-1">
              <li>Em folha: <strong>{reais(resultado.componentesMensais.folha)}/mês</strong></li>
              <li>Embutido no consumo: <strong>{faixaReais(resultado.componentesMensais.consumo)}/mês</strong></li>
              <li>Patrimônio (IPTU/IPVA ÷ 12): <strong>{reais(resultado.componentesMensais.patrimonio)}/mês</strong></li>
              <li>Total estimado: <strong>{faixaReais(resultado.componentesMensais.total)}/mês</strong>
                {" "}({resultado.percentualDaRenda.minimo}% a {resultado.percentualDaRenda.maximo}% da renda;
                {" "}{faixaReais(resultado.totalAnual)}/ano)</li>
            </ul>
            <ul className="text-xs text-muted-foreground">
              {resultado.parametros.map((p) => (
                <li key={p.nome}>{p.nome}: {p.valor} ({p.origem === "fonte-identificada" ? "fonte identificada" : "parâmetro informado por você"})</li>
              ))}
            </ul>
            <PremissasLimitacoes premissas={resultado.premissas} limitacoes={resultado.limitacoes} />
          </div>
        ) : null}
      </div>
    </Secao>
  );
}

/* ---------- Item 7 · financiamento ---------- */

export type EntradaFinanciamento = { valorImovel: number; entradaValor: number;
  taxaJurosAnualPercentual: number; prazoMeses: number; aluguelMensal?: number;
  reajusteAluguelAnualPercentual?: number };
type ResumoSistema = { primeiraParcela: number; ultimaParcela: number;
  parcelaConstante: number | null; jurosTotais: number; custoTotalAquisicao: number };
export type ResultadoFinanciamento = {
  status: "simulacao"; aviso: string; valorFinanciado: number;
  price: ResumoSistema; sac: ResumoSistema;
  comparacaoAluguel: { totalAluguelNoPrazo: number; diferencaPriceMenosAluguel: number;
    diferencaSacMenosAluguel: number; nota: string } | null;
  premissas: string[]; limitacoes: string[];
};

export function SimuladorFinanciamento({ onSimular = (e: EntradaFinanciamento) =>
    postJson<ResultadoFinanciamento>("/api/lista3/rodada2/financiamento/simular", e) }:
  { onSimular?: (e: EntradaFinanciamento) => Promise<ResultadoFinanciamento> }) {
  const [valor, setValor] = useState(""); const [entrada, setEntrada] = useState("");
  const [taxa, setTaxa] = useState(""); const [prazo, setPrazo] = useState("");
  const [aluguel, setAluguel] = useState(""); const [reajuste, setReajuste] = useState("");
  const [resultado, setResultado] = useState<ResultadoFinanciamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault(); setErro(null);
    try {
      setResultado(await onSimular({ valorImovel: num(valor), entradaValor: num(entrada),
        taxaJurosAnualPercentual: num(taxa), prazoMeses: num(prazo),
        ...(aluguel !== "" ? { aluguelMensal: num(aluguel) } : {}),
        ...(reajuste !== "" ? { reajusteAluguelAnualPercentual: num(reajuste) } : {}) }));
    } catch (e) { setErro((e as Error).message); setResultado(null); }
  }
  const campo = (rotulo: string, valorC: string, set: (v: string) => void, obrigatorio = true) => (
    <label className="text-sm font-medium">{rotulo}
      <input className={campoCls} type="number" min={0} step="any" required={obrigatorio}
        value={valorC} onChange={(e) => set(e.target.value)} /></label>
  );

  return (
    <Secao titulo="Financiar a casa: Price × SAC × aluguel (simulação)">
      <p className="text-sm text-muted-foreground">
        Conta matemática com a taxa que você informar — não é proposta de banco
        nem promessa de aprovação.
      </p>
      <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-2">
        {campo("Valor do imóvel (R$)", valor, setValor)}
        {campo("Entrada (R$)", entrada, setEntrada)}
        {campo("Taxa de juros anual efetiva (%)", taxa, setTaxa)}
        {campo("Prazo (meses)", prazo, setPrazo)}
        {campo("Aluguel mensal atual (R$, opcional p/ comparar)", aluguel, setAluguel, false)}
        {campo("Reajuste anual do aluguel (%, opcional)", reajuste, setReajuste, false)}
        <button type="submit" className={botaoCls}>Simular financiamento</button>
      </form>
      {erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null}
      <div aria-live="polite">
        {resultado ? (
          <div className="space-y-3 text-sm">
            <p className="font-medium">{resultado.aviso}</p>
            <ul className="space-y-2">
              <li className="rounded-md border p-3"><strong>Price</strong> (parcela constante):{" "}
                {reais(resultado.price.parcelaConstante ?? resultado.price.primeiraParcela)}/mês ·
                juros totais {reais(resultado.price.jurosTotais)} ·
                custo total de aquisição {reais(resultado.price.custoTotalAquisicao)}</li>
              <li className="rounded-md border p-3"><strong>SAC</strong> (parcela decrescente):{" "}
                de {reais(resultado.sac.primeiraParcela)} a {reais(resultado.sac.ultimaParcela)}/mês ·
                juros totais {reais(resultado.sac.jurosTotais)} ·
                custo total de aquisição {reais(resultado.sac.custoTotalAquisicao)}</li>
            </ul>
            {resultado.comparacaoAluguel ? (
              <p>Aluguel no mesmo prazo: <strong>{reais(resultado.comparacaoAluguel.totalAluguelNoPrazo)}</strong>.
                {" "}{resultado.comparacaoAluguel.nota}</p>
            ) : null}
            <PremissasLimitacoes premissas={resultado.premissas} limitacoes={resultado.limitacoes} />
          </div>
        ) : null}
      </div>
    </Secao>
  );
}

/* ---------- Item 9 · tempo de deslocamento ---------- */

export type EntradaTempo = { minutosIda: number; minutosVolta: number;
  diasUteisMes?: number; mesesAno?: number };
export type ResultadoTempo = {
  status: "estimativa"; aviso: string; horasMes: number; horasAno: number;
  dias24hAno: number; diasUteis8hAno: number; premissas: string[]; limitacoes: string[];
};

export function TempoDeslocamento({ onEstimar = (e: EntradaTempo) =>
    postJson<ResultadoTempo>("/api/lista3/rodada2/transito/tempo", e) }:
  { onEstimar?: (e: EntradaTempo) => Promise<ResultadoTempo> }) {
  const [ida, setIda] = useState(""); const [volta, setVolta] = useState("");
  const [dias, setDias] = useState("22"); const [meses, setMeses] = useState("12");
  const [resultado, setResultado] = useState<ResultadoTempo | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault(); setErro(null);
    try {
      setResultado(await onEstimar({ minutosIda: num(ida), minutosVolta: num(volta),
        diasUteisMes: num(dias), mesesAno: num(meses) }));
    } catch (e) { setErro((e as Error).message); setResultado(null); }
  }
  const campo = (rotulo: string, valorC: string, set: (v: string) => void) => (
    <label className="text-sm font-medium">{rotulo}
      <input className={campoCls} type="number" min={0} step="any" required
        value={valorC} onChange={(e) => set(e.target.value)} /></label>
  );

  return (
    <Secao titulo="Tempo no deslocamento (estimativa da sua rotina)">
      <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-2">
        {campo("Minutos de ida por dia", ida, setIda)}
        {campo("Minutos de volta por dia", volta, setVolta)}
        {campo("Dias úteis por mês (premissa)", dias, setDias)}
        {campo("Meses por ano (premissa)", meses, setMeses)}
        <button type="submit" className={botaoCls}>Estimar tempo perdido</button>
      </form>
      {erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null}
      <div aria-live="polite">
        {resultado ? (
          <div className="space-y-3 text-sm">
            <p className="font-medium">{resultado.aviso}</p>
            <p>Estimativa: <strong>{resultado.horasMes}h/mês</strong>,{" "}
              <strong>{resultado.horasAno}h/ano</strong> — {resultado.dias24hAno} dias de 24h
              ou {resultado.diasUteis8hAno} dias úteis de 8h por ano.</p>
            <PremissasLimitacoes premissas={resultado.premissas} limitacoes={resultado.limitacoes} />
          </div>
        ) : null}
      </div>
    </Secao>
  );
}

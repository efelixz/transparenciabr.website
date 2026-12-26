import { useState } from "react";
import { BlocoLacuna, LinhaFonte, Secao, type FonteIdentificada, type Lacuna } from "./comum";

/** Item 11 — formulário acessível; entradas mínimas, nada sensível, resultado
 * sempre rotulado simulação com premissas/limitações (ver server). */
export type EntradaSimulacao = { sexo: "mulher" | "homem"; idadeAnos: number; anosContribuicao: number;
  filiadoAntesDaReforma: boolean; anosContribuicaoEm2019?: number };
export type ResultadoSimulacao = {
  status: "simulacao"; anoReferencia: number; aviso: string;
  premissas: string[]; limitacoes: string[]; fonte: FonteIdentificada;
  cenarios: { regra: string; rotulo: string; atendeAgora: boolean | null;
    faltam: { idadeAnos: number; contribuicaoAnos: number; pontos: number } | null; lacuna?: Lacuna }[];
};

async function simularPadrao(e: EntradaSimulacao): Promise<ResultadoSimulacao> {
  const r = await fetch("/api/lista2/rodada3/aposentadoria/simular", { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify(e) });
  if (!r.ok) throw new Error("Não foi possível simular; confira os valores.");
  return r.json();
}

export default function SimuladorAposentadoria({ onSimular = simularPadrao }:
  { onSimular?: (e: EntradaSimulacao) => Promise<ResultadoSimulacao> }) {
  const [sexo, setSexo] = useState<"mulher" | "homem">("mulher");
  const [idade, setIdade] = useState(""); const [contrib, setContrib] = useState("");
  const [antes, setAntes] = useState(true); const [contrib2019, setContrib2019] = useState("");
  const [resultado, setResultado] = useState<ResultadoSimulacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const campo = "min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base sm:text-sm";

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault(); setErro(null);
    try {
      setResultado(await onSimular({ sexo, idadeAnos: Number(idade), anosContribuicao: Number(contrib),
        filiadoAntesDaReforma: antes,
        ...(contrib2019 !== "" ? { anosContribuicaoEm2019: Number(contrib2019) } : {}) }));
    } catch (e) { setErro((e as Error).message); setResultado(null); }
  }

  return (
    <Secao titulo="Simulador de aposentadoria (simulação, não é promessa do INSS)">
      <p className="text-sm text-muted-foreground">
        Só idade e tempo de contribuição — sem CPF, sem nome, nada fica salvo. O valor do benefício não é estimado.
      </p>
      <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-2">
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Regra aplicável</legend>
          <div className="flex flex-wrap gap-4">
            {(["mulher", "homem"] as const).map((s) => (
              <label key={s} className="inline-flex min-h-11 items-center gap-2 text-sm">
                <input type="radio" className="h-5 w-5" name="sexo" value={s} checked={sexo === s} onChange={() => setSexo(s)} /> {s}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="text-sm font-medium">Idade (anos)
          <input className={campo} type="number" min={16} max={110} step="0.5" required value={idade}
            onChange={(e) => setIdade(e.target.value)} /></label>
        <label className="text-sm font-medium">Anos de contribuição
          <input className={campo} type="number" min={0} max={70} step="0.5" required value={contrib}
            onChange={(e) => setContrib(e.target.value)} /></label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 shrink-0" checked={antes} onChange={(e) => setAntes(e.target.checked)} />
          Já contribuía antes de 13/11/2019 (reforma)
        </label>
        {antes ? (
          <label className="text-sm font-medium">Anos contribuídos até 13/11/2019 (opcional, p/ pedágios)
            <input className={campo} type="number" min={0} max={70} step="0.5" value={contrib2019}
              onChange={(e) => setContrib2019(e.target.value)} /></label>
        ) : null}
        <button type="submit" className="min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground sm:col-span-2 sm:w-fit">
          Simular requisitos
        </button>
      </form>
      {erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null}
      <div aria-live="polite">
        {resultado ? (
          <div className="space-y-3">
            <p className="text-sm font-medium">{resultado.aviso}</p>
            <ul className="space-y-2">
              {resultado.cenarios.map((c) => (
                <li key={c.regra} className="rounded-md border p-3 text-sm">
                  <strong>{c.rotulo}:</strong>{" "}
                  {c.atendeAgora === null ? "não calculado" : c.atendeAgora ? "requisitos atingidos nesta simulação" : "ainda não"}
                  {c.faltam && !c.atendeAgora ? ` — faltam ${c.faltam.idadeAnos} ano(s) de idade, ${c.faltam.contribuicaoAnos} de contribuição${c.faltam.pontos ? ` e ${c.faltam.pontos} pontos` : ""}.` : ""}
                  {c.lacuna ? <span className="block text-muted-foreground">{c.lacuna.motivo}</span> : null}
                </li>
              ))}
            </ul>
            <div className="text-xs text-muted-foreground">
              <p>Premissas: {resultado.premissas.join(" ")}</p>
              <p>Limitações: {resultado.limitacoes.join(" ")}</p>
            </div>
            <LinhaFonte fonte={resultado.fonte} />
          </div>
        ) : null}
      </div>
    </Secao>
  );
}
export { BlocoLacuna };

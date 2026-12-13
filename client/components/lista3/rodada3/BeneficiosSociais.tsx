import { safeHref } from "@shared/safe-url";
/** Lista 3 · Rodada 3 · Item 14 — Benefícios sociais (triagem orientativa). */
export interface ResultadoBeneficioDados {
  beneficioId: string;
  nome: string;
  orgao: string;
  regraOficialResumo: string;
  linkOficial: string;
  fonte: { nome: string; url: string };
  resultado:
    | "pode_ter_direito_confirme_no_orgao"
    | "pelas_respostas_nao_parece_enquadrar_confirme_no_orgao"
    | "informacao_insuficiente_confirme_no_orgao";
  frase: string;
}

export interface BeneficiosSociaisDados {
  resultados: ResultadoBeneficioDados[];
  aviso: string;
  lacuna: string | null;
}

const ROTULO_RESULTADO = {
  pode_ter_direito_confirme_no_orgao: "Pelas suas respostas, pode ter direito — confirme no órgão",
  pelas_respostas_nao_parece_enquadrar_confirme_no_orgao:
    "Pelas suas respostas, não parece enquadrar — confirme no órgão mesmo assim",
  informacao_insuficiente_confirme_no_orgao: "Falta informação para orientar — confirme no órgão",
} as const;

export function BeneficiosSociais({ dados }: { dados: BeneficiosSociaisDados }) {
  return (
    <section aria-label="Benefícios sociais" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Benefícios sociais (orientação inicial)</h3>
      <p role="note" className="mt-2 text-sm text-muted-foreground">{dados.aviso}</p>
      {dados.lacuna ? <p className="mt-2 text-sm text-muted-foreground">{dados.lacuna}</p> : null}
      {dados.resultados.length ? (
        <ul className="mt-3 space-y-3">
          {dados.resultados.map((resultado) => (
            <li key={resultado.beneficioId} className="rounded-lg border border-border/50 p-3">
              <p className="font-semibold">{resultado.nome} — {resultado.orgao}</p>
              <p className="text-sm font-medium">{ROTULO_RESULTADO[resultado.resultado]}.</p>
              <p className="mt-1 text-sm">Regra oficial (resumo citado): {resultado.regraOficialResumo}</p>
              <p className="mt-1 text-sm">
                <a className="text-primary underline" href={safeHref(resultado.linkOficial)} target="_blank" rel="noreferrer">
                  Inscrição/informação no órgão oficial
                </a>{" "}
                · Fonte da regra:{" "}
                <a className="text-primary underline" href={safeHref(resultado.fonte.url)} target="_blank" rel="noreferrer">
                  {resultado.fonte.nome}
                </a>
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

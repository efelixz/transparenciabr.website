/**
 * Lista 3 · Rodada 3 · Item 13 — Processo em linguagem simples.
 * Reutiliza o glossário geral existente (lista2/rodada4) via
 * TextoComGlossario; o glossário processual vem do servidor.
 */
import { safeHref } from "@shared/safe-url";
import { TextoComGlossario } from "../../lista2/rodada4/TermoGlossario";

export interface ProcessoSimplesDados {
  numeroProcesso: string;
  tribunal: string;
  segredoDeJustica: boolean;
  classeNome: string | null;
  orgaoJulgadorNome: string | null;
  partes: Array<{ rotulo: string; tipo: string | null }>;
  movimentos: Array<{
    dataHora: string;
    textoOficial: string;
    textoSimples: string;
    traduzidoPorRegra: boolean;
  }>;
  glossario: Array<{ termo: string; definicao: string }>;
  fonte: { nome: string; url: string };
  lacuna: string | null;
  aviso: string;
}

export function ProcessoSimples({ dados }: { dados: ProcessoSimplesDados }) {
  return (
    <section aria-label="Processo em linguagem simples" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">
        Processo {dados.numeroProcesso} ({dados.tribunal})
      </h3>
      <p role="note" className="mt-2 text-sm text-muted-foreground">{dados.aviso}</p>
      {dados.lacuna ? <p className="mt-2 text-sm text-muted-foreground">{dados.lacuna}</p> : null}
      {!dados.segredoDeJustica ? (
        <>
          <p className="mt-2 text-sm">
            {dados.classeNome ?? "Classe não publicada (lacuna)"}
            {dados.orgaoJulgadorNome ? ` · ${dados.orgaoJulgadorNome}` : ""}
          </p>
          {dados.partes.length ? (
            <p className="text-sm">
              Partes (particular só com iniciais):{" "}
              {dados.partes.map((parte) => (parte.tipo ? `${parte.rotulo} (${parte.tipo})` : parte.rotulo)).join("; ")}
            </p>
          ) : null}
          {dados.movimentos.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <caption className="pb-2 text-left text-muted-foreground">
                  Andamento público: tradução automática por regras ao lado do texto oficial — a tradução não é a fonte.
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className="py-1 pr-3">Data</th>
                    <th scope="col" className="py-1 pr-3">Em linguagem simples</th>
                    <th scope="col" className="py-1">Texto oficial publicado</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.movimentos.map((movimento, indice) => (
                    <tr key={`${movimento.dataHora}-${indice}`} className="border-t border-border/50 align-top">
                      <td className="py-2 pr-3"><time dateTime={movimento.dataHora}>{movimento.dataHora.slice(0, 10)}</time></td>
                      <td className="py-2 pr-3"><TextoComGlossario texto={movimento.textoSimples} /></td>
                      <td className="py-2">{movimento.textoOficial}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {dados.glossario.length ? (
            <>
              <h4 className="mt-4 font-semibold">Glossário dos termos deste andamento</h4>
              <dl className="mt-2 space-y-1 text-sm">
                {dados.glossario.map((item) => (
                  <div key={item.termo}>
                    <dt className="inline font-semibold">{item.termo}: </dt>
                    <dd className="inline">{item.definicao}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : null}
        </>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        Fonte oficial:{" "}
        <a className="text-primary underline" href={safeHref(dados.fonte.url)} target="_blank" rel="noreferrer">
          {dados.fonte.nome}
        </a>
      </p>
    </section>
  );
}

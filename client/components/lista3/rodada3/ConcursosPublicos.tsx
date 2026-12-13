import { safeHref } from "@shared/safe-url";
/** Lista 3 · Rodada 3 · Item 15 — Concursos e vagas públicas. */
export interface ConcursoDados {
  id: string;
  orgao: string;
  cargo: string;
  vagas: number | null;
  salarioReais: number | null;
  escolaridade: string;
  cidadeNome: string | null;
  uf: string | null;
  inscricaoFim: string | null;
  linkEditalOficial: string;
  estado: "inscricoes_abertas" | "ainda_nao_abriram" | "expirado" | "sem_prazo_publicado";
  rotulo: string | null;
  correspondenciaCidade?: "ibge" | "nome" | null;
  lacunas: string[];
}

export interface ConcursosPublicosDados {
  concursos: ConcursoDados[];
  expiradosOcultos: number;
  lacuna: string | null;
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const ROTULO_ESTADO = {
  inscricoes_abertas: "Inscrições abertas",
  ainda_nao_abriram: "Inscrições ainda não abriram",
  expirado: "Expirado — inscrições encerradas",
  sem_prazo_publicado: "Sem prazo publicado (lacuna)",
} as const;
const ROTULO_ESCOLARIDADE: Record<string, string> = {
  fundamental: "Fundamental",
  medio: "Médio",
  tecnico: "Técnico",
  superior: "Superior",
  nao_informada: "Não informada (lacuna)",
};

export function ConcursosPublicos({ dados }: { dados: ConcursosPublicosDados }) {
  return (
    <section aria-label="Concursos e vagas públicas" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Concursos e vagas públicas (editais oficiais)</h3>
      {dados.lacuna ? <p className="mt-2 text-sm text-muted-foreground">{dados.lacuna}</p> : null}
      {dados.expiradosOcultos > 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {dados.expiradosOcultos} edital(is) expirado(s) fora desta lista padrão.
        </p>
      ) : null}
      {dados.concursos.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <caption className="pb-2 text-left text-muted-foreground">
              Resumo do edital oficial. Salário, vagas ou prazo ausentes são lacuna — nunca estimativa. Confira o edital completo no link.
            </caption>
            <thead>
              <tr>
                <th scope="col" className="py-1 pr-3">Cargo / órgão</th>
                <th scope="col" className="py-1 pr-3">Cidade</th>
                <th scope="col" className="py-1 pr-3">Escolaridade</th>
                <th scope="col" className="py-1 pr-3">Salário do edital</th>
                <th scope="col" className="py-1">Inscrições até</th>
              </tr>
            </thead>
            <tbody>
              {dados.concursos.map((concurso) => (
                <tr key={concurso.id} className="border-t border-border/50 align-top">
                  <td className="py-2 pr-3">
                    <a className="text-primary underline" href={safeHref(concurso.linkEditalOficial)} target="_blank" rel="noreferrer">
                      {concurso.cargo}
                    </a>
                    <span className="block text-xs text-muted-foreground">
                      {concurso.orgao} · {ROTULO_ESTADO[concurso.estado]}
                      {concurso.vagas != null ? ` · ${concurso.vagas} vaga(s) no edital` : " · vagas não publicadas (lacuna)"}
                    </span>
                  </td>
                  <td className="py-2 pr-3">
                    {concurso.cidadeNome ? `${concurso.cidadeNome}${concurso.uf ? `/${concurso.uf}` : ""}` : "Não publicada (lacuna)"}
                    {concurso.correspondenciaCidade === "nome" ? (
                      <span className="block text-xs text-muted-foreground">cidade casada por nome+UF</span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">{ROTULO_ESCOLARIDADE[concurso.escolaridade] ?? concurso.escolaridade}</td>
                  <td className="py-2 pr-3">
                    {concurso.salarioReais != null ? BRL.format(concurso.salarioReais) : "Não publicado (lacuna)"}
                  </td>
                  <td className="py-2">
                    {concurso.inscricaoFim ? (
                      <time dateTime={concurso.inscricaoFim}>{concurso.inscricaoFim}</time>
                    ) : (
                      "Não publicado (lacuna)"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

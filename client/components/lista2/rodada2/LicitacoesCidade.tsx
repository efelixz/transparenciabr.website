import { safeHref } from "@shared/safe-url";
/** Lista 2 · Rodada 2 · Item 7 — Licitações da cidade (PNCP). */
export interface LicitacaoDados {
  id: string;
  objeto: string;
  modalidade: string | null;
  valorEstimado: number | null;
  encerramentoPropostas: string | null;
  situacaoPublicada: string | null;
  orgao: string;
  fonteUrl: string;
  estado: "aberta" | "encerrada" | "sem_prazo_publicado";
  correspondencia?: "ibge" | "nome";
  vencedor: { fornecedorNome: string; fonte: { nome: string; url: string } } | null;
  lacunas: string[];
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const ROTULO_ESTADO = { aberta: "Aberta", encerrada: "Encerrada", sem_prazo_publicado: "Sem prazo publicado" } as const;

export function LicitacoesCidade({
  licitacoes,
  lacuna,
}: {
  licitacoes: LicitacaoDados[];
  lacuna: string | null;
}) {
  return (
    <section aria-label="Licitações da cidade" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Licitações da cidade (editais no PNCP)</h3>
      {lacuna ? <p className="mt-2 text-sm text-muted-foreground">{lacuna}</p> : null}
      {licitacoes.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="pb-2 text-left text-muted-foreground">
              Editais coletados do PNCP. Vencedor só aparece quando o resultado é publicado; campo ausente é lacuna, não zero.
            </caption>
            <thead>
              <tr>
                <th scope="col" className="py-1 pr-3">Objeto</th>
                <th scope="col" className="py-1 pr-3">Modalidade</th>
                <th scope="col" className="py-1 pr-3">Valor estimado</th>
                <th scope="col" className="py-1 pr-3">Prazo</th>
                <th scope="col" className="py-1">Vencedor publicado</th>
              </tr>
            </thead>
            <tbody>
              {licitacoes.map((lic) => (
                <tr key={lic.id} className="border-t border-border/50 align-top">
                  <td className="py-2 pr-3">
                    <a className="text-primary underline" href={safeHref(lic.fonteUrl)} target="_blank" rel="noreferrer">
                      {lic.objeto}
                    </a>
                    <span className="block text-xs text-muted-foreground">
                      {lic.orgao} · {ROTULO_ESTADO[lic.estado]}
                      {lic.correspondencia === "nome" ? " · cidade casada por nome+UF (sem código IBGE no registro)" : ""}
                    </span>
                  </td>
                  <td className="py-2 pr-3">{lic.modalidade ?? "Não publicada (lacuna)"}</td>
                  <td className="py-2 pr-3">{lic.valorEstimado != null ? BRL.format(lic.valorEstimado) : "Não publicado (lacuna)"}</td>
                  <td className="py-2 pr-3">{lic.encerramentoPropostas ?? "Não publicado (lacuna)"}</td>
                  <td className="py-2">
                    {lic.vencedor ? (
                      <>
                        {lic.vencedor.fornecedorNome}{" "}
                        <a className="text-primary underline" href={safeHref(lic.vencedor.fonte.url)} target="_blank" rel="noreferrer">
                          ({lic.vencedor.fonte.nome})
                        </a>
                      </>
                    ) : (
                      "Ainda não publicado nesta coleta"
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

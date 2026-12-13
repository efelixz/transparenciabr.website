/**
 * Lista 2, item 20 — Ranking de transparência (tabela acessível).
 * Metodologia aberta exibida junto da tabela; órgão sem evidência em todos
 * os critérios aparece como "Não pontuado" — nunca zero — com os critérios
 * que faltam. Empates dividem a posição (vem do servidor).
 * Ligação: GET /api/lista2/rodada4/ranking-transparencia
 */
import { safeHref } from "@shared/safe-url";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BlocoLacuna, EstadoCarregando, formatarData, type Lacuna } from "./comum";

export type CriterioRanking = {
  id: string;
  nome: string;
  maximo: number;
  oQueAvalia: string;
  evidenciaEsperada: string;
};

export type ResultadoRanking = {
  id: string;
  nome: string;
  url: string;
  status: "pontuado" | "nao-pontuado";
  total: number | null;
  posicao: number | null;
  porCriterio: Array<{
    criterio: string;
    nome: string;
    maximo: number;
    pontos: number | null;
    evidencia: { pontos: number; descricao: string; url: string; coletadoEm: string } | null;
  }>;
  criteriosSemEvidencia: string[];
  motivos: string[];
};

export type RankingDados = {
  metodologia: { criterios: CriterioRanking[]; totalMaximo: number; regra: string; empate: string };
  resultados: ResultadoRanking[];
  lacuna: Lacuna | null;
};

export default function RankingTransparencia({
  dados,
  carregando,
}: {
  dados?: RankingDados | null;
  carregando?: boolean;
}) {
  const criterios = dados?.metodologia.criterios ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ranking de transparência</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando ? <EstadoCarregando rotulo="ranking de transparência" /> : null}
        {!carregando && !dados ? (
          <BlocoLacuna
            lacuna={{ status: "indisponivel", motivo: "O ranking ainda não foi carregado." }}
          />
        ) : null}
        {dados?.lacuna ? <BlocoLacuna lacuna={dados.lacuna} /> : null}

        {dados && dados.resultados.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="pb-2 text-left text-muted-foreground">
                Pontuação por critério, só com evidência coletada. Sem evidência em qualquer critério, o
                órgão fica não pontuado — nunca zero. {dados.metodologia.empate}
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="border p-2 text-left">Posição</th>
                  <th scope="col" className="border p-2 text-left">Órgão/portal</th>
                  {criterios.map((criterio) => (
                    <th key={criterio.id} scope="col" className="border p-2 text-left">
                      {criterio.nome} (0–{criterio.maximo})
                    </th>
                  ))}
                  <th scope="col" className="border p-2 text-left">
                    Total (0–{dados.metodologia.totalMaximo})
                  </th>
                </tr>
              </thead>
              <tbody>
                {dados.resultados.map((resultado) => (
                  <tr key={resultado.id}>
                    <td className="border p-2">{resultado.posicao ?? "—"}</td>
                    <th scope="row" className="border p-2 text-left font-medium">
                      <a className="underline" href={safeHref(resultado.url)} target="_blank" rel="noreferrer">
                        {resultado.nome}
                      </a>
                    </th>
                    {resultado.porCriterio.map((item) => (
                      <td key={item.criterio} className="border p-2">
                        {item.pontos === null || !item.evidencia ? (
                          <span className="text-muted-foreground">sem evidência</span>
                        ) : (
                          <>
                            {item.pontos}{" "}
                            <a
                              className="text-xs underline"
                              href={safeHref(item.evidencia.url)}
                              target="_blank"
                              rel="noreferrer"
                              title={item.evidencia.descricao}
                            >
                              evidência de {formatarData(item.evidencia.coletadoEm)}
                            </a>
                          </>
                        )}
                      </td>
                    ))}
                    <td className="border p-2 font-medium">
                      {resultado.total === null ? (
                        <span className="text-muted-foreground">Não pontuado</span>
                      ) : (
                        resultado.total
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {dados ? (
          <section aria-label="Metodologia do ranking" className="space-y-2 text-sm">
            <h3 className="font-medium">Como a pontuação é feita (metodologia aberta)</h3>
            <p>{dados.metodologia.regra}</p>
            <ul className="list-disc space-y-1 pl-5">
              {criterios.map((criterio) => (
                <li key={criterio.id}>
                  <strong>
                    {criterio.nome} (até {criterio.maximo} pontos):
                  </strong>{" "}
                  {criterio.oQueAvalia} Evidência esperada: {criterio.evidenciaEsperada}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}

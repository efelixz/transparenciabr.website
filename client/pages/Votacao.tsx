import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarClock, Scale, Vote } from "lucide-react";
import Header from "@/components/Header";
import SourceTransparencyCard from "@/components/SourceTransparencyCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { LegislativeMatterDetail } from "@shared/api";
import { EngagementPanel } from "@/components/EngagementPanel";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || "Falha ao consultar a matéria oficial.");
  }
  return response.json();
}

export default function Votacao() {
  const { id } = useParams();

  const detailQuery = useQuery({
    queryKey: ["legislative-detail", id],
    queryFn: () => fetchJson<LegislativeMatterDetail>(`/api/legislativo/materias/${id}`),
    enabled: Boolean(id),
  });

  const item = detailQuery.data;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28">
        <section className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
          <div className="mb-6">
            <Button asChild variant="ghost" className="mb-4 px-0">
              <Link to="/votacoes">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Voltar para a listagem
              </Link>
            </Button>
          </div>

          {detailQuery.isLoading ? (
            <div className="grid gap-6">
              <Card className="h-40 animate-pulse bg-card/60" />
              <Card className="h-72 animate-pulse bg-card/60" />
            </div>
          ) : detailQuery.isError ? (
            <Card className="border-rose-500/30 bg-rose-500/10 p-6">
              <div className="text-lg font-semibold text-rose-100">Falha ao carregar a matéria oficial</div>
              <p className="mt-2 text-sm text-rose-50/90">
                {(detailQuery.error as Error).message}. Não exibimos conteúdo de exemplo quando a origem oficial falha.
              </p>
            </Card>
          ) : !item ? (
            <Card className="p-6">
              <div className="text-lg font-semibold">Matéria não encontrada</div>
              <p className="mt-2 text-sm text-muted-foreground">
                A matéria solicitada não foi localizada nas integrações oficiais ativas.
              </p>
            </Card>
          ) : (
            <div className="grid gap-6 xl:grid-cols-[1.12fr_0.88fr]">
              <div className="space-y-6">
                <Card className="border-border/70 bg-card/70 p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{item.casa === "camara" ? "Câmara" : "Senado"}</Badge>
                    <Badge variant="outline">{item.tipoMateria || "indisponível"}</Badge>
                    <Badge variant="outline">{item.situacaoAtual || "indisponível"}</Badge>
                  </div>

                  <div className="mt-4 space-y-4">
                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Identificação oficial</div>
                      <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
                        {item.codigoExibivel}
                      </h1>
                    </div>

                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Ementa oficial</div>
                      <p className="mt-2 text-base leading-7">
                        {item.ementaOficial || "indisponível"}
                      </p>
                    </div>

                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Resumo fiel</div>
                      <p className="mt-2 text-sm leading-7 text-muted-foreground">
                        {item.resumoFiel || "Resumo indisponível na fonte oficial."}
                      </p>
                    </div>
                  </div>
                </Card>

                <div className="grid gap-4 md:grid-cols-3">
                  <Card className="border-border/70 bg-card/70 p-5">
                    <CalendarClock className="mb-3 h-5 w-5 text-primary" />
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Apresentação</div>
                    <div className="mt-2 text-lg font-semibold">
                      {item.dataApresentacao
                        ? new Date(item.dataApresentacao).toLocaleDateString("pt-BR")
                        : "indisponível"}
                    </div>
                  </Card>
                  <Card className="border-border/70 bg-card/70 p-5">
                    <Scale className="mb-3 h-5 w-5 text-primary" />
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Órgão atual</div>
                    <div className="mt-2 text-lg font-semibold">{item.orgaoAtual || "indisponível"}</div>
                  </Card>
                  <Card className="border-border/70 bg-card/70 p-5">
                    <Vote className="mb-3 h-5 w-5 text-primary" />
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Resultado</div>
                    <div className="mt-2 text-lg font-semibold">{item.resultadoVotacao || "indisponível"}</div>
                  </Card>
                </div>

                <Card className="border-border/70 bg-card/70 p-6">
                  <div className="mb-4 text-lg font-semibold">Autores e relatoria</div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Autores</div>
                      <div className="mt-2 space-y-2">
                        {item.autores.length ? (
                          item.autores.map((author) => (
                            <div key={`${author.nome}-${author.papel}`} className="rounded-2xl border border-border/60 p-3">
                              <div className="font-medium">{author.nome}</div>
                              <div className="text-sm text-muted-foreground">{author.papel}</div>
                            </div>
                          ))
                        ) : (
                          <div className="text-sm text-muted-foreground">indisponível</div>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Relator</div>
                      {item.relator ? (
                        <div className="mt-2 rounded-2xl border border-border/60 p-3">
                          <div className="font-medium">{item.relator.nome}</div>
                          <div className="text-sm text-muted-foreground">
                            {item.relator.papel}
                            {item.relator.partido ? ` • ${item.relator.partido}` : ""}
                            {item.relator.uf ? `/${item.relator.uf}` : ""}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 text-sm text-muted-foreground">indisponível</div>
                      )}
                    </div>
                  </div>
                </Card>

                <Card className="border-border/70 bg-card/70 p-6">
                  <div className="mb-4 text-lg font-semibold">Cronologia da tramitação</div>
                  <div className="space-y-3">
                    {item.cronologia.length ? (
                      item.cronologia.map((event) => (
                        <div key={event.id} className="rounded-2xl border border-border/60 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="font-medium">{event.tipo}</div>
                            <div className="text-xs text-muted-foreground">
                              {event.dataHora ? new Date(event.dataHora).toLocaleString("pt-BR") : "indisponível"}
                            </div>
                          </div>
                          <div className="mt-2 text-sm leading-6 text-muted-foreground">{event.descricao}</div>
                          <div className="mt-2 text-xs text-muted-foreground">
                            Órgão: {event.orgao || "indisponível"}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-sm text-muted-foreground">
                        A fonte oficial não retornou cronologia detalhada para esta matéria.
                      </div>
                    )}
                  </div>
                </Card>

                <EngagementPanel targetType="vote" targetId={item.id} />

              </div>

              <aside className="space-y-6">
                <Card className="border-border/70 bg-card/70 p-5">
                  <div className="mb-4 text-lg font-semibold">Votação relacionada</div>
                  {item.votacao ? (
                    <div className="space-y-3">
                      <div className="text-sm text-muted-foreground">{item.votacao.resumo || "Resumo indisponível"}</div>
                      <div className="grid gap-3">
                        <div className="rounded-2xl border border-border/60 p-3">
                          <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Resultado</div>
                          <div className="mt-1 font-medium">{item.votacao.resultado || "indisponível"}</div>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="rounded-2xl border border-border/60 p-3">Sim: {item.votacao.placar?.sim ?? "indisponível"}</div>
                          <div className="rounded-2xl border border-border/60 p-3">Não: {item.votacao.placar?.nao ?? "indisponível"}</div>
                          <div className="rounded-2xl border border-border/60 p-3">Abstenção: {item.votacao.placar?.abstencao ?? "indisponível"}</div>
                          <div className="rounded-2xl border border-border/60 p-3">Total: {item.votacao.placar?.total ?? "indisponível"}</div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">
                      Não há votação registrada para esta matéria nas fontes oficiais integradas.
                    </div>
                  )}
                </Card>

                <Card className="border-border/70 bg-card/70 p-5">
                  <div className="mb-4 text-lg font-semibold">Agenda relacionada</div>
                  {item.agendaRelacionada.length ? (
                    <div className="space-y-3">
                      {item.agendaRelacionada.map((agenda) => (
                        <div key={agenda.id} className="rounded-2xl border border-border/60 p-3">
                          <div className="font-medium">{agenda.tipo}</div>
                          <div className="mt-1 text-sm text-muted-foreground">{agenda.descricao}</div>
                          <div className="mt-2 text-xs text-muted-foreground">
                            {agenda.dataHoraInicio
                              ? new Date(agenda.dataHoraInicio).toLocaleString("pt-BR")
                              : "indisponível"}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">
                      Nenhum evento de agenda relacionado foi localizado na integração oficial atual.
                    </div>
                  )}
                </Card>

                <SourceTransparencyCard
                  source={item.transparencia.fontePrincipal}
                  missingFields={item.transparencia.camposAusentes}
                  links={item.linksOficiais}
                />

                <Card className="border-border/70 bg-card/70 p-5">
                  <div className="mb-3 text-lg font-semibold">Campos ausentes e observações</div>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    {item.transparencia.observacoes.map((note, index) => (
                      <div key={index}>{note}</div>
                    ))}
                    {!item.transparencia.observacoes.length ? <div>Nenhuma observação adicional.</div> : null}
                  </div>
                </Card>
              </aside>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

import { safeHref } from "@shared/safe-url";
import {formatDateTimeBR, formatDateBR, labelCasa } from "@/lib/format";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarClock, Scale, Vote } from "lucide-react";
import Header from "@/components/Header";
import SourceTransparencyCard from "@/components/SourceTransparencyCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { LegislativeMatterDetail } from "@shared/api";
import { EngagementPanel } from "@/components/EngagementPanel";
import ComoIssoTeAfeta from "@/components/ComoIssoTeAfeta";
import { impactoAjusteFiscal } from "@/lib/ajusteFiscal2026";
import { impactoPautasDez2026 } from "@/lib/pautasDez2026";
import { seoDetalheVotacao } from "@shared/seo";
import { aplicarSeo } from "@/lib/seo";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || "Falha ao consultar a matéria oficial.");
  }
  return response.json();
}


const ESCOLHA_LABELS: Record<string, string> = {
  SIM: "Sim", NAO: "Não", ABSTENCAO: "Abstenção", OBSTRUCAO: "Obstrução",
  AUSENTE: "Ausente (declarado pela fonte)", PRESENTE_SEM_VOTO: "Presente, sem votar",
  PRESIDENTE: "Presidindo a sessão", OUTRO: "Outro registro da fonte",
};

function NominalVotesSection({ item }: { item: LegislativeMatterDetail }) {
  const [busca, setBusca] = useState("");
  const [escolha, setEscolha] = useState("");
  const votacoes = item.votacoesNominais ?? [];
  const cobertura = item.coberturaVotosNominais;
  const filtradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return votacoes.map((votacao) => ({
      ...votacao,
      votos: votacao.votos.filter((voto) =>
        (!escolha || voto.escolhaCodigo === escolha) &&
        (!termo || [voto.nome, voto.partido, voto.uf].filter(Boolean).join(" ").toLowerCase().includes(termo)),
      ),
    }));
  }, [votacoes, busca, escolha]);

  return (
    <Card className="border-border/70 bg-card/70 p-4 sm:p-6">
      <div className="mb-1 text-lg font-semibold">Como cada parlamentar votou</div>
      <p className="mb-4 text-sm leading-6 text-muted-foreground">
        {cobertura?.observacao ??
          "Votos nominais importados da fonte oficial. Ausência e abstenção só aparecem quando a fonte as registra."}
      </p>
      {cobertura && cobertura.estado === "ok" ? (
        <p className="mb-4 text-xs text-muted-foreground">
          Cobertura importada: {cobertura.totalVotacoes} votação(ões), {cobertura.totalVotos} votos
          {cobertura.periodoInicio ? `, de ${formatDateBR(cobertura.periodoInicio)} a ${formatDateBR(cobertura.periodoFim)}` : ""}
          {cobertura.ultimaColeta ? ` • última coleta ${formatDateTimeBR(cobertura.ultimaColeta)}` : ""}
        </p>
      ) : null}
      {votacoes.length ? (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, partido ou UF" aria-label="Buscar parlamentar" />
            <select value={escolha} onChange={(e) => setEscolha(e.target.value)} className="h-11 rounded-md border border-input bg-background px-3 text-sm" aria-label="Filtrar por voto">
              <option value="">Todos os votos</option>
              {Object.entries(ESCOLHA_LABELS).map(([codigo, rotulo]) => (
                <option key={codigo} value={codigo}>{rotulo}</option>
              ))}
            </select>
          </div>
          <div className="space-y-6">
            {filtradas.map((votacao) => (
              <div key={votacao.votacaoId} className="rounded-2xl border border-border/60 p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">{votacao.dataHora ? formatDateTimeBR(votacao.dataHora) : "data não informada"}</span>
                  {votacao.orgao ? <Badge variant="outline">{votacao.orgao}</Badge> : null}
                  <Badge variant="outline">{votacao.resultado ? `Resultado: ${votacao.resultado}` : "Resultado não informado pela fonte"}</Badge>
                  {votacao.fonteUrl ? (
                    <a href={safeHref(votacao.fonteUrl)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">Fonte oficial</a>
                  ) : null}
                </div>
                {votacao.descricao ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{votacao.descricao}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(votacao.placar).map(([codigo, total]) => (
                    <Badge key={codigo} variant="secondary">{ESCOLHA_LABELS[codigo] ?? codigo}: {total}</Badge>
                  ))}
                </div>
                {votacao.votos.length ? (
                  <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                    {votacao.votos.map((voto, index) => (
                      <li key={`${voto.nome}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 break-words">
                          {voto.politicoSlug ? (
                            <Link to={`/politicos/${voto.politicoSlug}`} className="font-medium text-primary hover:underline">{voto.nome}</Link>
                          ) : (
                            <span className="font-medium">{voto.nome}</span>
                          )}
                          <span className="text-muted-foreground">
                            {voto.partido ? ` • ${voto.partido}` : ""}{voto.uf ? `/${voto.uf}` : ""}
                          </span>
                        </span>
                        <Badge variant={voto.escolhaCodigo === "SIM" ? "default" : voto.escolhaCodigo === "NAO" ? "destructive" : "secondary"}>
                          {voto.escolha}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">Nenhum parlamentar corresponde aos filtros nesta votação.</p>
                )}
              </div>
            ))}
          </div>
        </>
      ) : cobertura?.estado === "indisponivel" ? (
        <p role="alert" className="text-sm text-muted-foreground">A consulta aos votos nominais falhou agora. Recarregue a página para tentar novamente.</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Ainda não há votos nominais importados para esta matéria. Isso pode ser votação simbólica
          (a fonte não registra voto por nome) ou coleta pendente — não significa que ninguém votou.
        </p>
      )}
    </Card>
  );
}

export default function Votacao() {
  const { id } = useParams();

  const detailQuery = useQuery({
    queryKey: ["legislative-detail", id],
    queryFn: () => fetchJson<LegislativeMatterDetail>(`/api/legislativo/materias/${id}`),
    enabled: Boolean(id),
  });

  const item = detailQuery.data;

  useEffect(() => {
    if (!item || !id) return;
    aplicarSeo(`/votacoes/${id}`, {
      ...seoDetalheVotacao({ titulo: item.codigoExibivel, casa: labelCasa(item.casa) }),
      nomeFolha: item.codigoExibivel,
    });
  }, [item, id]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="pt-24 md:pt-28">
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
            <div className="grid gap-6" role="status" aria-busy="true" aria-label="Carregando matéria oficial">
              {/* h1 também no carregamento: cada estado exclusivo
                  (carregando/erro/vazio/principal) tem exatamente um. */}
              <h1 className="sr-only">Carregando matéria oficial</h1>
              <Card className="h-40 animate-pulse bg-card/60" />
              <Card className="h-72 animate-pulse bg-card/60" />
            </div>
          ) : detailQuery.isError ? (
            <Card className="border-rose-500/30 bg-rose-500/10 p-6">
              <h1 role="alert" className="text-lg font-semibold text-rose-100">Falha ao carregar a matéria oficial</h1>
              <p className="mt-2 text-sm text-rose-50/90">
                {(detailQuery.error as Error).message}. Não exibimos conteúdo de exemplo quando a origem oficial falha.
              </p>
            </Card>
          ) : !item ? (
            <Card className="p-6">
              <h1 className="text-lg font-semibold">Matéria não encontrada</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                A matéria solicitada não foi localizada nas integrações oficiais ativas.
              </p>
            </Card>
          ) : (
            <div className="grid gap-6 xl:grid-cols-[1.12fr_0.88fr]">
              <div className="space-y-6">
                <Card className="border-border/70 bg-card/70 p-4 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{labelCasa(item.casa)}</Badge>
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

                {(() => {
                  const impacto = impactoAjusteFiscal(item) ?? impactoPautasDez2026(item);
                  return impacto ? <ComoIssoTeAfeta data={impacto} /> : null;
                })()}

                <div className="grid gap-4 md:grid-cols-3">
                  <Card className="border-border/70 bg-card/70 p-5">
                    <CalendarClock className="mb-3 h-5 w-5 text-primary" />
                    <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Apresentação</div>
                    <div className="mt-2 text-lg font-semibold">
                      {item.dataApresentacao
                        ? formatDateBR(item.dataApresentacao)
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

                <Card className="border-border/70 bg-card/70 p-4 sm:p-6">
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

                <Card className="border-border/70 bg-card/70 p-4 sm:p-6">
                  <div className="mb-4 text-lg font-semibold">Cronologia da tramitação</div>
                  <div className="space-y-3">
                    {item.cronologia.length ? (
                      item.cronologia.map((event) => (
                        <div key={event.id} className="rounded-2xl border border-border/60 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="font-medium">{event.tipo}</div>
                            <div className="text-xs text-muted-foreground">
                              {event.dataHora ? formatDateTimeBR(event.dataHora) : "indisponível"}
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

                <NominalVotesSection item={item} />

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
                              ? formatDateTimeBR(agenda.dataHoraInicio)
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

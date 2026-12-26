import { safeHref } from "@shared/safe-url";
import { useId, useState } from "react";
import { FonteLink, Lacunas, moeda } from "../../rodada1/comum";

/**
 * Lista 3 · Rodada 1 — componentes de apresentação (dados vêm das rotas
 * /api/lista3/rodada1/*; nenhum componente busca nem inventa dado).
 * Tipos espelham o envelope do servidor sem importar código de server/.
 */
export interface EnvelopeCliente<T> {
  status: "ok" | "parcial" | "lacuna";
  fonte: string;
  fonteUrl: string | null;
  periodo: string | null;
  limitacoes: string[];
  lacunas: string[];
  dados: T;
}

function Moldura<T>({ titulo, env, children }: {
  titulo: string; env: EnvelopeCliente<T>; children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-lg border p-4" aria-label={titulo}>
      <h3 className="text-base font-semibold">{titulo}</h3>
      {env.periodo && <p className="text-sm text-muted-foreground">Período: {env.periodo}</p>}
      {children}
      <Lacunas itens={[...env.lacunas, ...env.limitacoes]} />
      <FonteLink nome={env.fonte} url={env.fonteUrl} />
    </section>
  );
}

interface ItemConteudo {
  id: string; titulo: string; resumo: string; fonteNome: string; fonteUrl: string;
}

export function NewsletterCidade({ env }: {
  env: EnvelopeCliente<{
    cidade: string;
    edicao: { assunto: string; itens: ItemConteudo[] } | null;
    textoConsentimento: string;
    envioExterno: string;
  }>;
}) {
  const [optIn, setOptIn] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const checkboxId = useId();
  const edicao = env.dados.edicao;
  return (
    <Moldura titulo={`Newsletter de ${env.dados.cidade || "sua cidade"}`} env={env}>
      {edicao ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">{edicao.assunto}</p>
          <ul className="list-disc space-y-1 pl-5">
            {edicao.itens.map((i) => (
              <li key={i.id}>
                {i.titulo} — fonte:{" "}
                <a className="underline" href={safeHref(i.fonteUrl)} target="_blank" rel="noreferrer">
                  {i.fonteNome}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhuma edição gerada: falta conteúdo aprovado desta cidade (ver lacunas).
        </p>
      )}
      <div className="space-y-2 text-sm">
        <label htmlFor={checkboxId} className="flex items-start gap-2">
          <input
            id={checkboxId}
            type="checkbox"
            checked={optIn}
            onChange={(e) => setOptIn(e.target.checked)}
          />
          <span>{env.dados.textoConsentimento}</span>
        </label>
        <button
          type="button"
          disabled={!optIn}
          className="rounded-md border px-3 py-1.5 disabled:opacity-50"
          onClick={() =>
            setAviso(
              "Assinatura ainda não ativada: o envio externo está desativado e nenhum e-mail foi coletado aqui.",
            )
          }
        >
          Assinar com opt-in explícito
        </button>
        {aviso && <p role="status">{aviso}</p>}
      </div>
    </Moldura>
  );
}

export function PodcastDiario({ env, feedUrl }: {
  env: EnvelopeCliente<{
    episodio: {
      titulo: string;
      divulgacaoVoz: string;
      duracaoEstimadaSegundos: number;
      duracaoEstimativaRotulo: string;
      roteiro: Array<{ ordem: number; tipo: string; texto: string; fonteNome: string | null; fonteUrl: string | null }>;
      audio:
        | { status: "lacuna"; motivo: string }
        | { status: "disponivel"; url: string; mime: string };
    } | null;
  }>;
  feedUrl?: string;
}) {
  const ep = env.dados.episodio;
  return (
    <Moldura titulo="Podcast diário (só notícias aprovadas)" env={env}>
      {ep ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">{ep.titulo}</p>
          <p className="text-muted-foreground">
            {ep.divulgacaoVoz} Duração estimada: {ep.duracaoEstimadaSegundos}s (
            {ep.duracaoEstimativaRotulo})
          </p>
          {ep.audio.status === "disponivel" ? (
            <audio controls src={ep.audio.url} aria-label={`Áudio do episódio ${ep.titulo}`} />
          ) : (
            <p>Áudio ainda não gerado: {ep.audio.motivo}</p>
          )}
          <ol className="list-decimal space-y-1 pl-5">
            {ep.roteiro.map((seg) => (
              <li key={seg.ordem}>
                {seg.texto}
                {seg.fonteUrl && (
                  <>
                    {" "}
                    <a className="underline" href={safeHref(seg.fonteUrl)} target="_blank" rel="noreferrer">
                      fonte
                    </a>
                  </>
                )}
              </li>
            ))}
          </ol>
          {feedUrl && (
            <p>
              <a className="underline" href={safeHref(feedUrl)}>Assinar o feed RSS do podcast</a>
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhum episódio: falta post aprovado (ver lacunas).
        </p>
      )}
    </Moldura>
  );
}

export function VideoCurtoDia({ env }: {
  env: EnvelopeCliente<{
    video: {
      titulo: string;
      fonteNome: string;
      fonteUrl: string;
      fonteDominio: string;
      svg: string;
      cenas: Array<{ ordem: number; inicioSegundos: number; fimSegundos: number; textoNaTela: string }>;
    } | null;
  }>;
}) {
  const video = env.dados.video;
  const baixarSvg = () => {
    if (!video) return;
    const url = URL.createObjectURL(new Blob([video.svg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "video-curto-do-dia.svg";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Moldura titulo="Vídeo curto do dia" env={env}>
      {video ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">{video.titulo}</p>
          <ol className="list-decimal space-y-1 pl-5">
            {video.cenas.map((c) => (
              <li key={c.ordem}>
                {c.inicioSegundos}s–{c.fimSegundos}s: {c.textoNaTela}
              </li>
            ))}
          </ol>
          <p>
            Fonte visível na tela:{" "}
            <a className="underline" href={safeHref(video.fonteUrl)} target="_blank" rel="noreferrer">
              {video.fonteNome} ({video.fonteDominio})
            </a>
          </p>
          <button type="button" className="min-h-11 rounded-md border px-4 py-2 text-sm" onClick={baixarSvg}>
            Baixar card SVG (1080×1920)
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhum vídeo curto: falta notícia aprovada com título e fonte (ver lacunas).
        </p>
      )}
    </Moldura>
  );
}

export function MapaObrasCidade({ env }: {
  env: EnvelopeCliente<{
    cidade: string;
    totalContratadoConhecidoCents: number | null;
    obras: Array<{
      id: string; titulo: string; orgaoResponsavel: string;
      valorContratadoCents: number | null; prazoOficial: string | null;
      atrasoDias: number | null; situacaoRotulo: string;
      latitude: number | null; longitude: number | null;
      fonteNome: string; fonteUrl: string;
    }>;
    listaAcessivel: string[];
  }>;
}) {
  const { obras } = env.dados;
  return (
    <Moldura titulo={`Obras de ${env.dados.cidade || "sua cidade"}`} env={env}>
      {obras.length ? (
        <div className="space-y-3 text-sm">
          <p>
            Total contratado conhecido: {moeda(env.dados.totalContratadoConhecidoCents)}{" "}
            (só obras com valor oficial; sem valor não conta como zero).
          </p>
          {/* A lista abaixo é o equivalente acessível do mapa: mesma informação. */}
          <div role="region" aria-label="Mapa de obras (pontos com coordenada oficial)">
            <ul className="list-disc space-y-1 pl-5">
              {obras.map((o) => (
                <li key={`mapa-${o.id}`}>
                  {o.titulo}:{" "}
                  {o.latitude !== null && o.longitude !== null
                    ? `ponto oficial em ${o.latitude}, ${o.longitude}`
                    : "sem coordenada oficial publicada (só na lista)"}
                </li>
              ))}
            </ul>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left">
            <caption className="py-1 text-left font-medium">
              Lista de obras (equivalente acessível ao mapa)
            </caption>
            <thead>
              <tr>
                <th scope="col" className="pr-2">Obra</th>
                <th scope="col" className="pr-2">Valor contratado</th>
                <th scope="col" className="pr-2">Prazo oficial</th>
                <th scope="col" className="pr-2">Situação</th>
                <th scope="col">Fonte</th>
              </tr>
            </thead>
            <tbody>
              {obras.map((o) => (
                <tr key={o.id}>
                  <th scope="row" className="pr-2 font-normal">
                    {o.titulo} ({o.orgaoResponsavel})
                  </th>
                  <td className="pr-2">
                    {o.valorContratadoCents === null ? "não informado" : moeda(o.valorContratadoCents)}
                  </td>
                  <td className="pr-2">{o.prazoOficial ?? "não publicado"}</td>
                  <td className="pr-2">{o.situacaoRotulo}</td>
                  <td>
                    <a className="underline" href={safeHref(o.fonteUrl)} target="_blank" rel="noreferrer">
                      {o.fonteNome}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nenhuma obra com fonte oficial exibida (ver lacunas — não significa que não existam obras).
        </p>
      )}
    </Moldura>
  );
}

export function ComparadorSalariosCargos({ env }: {
  env: EnvelopeCliente<{
    reguaRotulo: string | null;
    periodoReferencia: string | null;
    linhas: Array<{
      cargo: string; rotulo: string; municipio: string | null;
      valorMensalCents: number | null; periodo: string | null;
      fonteNome: string | null; fonteUrl: string | null;
      comparavel: boolean; motivoNaoComparavel: string | null;
    }>;
  }>;
}) {
  return (
    <Moldura titulo="Comparador de salários de cargos (mesma régua)" env={env}>
      <div className="space-y-2 text-sm">
        <p className="text-muted-foreground">
          Régua: {env.dados.reguaRotulo ?? "não definida"} · Período:{" "}
          {env.dados.periodoReferencia ?? "não definido"}. Sem vencedor e sem ranking:
          valores lado a lado, cada um com fonte e período.
        </p>
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left">
          <caption className="py-1 text-left font-medium">
            Salários por cargo na mesma régua e período
          </caption>
          <thead>
            <tr>
              <th scope="col" className="pr-2">Cargo</th>
              <th scope="col" className="pr-2">Valor mensal</th>
              <th scope="col" className="pr-2">Comparável?</th>
              <th scope="col">Fonte oficial</th>
            </tr>
          </thead>
          <tbody>
            {env.dados.linhas.map((l) => (
              <tr key={l.cargo}>
                <th scope="row" className="pr-2 font-normal">
                  {l.rotulo}
                  {l.municipio ? ` (${l.municipio})` : ""}
                </th>
                <td className="pr-2">
                  {l.valorMensalCents === null
                    ? "não informado (lacuna, não é zero)"
                    : moeda(l.valorMensalCents)}
                  {l.periodo ? ` · ${l.periodo}` : ""}
                </td>
                <td className="pr-2">
                  {l.comparavel ? "sim" : `não — ${l.motivoNaoComparavel ?? "sem referência comum"}`}
                </td>
                <td>
                  {l.fonteUrl ? (
                    <a className="underline" href={safeHref(l.fonteUrl)} target="_blank" rel="noreferrer">
                      {l.fonteNome}
                    </a>
                  ) : (
                    "sem fonte entregue"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </Moldura>
  );
}

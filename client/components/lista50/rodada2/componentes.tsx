/**
 * Lista 50 · Rodada 2 (itens 11–20) — componentes LIGADOS.
 * Buscam em /api/lista50/rodada2/* e renderizam com os componentes de
 * apresentação das listas anteriores. Estados honestos: carregando, erro
 * de rede (lacuna, sem dado fingido), bloco em lacuna/parcial com os
 * motivos nomeados ao lado do dado. Nenhum componente inventa valor.
 */
import { useEffect, useState } from "react";
import {
  Ficha30Segundos, QuemFinanciaQuem, VotoDecisivo,
} from "../../lista4/rodada2/PoliticoProfundidade";
import { ComparadorPoliticos } from "../../rodada2/ComparadorPoliticos";
import { TrackerPromessas } from "../../rodada2/TrackerPromessas";
import { DiscursoVoto } from "../../rodada2/DiscursoVoto";
import LinhaDoTempoPessoa from "../../rodada4/LinhaDoTempoPessoa";
import { BuscaNaturalResultado, Eleicao2026 } from "../../lista2/rodada1/componentes";
import { CalendarioEleitoral } from "../../lista3/rodada3/CalendarioEleitoral";
import {
  BASE_LISTA50_RODADA2, discursoVotoParaExibicao, promessaParaExibicao,
  type BlocoLigado, type BuscaDados, type ComparadorDados,
  type ModoEleicaoDados, type PerfilLigadoDados,
} from "./tipos";

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;
const fetchPadrao: FetchFn = (url, init) => fetch(url, init);

type EstadoJson<T> =
  | { fase: "carregando" }
  | { fase: "erro"; motivo: string }
  | { fase: "pronto"; dados: T };

/** GET JSON com cancelamento; HTTP de erro com corpo JSON ainda é lido. */
export function useJsonLigado<T>(
  url: string | null, fetchFn: FetchFn = fetchPadrao,
): EstadoJson<T> {
  const [estado, setEstado] = useState<EstadoJson<T>>({ fase: "carregando" });
  useEffect(() => {
    if (!url) return;
    const controle = new AbortController();
    setEstado({ fase: "carregando" });
    fetchFn(url, { signal: controle.signal })
      .then(async (res) => {
        const corpo = await res.json().catch(() => null);
        if (controle.signal.aborted) return;
        if (!res.ok && !corpo) {
          setEstado({ fase: "erro", motivo: `Servidor respondeu ${res.status} sem dados.` });
        } else if (!res.ok && corpo?.status === "erro") {
          setEstado({ fase: "erro", motivo: corpo.motivo ?? `Servidor respondeu ${res.status}.` });
        } else {
          setEstado({ fase: "pronto", dados: corpo as T });
        }
      })
      .catch(() => {
        if (!controle.signal.aborted) {
          setEstado({
            fase: "erro",
            motivo: "Não foi possível carregar este bloco agora (rede/servidor). Isso é lacuna de carregamento, não ausência de dado na fonte.",
          });
        }
      });
    return () => controle.abort();
  }, [url, fetchFn]);
  return estado;
}

function Carregando({ titulo }: { titulo: string }) {
  return <p role="status" className="text-sm text-muted-foreground">Carregando {titulo}…</p>;
}

function ErroLacuna({ titulo, motivo }: { titulo: string; motivo: string }) {
  return (
    <div role="alert" className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
      <span className="font-medium text-foreground">{titulo} indisponível. </span>{motivo}
    </div>
  );
}

const ROTULO_ESTADO = {
  "com-dado": "com dado de fonte",
  parcial: "parcial — ver lacunas",
  lacuna: "sem dado carregado (lacuna)",
} as const;

/** Moldura do bloco: item, estado da ligação e lacunas nomeadas. */
export function MolduraBloco<T>({ bloco, children }: {
  bloco: BlocoLigado<T>; children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Item {bloco.item} · {bloco.titulo} · {ROTULO_ESTADO[bloco.estado]}
      </p>
      {children}
      {bloco.lacunas.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground" aria-label={`Lacunas de ${bloco.titulo}`}>
          {bloco.lacunas.map((lacuna) => <li key={lacuna}>{lacuna}</li>)}
        </ul>
      )}
    </div>
  );
}

/* 11, 13–18 · Perfil ligado -------------------------------------------------- */
export function PerfilLigado({ idOuSlug, baseUrl = BASE_LISTA50_RODADA2, fetchFn }: {
  idOuSlug: string; baseUrl?: string; fetchFn?: FetchFn;
}) {
  const estado = useJsonLigado<PerfilLigadoDados>(
    `${baseUrl}/perfil/${encodeURIComponent(idOuSlug)}`, fetchFn,
  );
  if (estado.fase === "carregando") return <Carregando titulo="blocos do perfil" />;
  if (estado.fase === "erro") return <ErroLacuna titulo="Blocos do perfil" motivo={estado.motivo} />;

  const { identidade, blocos, resumoLigacao, lacunaIdentidade } = estado.dados;
  const nome = identidade.nome ?? idOuSlug;
  const cardUrl = `${baseUrl}/perfil/${encodeURIComponent(idOuSlug)}/card.svg`;

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground" role="status">
        Blocos ligados a este perfil: {resumoLigacao.comDado} com dado,{" "}
        {resumoLigacao.parcial} parcial(is) e {resumoLigacao.lacuna} em lacuna,
        de {resumoLigacao.total}. Lacuna é ausência de dado carregado — não é zero nem avaliação.
      </p>
      {lacunaIdentidade && <ErroLacuna titulo="Identidade" motivo={lacunaIdentidade} />}

      <MolduraBloco bloco={blocos.ficha30s}>
        {blocos.ficha30s.dados && <Ficha30Segundos dados={blocos.ficha30s.dados} />}
      </MolduraBloco>

      <MolduraBloco bloco={blocos.votoDecisivo}>
        {blocos.votoDecisivo.dados && <VotoDecisivo dados={blocos.votoDecisivo.dados} />}
      </MolduraBloco>

      <MolduraBloco bloco={blocos.quemFinancia}>
        {blocos.quemFinancia.dados && <QuemFinanciaQuem dados={blocos.quemFinancia.dados} />}
      </MolduraBloco>

      <MolduraBloco bloco={blocos.promessas}>
        <TrackerPromessas
          politicoNome={nome}
          promessas={(blocos.promessas.dados?.publicas ?? []).map(promessaParaExibicao)}
        />
        {(blocos.promessas.dados?.emRevisao ?? 0) > 0 && (
          <p className="text-xs text-muted-foreground">
            {blocos.promessas.dados!.emRevisao} promessa(s) aguardando revisão editorial
            (status só é exibido com evidência + revisor + contraditório).
          </p>
        )}
      </MolduraBloco>

      <MolduraBloco bloco={blocos.discursoVoto}>
        {blocos.discursoVoto.dados?.itens.length ? (
          <div className="space-y-4">
            {blocos.discursoVoto.dados.itens.map((item, i) => (
              <DiscursoVoto key={i} item={discursoVotoParaExibicao(item, nome)} />
            ))}
          </div>
        ) : (
          <p className="text-sm italic text-muted-foreground">
            Nenhum par posição×voto documentado nesta base. Sem os dois lados e sem
            revisão de contexto, não há leitura de coerência — e nunca há rótulo
            automático de incoerência.
          </p>
        )}
      </MolduraBloco>

      <MolduraBloco bloco={blocos.linhaDoTempo}>
        {blocos.linhaDoTempo.dados && (
          <>
            <p className="text-xs text-muted-foreground">
              Camadas separadas: {blocos.linhaDoTempo.dados.camadas.oficial} evento(s) oficial(is) ×{" "}
              {blocos.linhaDoTempo.dados.camadas.noticia} notícia(s) (camada separada, não é fato confirmado).
            </p>
            <LinhaDoTempoPessoa
              events={blocos.linhaDoTempo.dados.events}
              semData={blocos.linhaDoTempo.dados.semData}
              gaps={blocos.linhaDoTempo.dados.gaps}
            />
          </>
        )}
      </MolduraBloco>

      <MolduraBloco bloco={blocos.card}>
        {blocos.card.dados?.svgDisponivel ? (
          <figure className="rounded-2xl border border-border/60 p-4">
            <img
              src={cardUrl}
              alt={blocos.card.dados.altText ?? "Card de como votou, com fonte oficial"}
              width={1200} height={630} loading="lazy" decoding="async"
              className="h-auto w-full rounded-xl"
            />
            <figcaption className="mt-3 text-sm text-muted-foreground">
              {blocos.card.dados.altText}
              {blocos.card.dados.fonte && (
                <> Fonte: {blocos.card.dados.fonte.nome} ({blocos.card.dados.fonte.url}).</>
              )}
            </figcaption>
            <a
              href={cardUrl} download={blocos.card.dados.fileName}
              className="mt-3 inline-flex min-h-11 items-center rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
            >
              Baixar card (SVG com fonte)
            </a>
          </figure>
        ) : (
          <p className="text-sm italic text-muted-foreground">
            Card de compartilhamento indisponível: sem voto nominal documentado com
            fonte oficial verificável para este perfil. Não geramos card com voto presumido.
          </p>
        )}
      </MolduraBloco>
    </div>
  );
}

/* 12 · Comparador ligado ------------------------------------------------------ */
export function ComparadorLigado({ a, b, baseUrl = BASE_LISTA50_RODADA2, fetchFn }: {
  a: string; b: string; baseUrl?: string; fetchFn?: FetchFn;
}) {
  const estado = useJsonLigado<ComparadorDados>(
    `${baseUrl}/comparador?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`, fetchFn,
  );
  if (estado.fase === "carregando") return <Carregando titulo="comparador" />;
  if (estado.fase === "erro") return <ErroLacuna titulo="Comparador" motivo={estado.motivo} />;
  const dados = estado.dados;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Item 12 · Comparador lado a lado · {ROTULO_ESTADO[dados.estado]}</p>
      {dados.a && dados.b ? (
        <ComparadorPoliticos politicoA={dados.a} politicoB={dados.b} camposExtras={dados.camposExtras} />
      ) : (
        <ErroLacuna titulo="Comparador" motivo="Um dos perfis não foi encontrado/comparável nesta base." />
      )}
      {dados.lacunas.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          {dados.lacunas.map((lacuna) => <li key={lacuna}>{lacuna}</li>)}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{dados.aviso}</p>
    </div>
  );
}

/* 19 · Busca em linguagem natural ligada -------------------------------------- */
export function BuscaNaturalLigada({ baseUrl = BASE_LISTA50_RODADA2, fetchFn = fetchPadrao }: {
  baseUrl?: string; fetchFn?: FetchFn;
}) {
  const [pergunta, setPergunta] = useState("");
  const [suportadas, setSuportadas] = useState<string[]>([]);
  const [resposta, setResposta] = useState<BuscaDados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);

  // Exemplos vêm do servidor (GET sem q devolve 400 + perguntasSuportadas):
  // a lista de padrões suportados nunca é duplicada no cliente.
  useEffect(() => {
    let ativo = true;
    fetchFn(`${baseUrl}/busca`)
      .then((res) => res.json().catch(() => null))
      .then((corpo) => { if (ativo && corpo?.perguntasSuportadas) setSuportadas(corpo.perguntasSuportadas); })
      .catch(() => { /* sem exemplos: a busca continua utilizável */ });
    return () => { ativo = false; };
  }, [baseUrl, fetchFn]);

  const buscar = async (texto: string) => {
    const q = texto.trim();
    if (!q) { setErro("Informe uma pergunta — veja os exemplos suportados."); return; }
    setBuscando(true); setErro(null);
    try {
      const res = await fetchFn(`${baseUrl}/busca?q=${encodeURIComponent(q)}`);
      const corpo = await res.json().catch(() => null);
      if (!res.ok) {
        setResposta(null);
        setErro(corpo?.motivo ?? `Servidor respondeu ${res.status}.`);
        if (corpo?.perguntasSuportadas) setSuportadas(corpo.perguntasSuportadas);
      } else {
        setResposta(corpo as BuscaDados);
      }
    } catch {
      setResposta(null);
      setErro("Não foi possível buscar agora (rede/servidor). Isso é lacuna de carregamento, não resposta vazia.");
    } finally {
      setBuscando(false);
    }
  };

  return (
    <section aria-label="Pergunte aos dados" className="space-y-3 rounded-lg border p-4">
      <h3 className="text-base font-semibold">Pergunte aos dados (busca determinística, sem IA)</h3>
      <form
        onSubmit={(e) => { e.preventDefault(); void buscar(pergunta); }}
        className="flex flex-wrap gap-2"
      >
        <label className="sr-only" htmlFor="busca-natural-ligada">Sua pergunta</label>
        <input
          id="busca-natural-ligada" value={pergunta}
          onChange={(e) => setPergunta(e.target.value)}
          placeholder="Ex.: Quem votou contra a PEC 26/2026?"
          className="min-h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"
        />
        <button
          type="submit" disabled={buscando}
          className="min-h-11 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {buscando ? "Buscando…" : "Perguntar"}
        </button>
      </form>
      {suportadas.length > 0 && (
        <div className="text-sm">
          <p className="text-muted-foreground">Posso responder, por exemplo:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {suportadas.map((exemplo) => <li key={exemplo}>{exemplo}</li>)}
          </ul>
        </div>
      )}
      {erro && <ErroLacuna titulo="Busca" motivo={erro} />}
      {resposta && (
        resposta.status === "lacuna" && !resposta.dados.resultado ? (
          <div className="space-y-2">
            <ErroLacuna
              titulo="Fora do escopo suportado"
              motivo={resposta.lacunas.join(" ") || "A busca reconhece apenas os padrões listados; ela não interpreta texto livre nem gera resposta."}
            />
            <BuscaNaturalResultado env={resposta} />
          </div>
        ) : (
          <BuscaNaturalResultado env={resposta} />
        )
      )}
    </section>
  );
}

/* 20 · Modo eleição ligado ------------------------------------------------------ */
export function ModoEleicaoLigado({ uf, municipio, baseUrl = BASE_LISTA50_RODADA2, fetchFn }: {
  uf?: string; municipio?: string; baseUrl?: string; fetchFn?: FetchFn;
}) {
  const params = new URLSearchParams();
  if (uf) params.set("uf", uf);
  if (municipio) params.set("municipio", municipio);
  const estado = useJsonLigado<ModoEleicaoDados>(
    `${baseUrl}/modo-eleicao${params.size ? `?${params}` : ""}`, fetchFn,
  );
  if (estado.fase === "carregando") return <Carregando titulo="modo eleição" />;
  if (estado.fase === "erro") return <ErroLacuna titulo="Modo eleição" motivo={estado.motivo} />;
  const dados = estado.dados;
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Item 20 · Modo eleição · calendário oficial do TSE · fase: {dados.eleicao.dados.fase}
      </p>
      <Eleicao2026 env={dados.eleicao} />
      <CalendarioEleitoral
        dados={{ ...dados.calendario, orientacaoLocalVotacao: dados.orientacaoLocalVotacao }}
      />
      {dados.lacunas.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground" aria-label="Lacunas do modo eleição">
          {dados.lacunas.map((lacuna) => <li key={lacuna}>{lacuna}</li>)}
        </ul>
      )}
    </div>
  );
}

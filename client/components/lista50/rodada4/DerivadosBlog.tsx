import { Aviso } from "./comum";

/**
 * Itens 36–38 — Newsletter/podcast/vídeo curto só de post aprovado.
 * Apresentação dos envelopes do servidor: lacuna aparece como lacuna,
 * envio externo não existe aqui e a voz é sintética genérica declarada.
 */

interface EnvelopeCliente<T> {
  status: "ok" | "parcial" | "lacuna";
  lacunas: string[];
  limitacoes: string[];
  dados: T;
}

function Moldura<T>({
  titulo,
  env,
  children,
}: {
  titulo: string;
  env: EnvelopeCliente<T>;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={titulo} className="space-y-3 rounded-lg border p-4">
      <h3 className="text-base font-semibold">{titulo}</h3>
      {children}
      {env.lacunas.map((lacuna) => (
        <Aviso key={lacuna} texto={lacuna} />
      ))}
      {env.limitacoes.map((limitacao) => (
        <p key={limitacao} className="text-xs text-muted-foreground">
          {limitacao}
        </p>
      ))}
    </section>
  );
}

export function NewsletterAprovados({
  env,
  filaLocalNovos = null,
}: {
  env: EnvelopeCliente<{
    cidade: string;
    edicao: { assunto: string; itens: Array<{ id: string; titulo: string; fonteNome: string }> } | null;
    envioExterno: string;
  }>;
  filaLocalNovos?: number | null;
}) {
  const edicao = env.dados.edicao;
  return (
    <Moldura titulo={`Newsletter de ${env.dados.cidade || "sua cidade"} (só aprovados)`} env={env}>
      {edicao ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">{edicao.assunto}</p>
          <ul className="list-disc space-y-1 pl-5">
            {edicao.itens.map((item) => (
              <li key={item.id}>
                {item.titulo} — fonte: {item.fonteNome}
              </li>
            ))}
          </ul>
          <p>
            Envio externo: desativado.{" "}
            {filaLocalNovos !== null
              ? `${filaLocalNovos} item(ns) na fila local deduplicada; nada foi enviado.`
              : "Edição pronta para a fila local; nada foi enviado."}
          </p>
        </div>
      ) : (
        <Aviso texto="Nenhuma edição gerada: sem post aprovado desta cidade, não inventamos pauta." />
      )}
    </Moldura>
  );
}

export function PodcastAprovados({
  env,
}: {
  env: EnvelopeCliente<{
    episodio: {
      titulo: string;
      divulgacaoVoz: string;
      duracaoEstimadaSegundos: number;
      duracaoEstimativaRotulo: string;
      roteiro: Array<{ ordem: number; texto: string; fonteNome: string | null }>;
      audio: { status: "lacuna"; motivo: string } | { status: "disponivel"; url: string };
    } | null;
  }>;
}) {
  const episodio = env.dados.episodio;
  return (
    <Moldura titulo="Podcast (roteiro só de aprovados)" env={env}>
      {episodio ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">{episodio.titulo}</p>
          <p>{episodio.divulgacaoVoz}</p>
          <p className="text-muted-foreground">
            Duração estimada: {episodio.duracaoEstimadaSegundos}s. {episodio.duracaoEstimativaRotulo}
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            {episodio.roteiro.map((segmento) => (
              <li key={segmento.ordem}>
                {segmento.texto}
                {segmento.fonteNome ? ` (fonte: ${segmento.fonteNome})` : ""}
              </li>
            ))}
          </ol>
          {episodio.audio.status === "lacuna" ? (
            <Aviso texto={`Áudio em lacuna: ${episodio.audio.motivo}`} />
          ) : (
            <p>Áudio disponível pelo provedor configurado.</p>
          )}
        </div>
      ) : (
        <Aviso texto="Nenhum episódio gerado: sem post aprovado, não há roteiro." />
      )}
    </Moldura>
  );
}

export function VideoCurtoAprovado({
  env,
}: {
  env: EnvelopeCliente<{
    video: {
      titulo: string;
      fonteNome: string;
      fonteDominio: string;
      duracaoEstimadaSegundos: number;
      svg: string;
      cenas: Array<{ ordem: number; textoNaTela: string }>;
    } | null;
  }>;
}) {
  const video = env.dados.video;
  return (
    <Moldura titulo="Vídeo curto (só de aprovado, fonte na tela)" env={env}>
      {video ? (
        <div className="space-y-2 text-sm">
          <p className="font-medium">{video.titulo}</p>
          {/* SVG gerado no servidor com texto escapado; exibido como imagem. */}
          <img
            alt={`Card do vídeo curto. Fonte: ${video.fonteNome} (${video.fonteDominio}).`}
            className="max-h-96 w-auto rounded-md border"
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(video.svg)}`}
          />
          <p>
            Fonte visível na tela: {video.fonteNome} ({video.fonteDominio}). Duração estimada do
            roteiro: {video.duracaoEstimadaSegundos}s.
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            {video.cenas.map((cena) => (
              <li key={cena.ordem}>{cena.textoNaTela}</li>
            ))}
          </ol>
        </div>
      ) : (
        <Aviso texto="Nenhum vídeo gerado: só post aprovado com fonte visível vira vídeo curto." />
      )}
    </Moldura>
  );
}

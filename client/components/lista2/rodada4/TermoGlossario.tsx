/**
 * Lista 2, item 17 — termo do glossário com explicação acessível.
 *
 * Acessibilidade: o termo é um <button> de verdade (teclado e leitor de
 * tela), com aria-expanded e aria-controls; a explicação aparece numa
 * região ligada por id, com a definição e a fonte oficial de referência.
 * O atributo title é só reforço visual — a explicação nunca depende dele
 * (title não é acessível por teclado nem em toque).
 */
import { safeHref } from "@shared/safe-url";
import { useId, useState } from "react";
import { ligarTermos, type TermoGlossario as Termo } from "./glossario";

export function TermoGlossario({ texto, termo }: { texto: string; termo: Termo }) {
  const [aberto, setAberto] = useState(false);
  const idExplicacao = useId();
  return (
    <span className="relative inline">
      <button
        type="button"
        className="underline decoration-dotted underline-offset-2"
        title={`${termo.termo}: ${termo.definicao}`}
        aria-expanded={aberto}
        aria-controls={idExplicacao}
        aria-label={`${texto} — ver explicação de ${termo.termo}`}
        onClick={() => setAberto((v) => !v)}
      >
        {texto}
      </button>
      {aberto ? (
        <span
          id={idExplicacao}
          role="note"
          className="mt-1 block rounded-md border bg-popover p-3 text-sm text-popover-foreground"
        >
          <strong>{termo.termo}. </strong>
          {termo.definicao}
          {termo.fonte ? (
            <>
              {" "}
              <a className="underline" href={safeHref(termo.fonte.url)} target="_blank" rel="noreferrer">
                Conferir em {termo.fonte.nome}
              </a>
              .
            </>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Renderiza um texto ligando os termos do glossário (primeira ocorrência de
 * cada um). O texto visível continua idêntico ao original; só os termos
 * ganham o botão de explicação.
 */
export function TextoComGlossario({ texto, todas }: { texto: string; todas?: boolean }) {
  const segmentos = ligarTermos(texto, { todas });
  return (
    <>
      {segmentos.map((segmento, indice) =>
        segmento.tipo === "termo" ? (
          <TermoGlossario key={indice} texto={segmento.texto} termo={segmento.termo} />
        ) : (
          <span key={indice}>{segmento.texto}</span>
        ),
      )}
    </>
  );
}

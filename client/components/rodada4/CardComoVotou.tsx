import { useMemo } from "react";
import { buildVoteCardSvg, type VoteCardInput } from "@/lib/rodada4-vote-card";
import { FOCUS_VISIBLE_CLASS } from "@/lib/rodada4-a11y";

/**
 * Item 17 — Card "como votou" no cliente: pré-visualiza o SVG gerado
 * localmente e oferece download. Sem dado completo, mostra a lacuna em vez
 * de um card pela metade.
 */
export default function CardComoVotou({ input }: { input: VoteCardInput }) {
  const result = useMemo(() => buildVoteCardSvg(input), [input]);

  if (!result.ok) {
    return (
      <p role="status" className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
        Card de compartilhamento indisponível: faltam dados da fonte ({result.missing.join(", ")}).
        Não geramos card com voto presumido.
      </p>
    );
  }

  const download = () => {
    const blob = new Blob([result.svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = result.fileName;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <figure className="rounded-2xl border border-border/60 p-4">
      <img
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`}
        alt={result.altText}
        width={1200}
        height={630}
        loading="lazy"
        decoding="async"
        className="h-auto w-full rounded-xl"
      />
      <figcaption className="mt-3 text-sm text-muted-foreground">{result.altText}</figcaption>
      <button
        type="button"
        onClick={download}
        className={`mt-3 min-h-11 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground ${FOCUS_VISIBLE_CLASS}`}
      >
        Baixar card (SVG)
      </button>
    </figure>
  );
}

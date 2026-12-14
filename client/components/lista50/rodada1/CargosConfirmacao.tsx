import type { CargoAvaliado, EstadoConfirmacao } from "./contratos";

/**
 * Itens 3–5 — cargo confirmado por fonte oficial ou lacuna rotulada.
 * Eleito sem confirmação de exercício aparece como eleito, nunca como
 * "em exercício"; lacuna não exibe nome.
 */

const ROTULO_ESTADO: Record<EstadoConfirmacao, string> = {
  confirmado: "Em exercício confirmado por fonte oficial",
  eleito_sem_confirmacao_exercicio: "Eleito(a) — exercício atual não confirmado",
  lacuna_fonte: "Sem confirmação na fonte oficial",
  ambiguo: "Registros conflitantes — em revisão",
};

export default function CargosConfirmacao({ cargos }: { cargos: CargoAvaliado[] }) {
  return (
    <ul className="space-y-2" aria-label="Cargos e confirmação oficial">
      {cargos.map((cargo) => (
        <li
          key={`${cargo.officeCode}-${cargo.jurisdicao ?? "BR"}`}
          className="rounded-lg border p-3 text-sm"
        >
          <p className="font-medium">{cargo.rotulo}</p>
          <p className="text-muted-foreground">{ROTULO_ESTADO[cargo.estado]}</p>
          {cargo.pessoa ? <p className="mt-1 font-semibold">{cargo.pessoa}</p> : null}
          {cargo.fonteNome ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Fonte:{" "}
              {cargo.fonteUrl ? (
                <a href={cargo.fonteUrl} target="_blank" rel="noreferrer" className="underline">
                  {cargo.fonteNome}
                </a>
              ) : (
                cargo.fonteNome
              )}
            </p>
          ) : null}
          {cargo.lacuna ? (
            <p className="mt-1 text-xs text-muted-foreground">{cargo.lacuna.descricao}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

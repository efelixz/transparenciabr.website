import { safeHref } from "@shared/safe-url";
import { ROTULO_TIPO_FONTE, type PromessaExibicao, type StatusPromessaExibicao } from "./tipos";

export const ROTULO_STATUS_PROMESSA: Record<StatusPromessaExibicao, string> = {
  registrada: "Registrada (aguardando evidência)",
  em_andamento: "Em andamento (com evidência)",
  cumprida: "Cumprida (com entrega oficial documentada)",
  parcialmente_cumprida: "Parcialmente cumprida (com evidência oficial)",
  nao_cumprida: "Não cumprida (prazo vencido, com evidência)",
  abandonada_declarada: "Abandonada, segundo declaração documentada",
  sem_evidencia_suficiente: "Sem evidência suficiente para concluir",
};

const ROTULO_CONTRADITORIO: Record<string, string> = {
  resposta_registrada: "Contraditório: resposta registrada",
  sem_resposta_ate_data: "Contraditório buscado, sem resposta até a data registrada",
  nao_buscado: "Contraditório ainda não buscado",
};

/**
 * Item 7 — Tracker de promessas: promessa com fonte/prazo, status com prova
 * e contraditório visíveis. Lista vazia é lacuna, não ausência de promessas
 * na vida real.
 */
export function TrackerPromessas({
  politicoNome,
  promessas,
}: {
  politicoNome: string;
  promessas: PromessaExibicao[];
}) {
  return (
    <section aria-label={`Promessas documentadas de ${politicoNome}`} className="min-w-0">
      <h3 className="font-semibold">Promessas documentadas — {politicoNome}</h3>
      {!promessas.length ? (
        <p className="mt-2 text-sm italic text-muted-foreground">
          Nenhuma promessa documentada com fonte e data nesta base (lacuna da base, não prova de que não houve promessas).
        </p>
      ) : (
        <ul className="mt-3 grid gap-4">
          {promessas.map((promessa) => (
            <li key={promessa.id} className="min-w-0 rounded-xl border border-border/60 p-4">
              <p className="text-sm">
                <strong>{ROTULO_STATUS_PROMESSA[promessa.status]}</strong> · {promessa.tema}
              </p>
              <blockquote className="mt-1 border-l-2 border-border pl-3 text-sm italic">“{promessa.texto}”</blockquote>
              <p className="mt-1 text-xs text-muted-foreground">
                Promessa feita em {promessa.feitaEm} · Prazo declarado: {promessa.prazoDescricao} ·{" "}
                {ROTULO_TIPO_FONTE[promessa.fonte.tipo]}:{" "}
                <a className="text-primary underline" href={safeHref(promessa.fonte.url)} target="_blank" rel="noreferrer">
                  {promessa.fonte.nome}
                </a>
              </p>
              {promessa.evidencias?.length ? (
                <ul className="mt-2 grid gap-1 text-sm">
                  {promessa.evidencias.map((evidencia, indice) => (
                    <li key={`${promessa.id}-ev-${indice}`}>
                      Evidência ({evidencia.data}): {evidencia.descricao}{" "}
                      <span className="text-xs text-muted-foreground">
                        [{ROTULO_TIPO_FONTE[evidencia.fonte.tipo]}:{" "}
                        <a className="text-primary underline" href={safeHref(evidencia.fonte.url)} target="_blank" rel="noreferrer">
                          {evidencia.fonte.nome}
                        </a>
                        ]
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm italic text-muted-foreground">Sem evidência registrada ainda.</p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                {promessa.contraditorio
                  ? `${ROTULO_CONTRADITORIO[promessa.contraditorio.resultado]}${promessa.contraditorio.buscadoEm ? ` (${promessa.contraditorio.buscadoEm})` : ""}.`
                  : "Contraditório ainda não buscado."}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Status só muda com evidência documentada e contraditório buscado. Notícia é camada separada e, sozinha, não
        cumpre nem descumpre promessa.
      </p>
    </section>
  );
}

export default TrackerPromessas;

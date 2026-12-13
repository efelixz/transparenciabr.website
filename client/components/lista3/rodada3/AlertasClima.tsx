import { safeHref } from "@shared/safe-url";
/** Lista 3 · Rodada 3 · Item 11 — Alertas chuva/enchente (INMET/Defesa Civil). */
export interface AlertaClimaDados {
  id: string;
  origem: string;
  tipoEvento: string;
  severidade: "amarelo" | "laranja" | "vermelho" | "informativo";
  areaDescricao: string;
  inicio: string;
  validadeAte: string | null;
  descricaoOficial: string;
  instrucoesOficiais: string[];
  estado: "vigente" | "expirado" | "ainda_nao_iniciado" | "sem_validade_publicada";
  rotulo: string;
  fonte: { nome: string; url: string };
  lacunas: string[];
}

export interface AlertasClimaDados {
  vigentes: AlertaClimaDados[];
  historicoExpirados: AlertaClimaDados[];
  aviso: string;
  lacuna: string | null;
}

const ROTULO_SEVERIDADE = {
  amarelo: "Severidade: amarelo (perigo potencial)",
  laranja: "Severidade: laranja (perigo)",
  vermelho: "Severidade: vermelho (grande perigo)",
  informativo: "Severidade: informativo",
} as const;

function ListaAlertas({ titulo, alertas }: { titulo: string; alertas: AlertaClimaDados[] }) {
  if (!alertas.length) return null;
  return (
    <>
      <h4 className="mt-4 font-semibold">{titulo}</h4>
      <ul className="mt-2 space-y-3">
        {alertas.map((alerta) => (
          <li key={alerta.id} className="rounded-lg border border-border/50 p-3">
            <p className="font-semibold">
              {alerta.tipoEvento} — {alerta.areaDescricao}
            </p>
            <p className="text-sm text-muted-foreground">
              {ROTULO_SEVERIDADE[alerta.severidade]} · {alerta.rotulo}
            </p>
            <p className="text-sm">
              Início oficial: <time dateTime={alerta.inicio}>{alerta.inicio}</time> · Validade:{" "}
              {alerta.validadeAte ? (
                <time dateTime={alerta.validadeAte}>{alerta.validadeAte}</time>
              ) : (
                "não publicada (lacuna — vigência não afirmada)"
              )}
            </p>
            <p className="mt-1 text-sm">{alerta.descricaoOficial}</p>
            {alerta.instrucoesOficiais.length ? (
              <ul className="mt-1 list-disc pl-5 text-sm">
                {alerta.instrucoesOficiais.map((instrucao) => (
                  <li key={instrucao}>{instrucao}</li>
                ))}
              </ul>
            ) : null}
            <p className="mt-1 text-xs text-muted-foreground">
              Fonte oficial:{" "}
              <a className="text-primary underline" href={safeHref(alerta.fonte.url)} target="_blank" rel="noreferrer">
                {alerta.origem} — {alerta.fonte.nome}
              </a>
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

export function AlertasClima({ dados }: { dados: AlertasClimaDados }) {
  return (
    <section aria-label="Alertas de chuva e enchente" className="min-w-0 rounded-xl border border-border/60 bg-card/70 p-4">
      <h3 className="text-lg font-bold">Alertas de chuva e enchente (oficiais)</h3>
      <p role="note" className="mt-2 text-sm text-muted-foreground">{dados.aviso}</p>
      {dados.lacuna ? <p className="mt-2 text-sm text-muted-foreground">{dados.lacuna}</p> : null}
      <ListaAlertas titulo="Vigentes agora" alertas={dados.vigentes} />
      <ListaAlertas titulo="Histórico (expirados, só para consulta)" alertas={dados.historicoExpirados} />
    </section>
  );
}

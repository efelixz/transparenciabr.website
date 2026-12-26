import { useState } from "react";
import { Aviso, ListaFontes, type FonteCliente } from "./comum";

/**
 * Item 32 — Fila de revisão do admin: listar, aprovar, rejeitar com motivo
 * obrigatório e trilha visível. Os callbacks chamam as rotas admin; sem
 * callback, os botões ficam desabilitados com o motivo (nada finge salvar).
 */

export interface ItemFilaCliente {
  slug: string;
  titulo: string;
  categoria: string;
  criadoEm: string;
  monitoramento: boolean;
  avisoMonitoramento: string | null;
  fontes: FonteCliente[];
  problemasGate: string[];
  prontoParaAprovar: boolean;
}

export interface TrilhaCliente {
  slug: string;
  decisao: "aprovado" | "rejeitado";
  revisorId: string;
  motivo: string | null;
  em: string;
}

export function FilaRevisaoAdmin({
  fila,
  trilha = [],
  estadoVazio = null,
  onAprovar,
  onRejeitar,
}: {
  fila: ItemFilaCliente[];
  trilha?: TrilhaCliente[];
  estadoVazio?: string | null;
  onAprovar?: (slug: string) => void | Promise<void>;
  onRejeitar?: (slug: string, motivo: string) => void | Promise<void>;
}) {
  const [motivos, setMotivos] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const ligado = Boolean(onAprovar && onRejeitar);

  return (
    <section aria-label="Fila de revisão editorial" className="space-y-4 rounded-lg border p-4">
      <h3 className="text-base font-semibold">Fila de revisão editorial ({fila.length})</h3>
      <p className="text-sm text-muted-foreground">
        Nada publica sem revisão registrada. Aprovar passa pelo gate editorial;
        rejeitar exige motivo, que fica na trilha.
      </p>
      {!ligado && <Aviso texto="Ações não ligadas nesta tela (callbacks do admin ausentes); a fila é só leitura aqui." />}
      {aviso && <Aviso texto={aviso} />}
      {fila.length === 0 && (
        <Aviso texto={estadoVazio ?? "Fila vazia: nenhum rascunho aguardando revisão."} />
      )}
      {fila.map((item) => {
        const motivo = motivos[item.slug] ?? "";
        return (
          <article key={item.slug} className="space-y-2 rounded-md border p-3">
            <h4 className="text-sm font-semibold">{item.titulo}</h4>
            <p className="text-xs text-muted-foreground">
              {item.categoria} · coletado em {item.criadoEm}
            </p>
            {item.monitoramento && item.avisoMonitoramento && (
              <Aviso texto={item.avisoMonitoramento} tom="alerta" />
            )}
            <ListaFontes fontes={item.fontes} />
            {item.problemasGate.length > 0 ? (
              <Aviso
                tom="alerta"
                texto={`Gate editorial barraria a publicação: ${item.problemasGate.join("; ")}.`}
              />
            ) : (
              <p className="text-sm">Checklist do gate: pronto para aprovar.</p>
            )}
            <label className="block text-sm">
              Motivo da rejeição (obrigatório para rejeitar)
              <input
                className="mt-1 min-h-11 w-full rounded-md border bg-transparent px-3 py-2 text-base sm:text-sm"
                value={motivo}
                onChange={(e) => setMotivos({ ...motivos, [item.slug]: e.target.value })}
                placeholder="Ex.: número não confere com a fonte"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-md border px-4 py-2 text-sm disabled:opacity-50"
                disabled={!ligado || !item.prontoParaAprovar}
                onClick={async () => {
                  await onAprovar?.(item.slug);
                  setAviso(`Aprovação registrada para "${item.titulo}".`);
                }}
              >
                Aprovar e publicar
              </button>
              <button
                type="button"
                className="min-h-11 rounded-md border px-4 py-2 text-sm disabled:opacity-50"
                disabled={!ligado || motivo.trim().length < 3}
                onClick={async () => {
                  await onRejeitar?.(item.slug, motivo.trim());
                  setAviso(`Rejeição registrada para "${item.titulo}" com motivo.`);
                }}
              >
                Rejeitar com motivo
              </button>
            </div>
          </article>
        );
      })}
      {trilha.length > 0 && (
        <section aria-label="Trilha de revisão" className="space-y-1">
          <h4 className="text-sm font-semibold">Trilha de revisão</h4>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {trilha.map((entrada, i) => (
              <li key={`${entrada.slug}-${entrada.em}-${i}`}>
                {entrada.em} — {entrada.decisao} por {entrada.revisorId}: {entrada.slug}
                {entrada.motivo ? ` (motivo: ${entrada.motivo})` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

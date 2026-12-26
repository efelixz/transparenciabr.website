/**
 * Item 15 — Gestão de alertas (apresentação + callbacks).
 * Seguir político/cidade com opt-in explícito; notificações só internas —
 * o texto da UI diz que nenhum e-mail/push é enviado. Quem chama a API é a
 * página (POST/DELETE /api/rodada3/alertas/*); aqui só apresentação/ações.
 */
import { safeHref } from "@shared/safe-url";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export type AssinaturaItem = {
  id: string;
  alvo: { tipo: "politico" | "cidade"; refId: string; rotulo: string };
  status: "ativa" | "pausada" | "cancelada";
  optInEm: string;
  optOutEm?: string;
};

export type NotificacaoItem = {
  id: string;
  alvo: { tipo: "politico" | "cidade"; refId: string; rotulo: string };
  titulo: string;
  ocorridoEm: string;
  href?: string;
  status: "pendente-interna" | "lida";
};

export type AlertasProps = {
  assinaturas?: AssinaturaItem[];
  notificacoes?: NotificacaoItem[];
  carregando?: boolean;
  /** Alvo que a página oferece seguir (ex.: político/cidade em tela). */
  alvoSugerido?: { tipo: "politico" | "cidade"; refId: string; rotulo: string } | null;
  onAssinar?: (alvo: { tipo: "politico" | "cidade"; refId: string; rotulo: string }) => void;
  onCancelar?: (assinaturaId: string) => void;
  onPausar?: (assinaturaId: string) => void;
  onReativar?: (assinaturaId: string) => void;
  onMarcarLida?: (notificacaoId: string) => void;
};

export default function Alertas({
  assinaturas = [],
  notificacoes = [],
  carregando,
  alvoSugerido,
  onAssinar,
  onCancelar,
  onPausar,
  onReativar,
  onMarcarLida,
}: AlertasProps) {
  const [consentiu, setConsentiu] = useState(false);
  const jaSegue =
    alvoSugerido &&
    assinaturas.some(
      (a) => a.status !== "cancelada" && a.alvo.tipo === alvoSugerido.tipo && a.alvo.refId === alvoSugerido.refId,
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Meus alertas</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          Alertas aparecem só aqui dentro do site. Nenhum e-mail, SMS ou push é enviado. Você pode
          pausar ou cancelar quando quiser.
        </p>

        {alvoSugerido && !jaSegue && (
          <div className="rounded-md border p-3">
            <label className="flex min-h-11 items-start gap-2.5">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0"
                checked={consentiu}
                onChange={(e) => setConsentiu(e.target.checked)}
                aria-label={`Quero receber alertas internos sobre ${alvoSugerido.rotulo}`}
              />
              <span>
                Quero receber alertas internos sobre <span className="font-medium">{alvoSugerido.rotulo}</span>{" "}
                quando houver fato novo com fonte oficial.
              </span>
            </label>
            <Button
              className="mt-2"
              disabled={!consentiu}
              onClick={() => onAssinar?.(alvoSugerido)}
            >
              Seguir {alvoSugerido.tipo === "cidade" ? "esta cidade" : "este político"}
            </Button>
          </div>
        )}

        {carregando ? (
          <p className="text-muted-foreground">Carregando seus alertas…</p>
        ) : (
          <>
            <section aria-label="Assinaturas">
              <h3 className="mb-2 font-medium">Quem você segue</h3>
              {assinaturas.length === 0 ? (
                <p className="text-muted-foreground">Você ainda não segue nenhum político ou cidade.</p>
              ) : (
                <ul className="space-y-2">
                  {assinaturas.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center gap-2">
                      <span>
                        {a.alvo.rotulo} —{" "}
                        {a.status === "ativa" ? "ativo" : a.status === "pausada" ? "pausado" : "cancelado"}
                      </span>
                      {a.status === "ativa" && (
                        <Button variant="outline" size="sm" onClick={() => onPausar?.(a.id)}>
                          Pausar
                        </Button>
                      )}
                      {a.status === "pausada" && (
                        <Button variant="outline" size="sm" onClick={() => onReativar?.(a.id)}>
                          Reativar
                        </Button>
                      )}
                      {a.status !== "cancelada" && (
                        <Button variant="outline" size="sm" onClick={() => onCancelar?.(a.id)}>
                          Cancelar alertas
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Notificações">
              <h3 className="mb-2 font-medium">Notificações</h3>
              {notificacoes.length === 0 ? (
                <p className="text-muted-foreground">Nenhuma notificação por aqui ainda.</p>
              ) : (
                <ul className="space-y-2">
                  {notificacoes.map((n) => (
                    <li key={n.id} className={`flex flex-wrap items-center gap-2 ${n.status === "lida" ? "text-muted-foreground" : ""}`}>
                      <span>
                        {n.href ? (
                          <a className="underline" href={safeHref(n.href)}>
                            {n.titulo}
                          </a>
                        ) : (
                          n.titulo
                        )}{" "}
                        <span className="text-muted-foreground">({n.alvo.rotulo})</span>
                      </span>
                      {n.status === "pendente-interna" && (
                        <Button variant="outline" size="sm" onClick={() => onMarcarLida?.(n.id)}>
                          Marcar como lida
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
}

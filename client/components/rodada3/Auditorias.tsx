/**
 * Item 12 — Auditorias TCU/CGU (apresentação).
 * Status, documento primário e contraditório sempre visíveis; o rótulo
 * neutro vem do servidor (rotuloPublico). Auditoria não é condenação.
 * Ligação: GET /api/rodada3/auditorias?orgao=
 */
import { safeHref } from "@shared/safe-url";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EstadoCarregando, LinhaFonte, formatarData, type FonteOficial } from "./comum";

export type AuditoriaItem = {
  id: string;
  orgaoAuditor: "TCU" | "CGU";
  numero: string;
  titulo: string;
  orgaoAuditado: string;
  gestor?: { nome: string; cargo: string; vinculoNoDocumento: boolean };
  status: string;
  achadosResumo?: string;
  contraditorio: { status: string; resumo?: string; url?: string };
  documentoPrimario?: { titulo: string; url: string; data: string };
  rotuloPublico: string;
  fonte: FonteOficial;
};

export type AuditoriasDados = { auditorias: AuditoriaItem[]; nota: string };

const STATUS: Record<string, string> = {
  "em-andamento": "Em andamento",
  "relatorio-publicado": "Relatório publicado",
  "recomendacoes-em-monitoramento": "Recomendações em monitoramento",
  encerrada: "Encerrada",
  julgada: "Julgada",
};

export default function Auditorias({
  dados,
  carregando,
}: {
  dados?: AuditoriasDados | null;
  carregando?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Auditorias do TCU e da CGU</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando || !dados ? (
          <EstadoCarregando rotulo="auditorias" />
        ) : dados.auditorias.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma auditoria com documento primário carregada ainda. Isso é lacuna de coleta, não
            atestado de que não existam auditorias.
          </p>
        ) : (
          <ul className="space-y-4 text-sm">
            {dados.auditorias.map((a) => (
              <li key={a.id} className="rounded-md border p-3">
                <p className="font-medium">
                  {a.orgaoAuditor} · {a.numero} — {a.titulo}
                </p>
                <p className="text-muted-foreground">
                  Órgão auditado: {a.orgaoAuditado} · Status: {STATUS[a.status] ?? a.status}
                </p>
                <p className="mt-1">{a.rotuloPublico}</p>
                {a.achadosResumo && <p className="mt-1">Achados (resumo do documento): {a.achadosResumo}</p>}
                <p className="mt-1">
                  Contraditório:{" "}
                  {a.contraditorio.status === "apresentado"
                    ? a.contraditorio.resumo ?? "manifestação registrada no documento"
                    : a.contraditorio.status === "aguardando"
                      ? "manifestação do auditado ainda aguardada"
                      : "manifestação não localizada na fonte"}
                  {a.contraditorio.url && (
                    <>
                      {" "}
                      <a className="underline" href={safeHref(a.contraditorio.url)} target="_blank" rel="noreferrer">
                        ler manifestação
                      </a>
                    </>
                  )}
                </p>
                {a.documentoPrimario && (
                  <p className="mt-1">
                    Documento primário:{" "}
                    <a className="underline" href={safeHref(a.documentoPrimario.url)} target="_blank" rel="noreferrer">
                      {a.documentoPrimario.titulo}
                    </a>{" "}
                    ({formatarData(a.documentoPrimario.data)})
                  </p>
                )}
                <LinhaFonte fonte={a.fonte} />
              </li>
            ))}
          </ul>
        )}
        {dados && <p className="text-xs text-muted-foreground">{dados.nota}</p>}
      </CardContent>
    </Card>
  );
}

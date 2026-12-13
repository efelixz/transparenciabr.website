/**
 * Lista 3, item 16 — Cursos gratuitos do governo (apresentação).
 * Vigentes, sem prazo informado e EXPIRADOS (rotulados) em seções
 * separadas. Carga horária/certificado só quando a fonte declarou.
 * Ligação: GET /api/lista3/rodada4/cursos-gratuitos
 */
import { safeHref } from "@shared/safe-url";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BlocoLacuna,
  EstadoCarregando,
  formatarData,
  LinhaFonte,
  type FonteOficial,
  type Lacuna,
} from "./comum";

export type CursoItem = {
  titulo: string;
  orgaoOfertante: string;
  modalidade?: string;
  area?: string;
  publicoAlvo?: string;
  cargaHorariaHoras?: number;
  certificado: "sim" | "nao" | "nao-informado-na-fonte";
  inscricaoUrl: string;
  inscricoesAte?: string;
  inicioEm?: string;
  situacao: "vigente" | "expirado" | "sem-prazo-informado";
  fonte: FonteOficial;
};

export type CursosDados = {
  vigentes: CursoItem[];
  semPrazoInformado: CursoItem[];
  expirados: CursoItem[];
  lacuna: Lacuna | null;
  nota: string;
};

const ROTULO_CERTIFICADO: Record<CursoItem["certificado"], string> = {
  sim: "com certificado (segundo a fonte)",
  nao: "sem certificado (segundo a fonte)",
  "nao-informado-na-fonte": "certificado não informado na fonte",
};

function ItemCurso({ curso }: { curso: CursoItem }) {
  return (
    <li className="space-y-1">
      <h4 className="font-medium">
        {curso.titulo}
        {curso.situacao === "expirado" ? (
          <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs font-semibold uppercase">
            Expirado
          </span>
        ) : null}
      </h4>
      <p className="text-sm text-muted-foreground">
        {curso.orgaoOfertante}
        {curso.modalidade ? ` · ${curso.modalidade}` : ""}
        {curso.area ? ` · ${curso.area}` : ""}
        {curso.cargaHorariaHoras ? ` · ${curso.cargaHorariaHoras}h` : " · carga horária não informada na fonte"}
        {` · ${ROTULO_CERTIFICADO[curso.certificado]}`}
      </p>
      {curso.publicoAlvo ? <p className="text-sm">Público: {curso.publicoAlvo}</p> : null}
      <p className="text-sm">
        {curso.inscricoesAte
          ? `Inscrições até ${formatarData(curso.inscricoesAte)} (segundo a fonte).`
          : "Prazo de inscrição não informado na fonte — confira no link oficial."}{" "}
        {curso.situacao !== "expirado" ? (
          <a className="underline" href={safeHref(curso.inscricaoUrl)} target="_blank" rel="noreferrer">
            Inscrição no site oficial
          </a>
        ) : null}
      </p>
      <LinhaFonte fonte={curso.fonte} />
    </li>
  );
}

export default function CursosGratuitos({
  dados,
  carregando,
}: {
  dados?: CursosDados | null;
  carregando?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cursos gratuitos do governo</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {carregando ? <EstadoCarregando rotulo="cursos gratuitos" /> : null}
        {!carregando && !dados ? (
          <BlocoLacuna
            lacuna={{ status: "indisponivel", motivo: "O catálogo de cursos ainda não foi carregado." }}
          />
        ) : null}
        {dados?.lacuna ? <BlocoLacuna lacuna={dados.lacuna} /> : null}
        {dados && dados.vigentes.length > 0 ? (
          <section aria-label="Cursos com inscrição vigente">
            <h3 className="font-semibold">Inscrições vigentes</h3>
            <ul className="mt-2 space-y-3">
              {dados.vigentes.map((c) => (
                <ItemCurso key={`${c.titulo}-${c.inscricaoUrl}`} curso={c} />
              ))}
            </ul>
          </section>
        ) : null}
        {dados && dados.semPrazoInformado.length > 0 ? (
          <section aria-label="Cursos sem prazo informado na fonte">
            <h3 className="font-semibold">Sem prazo informado na fonte</h3>
            <ul className="mt-2 space-y-3">
              {dados.semPrazoInformado.map((c) => (
                <ItemCurso key={`${c.titulo}-${c.inscricaoUrl}`} curso={c} />
              ))}
            </ul>
          </section>
        ) : null}
        {dados && dados.expirados.length > 0 ? (
          <section aria-label="Cursos expirados">
            <h3 className="font-semibold">Expirados (prazo encerrado)</h3>
            <ul className="mt-2 space-y-3 opacity-80">
              {dados.expirados.map((c) => (
                <ItemCurso key={`${c.titulo}-${c.inscricaoUrl}`} curso={c} />
              ))}
            </ul>
          </section>
        ) : null}
        {dados ? <p className="text-xs text-muted-foreground">{dados.nota}</p> : null}
      </CardContent>
    </Card>
  );
}

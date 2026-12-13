import { safeHref } from "@shared/safe-url";
import { ROTULO_TIPO_FONTE, type DiscursoVotoExibicao, type FonteExibicao } from "./tipos";

const ROTULO_SENTIDO: Record<string, string> = {
  favoravel: "Posição declarada: favorável",
  contrario: "Posição declarada: contrária",
  condicional: "Posição declarada: condicional",
  nao_declarado: "Posição não declarada",
};

const ROTULO_LEITURA: Record<string, string> = {
  alinhado: "alinhado",
  divergente: "divergente",
  insuficiente_para_concluir: "insuficiente para concluir",
};

function Fonte({ fonte }: { fonte: FonteExibicao }) {
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      {ROTULO_TIPO_FONTE[fonte.tipo]}:{" "}
      <a className="text-primary underline" href={safeHref(fonte.url)} target="_blank" rel="noreferrer">
        {fonte.nome}
      </a>
    </p>
  );
}

/**
 * Item 6 — Discurso × voto: os dois lados documentados lado a lado.
 * Sem os dois lados ou sem contexto revisado, mostra o que falta — nunca
 * um rótulo automático de incoerência.
 */
export function DiscursoVoto({ item }: { item: DiscursoVotoExibicao }) {
  return (
    <section aria-label={`Discurso e voto de ${item.politicoNome}`} className="min-w-0 rounded-xl border border-border/60 p-4">
      <h3 className="font-semibold">Discurso × voto — {item.politicoNome}</h3>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold">O que declarou</h4>
          {item.posicao ? (
            <>
              <p className="mt-1 text-sm">
                {ROTULO_SENTIDO[item.posicao.sentido]} · {item.posicao.tema} · {item.posicao.data}
              </p>
              <blockquote className="mt-1 border-l-2 border-border pl-3 text-sm italic">“{item.posicao.texto}”</blockquote>
              <Fonte fonte={item.posicao.fonte} />
            </>
          ) : (
            <p className="mt-1 text-sm italic text-muted-foreground">
              Sem posição documentada com fonte e data nesta base (lacuna).
            </p>
          )}
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-semibold">Como votou</h4>
          {item.voto ? (
            <>
              <p className="mt-1 text-sm">
                {item.voto.materia.tipo} {item.voto.materia.numero}/{item.voto.materia.ano} · {item.voto.casa} ·{" "}
                {item.voto.dataVotacao}
              </p>
              {item.voto.materia.ementa && <p className="mt-1 text-sm text-muted-foreground">{item.voto.materia.ementa}</p>}
              <p className="mt-1 text-sm">
                Voto nominal registrado: <strong>{item.voto.votoRotuloBruto}</strong>
              </p>
              <Fonte fonte={item.voto.fonte} />
            </>
          ) : (
            <p className="mt-1 text-sm italic text-muted-foreground">
              Sem voto nominal documentado com matéria e data nesta base (lacuna).
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 rounded-lg bg-secondary/50 p-3 text-sm" role="status">
        {item.estado === "leitura_registrada" && item.leitura ? (
          <p>
            Leitura editorial registrada: <strong>{ROTULO_LEITURA[item.leitura.valor]}</strong> — revisão de{" "}
            {item.leitura.revisor} em {item.leitura.revisadoEm}, com contexto conferido (texto da matéria, voto
            procedimental e justificativa pública). Não é classificação automática.
          </p>
        ) : item.estado === "pronto_para_leitura_humana" ? (
          <p>Os dois lados estão documentados e o contexto foi revisado. Aguardando leitura editorial assinada.</p>
        ) : (
          <p>
            Ainda não há leitura de coerência:{" "}
            {item.faltas?.length ? `falta ${item.faltas.join("; ")}.` : "faltam documentos ou revisão de contexto."}{" "}
            O portal não rotula incoerência automaticamente.
          </p>
        )}
        {item.avisos?.map((aviso) => (
          <p key={aviso} className="mt-1 text-xs text-muted-foreground">{aviso}</p>
        ))}
      </div>
    </section>
  );
}

export default DiscursoVoto;

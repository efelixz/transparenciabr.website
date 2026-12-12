import { useRef, useState } from "react";
import { FOCUS_VISIBLE_CLASS } from "@/lib/rodada4-a11y";

/**
 * Item 18 — Formulário de correção cidadã com prova.
 * - Labels ligados por htmlFor/id, erros com aria-describedby e role="alert",
 *   honeypot invisível (aria-hidden + tabIndex -1) e carimbo de exibição
 *   para o anti-spam do servidor.
 * - Envio é injetado (`onSubmit`); o componente nunca "publica" nada e a
 *   mensagem de sucesso diz que entrou na fila de revisão.
 */
export interface CorrecaoFormValues {
  pageUrl: string;
  fieldDescription: string;
  proposedValue: string;
  evidenceUrl: string;
  evidenceDescription: string;
  relationship: "pessoa_citada" | "representante" | "cidadao" | "outro";
  contactEmail: string;
  website: string;
  formRenderedAt: number;
}

export type CorrecaoSubmitResult =
  | { ok: true; id: string }
  | { ok: false; errors: Record<string, string> };

const inputClass = `mt-1 min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base ${FOCUS_VISIBLE_CLASS}`;

export default function FormularioCorrecao({
  initialPageUrl = "",
  onSubmit,
}: {
  initialPageUrl?: string;
  onSubmit: (values: CorrecaoFormValues) => Promise<CorrecaoSubmitResult>;
}) {
  const renderedAt = useRef(Date.now());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sentId, setSentId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const fieldError = (name: string) =>
    errors[name] ? (
      <p id={`correcao-${name}-erro`} role="alert" className="mt-1 text-sm text-destructive">
        {errors[name]}
      </p>
    ) : null;
  const describedBy = (name: string) => (errors[name] ? `correcao-${name}-erro` : undefined);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSending(true);
    try {
      const result = await onSubmit({
        pageUrl: String(data.get("pageUrl") ?? ""),
        fieldDescription: String(data.get("fieldDescription") ?? ""),
        proposedValue: String(data.get("proposedValue") ?? ""),
        evidenceUrl: String(data.get("evidenceUrl") ?? ""),
        evidenceDescription: String(data.get("evidenceDescription") ?? ""),
        relationship: String(data.get("relationship") ?? "cidadao") as CorrecaoFormValues["relationship"],
        contactEmail: String(data.get("contactEmail") ?? ""),
        website: String(data.get("website") ?? ""),
        formRenderedAt: renderedAt.current,
      });
      if (result.ok) {
        setSentId(result.id);
        setErrors({});
      } else {
        setErrors(result.errors);
      }
    } finally {
      setSending(false);
    }
  };

  if (sentId) {
    return (
      <p role="status" className="rounded-xl border border-border/60 p-6 leading-7">
        Pedido <strong>{sentId}</strong> recebido e na fila de revisão. Nada foi publicado
        automaticamente: um revisor confere a prova contra a fonte oficial antes de qualquer
        correção.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5" aria-label="Pedido de correção com prova">
      {errors.form ? (
        <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}

      <div>
        <label htmlFor="correcao-pageUrl" className="block text-sm font-medium">
          Link da página onde está o dado
        </label>
        <input id="correcao-pageUrl" name="pageUrl" required defaultValue={initialPageUrl} className={inputClass} aria-describedby={describedBy("pageUrl")} />
        {fieldError("pageUrl")}
      </div>

      <div>
        <label htmlFor="correcao-fieldDescription" className="block text-sm font-medium">
          Qual informação está incorreta ou incompleta?
        </label>
        <input id="correcao-fieldDescription" name="fieldDescription" required maxLength={500} className={inputClass} aria-describedby={describedBy("fieldDescription")} />
        {fieldError("fieldDescription")}
      </div>

      <div>
        <label htmlFor="correcao-proposedValue" className="block text-sm font-medium">
          Qual seria a informação correta?
        </label>
        <textarea id="correcao-proposedValue" name="proposedValue" required maxLength={2000} rows={3} className={inputClass} aria-describedby={describedBy("proposedValue")} />
        {fieldError("proposedValue")}
      </div>

      <div>
        <label htmlFor="correcao-evidenceUrl" className="block text-sm font-medium">
          Link da prova (fonte oficial ou documento público)
        </label>
        <input id="correcao-evidenceUrl" name="evidenceUrl" type="url" required placeholder="https://…" className={inputClass} aria-describedby={describedBy("evidenceUrl")} />
        {fieldError("evidenceUrl")}
      </div>

      <div>
        <label htmlFor="correcao-relationship" className="block text-sm font-medium">
          Sua relação com o registro
        </label>
        <select id="correcao-relationship" name="relationship" className={inputClass} defaultValue="cidadao">
          <option value="cidadao">Cidadão(ã)</option>
          <option value="pessoa_citada">Sou a pessoa citada</option>
          <option value="representante">Represento a pessoa citada</option>
          <option value="outro">Outro</option>
        </select>
      </div>

      <div>
        <label htmlFor="correcao-contactEmail" className="block text-sm font-medium">
          E-mail para retorno (opcional)
        </label>
        <input id="correcao-contactEmail" name="contactEmail" type="email" autoComplete="email" className={inputClass} aria-describedby={describedBy("contactEmail")} />
        {fieldError("contactEmail")}
      </div>

      {/* Honeypot anti-spam: invisível para humanos e leitores de tela. */}
      <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="correcao-website">Não preencha este campo</label>
        <input id="correcao-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <button
        type="submit"
        disabled={sending}
        className={`min-h-11 rounded-full bg-primary px-6 py-2 font-semibold text-primary-foreground disabled:opacity-50 ${FOCUS_VISIBLE_CLASS}`}
      >
        {sending ? "Enviando…" : "Enviar para revisão"}
      </button>
    </form>
  );
}

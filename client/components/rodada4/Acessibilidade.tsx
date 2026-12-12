import { useRef } from "react";
import { FOCUS_VISIBLE_CLASS } from "@/lib/rodada4-a11y";

/**
 * Item 20 — Componentes corrigidos novos para o coordenador plugar:
 * - SkipLink: hoje não há link "pular para o conteúdo" (Header/App) e só
 *   parte das páginas tem id="main-content". Plugar no App + garantir o id.
 * - TabsAcessiveis: substitui botões soltos de aba (ex.: PoliticoProfile)
 *   por tablist com aria-selected, tabindex itinerante e setas do teclado.
 */

export function SkipLink({ targetId = "main-content" }: { targetId?: string }) {
  return (
    <a
      href={`#${targetId}`}
      className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:min-h-11 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:font-semibold focus:text-primary-foreground ${FOCUS_VISIBLE_CLASS}`}
    >
      Pular para o conteúdo principal
    </a>
  );
}

export interface AccessibleTab {
  id: string;
  label: string;
}

export function TabsAcessiveis({
  tabs,
  activeId,
  onChange,
  ariaLabel,
  idPrefix = "aba",
}: {
  tabs: AccessibleTab[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  idPrefix?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    let next: number | null = null;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className="flex items-center gap-2 overflow-x-auto pb-2">
      {tabs.map((tab, index) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-painel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`relative min-h-11 whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium ${FOCUS_VISIBLE_CLASS} ${
              selected ? "text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
            {selected ? <span aria-hidden className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" /> : null}
          </button>
        );
      })}
    </div>
  );
}

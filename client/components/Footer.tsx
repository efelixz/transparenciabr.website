import { Link } from "react-router-dom";
import { Shield } from "lucide-react";
import { PRESUNCAO_INOCENCIA } from "@/lib/editorial";

const linkClass =
  "inline-flex min-h-11 items-center rounded-md px-2 text-sm text-muted-foreground transition hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const NAV = [
  { to: "/politicos", label: "Políticos" },
  { to: "/votacoes", label: "Votações" },
  { to: "/escandalos", label: "Casos e dossiês" },
  { to: "/economia", label: "Economia" },
  { to: "/contratos", label: "Contratos" },
  { to: "/verificador", label: "Verificador" },
  // Check-up SEO 2026-12-13: estas três rotas públicas não tinham
  // nenhum link interno (órfãs) — o rodapé é o link de todas as páginas.
  { to: "/supersalarios", label: "Supersalários" },
  { to: "/simulador", label: "Simulador" },
  { to: "/jovem-cidadao", label: "Jovem cidadão" },
];

const INSTITUCIONAL = [
  { to: "/como-trabalhamos", label: "Como trabalhamos" },
  { to: "/cobertura", label: "Status de cobertura" },
  { to: "/correcao", label: "Correção e contestação" },
  { to: "/privacidade", label: "Privacidade" },
  { to: "/termos", label: "Termos de uso" },
];

/** Rodapé único de todas as páginas (montado em App.tsx). */
export default function Footer() {
  return (
    <footer className="border-t border-border/30 bg-secondary/20 py-10" role="contentinfo">
      <div className="mx-auto max-w-7xl px-4 md:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="mb-2 flex items-center gap-2 font-extrabold tracking-tight">
              <Shield className="h-5 w-5 text-primary" aria-hidden />
              TRANSPARÊNCIA<span className="text-primary">BR</span>
            </p>
            <p className="text-sm leading-6 text-muted-foreground">
              Plataforma de transparência política e econômica com dados públicos oficiais do Brasil.
              Fonte, data e limitações devem acompanhar cada registro; ausência de dado não é zero.
            </p>
          </div>
          <nav aria-label="Navegação do rodapé">
            <h2 className="mb-2 font-bold">Navegação</h2>
            <ul className="grid grid-cols-1 gap-x-2 min-[360px]:grid-cols-2" role="list">
              {NAV.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className={linkClass}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Links institucionais">
            <h2 className="mb-2 font-bold">Institucional</h2>
            <ul role="list">
              {INSTITUCIONAL.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className={linkClass}>{link.label}</Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Fontes recorrentes: Câmara, Senado, TSE, IBGE, Banco Central e PNCP.
            </p>
          </nav>
        </div>
        <div className="mt-8 space-y-2 border-t border-border/30 pt-6 text-sm leading-6 text-muted-foreground">
          <p>{PRESUNCAO_INOCENCIA}</p>
          <p>© {new Date().getFullYear()} TransparênciaBR — Dados públicos, transparência e controle social.</p>
        </div>
      </div>
    </footer>
  );
}

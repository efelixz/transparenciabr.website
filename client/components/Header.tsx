import { Search, User, Menu, X, Shield } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const navLinks = [
  { to: "/", label: "Início" },
  { to: "/explorar", label: "Explorar" },
  { to: "/votacoes", label: "Votações" },
  { to: "/politicos", label: "Políticos" },
  { to: "/radar-regional", label: "Radar Regional" },
  { to: "/economia", label: "Economia" },
  { to: "/verificador", label: "Verificador" },
];

export default function Header() {
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const authUserString = localStorage.getItem("authUser");
  let isAdmin = false;
  if (authUserString) {
    try {
      const user = JSON.parse(authUserString);
      isAdmin = user.role === "admin";
    } catch (e) {}
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/explorar?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery("");
      setMobileMenuOpen(false);
    }
  };

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border/60 bg-background/95 backdrop-blur-sm" role="banner">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:px-6">

        {/* Logo */}
        <Link to="/" aria-label="TRANSPARÊNCIABR — Página inicial" className="flex-shrink-0 flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          <span className="text-base font-bold tracking-tight text-foreground whitespace-nowrap">
            TRANSPARÊNCIABR
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex flex-1 items-center justify-center gap-1" aria-label="Navegação principal">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap",
                isActive(link.to)
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              {link.label}
            </Link>
          ))}
          {isAdmin && (
            <Link
              to="/admin"
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap",
                isActive("/admin")
                  ? "bg-amber-500/10 text-amber-500"
                  : "text-amber-500/70 hover:bg-amber-500/10 hover:text-amber-500"
              )}
            >
              ⚙️ Admin
            </Link>
          )}
          <Link
            to="/escandalos"
            className="rounded-full border border-rose-500/50 bg-rose-500/10 px-3 py-1.5 text-sm font-semibold text-rose-400 transition hover:bg-rose-500/20 whitespace-nowrap"
            aria-label="Escândalos — Dossiê de investigação"
          >
            🔴 Escândalos
          </Link>
        </nav>

        {/* Desktop Search + CTA */}
        <div className="hidden lg:flex items-center gap-3 flex-shrink-0">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              placeholder="Buscar…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-44 rounded-lg border border-border bg-secondary py-2 pl-9 pr-4 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:w-56 transition-all"
              aria-label="Busca geral"
            />
          </form>
          <Link to="/login">
            <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
              <User className="mr-2 h-4 w-4" aria-hidden /> Entrar
            </Button>
          </Link>
        </div>

        {/* Mobile: Search + Hamburger */}
        <div className="flex flex-1 items-center justify-end gap-2 lg:hidden">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              placeholder="Buscar…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-border bg-secondary py-2 pl-9 pr-4 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              aria-label="Busca móvel"
            />
          </form>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition"
            aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="border-t border-border bg-background lg:hidden">
          <nav className="flex flex-col gap-1 px-4 py-3" aria-label="Menu móvel">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={cn(
                  "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive(link.to)
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
                onClick={() => setMobileMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            {isAdmin && (
              <Link
                to="/admin"
                className={cn(
                  "rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors",
                  isActive("/admin")
                    ? "bg-amber-500/10 text-amber-500"
                    : "text-amber-500/70 hover:bg-amber-500/10 hover:text-amber-500"
                )}
                onClick={() => setMobileMenuOpen(false)}
              >
                ⚙️ Admin
              </Link>
            )}
            <Link
              to="/escandalos"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm font-semibold text-rose-400 transition hover:bg-rose-500/20"
              onClick={() => setMobileMenuOpen(false)}
            >
              🔴 Escândalos
            </Link>
            <div className="mt-2 border-t border-border pt-2">
              <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
                  <User className="mr-2 h-4 w-4" aria-hidden /> Entrar
                </Button>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

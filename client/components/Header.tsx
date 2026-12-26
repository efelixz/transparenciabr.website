import { safeImageSrc } from "@shared/safe-url";
import { ChevronDown, LayoutDashboard, LogOut, Menu, Search, Settings, Shield, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Itens prioritários visíveis já em xl (1280px); os demais entram em 2xl
// e, abaixo disso, seguem no menu (hambúrguer). Antes nav+busca só
// existiam >=1536px — laptop comum ficava sem busca no topo.
const NAV_PRIORITARIA = new Set(["/explorar", "/votacoes", "/politicos", "/radar-regional", "/economia"]);

const navLinks = [
  { to: "/", label: "Início" },
  { to: "/explorar", label: "Explorar" },
  { to: "/votacoes", label: "Votações" },
  { to: "/politicos", label: "Políticos" },
  { to: "/radar-regional", label: "Radar Regional" },
  { to: "/economia", label: "Economia" },
  { to: "/contratos", label: "Contratos" },
  { to: "/verificador", label: "Verificador" },
  { to: "/blog", label: "Blog" },
];

export default function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ type: string; title: string; subtitle?: string; href: string }>>([]);
  const [searchState, setSearchState] = useState<"idle" | "buscando" | "ok" | "erro">("idle");
  const [authUser, setAuthUser] = useState<any>(() => {
    try {
      const raw = localStorage.getItem("authUser");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let active = true;
    const syncAuthUser = () => {
      try {
        const raw = localStorage.getItem("authUser");
        setAuthUser(raw ? JSON.parse(raw) : null);
      } catch {
        setAuthUser(null);
      }
    };

    window.addEventListener("storage", syncAuthUser);
    syncAuthUser();

    if (localStorage.getItem("authUser")) {
      fetch("/api/auth/me", { credentials: "same-origin" })
        .then(async (response) => {
          if (!active) return;
          if (response.status === 401) {
            localStorage.removeItem("authUser");
            setAuthUser(null);
            return;
          }
          if (response.ok) {
            const data = await response.json();
            if (active && data?.user) {
              localStorage.setItem("authUser", JSON.stringify(data.user));
              setAuthUser(data.user);
            }
          }
        })
        .catch(() => {
          // Mantém estado local em caso de falha transitória de rede.
        });
    }

    return () => {
      active = false;
      window.removeEventListener("storage", syncAuthUser);
    };
  }, []);

  const userDisplayName = authUser?.nome || authUser?.name || authUser?.full_name || "Minha conta";
  const userPhotoSrc =
    authUser?.photo_url ||
    authUser?.fotoUrl ||
    authUser?.avatar ||
    authUser?.avatarUrl ||
    authUser?.image ||
    authUser?.photo ||
    null;

  const userInitials = userDisplayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase())
    .join("") || "U";

  const isActive = (to: string) =>
    to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);

  const handleAccountNavigation = (target: "perfil" | "dashboard" | "settings") => {
    setMobileMenuOpen(false);

    if (target === "dashboard") {
      navigate("/dashboard");
      return;
    }

    if (target === "perfil") {
      navigate("/perfil");
      return;
    }

    navigate("/configuracoes");
  };

  const handleLogout = () => {
    void fetch("/api/auth/logout", { method: "POST" });
    localStorage.removeItem("authUser");
    setAuthUser(null);
    setMobileMenuOpen(false);
    navigate("/");
  };

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (search.trim().length < 2) { setSearchResults([]); setSearchState("idle"); return; }
    setSearchState("buscando");
    const timer = window.setTimeout(() => {
      fetch(`/api/busca?q=${encodeURIComponent(search.trim())}`)
        .then((response) => response.ok ? response.json() : Promise.reject(new Error("busca")))
        .then((data) => { setSearchResults(Array.isArray(data?.results) ? data.results : []); setSearchState("ok"); })
        .catch(() => { setSearchResults([]); setSearchState("erro"); });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border/60 bg-background/85 backdrop-blur-xl" role="banner">
      <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between gap-3 px-4 md:gap-4 md:px-6">

        {/* Logo */}
        <Link to="/" aria-label="TransparênciaBR — Página inicial" className="flex min-h-11 flex-shrink-0 items-center gap-2 rounded-md px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Shield className="h-5 w-5 text-primary" />
          <span className="text-sm font-extrabold tracking-tight text-foreground whitespace-nowrap">
            TRANSPARÊNCIA<span className="text-primary">BR</span>
          </span>
        </Link>

        <div className="relative hidden min-w-0 flex-1 md:flex md:max-w-sm xl:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { setSearch(""); setSearchResults([]); setSearchState("idle"); } }} placeholder="Buscar no site" aria-label="Buscar no site" aria-expanded={search.trim().length >= 2 && searchState !== "idle"} className="h-11 w-full rounded-full border border-border bg-secondary/40 pl-9 pr-3 text-sm outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary" />
          {searchResults.length > 0 && <div className="absolute left-0 right-0 top-12 z-50 rounded-xl border border-border bg-background p-2 shadow-xl">{searchResults.slice(0, 6).map((result) => <Link key={`${result.type}-${result.href}`} to={result.href} onClick={() => { setSearch(""); setSearchResults([]); }} className="flex min-h-11 flex-col justify-center rounded-lg px-3 py-2 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><span className="text-xs uppercase text-primary">{result.type}</span><span className="mt-1 block text-sm font-medium">{result.title}</span></Link>)}</div>}
          {search.trim().length >= 2 && searchResults.length === 0 && searchState !== "idle" && (
            <div role={searchState === "erro" ? "alert" : "status"} className="absolute left-0 right-0 top-12 z-50 rounded-xl border border-border bg-background p-3 text-sm text-muted-foreground shadow-xl">
              {searchState === "buscando" ? "Buscando…" : searchState === "erro" ? "Busca indisponível no momento — tente de novo em instantes. Isso não significa que o conteúdo não exista." : `Nenhum resultado para “${search.trim()}” nesta base.`}
            </div>
          )}
          </div>

        {/* Desktop Nav */}
        <nav className="hidden xl:flex flex-1 items-center justify-center gap-0.5 rounded-full border border-white/10 bg-secondary/40 p-1" aria-label="Navegação principal">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              aria-current={isActive(link.to) ? "page" : undefined}
              className={cn(
                "min-h-11 items-center rounded-full px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                NAV_PRIORITARIA.has(link.to) ? "inline-flex" : "hidden 2xl:inline-flex",
                isActive(link.to)
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              {link.label}
            </Link>
          ))}
          <Link
            to="/escandalos"
            aria-current={isActive("/escandalos") ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-secondary hover:text-foreground whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Escândalos — Dossiê de investigação"
          >
            Dossiês
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary 2xl:hidden"
                aria-label="Mais seções"
              >
                Mais <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {navLinks.filter((l) => !NAV_PRIORITARIA.has(l.to)).map((link) => (
                <DropdownMenuItem key={`more-${link.to}`} onSelect={() => navigate(link.to)}>
                  {link.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        {/* Desktop CTA */}
        <div className="hidden md:ml-auto md:flex xl:ml-0 items-center gap-3 flex-shrink-0">
          {authUser ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-11 w-11 items-center justify-center rounded-full ring-2 ring-transparent transition hover:ring-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label="Abrir menu da conta"
                  title={userDisplayName}
                >
                  <Avatar className="h-10 w-10 border border-border bg-secondary">
                    <AvatarImage src={safeImageSrc(userPhotoSrc)} alt={userDisplayName} />
                    <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={() => handleAccountNavigation("perfil")}>
                  <User className="mr-2 h-4 w-4" /> Perfil
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleAccountNavigation("dashboard")}>
                  <LayoutDashboard className="mr-2 h-4 w-4" /> Dashboard
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleAccountNavigation("settings")}>
                  <Settings className="mr-2 h-4 w-4" /> Configurações
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={handleLogout} className="text-rose-500 focus:text-rose-500">
                  <LogOut className="mr-2 h-4 w-4" /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link to="/login">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
                <User className="mr-2 h-4 w-4" aria-hidden /> Entrar
              </Button>
            </Link>
          )}
        </div>

        {/* Mobile: Conta + Hamburger */}
        <div className="ml-auto flex items-center justify-end gap-2 md:ml-0 xl:hidden">
          {authUser ? (
            <span className="md:hidden"><DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-11 w-11 items-center justify-center rounded-full ring-2 ring-transparent transition hover:ring-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label="Abrir menu da conta"
                  title={userDisplayName}
                >
                  <Avatar className="h-10 w-10 border border-border bg-secondary">
                    <AvatarImage src={safeImageSrc(userPhotoSrc)} alt={userDisplayName} />
                    <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={() => handleAccountNavigation("perfil")}>
                  <User className="mr-2 h-4 w-4" /> Perfil
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleAccountNavigation("dashboard")}>
                  <LayoutDashboard className="mr-2 h-4 w-4" /> Dashboard
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleAccountNavigation("settings")}>
                  <Settings className="mr-2 h-4 w-4" /> Configurações
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={handleLogout} className="text-rose-500 focus:text-rose-500">
                  <LogOut className="mr-2 h-4 w-4" /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu></span>
          ) : null}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="flex h-12 w-12 items-center justify-center rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain border-t border-border bg-background xl:hidden">
          <nav className="flex flex-col gap-1 px-4 py-3 pb-6" aria-label="Menu móvel">
            <div className="mb-2">
              <label htmlFor="busca-menu-movel" className="mb-1 block text-sm font-medium">Buscar no site</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input id="busca-menu-movel" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar no site" className="h-11 w-full rounded-xl border border-border bg-secondary/40 pl-9 pr-3 text-base outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary" />
              </div>
              {searchResults.length > 0 && <div className="mt-2 rounded-xl border border-border bg-background p-2">{searchResults.slice(0, 5).map((result) => <Link key={`mobile-${result.type}-${result.href}`} to={result.href} onClick={() => { setSearch(""); setSearchResults([]); setMobileMenuOpen(false); }} className="flex min-h-11 flex-col justify-center rounded-lg px-3 py-2 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><span className="text-xs uppercase text-primary">{result.type}</span><span className="mt-1 block text-sm font-medium">{result.title}</span></Link>)}</div>}
              {search.trim().length >= 2 && searchResults.length === 0 && searchState !== "idle" && (
                <p role={searchState === "erro" ? "alert" : "status"} className="mt-2 rounded-xl border border-border bg-background p-3 text-sm text-muted-foreground">
                  {searchState === "buscando" ? "Buscando…" : searchState === "erro" ? "Busca indisponível no momento — tente de novo em instantes. Isso não significa que o conteúdo não exista." : `Nenhum resultado para “${search.trim()}” nesta base.`}
                </p>
              )}
            </div>
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                aria-current={isActive(link.to) ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  isActive(link.to)
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
                onClick={() => setMobileMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            <Link
              to="/escandalos"
              className="flex min-h-11 items-center rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              onClick={() => setMobileMenuOpen(false)}
            >
              Dossiês
            </Link>
            {!authUser ? (
              <div className="mt-2 border-t border-border pt-2">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
                    <User className="mr-2 h-4 w-4" aria-hidden /> Entrar
                  </Button>
                </Link>
              </div>
            ) : null}
          </nav>
        </div>
      )}
    </header>
  );
}

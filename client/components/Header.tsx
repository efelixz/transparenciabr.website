import { LayoutDashboard, LogOut, Menu, Settings, Shield, User, X } from "lucide-react";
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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

    return () => window.removeEventListener("storage", syncAuthUser);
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
    localStorage.removeItem("authUser");
    setAuthUser(null);
    setMobileMenuOpen(false);
    navigate("/");
  };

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
          <Link
            to="/escandalos"
            className="rounded-full border border-rose-500/50 bg-rose-500/10 px-3 py-1.5 text-sm font-semibold text-rose-400 transition hover:bg-rose-500/20 whitespace-nowrap"
            aria-label="Escândalos — Dossiê de investigação"
          >
            🔴 Escândalos
          </Link>
        </nav>

        {/* Desktop CTA */}
        <div className="hidden lg:flex items-center gap-3 flex-shrink-0">
          {authUser ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-full ring-2 ring-transparent transition hover:ring-primary/30"
                  aria-label="Abrir menu da conta"
                  title={userDisplayName}
                >
                  <Avatar className="h-10 w-10 border border-border bg-secondary">
                    <AvatarImage src={userPhotoSrc || undefined} alt={userDisplayName} />
                    <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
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
        <div className="flex flex-1 items-center justify-end gap-2 lg:hidden">
          {authUser ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="rounded-full ring-2 ring-transparent transition hover:ring-primary/30"
                  aria-label="Abrir menu da conta"
                  title={userDisplayName}
                >
                  <Avatar className="h-10 w-10 border border-border bg-secondary">
                    <AvatarImage src={userPhotoSrc || undefined} alt={userDisplayName} />
                    <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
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
          ) : null}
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
            <Link
              to="/escandalos"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-sm font-semibold text-rose-400 transition hover:bg-rose-500/20"
              onClick={() => setMobileMenuOpen(false)}
            >
              🔴 Escândalos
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

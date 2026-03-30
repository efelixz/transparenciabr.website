import { Search, User, Menu } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";

export default function Header() {
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const suggestions = [
    "Lula",
    "Bolsonaro",
    "Congresso Nacional",
    "Votação PL-33",
    "Inflação",
  ];

  const filteredSuggestions = searchQuery
    ? suggestions.filter((s) =>
        s.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const handleSearchSelect = (query: string) => {
    setSearchQuery(query);
    navigate(`/explorar?q=${encodeURIComponent(query)}`);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-background border-b border-border">
      <div className="max-w-7xl mx-auto px-4 md:px-6 py-4 flex items-center justify-between">
        {/* Logo */}
        <div className="flex-shrink-0">
          <h1 className="text-xl font-bold text-foreground whitespace-nowrap">
            Transparência Brasil
          </h1>
        </div>

        {/* Desktop Search Bar */}
        <div className="hidden md:flex flex-1 max-w-md mx-8 relative">
          <div className="w-full relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Busque políticos, votações ou regiões"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-secondary border border-border rounded-lg pl-10 pr-4 py-2 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {/* Autocomplete Dropdown */}
            {filteredSuggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 bg-card border border-border rounded-lg mt-2 shadow-lg z-10">
                {filteredSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => handleSearchSelect(suggestion)}
                    className="w-full text-left px-4 py-2 hover:bg-secondary text-foreground transition-colors first:rounded-t-lg last:rounded-b-lg"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Navigation Items */}
        <div className="hidden md:flex items-center gap-6">
          <nav className="flex items-center gap-6 text-foreground">
            <Link to="/explorar" className="text-sm hover:text-primary transition">
              Explorar
            </Link>
            <Link to="/votacoes" className="text-sm hover:text-primary transition">
              Votação
            </Link>
            <Link to="/radar-regional" className="text-sm hover:text-primary transition">
              Radar Regional
            </Link>
            <Link to="/verificador" className="text-sm hover:text-primary transition">
              Verificador
            </Link>
            <Link to="/politicos" className="text-sm hover:text-primary transition">
              Políticos
            </Link>
            <Link to="/economia" className="text-sm hover:text-primary transition">
              Economia
            </Link>
          </nav>

          {/* Login Button */}
          <Link to="/login">
            <Button
              size="sm"
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <User className="h-4 w-4 mr-2" />
              Entrar
            </Button>
          </Link>
        </div>

        {/* Mobile Menu Button */}
        <div className="md:hidden flex items-center gap-4">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="text-foreground hover:text-primary transition"
          >
            <Menu className="h-6 w-6" />
          </button>
        </div>
      </div>

      {/* Mobile Search Bar */}
      <div className="md:hidden px-4 pb-4 border-t border-border">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Buscar..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-secondary border border-border rounded-lg pl-10 pr-4 py-2 text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary text-sm"
          />
          {filteredSuggestions.length > 0 && (
            <div className="absolute top-full left-0 right-0 bg-card border border-border rounded-lg mt-2 shadow-lg z-10">
              {filteredSuggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => handleSearchSelect(suggestion)}
                  className="w-full text-left px-4 py-2 hover:bg-secondary text-foreground transition-colors first:rounded-t-lg last:rounded-b-lg text-sm"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-border">
          <nav className="flex flex-col gap-4 px-4 py-4 text-foreground">
            <Link to="/explorar" className="text-sm hover:text-primary transition">
              Explorar
            </Link>
            <Link to="/votacoes" className="text-sm hover:text-primary transition">
              Votação
            </Link>
            <Link to="/radar-regional" className="text-sm hover:text-primary transition">
              Radar Regional
            </Link>
            <Link to="/verificador" className="text-sm hover:text-primary transition">
              Verificador
            </Link>
            <Link to="/politicos" className="text-sm hover:text-primary transition">
              Políticos
            </Link>
            <a href="#economia" className="text-sm hover:text-primary transition">
              Economia
            </a>
            <Button className="w-full bg-primary hover:bg-primary/90 text-primary-foreground mt-2">
              <User className="h-4 w-4 mr-2" />
              Entrar
            </Button>
          </nav>
        </div>
      )}
    </header>
  );
}

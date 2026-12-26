import { Link, useLocation } from "react-router-dom";
import Header from "@/components/Header";

/**
 * 404 em português, no tema do site (antes: inglês, cinza fixo fora do
 * tema, sem Header/main e com <a href> recarregando a página). Oferece
 * caminhos de volta em vez de beco sem saída; não afirma que o conteúdo
 * não existe — pode ter mudado de endereço.
 */
const NotFound = () => {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main
        id="main-content"
        className="mx-auto flex max-w-3xl flex-col items-center px-4 pb-16 pt-24 text-center md:px-6 md:pt-32"
      >
        <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">
          Erro 404
        </p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl">
          Página não encontrada
        </h1>
        <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
          O endereço{" "}
          <span className="break-all font-medium text-foreground">
            {location.pathname}
          </span>{" "}
          não corresponde a uma página do TransparênciaBR. Ele pode ter
          mudado de lugar ou o link pode estar incompleto — isso não
          significa que o dado procurado não exista na fonte oficial.
        </p>
        <nav
          aria-label="Caminhos a partir da página não encontrada"
          className="mt-8 flex flex-wrap justify-center gap-3"
        >
          <Link
            to="/"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Voltar ao início
          </Link>
          <Link
            to="/explorar"
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Explorar dados oficiais
          </Link>
          <Link
            to="/politicos"
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Buscar políticos
          </Link>
        </nav>
      </main>
    </div>
  );
};

export default NotFound;

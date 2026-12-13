import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { aplicarSeo } from "@/lib/seo";

/**
 * Lista 5 · Rodada 3 — mantém título/meta/canonical/OG/Twitter/JSON-LD
 * sincronizados com a rota atual. Montado uma vez em App.tsx.
 */
export default function SeoManager() {
  const { pathname } = useLocation();
  useEffect(() => {
    aplicarSeo(pathname);
  }, [pathname]);
  return null;
}

import "./global.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { warmCriticalBootstrapData } from "./lib/bootstrap-cache";
import Index from "./pages/Index";
// Check-up velocidade (2026-12-13): Sonner era montado mas nenhum código
// disparava toast dele (sonner+next-themes na carga inicial à toa) e o
// TooltipProvider só servia à sidebar, que nenhuma página usa — os dois
// saíram. O Toaster (Radix) só é acionado pelo AdminDashboard (rota lazy),
// então ele também carrega lazy, fora da carga inicial da home.
const Toaster = lazy(() =>
  import("@/components/ui/toaster").then((m) => ({ default: m.Toaster })),
);
const Explore = lazy(() => import("./pages/Explore"));
const Politicos = lazy(() => import("./pages/Politicos"));
const PoliticoProfile = lazy(() => import("./pages/PoliticoProfile"));
import NotFound from "./pages/NotFound";
const Votacao = lazy(() => import("./pages/Votacao"));
const Votacoes = lazy(() => import("./pages/Votacoes"));
const RadarRegional = lazy(() => import("./pages/RadarRegional"));
const Verificador = lazy(() => import("./pages/Verificador"));
const Economia = lazy(() => import("./pages/Economia"));
const Contratos = lazy(() => import("./pages/Contratos"));
const Supersalarios = lazy(() => import("./pages/Supersalarios"));
const Simulador = lazy(() => import("./pages/Simulador"));
const Dossies = lazy(() => import("./pages/Dossies"));
// Lista 5, Rodada 1 (item 1): só a home (Index) e o NotFound entram na carga
// inicial; conta/admin/textos legais carregam sob demanda por rota.
const Login = lazy(() => import("./pages/Login"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Perfil = lazy(() => import("./pages/Perfil"));
const Configuracoes = lazy(() => import("./pages/Configuracoes"));
const CriarConta = lazy(() => import("./pages/CriarConta"));
const RecuperarConta = lazy(() => import("./pages/RecuperarConta"));
const ConfirmarEmail = lazy(() => import("./pages/ConfirmarEmail"));
const BackfillAdmin = lazy(() => import("./pages/BackfillAdmin"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const Termos = lazy(() => import("./pages/Termos"));
import Footer from "./components/Footer";
const Correcao = lazy(() => import("./pages/Correcao"));
const Privacidade = lazy(() => import("./pages/Privacidade"));
import { SkipLink } from "./components/rodada4/Acessibilidade";
const Municipio = lazy(() => import("./pages/rodada2/Municipio"));
const JovemCidadao = lazy(() => import("./components/lista2/rodada4/JovemCidadao.tsx"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const ComoTrabalhamos = lazy(() => import("./pages/ComoTrabalhamos"));
const Cobertura = lazy(() => import("./pages/Cobertura"));
import SeoManager from "./components/lista5/SeoManager";

const Escandalos = lazy(() => import("./pages/Escandalos"));

const queryClient = new QueryClient();

export default function App() {
  useEffect(() => {
    void warmCriticalBootstrapData();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
        <BrowserRouter>
          <SeoManager />
          <SkipLink />
          <Suspense fallback={<div role="status" aria-busy="true" className="min-h-screen bg-background p-6 text-sm text-muted-foreground">Carregando página...</div>}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/explorar" element={<Explore />} />
            <Route path="/politicos" element={<Politicos />} />
            <Route path="/politicos/:id" element={<PoliticoProfile />} />
            <Route path="/votacoes" element={<Votacoes />} />
            <Route path="/votacoes/:id" element={<Votacao />} />
            <Route path="/votacao" element={<Navigate to="/votacoes" replace />} />
            <Route path="/radar-regional" element={<RadarRegional />} />
            <Route path="/verificador" element={<Verificador />} />
            <Route path="/economia" element={<Economia />} />
            <Route path="/contratos" element={<Contratos />} />
            <Route path="/supersalarios" element={<Supersalarios />} />
            <Route path="/simulador" element={<Simulador />} />
            <Route path="/dossies" element={<Dossies />} />
            <Route path="/login" element={<Login />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/perfil" element={<Perfil />} />
            <Route path="/configuracoes" element={<Configuracoes />} />
            <Route path="/criar-conta" element={<CriarConta />} />
            <Route path="/recuperar-conta" element={<RecuperarConta />} />
            <Route path="/confirmar-email" element={<ConfirmarEmail />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/backfill" element={<BackfillAdmin />} />
            <Route
              path="/escandalos"
              element={(
                <Suspense fallback={<div role="status" aria-busy="true" className="p-6 text-sm text-muted-foreground">Carregando dossiês...</div>}>
                  <Escandalos />
                </Suspense>
              )}
            />
            <Route
              path="/escandalos/:id"
              element={(
                <Suspense fallback={<div role="status" aria-busy="true" className="p-6 text-sm text-muted-foreground">Carregando dossiê...</div>}>
                  <Escandalos />
                </Suspense>
              )}
            />
            <Route path="/termos" element={<Termos />} />
            <Route path="/correcao" element={<Correcao />} />
            <Route path="/municipio/:uf/:ibgeId" element={<Municipio />} />
            <Route path="/jovem-cidadao" element={<JovemCidadao />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/privacidade" element={<Privacidade />} />
            <Route path="/como-trabalhamos" element={<ComoTrabalhamos />} />
            <Route path="/cobertura" element={<Cobertura />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          <Footer />
        </BrowserRouter>
    </QueryClientProvider>
  );
}

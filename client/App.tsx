import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy, useEffect } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { warmCriticalBootstrapData } from "./lib/bootstrap-cache";
import Index from "./pages/Index";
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
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Perfil from "./pages/Perfil";
import Configuracoes from "./pages/Configuracoes";
import CriarConta from "./pages/CriarConta";
import RecuperarConta from "./pages/RecuperarConta";
import BackfillAdmin from "./pages/BackfillAdmin";
import AdminDashboard from "./pages/AdminDashboard";
import Termos from "./pages/Termos";
import Footer from "./components/Footer";
const Correcao = lazy(() => import("./pages/Correcao"));
import Privacidade from "./pages/Privacidade";
import { SkipLink } from "./components/rodada4/Acessibilidade";
const Municipio = lazy(() => import("./pages/rodada2/Municipio"));
const JovemCidadao = lazy(() => import("./components/lista2/rodada4/JovemCidadao"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));

const Escandalos = lazy(() => import("./pages/Escandalos"));

const queryClient = new QueryClient();

export default function App() {
  useEffect(() => {
    void warmCriticalBootstrapData();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <SkipLink />
          <Suspense fallback={<div className="min-h-screen bg-background p-6 text-sm text-muted-foreground">Carregando página...</div>}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/explorar" element={<Explore />} />
            <Route path="/politicos" element={<Politicos />} />
            <Route path="/politicos/:id" element={<PoliticoProfile />} />
            <Route path="/votacoes" element={<Votacoes />} />
            <Route path="/votacoes/:id" element={<Votacao />} />
            <Route path="/votacao" element={<Votacoes />} />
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
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/backfill" element={<BackfillAdmin />} />
            <Route
              path="/escandalos"
              element={(
                <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando dossiês...</div>}>
                  <Escandalos />
                </Suspense>
              )}
            />
            <Route
              path="/escandalos/:id"
              element={(
                <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando dossiê...</div>}>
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
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          <Footer />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

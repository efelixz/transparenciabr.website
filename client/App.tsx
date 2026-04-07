import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Explore from "./pages/Explore";
import Politicos from "./pages/Politicos";
import PoliticoProfile from "./pages/PoliticoProfile";
import NotFound from "./pages/NotFound";
import Votacao from "./pages/Votacao";
import Votacoes from "./pages/Votacoes";
import RadarRegional from "./pages/RadarRegional";
import Verificador from "./pages/Verificador";
import Economia from "./pages/Economia";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import CriarConta from "./pages/CriarConta";
import RecuperarConta from "./pages/RecuperarConta";
import BackfillAdmin from "./pages/BackfillAdmin";
import AdminDashboard from "./pages/AdminDashboard";
import Escandalos from "./pages/Escandalos";
import Termos from "./pages/Termos";
import Privacidade from "./pages/Privacidade";

const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true,
          }}
        >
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
            <Route path="/login" element={<Login />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/criar-conta" element={<CriarConta />} />
            <Route path="/recuperar-conta" element={<RecuperarConta />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/backfill" element={<BackfillAdmin />} />
            <Route path="/escandalos" element={<Escandalos />} />
            <Route path="/escandalos/:id" element={<Escandalos />} />
            <Route path="/termos" element={<Termos />} />
            <Route path="/privacidade" element={<Privacidade />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

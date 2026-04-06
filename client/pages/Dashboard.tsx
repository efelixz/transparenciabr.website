import React from "react";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";

const mockUser = {
  nome: "João da Silva",
  email: "joao@email.com",
  avatar: "https://randomuser.me/api/portraits/men/32.jpg",
  acompanhando: [
    { tipo: "Votação", titulo: "PL-33/2024 - Redução de Impostos", status: "Aprovado", data: "14/04/2024" },
    { tipo: "Político", titulo: "Maria Guimarães (PT/RJ)", status: "Deputada Federal", data: "" },
    { tipo: "Região", titulo: "Estado de São Paulo", status: "Monitorando", data: "" },
  ],
  alertas: [
    { titulo: "Votação importante hoje", desc: "Acompanhe a votação do PL-33/2024 às 14h.", tipo: "info" },
    { titulo: "Atualização de dados", desc: "Novos dados econômicos disponíveis.", tipo: "success" },
  ],
  preferencias: {
    email: true,
    push: false,
    newsletter: true,
  },
};

export default function Dashboard() {
  const d = mockUser;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28 max-w-4xl mx-auto px-4 md:px-0">
        <section className="py-12 md:py-16">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-8 mb-10">
            <div className="flex items-center gap-4">
              <img src={d.avatar} alt={d.nome} className="w-20 h-20 rounded-full border-4 border-primary object-cover" />
              <div>
                <h1 className="text-2xl md:text-3xl font-bold mb-1">Olá, {d.nome}</h1>
                <div className="text-muted-foreground text-sm">{d.email}</div>
              </div>
            </div>
            <Button variant="outline">Editar Perfil</Button>
          </div>

          {/* Acompanhando */}
          <h2 className="text-xl font-bold mb-4">Acompanhando</h2>
          <div className="grid md:grid-cols-3 gap-4 mb-10">
            {d.acompanhando.map((item, i) => (
              <Card key={i} className="p-4 flex flex-col gap-2">
                <div className="text-xs text-muted-foreground mb-1">{item.tipo}</div>
                <div className="font-bold text-base mb-1">{item.titulo}</div>
                <div className="text-xs text-muted-foreground">{item.status}</div>
                {item.data && <div className="text-xs text-muted-foreground">{item.data}</div>}
              </Card>
            ))}
          </div>

          {/* Alertas */}
          <h2 className="text-xl font-bold mb-4">Alertas Recentes</h2>
          <div className="grid md:grid-cols-2 gap-4 mb-10">
            {d.alertas.map((a, i) => (
              <Card key={i} className="p-4 flex flex-col gap-2 border-l-4 border-primary">
                <div className="font-bold text-base mb-1">{a.titulo}</div>
                <div className="text-sm text-muted-foreground">{a.desc}</div>
              </Card>
            ))}
          </div>

          {/* Preferências */}
          <h2 className="text-xl font-bold mb-4">Preferências de Notificação</h2>
          <div className="flex flex-col gap-2 mb-4">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={d.preferencias.email} readOnly className="accent-primary" />
              Receber alertas por e-mail
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={d.preferencias.push} readOnly className="accent-primary" />
              Notificações push no navegador
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={d.preferencias.newsletter} readOnly className="accent-primary" />
              Receber newsletter mensal
            </label>
          </div>
        </section>
      </main>
      <footer className="border-t border-border/30 py-12 md:py-16 bg-secondary/20 mt-12 text-xs text-muted-foreground text-center">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <p>© {new Date().getFullYear()} TRANSPARÊNCIABR — O PODER DO CONTROLE SOCIAL.</p>
        </div>
      </footer>
    </div>
  );
}

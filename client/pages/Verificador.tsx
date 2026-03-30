import React from "react";
import Header from "@/components/Header";
import { Card } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";

const mockVerificacao = {
  sugestoes: [
    "Lula desviou bilhões?",
    "PL-33 aumenta impostos?",
    "O governo criou novo imposto?",
  ],
  resultado: {
    status: "FALSO",
    descricao: "Não foram encontrados dados que confirmem essa afirmação.",
    detalhe:
      '"A afirmação menciona que houve um aumento direto de 15% na carga tributária para serviços básicos, porém os dados oficiais indicam que o projeto citado (PL-33) apenas reorganiza a distribuição de fundos sem alterar a alíquota final ao consumidor."',
  },
  fontes: [
    { nome: "Tribunal Superior Eleitoral", desc: "Dados de Prestação de Contas" },
    { nome: "Supremo Tribunal Federal", desc: "Jurisprudência e Acórdãos" },
    { nome: "Portal da Transparência", desc: "Gastos e Execução Orçamentária" },
  ],
  contexto: "Informações similares circulam desde 2021, frequentemente distorcendo votações orçamentárias reais para gerar engajamento negativo.",
  metodologia: "Cruzamento de dados entre o Diário Oficial da União e registros de votação nominal das casas legislativas.",
  alerta: {
    titulo: "Crise Hídrica: Baixa do Cantareira atinge nível operativo de 2014",
    desc: "Monitoramento satelital indica redução de volume útil superior à média histórica para o mês de Maio.",
    code: "RED",
  },
};

export default function Verificador() {
  const d = mockVerificacao;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28">
        <section className="max-w-7xl mx-auto px-4 md:px-6 py-12 md:py-16">
      <h1 className="text-3xl md:text-4xl font-bold mb-2">Verificador de Informação</h1>
      <p className="text-muted-foreground mb-6">Descubra se uma informação é verdadeira ou enganosa com base em dados oficiais e fontes verificadas.</p>
      <div className="flex gap-2 mb-4">
        <input className="flex-1 bg-muted rounded px-3 py-2 text-sm" placeholder="Cole uma notícia, link ou afirmação" />
        <Button className="bg-blue-500 text-white">Verificar</Button>
      </div>
      <div className="mb-6">
        <div className="text-xs text-muted-foreground mb-2">SUGESTÕES:</div>
        <div className="flex gap-2 flex-wrap">
          {d.sugestoes.map((s, i) => (
            <Button key={i} variant="secondary" className="text-xs">{s}</Button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Card className="md:col-span-2 p-6 border-destructive border bg-destructive/10">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xl text-destructive">✖</span>
            <span className="font-bold text-destructive text-lg">FALSO</span>
          </div>
          <div className="font-semibold mb-2">{d.resultado.descricao}</div>
          <blockquote className="text-sm text-muted-foreground border-l-4 border-destructive pl-4 mb-4">{d.resultado.detalhe}</blockquote>
          <div className="flex gap-4 text-xs">
            <Button variant="ghost">Compartilhar</Button>
            <Button variant="ghost">Salvar Verificação</Button>
            <Button variant="ghost">Reportar</Button>
          </div>
        </Card>
        <Card className="p-6 flex flex-col gap-2">
          <div className="text-xs text-muted-foreground mb-2">Fontes de Verificação</div>
          {d.fontes.map((f, i) => (
            <div key={i} className="mb-2">
              <div className="font-semibold text-sm">{f.nome}</div>
              <div className="text-xs text-muted-foreground">{f.desc}</div>
            </div>
          ))}
          <div className="text-xs text-muted-foreground mt-4">Esta análise foi realizada automaticamente pelo motor de IA da Transparência Brasil e revisada por especialistas em 14/11/2024.</div>
        </Card>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground mb-1">CONTEXTO HISTÓRICO</div>
          <div className="text-sm">{d.contexto}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground mb-1">METODOLOGIA DE ANÁLISE</div>
          <div className="text-sm">{d.metodologia}</div>
        </Card>
        <Card className="p-4 flex flex-col justify-between bg-blue-900/40">
          <div>
            <div className="uppercase text-xs text-blue-300 font-bold mb-1">APOIE A CAUSA</div>
            <div className="font-semibold text-sm mb-1">Ajude-nos a combater a desinformação.</div>
          </div>
          <Button className="bg-blue-500 text-white mt-2">Tornar-se Doador</Button>
        </Card>
      </div>
        </section>
      </main>
      <footer className="border-t border-border/30 py-12 md:py-16 bg-secondary/20 mt-12 text-xs text-muted-foreground text-center">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <p>© 2024 TRANSPARÊNCIA BRASIL. O PODER DO CONTROLE SOCIAL.</p>
        </div>
      </footer>
    </div>
  );
}

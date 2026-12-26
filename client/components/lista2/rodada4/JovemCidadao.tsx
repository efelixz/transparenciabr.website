/**
 * Lista 2, item 18 — Modo jovem cidadão (página pronta para montar).
 * Trilha de primeiro voto com checklist acessível e links para as rotas
 * que o site já tem. Ligação do coordenador: rota sugerida
 * /jovem-cidadao em client/App.tsx apontando para este componente.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { progressoTrilha, TRILHA_PRIMEIRO_VOTO } from "./jovemCidadao";
import { TextoComGlossario } from "./TermoGlossario";

export default function JovemCidadao() {
  const [concluidos, setConcluidos] = useState<ReadonlySet<string>>(new Set());
  const progresso = progressoTrilha(concluidos);

  function alternar(id: string, marcado: boolean) {
    setConcluidos((atual) => {
      const proximo = new Set(atual);
      if (marcado) proximo.add(id);
      else proximo.delete(id);
      return proximo;
    });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto w-full max-w-3xl space-y-4 p-4 pt-24 md:pt-28">
      <header>
        <h1 className="text-2xl font-bold">Primeiro voto, sem juridiquês</h1>
        <p className="text-muted-foreground">
          Uma trilha curta para entender como funciona, quem faz o quê e como conferir um candidato
          antes de votar. Marque cada passo conforme for lendo.
        </p>
        <p role="status" aria-live="polite" className="mt-2 text-sm font-medium">
          {progresso.concluidos} de {progresso.total} passos concluídos ({progresso.percentual}%)
          {progresso.completa ? " — trilha completa. Bom voto!" : ""}
        </p>
        <div
          className="mt-1 h-2 w-full rounded bg-muted"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progresso.total}
          aria-valuenow={progresso.concluidos}
          aria-label="Progresso da trilha de primeiro voto"
        >
          <div className="h-2 rounded bg-primary" style={{ width: `${progresso.percentual}%` }} />
        </div>
      </header>

      {TRILHA_PRIMEIRO_VOTO.map((passo) => (
        <Card key={passo.id}>
          <CardHeader>
            <CardTitle className="text-lg">{passo.titulo}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p>
              <TextoComGlossario texto={passo.texto} />
            </p>
            {passo.aviso ? (
              <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground" role="note">
                {passo.aviso}{" "}
                <a className="py-1 text-primary underline underline-offset-4" href="https://www.tse.jus.br" target="_blank" rel="noreferrer">
                  Site oficial do TSE
                </a>
                .
              </p>
            ) : null}
            {passo.rota ? (
              <p>
                <Link className="inline-flex min-h-11 items-center font-medium underline" to={passo.rota.caminho}>
                  {passo.rota.rotulo}
                </Link>
              </p>
            ) : null}
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={concluidos.has(passo.id)}
                onChange={(evento) => alternar(passo.id, evento.target.checked)}
              />
              Entendi este passo
            </label>
          </CardContent>
        </Card>
      ))}
      </main>
    </div>
  );
}

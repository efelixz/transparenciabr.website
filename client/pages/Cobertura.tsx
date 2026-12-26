import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "@/components/ui/card";
import {
  COBERTURA_ATUALIZADO_EM,
  COBERTURA_DOCUMENTO_FONTE,
  MODULOS_COBERTURA,
} from "@shared/cobertura";

/**
 * Lista 5 · Rodada 3 (item 15) — status de cobertura gerado do inventário
 * em código (shared/cobertura.ts, transcrição de
 * docs/COBERTURA_DADOS_VOTO_CONSCIENTE.md). Código local não é cobertura:
 * só conta como integrado o que foi verificado no site público.
 */
export default function Cobertura() {
  const atualizado = new Date(`${COBERTURA_ATUALIZADO_EM}T12:00:00`).toLocaleDateString("pt-BR");
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-5xl px-4 pb-16 pt-24 md:px-6 md:pt-28">
        <h1 className="text-3xl font-bold md:text-4xl">Status de cobertura</h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          O que está integrado no site público, o que existe só no código local ainda não
          publicado e o que é lacuna — módulo a módulo. <strong className="text-foreground">
          Código local não é cobertura</strong>: um módulo só conta como integrado depois de
          publicado, importado da fonte oficial e verificado na rota pública.
        </p>
        <p className="mt-3 leading-7 text-muted-foreground">
          Inventário atualizado em {atualizado}, a partir do documento{" "}
          <code className="break-all rounded bg-secondary px-1.5 py-0.5 text-sm">{COBERTURA_DOCUMENTO_FONTE}</code>{" "}
          do repositório. Se esta página e o site divergirem, vale o que a fonte oficial mostra —
          e você pode pedir correção na página de{" "}
          <Link to="/correcao" className="inline-flex min-h-11 items-center text-primary underline">
            correção e contestação
          </Link>
          .
        </p>

        <div className="mt-8 space-y-4">
          {MODULOS_COBERTURA.map((item) => (
            <Card key={item.modulo} className="border-border/60 p-4 sm:p-6">
              <h2 className="text-xl font-semibold">{item.modulo}</h2>
              <dl className="mt-3 space-y-3 leading-7">
                <div>
                  <dt className="font-semibold">No site público (verificado em {atualizado})</dt>
                  <dd className="text-muted-foreground">{item.producao}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Código local, ainda não publicado</dt>
                  <dd className="text-muted-foreground">{item.codigoLocal}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Lacuna</dt>
                  <dd className="text-muted-foreground">{item.lacuna}</dd>
                </div>
              </dl>
            </Card>
          ))}
        </div>

        <p className="mt-8 leading-7 text-muted-foreground">
          Como lemos estes estados e o gate editorial estão em{" "}
          <Link to="/como-trabalhamos" className="inline-flex min-h-11 items-center text-primary underline">
            como trabalhamos
          </Link>
          .
        </p>
      </main>
    </div>
  );
}

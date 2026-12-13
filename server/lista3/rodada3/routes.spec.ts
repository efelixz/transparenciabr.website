import { describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { registerLista3Rodada3Routes } from "./routes";

async function comServidor(fn: (base: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  registerLista3Rodada3Routes(app, { hoje: () => "2026-12-12", agora: () => "2026-12-12T12:00:00Z" });
  const servidor = app.listen(0);
  try {
    const { port } = servidor.address() as AddressInfo;
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    servidor.close();
  }
}

describe("lista3 rodada3 — rotas sem provider respondem lacuna explícita", () => {
  it("leituras vazias com lacuna, sem dado inventado", async () => {
    await comServidor(async (base) => {
      const alertas = await (await fetch(`${base}/api/lista3/rodada3/alertas-clima?uf=SP`)).json();
      expect(alertas.vigentes).toEqual([]);
      expect(alertas.lacuna).toMatch(/não prova/);

      const calendario = await (await fetch(`${base}/api/lista3/rodada3/calendario-eleitoral`)).json();
      expect(calendario.proximos).toEqual([]);
      expect(calendario.lacuna).toBeTruthy();

      const processo = await (await fetch(`${base}/api/lista3/rodada3/processo`)).json();
      expect(processo.processo).toBeNull();
      expect(processo.lacuna).toMatch(/fonte oficial/);

      const beneficios = await (await fetch(`${base}/api/lista3/rodada3/beneficios`)).json();
      expect(beneficios.beneficios).toEqual([]);
      expect(beneficios.lacuna).toBeTruthy();

      const concursos = await (await fetch(`${base}/api/lista3/rodada3/concursos`)).json();
      expect(concursos.concursos).toEqual([]);
      expect(concursos.lacuna).toMatch(/não prova/);
    });
  });

  it("validações: filtro inválido 400; título de eleitor recusado; triagem sem catálogo é lacuna", async () => {
    await comServidor(async (base) => {
      expect((await fetch(`${base}/api/lista3/rodada3/concursos?escolaridade=phd`)).status).toBe(400);
      expect((await fetch(`${base}/api/lista3/rodada3/alertas-clima?uf=XXX`)).status).toBe(400);

      const local = await fetch(`${base}/api/lista3/rodada3/calendario-eleitoral/local-votacao`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tituloEleitor: "123456789012" }),
      });
      expect(local.status).toBe(400);
      expect((await local.json()).erro).toMatch(/Não coletamos dado pessoal/);

      const triagem = await fetch(`${base}/api/lista3/rodada3/beneficios/triagem`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ respostas: {} }),
      });
      const corpo = await triagem.json();
      expect(corpo.resultados).toEqual([]);
      expect(corpo.aviso).toMatch(/confirme no órgão/);
    });
  });
});

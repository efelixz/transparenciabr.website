/**
 * Lista 3 · Rodada 3 — rotas prontas para o coordenador montar:
 *
 *   import { registerLista3Rodada3Routes } from "./lista3/rodada3/routes";
 *   registerLista3Rodada3Routes(app);            // sem providers: lacuna explícita
 *   registerLista3Rodada3Routes(app, providers); // com loaders reais pós-deploy
 *
 * Sem provider, leitura devolve estrutura vazia com lacuna — nunca dado
 * inventado. POSTs são validação/cálculo puro (não gravam nada, nenhum
 * envio externo, nenhum dado pessoal coletado).
 */
import { Router, type Express, type Request, type Response } from "express";
import { listarAlertasClima, type AlertaClima } from "./alertasClima";
import {
  montarCalendarioEleitoral,
  orientacaoLocalVotacao,
  type EventoEleitoral,
} from "./calendarioEleitoral";
import { resumirProcesso } from "./processoSimples";
import { triagemBeneficios, type Beneficio } from "./beneficios";
import { filtrarConcursos, type Concurso, type Escolaridade } from "./concursos";

export interface Lista3Rodada3Providers {
  alertasClima?: () => Promise<AlertaClima[]>;
  calendarioEleitoral?: () => Promise<EventoEleitoral[]>;
  beneficios?: () => Promise<Beneficio[]>;
  concursos?: () => Promise<Concurso[]>;
  /** Relógios injetáveis para testes. */
  hoje?: () => string;
  agora?: () => string;
}

const UF_VALIDA = /^[A-Z]{2}$/;
const ESCOLARIDADES = ["fundamental", "medio", "tecnico", "superior", "nao_informada"];

export function createLista3Rodada3Router(providers: Lista3Rodada3Providers = {}): Router {
  const router = Router();
  const hoje = () => providers.hoje?.() ?? new Date().toISOString().slice(0, 10);
  const agora = () => providers.agora?.() ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  // Item 11 — alertas chuva/enchente (só oficial; expirado rotulado)
  router.get("/lista3/rodada3/alertas-clima", async (req: Request, res: Response) => {
    const uf = typeof req.query.uf === "string" ? req.query.uf.toUpperCase() : null;
    const ibge = req.query.municipioIbgeId != null ? Number(req.query.municipioIbgeId) : null;
    if ((uf !== null && !UF_VALIDA.test(uf)) || (ibge !== null && (!Number.isInteger(ibge) || ibge < 1000000 || ibge > 9999999))) {
      res.status(400).json({ erro: "UF ou código IBGE de município inválido." });
      return;
    }
    const alertas = providers.alertasClima ? await providers.alertasClima() : [];
    res.json(listarAlertasClima(alertas, { agora: agora(), uf, municipioIbgeId: ibge }));
  });

  // Item 12 — calendário eleitoral (só TSE/TRE) + orientação sem dado pessoal
  router.get("/lista3/rodada3/calendario-eleitoral", async (req: Request, res: Response) => {
    const uf = typeof req.query.uf === "string" ? req.query.uf.toUpperCase() : null;
    if (uf !== null && !UF_VALIDA.test(uf)) {
      res.status(400).json({ erro: "UF inválida." });
      return;
    }
    const eventos = providers.calendarioEleitoral ? await providers.calendarioEleitoral() : [];
    res.json(montarCalendarioEleitoral(eventos, { hoje: hoje(), uf }));
  });
  router.post("/lista3/rodada3/calendario-eleitoral/local-votacao", (req: Request, res: Response) => {
    try {
      res.json(orientacaoLocalVotacao((req.body || {}) as Record<string, unknown>));
    } catch (erro) {
      res.status(400).json({ erro: erro instanceof Error ? erro.message : "corpo inválido" });
    }
  });

  // Item 13 — processo em linguagem simples (tradução pura; segredo = lacuna)
  router.get("/lista3/rodada3/processo", (_req: Request, res: Response) => {
    res.json({
      processo: null,
      lacuna:
        "Consulta a processo ainda não ligada a uma fonte oficial (DataJud/tribunal) nesta base. Nenhum andamento é exibido sem fonte oficial.",
    });
  });
  router.post("/lista3/rodada3/processo/traduzir", (req: Request, res: Response) => {
    try {
      res.json(resumirProcesso(req.body));
    } catch (erro) {
      res.status(400).json({ erro: erro instanceof Error ? erro.message : "corpo inválido" });
    }
  });

  // Item 14 — benefícios: catálogo com regra oficial + triagem orientativa
  router.get("/lista3/rodada3/beneficios", async (_req: Request, res: Response) => {
    const catalogo = providers.beneficios ? await providers.beneficios() : [];
    res.json({
      beneficios: catalogo,
      lacuna: catalogo.length
        ? null
        : "Nenhum benefício com regra oficial citada foi coletado nesta base ainda. Confira os programas no portal oficial gov.br.",
    });
  });
  router.post("/lista3/rodada3/beneficios/triagem", async (req: Request, res: Response) => {
    try {
      const catalogo = providers.beneficios ? await providers.beneficios() : [];
      const respostas = ((req.body || {}) as { respostas?: Record<string, string | number | boolean> }).respostas ?? {};
      res.json(triagemBeneficios(catalogo, respostas));
    } catch (erro) {
      res.status(400).json({ erro: erro instanceof Error ? erro.message : "corpo inválido" });
    }
  });

  // Item 15 — concursos/vagas públicas (expirado fora do padrão)
  router.get("/lista3/rodada3/concursos", async (req: Request, res: Response) => {
    const uf = typeof req.query.uf === "string" ? req.query.uf.toUpperCase() : null;
    const escolaridade = typeof req.query.escolaridade === "string" ? req.query.escolaridade : null;
    const ibge = req.query.municipioIbgeId != null ? Number(req.query.municipioIbgeId) : null;
    if (
      (uf !== null && !UF_VALIDA.test(uf)) ||
      (escolaridade !== null && !ESCOLARIDADES.includes(escolaridade)) ||
      (ibge !== null && (!Number.isInteger(ibge) || ibge < 1000000 || ibge > 9999999))
    ) {
      res.status(400).json({ erro: "Filtro inválido (UF, escolaridade ou código IBGE)." });
      return;
    }
    const concursos = providers.concursos ? await providers.concursos() : [];
    res.json(
      filtrarConcursos(concursos, {
        hoje: hoje(),
        uf,
        municipioIbgeId: ibge,
        cidadeNome: typeof req.query.cidade === "string" ? req.query.cidade : null,
        escolaridade: escolaridade as Escolaridade | null,
        incluirExpirados: req.query.incluirExpirados === "true",
      }),
    );
  });

  return router;
}

export function registerLista3Rodada3Routes(app: Express, providers: Lista3Rodada3Providers = {}): void {
  app.use("/api", createLista3Rodada3Router(providers));
}

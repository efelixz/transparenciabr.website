/**
 * Item 15 — Alertas personalizados: seguir político/cidade, fila local
 * (outbox), deduplicação, opt-in/opt-out. NENHUM envio externo.
 *
 * Guardas de código:
 * - assinatura só nasce com opt-in explícito (optIn=true + timestamp);
 *   canal externo (e-mail/push/SMS/WhatsApp) é recusado nesta rodada —
 *   o único canal é "interno" (caixa de notificações do próprio site);
 * - opt-out cancela e é idempotente; assinatura cancelada/pausada não gera
 *   notificação nova;
 * - outbox local com chave de deduplicação determinística
 *   (usuário+alvo+evento): reprocessar o mesmo evento não duplica;
 * - notificação nasce "pendente-interna" com envioExterno="nenhum" — não há
 *   código de envio neste módulo; ligar e-mail/push é decisão futura com
 *   opt-in próprio por canal.
 *
 * Persistência: interface AlertasStore + implementação em memória para
 * teste/dev. O coordenador troca pela tabela (schema em schema.sql) sem
 * mudar as regras. Autenticação: o resolver de usuário é injetado — este
 * módulo não inventa sessão; sem usuário resolvido, 401.
 */
import { Router, type Request, type RequestHandler } from "express";
import { textoLimpo } from "./fonte";

export type AlvoAlerta = {
  tipo: "politico" | "cidade";
  /** id/slug do político ou código IBGE da cidade. */
  refId: string;
  rotulo: string;
};

export type AssinaturaAlerta = {
  id: string;
  usuarioId: string;
  alvo: AlvoAlerta;
  canal: "interno";
  status: "ativa" | "pausada" | "cancelada";
  optInEm: string;
  optOutEm?: string;
};

export type EventoAlerta = {
  id: string;
  alvo: AlvoAlerta;
  tipoEvento: string;
  titulo: string;
  ocorridoEm: string;
  /** Link interno ou fonte oficial do fato que gerou o alerta. */
  href?: string;
};

export type NotificacaoInterna = {
  id: string;
  usuarioId: string;
  assinaturaId: string;
  eventoId: string;
  alvo: AlvoAlerta;
  titulo: string;
  ocorridoEm: string;
  href?: string;
  status: "pendente-interna" | "lida";
  envioExterno: "nenhum";
  chaveDeduplicacao: string;
  criadaEm: string;
};

export function chaveDeduplicacao(usuarioId: string, alvo: AlvoAlerta, eventoId: string): string {
  return `${usuarioId}|${alvo.tipo}:${alvo.refId}|${eventoId}`;
}

export type ResultadoAssinatura =
  | { ok: true; assinatura: AssinaturaAlerta }
  | { ok: false; motivos: string[] };

export function criarAssinatura(entrada: {
  id: string;
  usuarioId: string;
  alvo: AlvoAlerta;
  canal?: string;
  optIn: boolean;
  agora: string;
}): ResultadoAssinatura {
  const motivos: string[] = [];
  if (!entrada.usuarioId?.trim()) motivos.push("assinatura sem usuário");
  if (entrada.optIn !== true) motivos.push("assinatura exige opt-in explícito do usuário");
  if (entrada.canal !== undefined && entrada.canal !== "interno") {
    motivos.push(`canal "${entrada.canal}" não é oferecido: nesta rodada só há notificação interna, sem envio externo`);
  }
  if (entrada.alvo?.tipo !== "politico" && entrada.alvo?.tipo !== "cidade") motivos.push("alvo deve ser político ou cidade");
  if (!entrada.alvo?.refId?.trim() || !textoLimpo(entrada.alvo?.rotulo)) motivos.push("alvo sem referência/rótulo");
  if (entrada.alvo?.tipo === "cidade" && !/^\d{7}$/.test(entrada.alvo.refId ?? "")) {
    motivos.push("cidade deve ser referenciada pelo código IBGE de 7 dígitos");
  }
  if (motivos.length > 0) return { ok: false, motivos };
  return {
    ok: true,
    assinatura: {
      id: entrada.id,
      usuarioId: entrada.usuarioId,
      alvo: entrada.alvo,
      canal: "interno",
      status: "ativa",
      optInEm: entrada.agora,
    },
  };
}

/** Opt-out: cancela; repetir não muda nada (idempotente). */
export function cancelarAssinatura(a: AssinaturaAlerta, agora: string): AssinaturaAlerta {
  if (a.status === "cancelada") return a;
  return { ...a, status: "cancelada", optOutEm: agora };
}

export function pausarAssinatura(a: AssinaturaAlerta): AssinaturaAlerta {
  return a.status === "ativa" ? { ...a, status: "pausada" } : a;
}

export function reativarAssinatura(a: AssinaturaAlerta): AssinaturaAlerta {
  // Cancelada (opt-out) não reativa por esta via: exige novo opt-in.
  return a.status === "pausada" ? { ...a, status: "ativa" } : a;
}

export interface AlertasStore {
  salvarAssinatura(a: AssinaturaAlerta): Promise<void>;
  listarAssinaturas(usuarioId: string): Promise<AssinaturaAlerta[]>;
  todasAssinaturasAtivas(): Promise<AssinaturaAlerta[]>;
  /** Insere só se a chave de deduplicação ainda não existir. */
  inserirNotificacaoSeNova(n: NotificacaoInterna): Promise<boolean>;
  listarNotificacoes(usuarioId: string): Promise<NotificacaoInterna[]>;
  marcarLida(usuarioId: string, notificacaoId: string): Promise<boolean>;
}

export class AlertasStoreMemoria implements AlertasStore {
  private assinaturas = new Map<string, AssinaturaAlerta>();
  private notificacoes = new Map<string, NotificacaoInterna>();
  private chaves = new Set<string>();

  async salvarAssinatura(a: AssinaturaAlerta) {
    this.assinaturas.set(a.id, a);
  }
  async listarAssinaturas(usuarioId: string) {
    return [...this.assinaturas.values()].filter((a) => a.usuarioId === usuarioId);
  }
  async todasAssinaturasAtivas() {
    return [...this.assinaturas.values()].filter((a) => a.status === "ativa");
  }
  async inserirNotificacaoSeNova(n: NotificacaoInterna) {
    if (this.chaves.has(n.chaveDeduplicacao)) return false;
    this.chaves.add(n.chaveDeduplicacao);
    this.notificacoes.set(n.id, n);
    return true;
  }
  async listarNotificacoes(usuarioId: string) {
    return [...this.notificacoes.values()]
      .filter((n) => n.usuarioId === usuarioId)
      .sort((a, b) => b.criadaEm.localeCompare(a.criadaEm));
  }
  async marcarLida(usuarioId: string, notificacaoId: string) {
    const n = this.notificacoes.get(notificacaoId);
    if (!n || n.usuarioId !== usuarioId) return false;
    this.notificacoes.set(n.id, { ...n, status: "lida" });
    return true;
  }
}

/**
 * Enfileira o evento na outbox local p/ assinaturas ativas do alvo.
 * Retorna quantas notificações novas nasceram (duplicadas não contam).
 * Não envia nada para fora — por desenho, não há remetente aqui.
 */
export async function enfileirarEvento(
  store: AlertasStore,
  evento: EventoAlerta,
  agora: string,
  gerarId: (chave: string) => string = (chave) => `notif-${chave}`,
): Promise<{ criadas: number; duplicadasIgnoradas: number }> {
  const ativas = (await store.todasAssinaturasAtivas()).filter(
    (a) => a.alvo.tipo === evento.alvo.tipo && a.alvo.refId === evento.alvo.refId,
  );
  let criadas = 0;
  let duplicadasIgnoradas = 0;
  for (const assinatura of ativas) {
    const chave = chaveDeduplicacao(assinatura.usuarioId, evento.alvo, evento.id);
    const nova = await store.inserirNotificacaoSeNova({
      id: gerarId(chave),
      usuarioId: assinatura.usuarioId,
      assinaturaId: assinatura.id,
      eventoId: evento.id,
      alvo: evento.alvo,
      titulo: evento.titulo,
      ocorridoEm: evento.ocorridoEm,
      href: evento.href,
      status: "pendente-interna",
      envioExterno: "nenhum",
      chaveDeduplicacao: chave,
      criadaEm: agora,
    });
    if (nova) criadas += 1;
    else duplicadasIgnoradas += 1;
  }
  return { criadas, duplicadasIgnoradas };
}

export type AlertasRouterDeps = {
  store: AlertasStore;
  /** Resolve o usuário autenticado da requisição; null => 401. */
  resolverUsuario: (req: Request) => string | null | Promise<string | null>;
  gerarId?: () => string;
  agora?: () => string;
};

let sequencia = 0;

/**
 * Rotas de gestão (montar em /api/alertas):
 * POST /assinaturas {alvo, optIn:true} · GET /assinaturas
 * DELETE /assinaturas/:id (opt-out) · POST /assinaturas/:id/pausar|reativar
 * GET /notificacoes · POST /notificacoes/:id/lida
 */
export function createAlertasRouter(deps: AlertasRouterDeps): Router {
  const router = Router();
  const gerarId = deps.gerarId ?? (() => `alerta-${Date.now()}-${++sequencia}`);
  const agora = deps.agora ?? (() => new Date().toISOString());

  const comUsuario =
    (fn: (req: Request, res: Parameters<RequestHandler>[1], usuarioId: string) => Promise<void>): RequestHandler =>
    async (req, res, next) => {
      try {
        const usuarioId = await deps.resolverUsuario(req);
        if (!usuarioId) {
          res.status(401).json({ erro: "É preciso estar logado para gerenciar alertas." });
          return;
        }
        await fn(req, res, usuarioId);
      } catch (error) {
        next(error);
      }
    };

  router.post(
    "/assinaturas",
    comUsuario(async (req, res, usuarioId) => {
      const resultado = criarAssinatura({
        id: gerarId(),
        usuarioId,
        alvo: req.body?.alvo,
        canal: req.body?.canal,
        optIn: req.body?.optIn === true,
        agora: agora(),
      });
      if (!resultado.ok) {
        res.status(400).json({ erro: "Assinatura recusada.", motivos: resultado.motivos });
        return;
      }
      await deps.store.salvarAssinatura(resultado.assinatura);
      res.status(201).json({ assinatura: resultado.assinatura, nota: "Alertas aparecem só dentro do site; nenhum e-mail/push é enviado." });
    }),
  );

  router.get(
    "/assinaturas",
    comUsuario(async (_req, res, usuarioId) => {
      res.json({ assinaturas: await deps.store.listarAssinaturas(usuarioId) });
    }),
  );

  const mudarStatus = (mudar: (a: AssinaturaAlerta) => AssinaturaAlerta) =>
    comUsuario(async (req, res, usuarioId) => {
      const minhas = await deps.store.listarAssinaturas(usuarioId);
      const atual = minhas.find((a) => a.id === req.params.id);
      if (!atual) {
        res.status(404).json({ erro: "Assinatura não encontrada." });
        return;
      }
      const nova = mudar(atual);
      await deps.store.salvarAssinatura(nova);
      res.json({ assinatura: nova });
    });

  router.delete("/assinaturas/:id", mudarStatus((a) => cancelarAssinatura(a, agora())));
  router.post("/assinaturas/:id/pausar", mudarStatus(pausarAssinatura));
  router.post("/assinaturas/:id/reativar", mudarStatus(reativarAssinatura));

  router.get(
    "/notificacoes",
    comUsuario(async (_req, res, usuarioId) => {
      res.json({ notificacoes: await deps.store.listarNotificacoes(usuarioId), envioExterno: "nenhum" });
    }),
  );

  router.post(
    "/notificacoes/:id/lida",
    comUsuario(async (req, res, usuarioId) => {
      const ok = await deps.store.marcarLida(usuarioId, String(req.params.id));
      if (!ok) {
        res.status(404).json({ erro: "Notificação não encontrada." });
        return;
      }
      res.json({ ok: true });
    }),
  );

  return router;
}

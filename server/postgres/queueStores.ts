/**
 * Backend completo pré-Coolify — stores Postgres das filas que só
 * existiam em memória: alertas internos (rodada 3), correção cidadã
 * (rodada 4), zeladoria (lista 3 rodada 4), newsletter/outbox
 * (lista 3 rodada 1) e tracker de promessas (rodada 2).
 *
 * As regras de domínio continuam nos módulos originais (validação,
 * gate de revisão, trilha append-only, opt-in, dedup). Aqui só muda
 * onde o registro mora: tabelas de server/postgres/schema.sql, com o
 * objeto de domínio validado em JSONB e colunas de fila (status,
 * usuário, slug) para consulta. Nenhum store publica ou envia nada.
 *
 * A função de query é injetável para teste sem banco; em produção é o
 * pool real (getPgPool). SQL sempre parametrizado.
 */
import type { AlertasStore, AssinaturaAlerta, NotificacaoInterna } from "../rodada3/alertas";
import type { CorrectionRequest, CorrectionStatus, CorrectionStore } from "../rodada4/correction";
import type { ReporteZeladoria, StatusZeladoria, ZeladoriaStore } from "../lista3/rodada4/zeladoria";
import {
  descadastrarAssinatura,
  mascararEmail,
  normalizarEmail,
  registrarAssinatura,
  type AssinaturaNewsletter,
  type ItemOutboxLocal,
  type PedidoAssinatura,
  type ResultadoAssinatura,
} from "../lista3/rodada1/newsletter";
import { normalizarTexto } from "../lista3/rodada1/tipos";
import type { Promessa } from "../rodada2/promessas";
import { getPgPool } from "./client";

export type QueryFn = (
  sql: string,
  params?: unknown[],
) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>;

export const pgQuery: QueryFn = (sql, params) =>
  getPgPool().query(sql, params as never[]) as Promise<{
    rows: Array<Record<string, unknown>>;
    rowCount?: number | null;
  }>;

const iso = (value: unknown): string =>
  value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();

/* ---------------------------------------------------------- alertas */

function assinaturaFromRow(row: Record<string, unknown>): AssinaturaAlerta {
  return {
    id: String(row.id),
    usuarioId: String(row.usuario_id),
    alvo: {
      tipo: row.alvo_tipo as AssinaturaAlerta["alvo"]["tipo"],
      refId: String(row.alvo_ref),
      rotulo: String(row.alvo_rotulo),
    },
    canal: "interno",
    status: row.status as AssinaturaAlerta["status"],
    optInEm: iso(row.opt_in_em),
    ...(row.opt_out_em ? { optOutEm: iso(row.opt_out_em) } : {}),
  };
}

function notificacaoFromRow(row: Record<string, unknown>): NotificacaoInterna {
  return {
    id: String(row.id),
    usuarioId: String(row.usuario_id),
    assinaturaId: String(row.assinatura_id),
    eventoId: String(row.evento_id),
    alvo: row.alvo as NotificacaoInterna["alvo"],
    titulo: String(row.titulo),
    ocorridoEm: iso(row.ocorrido_em),
    ...(row.href ? { href: String(row.href) } : {}),
    status: row.status as NotificacaoInterna["status"],
    envioExterno: "nenhum",
    chaveDeduplicacao: String(row.chave_deduplicacao),
    criadaEm: iso(row.created_at),
  };
}

/** Alertas internos persistidos; envio externo continua inexistente. */
export function createPgAlertasStore(query: QueryFn = pgQuery): AlertasStore {
  return {
    async salvarAssinatura(a) {
      await query(
        `INSERT INTO rodada3_assinaturas_alerta
           (id, usuario_id, alvo_tipo, alvo_ref, alvo_rotulo, canal, status, opt_in_em, opt_out_em)
         VALUES ($1,$2,$3,$4,$5,'interno',$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status, opt_out_em = EXCLUDED.opt_out_em, updated_at = now()`,
        [a.id, a.usuarioId, a.alvo.tipo, a.alvo.refId, a.alvo.rotulo, a.status, a.optInEm, a.optOutEm ?? null],
      );
    },
    async listarAssinaturas(usuarioId) {
      const { rows } = await query(
        "SELECT * FROM rodada3_assinaturas_alerta WHERE usuario_id = $1 ORDER BY opt_in_em",
        [usuarioId],
      );
      return rows.map(assinaturaFromRow);
    },
    async todasAssinaturasAtivas() {
      const { rows } = await query(
        "SELECT * FROM rodada3_assinaturas_alerta WHERE status = 'ativa'",
      );
      return rows.map(assinaturaFromRow);
    },
    async inserirNotificacaoSeNova(n) {
      const result = await query(
        `INSERT INTO rodada3_outbox_notificacoes
           (id, usuario_id, assinatura_id, evento_id, alvo, titulo, ocorrido_em,
            href, status, envio_externo, chave_deduplicacao, created_at)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,'nenhum',$10,$11)
         ON CONFLICT (chave_deduplicacao) DO NOTHING`,
        [
          n.id, n.usuarioId, n.assinaturaId, n.eventoId, JSON.stringify(n.alvo),
          n.titulo, n.ocorridoEm, n.href ?? null, n.status, n.chaveDeduplicacao, n.criadaEm,
        ],
      );
      return (result.rowCount ?? 0) > 0;
    },
    async listarNotificacoes(usuarioId) {
      const { rows } = await query(
        "SELECT * FROM rodada3_outbox_notificacoes WHERE usuario_id = $1 ORDER BY created_at DESC LIMIT 200",
        [usuarioId],
      );
      return rows.map(notificacaoFromRow);
    },
    async marcarLida(usuarioId, notificacaoId) {
      const result = await query(
        "UPDATE rodada3_outbox_notificacoes SET status = 'lida' WHERE id = $1 AND usuario_id = $2",
        [notificacaoId, usuarioId],
      );
      return (result.rowCount ?? 0) > 0;
    },
  };
}

/* ------------------------------------------- correção / zeladoria */

function payloadStore<T extends { id: string; status: string }>(
  query: QueryFn,
  table: "citizen_corrections" | "zeladoria_reports",
  extraColumns: (item: T) => { columns: string[]; values: unknown[] },
) {
  const insert = async (item: T) => {
    const extra = extraColumns(item);
    const columns = ["id", "status", ...extra.columns, "payload"];
    const values = [item.id, item.status, ...extra.values, JSON.stringify(item)];
    const placeholders = values.map((_, i) => (i === values.length - 1 ? `$${i + 1}::jsonb` : `$${i + 1}`));
    await query(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`,
      values,
    );
  };
  return {
    insert,
    async get(id: string): Promise<T | null> {
      const { rows } = await query(`SELECT payload FROM ${table} WHERE id = $1`, [id]);
      return rows[0] ? (rows[0].payload as T) : null;
    },
    async update(item: T) {
      await query(
        `UPDATE ${table} SET status = $2, payload = $3::jsonb, updated_at = now() WHERE id = $1`,
        [item.id, item.status, JSON.stringify(item)],
      );
    },
    async listByStatus(status: string, limit: number): Promise<T[]> {
      const { rows } = await query(
        `SELECT payload FROM ${table} WHERE status = $1 ORDER BY created_at LIMIT $2`,
        [status, Math.max(1, Math.min(limit, 500))],
      );
      return rows.map((row) => row.payload as T);
    },
    async listAll(limit: number): Promise<T[]> {
      const { rows } = await query(
        `SELECT payload FROM ${table} ORDER BY created_at LIMIT $1`,
        [Math.max(1, Math.min(limit, 1000))],
      );
      return rows.map((row) => row.payload as T);
    },
  };
}

export function createPgCorrectionStore(query: QueryFn = pgQuery): CorrectionStore {
  const base = payloadStore<CorrectionRequest>(query, "citizen_corrections", () => ({
    columns: [],
    values: [],
  }));
  return {
    insert: base.insert,
    get: base.get,
    update: base.update,
    listByStatus: (status: CorrectionStatus, limit: number) => base.listByStatus(status, limit),
  };
}

export function createPgZeladoriaStore(query: QueryFn = pgQuery): ZeladoriaStore {
  const base = payloadStore<ReporteZeladoria>(query, "zeladoria_reports", (item) => ({
    columns: ["codigo_ibge", "categoria"],
    values: [item.codigoIbge, item.categoria],
  }));
  return {
    insert: base.insert,
    get: base.get,
    update: base.update,
    listByStatus: (status: StatusZeladoria, limit: number) => base.listByStatus(status, limit),
    listAll: base.listAll,
  };
}

/* -------------------------------------------------------- newsletter */

export interface NewsletterStore {
  /** Aplica registrarAssinatura (domínio) sobre a linha existente e grava. */
  registrar(pedido: PedidoAssinatura): Promise<ResultadoAssinatura>;
  /** Idempotente e neutro: descadastrar inexistente também "funciona". */
  descadastrar(email: string, cidade: string, em: string): Promise<void>;
  listarAssinaturas(cidade?: string): Promise<AssinaturaNewsletter[]>;
  /** Enfileira na outbox local (dedup pela PK); devolve quantos entraram. */
  enfileirar(itens: ItemOutboxLocal[]): Promise<number>;
  listarOutbox(limit: number): Promise<ItemOutboxLocal[]>;
}

function newsletterFromRow(row: Record<string, unknown>): AssinaturaNewsletter {
  return {
    id: String(row.id),
    email: String(row.email),
    cidade: String(row.cidade),
    status: row.status as AssinaturaNewsletter["status"],
    consentimento: row.consentimento as AssinaturaNewsletter["consentimento"],
    descadastradoEm: row.descadastrado_em ? iso(row.descadastrado_em) : null,
  };
}

export function createPgNewsletterStore(query: QueryFn = pgQuery): NewsletterStore {
  const salvar = async (a: AssinaturaNewsletter) => {
    await query(
      `INSERT INTO newsletter_subscriptions
         (id, email, cidade, cidade_norm, status, consentimento, descadastrado_em)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)
       ON CONFLICT (email, cidade_norm) DO UPDATE SET
         status = EXCLUDED.status, consentimento = EXCLUDED.consentimento,
         descadastrado_em = EXCLUDED.descadastrado_em, updated_at = now()`,
      [
        a.id, a.email, a.cidade, normalizarTexto(a.cidade), a.status,
        JSON.stringify(a.consentimento), a.descadastradoEm,
      ],
    );
  };
  return {
    async registrar(pedido) {
      const email = normalizarEmail(pedido.email ?? "");
      const { rows } = await query(
        "SELECT * FROM newsletter_subscriptions WHERE email = $1 AND cidade_norm = $2",
        [email, normalizarTexto(pedido.cidade ?? "")],
      );
      const existentes = rows.map(newsletterFromRow);
      const resultado = registrarAssinatura(existentes, pedido);
      if (resultado.ok) await salvar(resultado.assinatura);
      return resultado;
    },
    async descadastrar(email, cidade, em) {
      const { rows } = await query(
        "SELECT * FROM newsletter_subscriptions WHERE email = $1 AND cidade_norm = $2",
        [normalizarEmail(email), normalizarTexto(cidade)],
      );
      if (!rows[0]) return;
      await salvar(descadastrarAssinatura(newsletterFromRow(rows[0]), em));
    },
    async listarAssinaturas(cidade) {
      const { rows } = cidade
        ? await query(
            "SELECT * FROM newsletter_subscriptions WHERE cidade_norm = $1 ORDER BY created_at",
            [normalizarTexto(cidade)],
          )
        : await query("SELECT * FROM newsletter_subscriptions ORDER BY created_at LIMIT 1000");
      return rows.map(newsletterFromRow);
    },
    async enfileirar(itens) {
      let inseridos = 0;
      for (const item of itens) {
        const result = await query(
          `INSERT INTO newsletter_outbox
             (chave_dedup, edicao_id, assinatura_id, destinatario_mascarado,
              cidade, canal, status, enfileirado_em)
           VALUES ($1,$2,$3,$4,$5,'local','na_fila_local',$6)
           ON CONFLICT (chave_dedup) DO NOTHING`,
          [
            item.chaveDedup, item.edicaoId, item.assinaturaId,
            item.destinatarioMascarado, item.cidade, item.enfileiradoEm,
          ],
        );
        if ((result.rowCount ?? 0) > 0) inseridos += 1;
      }
      return inseridos;
    },
    async listarOutbox(limit) {
      const { rows } = await query(
        "SELECT * FROM newsletter_outbox ORDER BY enfileirado_em DESC LIMIT $1",
        [Math.max(1, Math.min(limit, 500))],
      );
      return rows.map((row) => ({
        chaveDedup: String(row.chave_dedup),
        edicaoId: String(row.edicao_id),
        assinaturaId: String(row.assinatura_id),
        destinatarioMascarado: String(row.destinatario_mascarado),
        cidade: String(row.cidade),
        canal: "local" as const,
        status: "na_fila_local" as const,
        enfileiradoEm: iso(row.enfileirado_em),
      }));
    },
  };
}

/** Visão admin da assinatura: e-mail sempre mascarado. */
export function assinaturaNewsletterPublica(a: AssinaturaNewsletter) {
  return {
    id: a.id,
    emailMascarado: mascararEmail(a.email),
    cidade: a.cidade,
    status: a.status,
    consentimento: a.consentimento,
    descadastradoEm: a.descadastradoEm,
  };
}

/* --------------------------------------------------------- promessas */

export interface PromessasStore {
  salvar(promessa: Promessa): Promise<void>;
  get(id: string): Promise<Promessa | null>;
  listarPorSlug(slug: string): Promise<Promessa[]>;
  listar(limit: number): Promise<Promessa[]>;
}

export function createPgPromessasStore(query: QueryFn = pgQuery): PromessasStore {
  return {
    async salvar(p) {
      await query(
        `INSERT INTO politician_promises (id, politico_slug, status, payload)
         VALUES ($1,$2,$3,$4::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           politico_slug = EXCLUDED.politico_slug, status = EXCLUDED.status,
           payload = EXCLUDED.payload, updated_at = now()`,
        [p.id, p.politicoSlug, p.status, JSON.stringify(p)],
      );
    },
    async get(id) {
      const { rows } = await query("SELECT payload FROM politician_promises WHERE id = $1", [id]);
      return rows[0] ? (rows[0].payload as Promessa) : null;
    },
    async listarPorSlug(slug) {
      const { rows } = await query(
        "SELECT payload FROM politician_promises WHERE politico_slug = $1 ORDER BY created_at",
        [slug],
      );
      return rows.map((row) => row.payload as Promessa);
    },
    async listar(limit) {
      const { rows } = await query(
        "SELECT payload FROM politician_promises ORDER BY created_at DESC LIMIT $1",
        [Math.max(1, Math.min(limit, 500))],
      );
      return rows.map((row) => row.payload as Promessa);
    },
  };
}

import {
  filtrarConteudosAprovados,
  lacunasDoFiltro,
  type ConteudoAprovado,
  type ConteudoEntrada,
} from "./conteudo";
import { dataIsoValida, escaparXml, fonteHttpsUrl, normalizarTexto, slug, type Envelope } from "./tipos";

/**
 * Item 1 — Newsletter da cidade.
 * - Assinatura só com opt-in EXPLÍCITO (checkbox/texto versionado + instante);
 *   sem isso, recusa em código. Descadastro nunca é revertido em silêncio:
 *   reativar exige novo opt-in posterior ao descadastro.
 * - Edição gerada só de conteúdo aprovado daquela cidade (modelo de entrada
 *   em conteudo.ts); sem conteúdo aprovado, lacuna — edição não é inventada.
 * - Fila/outbox LOCAL deduplicada. Canal externo (e-mail/SMTP/WhatsApp…) é
 *   recusado em código: esta rodada não envia nada para fora. Ligar provedor
 *   de envio, double opt-in e persistência é integração do coordenador.
 * - E-mail do assinante é dado pessoal: a saída pública/outbox só expõe a
 *   versão mascarada e o id da assinatura.
 */

export const VERSAO_TEXTO_CONSENTIMENTO = "newsletter-cidade-v1";
export const TEXTO_CONSENTIMENTO =
  "Quero receber a newsletter da minha cidade com conteúdo já aprovado e fontes. Posso descadastrar a qualquer momento.";

export interface AssinaturaNewsletter {
  id: string;
  email: string; // normalizado; nunca expor inteiro em rota/outbox
  cidade: string;
  status: "ativa" | "descadastrada";
  consentimento: {
    optInExplicito: true;
    textoVersao: string;
    consentidoEm: string; // ISO
    origem: string; // ex.: "formulario_site"
  };
  descadastradoEm: string | null;
}

export interface PedidoAssinatura {
  email: string;
  cidade: string;
  optInExplicito: boolean;
  textoVersao: string;
  consentidoEm: string;
  origem: string;
}

export type ResultadoAssinatura =
  | { ok: true; assinatura: AssinaturaNewsletter; jaExistia: boolean; reativadaComNovoOptIn: boolean }
  | { ok: false; motivo: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const normalizarEmail = (email: string) => email.trim().toLowerCase();
export const mascararEmail = (email: string): string => {
  const [local, dominio] = normalizarEmail(email).split("@");
  if (!local || !dominio) return "***";
  return `${local.slice(0, 1)}***@${dominio}`;
};

function validarPedido(p: PedidoAssinatura): string | null {
  if (p.optInExplicito !== true)
    return "Assinatura recusada: opt-in explícito é obrigatório (nada de caixa pré-marcada ou consentimento presumido).";
  if (!EMAIL_RE.test(normalizarEmail(p.email ?? ""))) return "E-mail inválido.";
  if (!p.cidade?.trim()) return "Cidade é obrigatória para a newsletter da cidade.";
  if (!p.textoVersao?.trim()) return "Versão do texto de consentimento é obrigatória.";
  if (!p.consentidoEm || Number.isNaN(Date.parse(p.consentidoEm)))
    return "Instante do consentimento (ISO) é obrigatório.";
  if (!p.origem?.trim()) return "Origem do consentimento é obrigatória.";
  return null;
}

/**
 * Registra (ou reconhece) uma assinatura numa lista existente, sem duplicar
 * e-mail+cidade. Assinatura descadastrada só volta com novo opt-in explícito
 * POSTERIOR ao descadastro; tentativa sem isso é recusada, nunca silenciosa.
 */
export function registrarAssinatura(
  existentes: AssinaturaNewsletter[],
  pedido: PedidoAssinatura,
): ResultadoAssinatura {
  const erro = validarPedido(pedido);
  if (erro) return { ok: false, motivo: erro };
  const email = normalizarEmail(pedido.email);
  const cidade = pedido.cidade.trim();
  const atual = existentes.find(
    (a) => a.email === email && normalizarTexto(a.cidade) === normalizarTexto(cidade),
  );
  if (atual?.status === "ativa")
    return { ok: true, assinatura: atual, jaExistia: true, reativadaComNovoOptIn: false };
  if (atual?.status === "descadastrada") {
    const novoOptInPosterior =
      atual.descadastradoEm !== null &&
      Date.parse(pedido.consentidoEm) > Date.parse(atual.descadastradoEm);
    if (!novoOptInPosterior)
      return {
        ok: false,
        motivo:
          "Assinatura descadastrada não é reativada em silêncio: é preciso um novo opt-in explícito, posterior ao descadastro.",
      };
    const reativada: AssinaturaNewsletter = {
      ...atual,
      status: "ativa",
      descadastradoEm: null,
      consentimento: {
        optInExplicito: true,
        textoVersao: pedido.textoVersao,
        consentidoEm: pedido.consentidoEm,
        origem: pedido.origem,
      },
    };
    return { ok: true, assinatura: reativada, jaExistia: true, reativadaComNovoOptIn: true };
  }
  return {
    ok: true,
    jaExistia: false,
    reativadaComNovoOptIn: false,
    assinatura: {
      id: `nl-${slug(cidade)}-${slug(email)}`,
      email,
      cidade,
      status: "ativa",
      consentimento: {
        optInExplicito: true,
        textoVersao: pedido.textoVersao,
        consentidoEm: pedido.consentidoEm,
        origem: pedido.origem,
      },
      descadastradoEm: null,
    },
  };
}

/** Descadastro imediato e idempotente; não apaga o registro do consentimento. */
export function descadastrarAssinatura(
  assinatura: AssinaturaNewsletter,
  descadastradoEm: string,
): AssinaturaNewsletter {
  if (assinatura.status === "descadastrada") return assinatura;
  return { ...assinatura, status: "descadastrada", descadastradoEm };
}

export interface EdicaoNewsletter {
  id: string;
  cidade: string;
  data: string; // AAAA-MM-DD
  assunto: string;
  itens: ConteudoAprovado[];
  corpoTexto: string;
  corpoHtml: string;
}

export interface NewsletterDados {
  cidade: string;
  data: string | null;
  edicao: EdicaoNewsletter | null;
  textoConsentimento: string;
  textoConsentimentoVersao: string;
  envioExterno: "desativado";
}

export function gerarEdicaoNewsletter(
  entradas: ConteudoEntrada[],
  opts: { cidade: string; data: string; limite?: number },
): Envelope<NewsletterDados> {
  const cidade = opts.cidade?.trim() ?? "";
  const base: NewsletterDados = {
    cidade,
    data: dataIsoValida(opts.data) ? opts.data : null,
    edicao: null,
    textoConsentimento: TEXTO_CONSENTIMENTO,
    textoConsentimentoVersao: VERSAO_TEXTO_CONSENTIMENTO,
    envioExterno: "desativado",
  };
  const lacunas: string[] = [];
  if (!cidade) lacunas.push("Informe a cidade da newsletter.");
  if (!base.data) lacunas.push("Informe a data da edição (AAAA-MM-DD).");
  const filtro = filtrarConteudosAprovados(entradas, { cidade, limite: opts.limite ?? 10 });
  lacunas.push(...lacunasDoFiltro(filtro));
  if (!cidade || !base.data || filtro.aprovados.length === 0) {
    if (cidade && base.data && filtro.aprovados.length === 0)
      lacunas.push(
        `Nenhum conteúdo aprovado de ${cidade} foi entregue pelo loader; nenhuma edição é gerada sem conteúdo aprovado (não inventamos pauta).`,
      );
    return {
      status: "lacuna",
      fonte: "Conteúdo aprovado entregue pelo loader (modelo de entrada)",
      fonteUrl: null,
      periodo: base.data,
      limitacoes: ["Envio externo desativado nesta rodada: só fila local."],
      lacunas,
      dados: base,
    };
  }
  const itens = filtro.aprovados;
  const assunto = `${cidade}: ${itens[0].titulo}`;
  const corpoTexto = [
    `Newsletter de ${cidade} — ${base.data}`,
    "",
    ...itens.flatMap((i) => [i.titulo, i.resumo, `Fonte: ${i.fonteNome} — ${i.fonteUrl}`, ""]),
    "Você recebe porque deu opt-in explícito. Para descadastrar, use o link de descadastro da edição.",
  ].join("\n");
  const corpoHtml =
    `<h1>Newsletter de ${escaparXml(cidade)} — ${base.data}</h1>` +
    itens
      .map(
        (i) =>
          `<article><h2>${escaparXml(i.titulo)}</h2><p>${escaparXml(i.resumo)}</p>` +
          // href só https validado: escaparXml não neutraliza javascript:
          `<p>Fonte: <a href="${escaparXml(fonteHttpsUrl(i.fonteUrl) ?? "#")}">${escaparXml(i.fonteNome)}</a></p></article>`,
      )
      .join("") +
    `<p>Você recebe porque deu opt-in explícito. Para descadastrar, use o link de descadastro da edição.</p>`;
  return {
    status: lacunas.length ? "parcial" : "ok",
    fonte: "Conteúdo aprovado entregue pelo loader (modelo de entrada)",
    fonteUrl: null,
    periodo: base.data,
    limitacoes: [
      "Edição montada só de conteúdo aprovado; resumos são os do conteúdo aprovado, sem reescrita.",
      "Envio externo desativado nesta rodada: só fila local deduplicada.",
    ],
    lacunas,
    dados: {
      ...base,
      edicao: {
        id: `edicao-${slug(cidade)}-${base.data}`,
        cidade,
        data: base.data,
        assunto,
        itens,
        corpoTexto,
        corpoHtml,
      },
    },
  };
}

export interface ItemOutboxLocal {
  chaveDedup: string; // edicaoId + assinaturaId
  edicaoId: string;
  assinaturaId: string;
  destinatarioMascarado: string;
  cidade: string;
  canal: "local";
  status: "na_fila_local"; // nunca "enviado" nesta rodada
  enfileiradoEm: string;
}

export type CanalEnvio = "local" | "email" | "smtp" | "whatsapp" | string;

/**
 * Enfileira a edição só para assinaturas ATIVAS da mesma cidade, deduplicando
 * contra a outbox existente. Qualquer canal externo é recusado em código.
 */
export function enfileirarEdicaoLocal(
  edicao: EdicaoNewsletter,
  assinaturas: AssinaturaNewsletter[],
  outboxExistente: ItemOutboxLocal[],
  opts: { canal?: CanalEnvio; agora: string },
): { ok: true; novos: ItemOutboxLocal[]; ignorados: number } | { ok: false; motivo: string } {
  const canal = opts.canal ?? "local";
  if (canal !== "local")
    return {
      ok: false,
      motivo: `Canal externo "${canal}" recusado: esta rodada não envia newsletter para fora; só fila local. Provedor de envio é integração posterior, com aprovação.`,
    };
  const chaves = new Set(outboxExistente.map((i) => i.chaveDedup));
  const novos: ItemOutboxLocal[] = [];
  let ignorados = 0;
  for (const a of assinaturas) {
    const elegivel =
      a.status === "ativa" && normalizarTexto(a.cidade) === normalizarTexto(edicao.cidade);
    const chaveDedup = `${edicao.id}:${a.id}`;
    if (!elegivel || chaves.has(chaveDedup)) { ignorados++; continue; }
    chaves.add(chaveDedup);
    novos.push({
      chaveDedup,
      edicaoId: edicao.id,
      assinaturaId: a.id,
      destinatarioMascarado: mascararEmail(a.email),
      cidade: a.cidade,
      canal: "local",
      status: "na_fila_local",
      enfileiradoEm: opts.agora,
    });
  }
  return { ok: true, novos, ignorados };
}

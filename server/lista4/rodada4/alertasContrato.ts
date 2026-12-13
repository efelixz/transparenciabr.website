/**
 * Lista 4, Rodada 4, item 17 — Alertas de contrato novo na sua cidade.
 *
 * Opt-in explícito e LOCAL: a assinatura vive no aparelho do cidadão e a
 * fila (outbox) é apenas uma lista local de avisos pendentes de leitura.
 * NENHUM envio externo existe neste módulo — canal diferente de "local" é
 * recusado em código, e a função de envio externo recusa sempre. Ligar
 * e-mail/push/WhatsApp no futuro exige decisão própria, provedor, base
 * legal e descadastro no canal — nada disso é presumido aqui.
 * Descadastro não reativa sozinho: voltar exige novo consentimento
 * explícito, posterior ao cancelamento.
 */

export type CanalAlerta = "local";

export type Consentimento = {
  /** true somente se o cidadão marcou a caixa de opt-in (nunca pré-marcada). */
  explicito: boolean;
  aceitoEm: string; // ISO datetime
  textoVersao: string;
};

export type AssinaturaAlerta = {
  id: string;
  ibge: string;
  municipio: string;
  canal: CanalAlerta;
  consentimento: Consentimento;
  status: "ativa" | "cancelada";
  canceladaEm: string | null;
};

export type ContratoNovo = {
  contratoId: string;
  ibge: string;
  orgao: string;
  objeto: string;
  /** Valor só se a fonte oficial declarou; null = não informado, nunca zero. */
  valor: number | null;
  publicadoEm: string;
  fonteUrl: string;
};

export type AvisoLocal = {
  chave: string; // dedupe: assinatura + contrato
  assinaturaId: string;
  contratoId: string;
  ibge: string;
  titulo: string;
  corpo: string;
  fonteUrl: string;
  criadoEm: string;
  status: "pendente-local" | "lido-local";
  /** Sempre null: nada é enviado para fora. */
  enviadoEm: null;
};

export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string };

function consentimentoValido(c: Consentimento | undefined): string | null {
  if (!c || c.explicito !== true) return "opt-in explícito é obrigatório (caixa marcada pelo cidadão)";
  if (!c.aceitoEm || Number.isNaN(Date.parse(c.aceitoEm))) return "consentimento sem data válida";
  if (!c.textoVersao?.trim()) return "consentimento sem versão do texto aceito";
  return null;
}

export function criarAssinatura(entrada: {
  id: string;
  ibge: string;
  municipio: string;
  canal: string;
  consentimento: Consentimento;
}): Resultado<AssinaturaAlerta> {
  if (entrada.canal !== "local") {
    return { ok: false, erro: `canal "${entrada.canal}" recusado: só existe alerta local, sem envio externo` };
  }
  if (!/^\d{7}$/.test(entrada.ibge)) return { ok: false, erro: "código IBGE deve ter 7 dígitos" };
  const problema = consentimentoValido(entrada.consentimento);
  if (problema) return { ok: false, erro: problema };
  return {
    ok: true,
    valor: {
      id: entrada.id, ibge: entrada.ibge, municipio: entrada.municipio,
      canal: "local", consentimento: entrada.consentimento,
      status: "ativa", canceladaEm: null,
    },
  };
}

export function cancelarAssinatura(a: AssinaturaAlerta, agoraIso: string): AssinaturaAlerta {
  return { ...a, status: "cancelada", canceladaEm: agoraIso };
}

/** Reativação silenciosa é recusada: exige novo opt-in posterior ao cancelamento. */
export function reativarAssinatura(
  a: AssinaturaAlerta,
  novoConsentimento: Consentimento,
): Resultado<AssinaturaAlerta> {
  if (a.status === "ativa") return { ok: true, valor: a };
  const problema = consentimentoValido(novoConsentimento);
  if (problema) return { ok: false, erro: problema };
  if (a.canceladaEm && Date.parse(novoConsentimento.aceitoEm) <= Date.parse(a.canceladaEm)) {
    return { ok: false, erro: "reativação exige novo consentimento posterior ao descadastro" };
  }
  return { ok: true, valor: { ...a, status: "ativa", canceladaEm: null, consentimento: novoConsentimento } };
}

/**
 * Enfileira avisos locais para contratos novos da cidade assinada.
 * Deduplicado por assinatura+contrato; assinatura cancelada não recebe;
 * contrato sem fonte https oficial não vira aviso.
 */
export function enfileirarAvisos(
  assinaturas: AssinaturaAlerta[],
  contratos: ContratoNovo[],
  filaExistente: AvisoLocal[],
  agoraIso: string,
): { fila: AvisoLocal[]; novos: number; ignorados: number } {
  const chaves = new Set(filaExistente.map((a) => a.chave));
  const fila = [...filaExistente];
  let novos = 0;
  let ignorados = 0;
  for (const assinatura of assinaturas) {
    if (assinatura.status !== "ativa") continue;
    for (const contrato of contratos) {
      if (contrato.ibge !== assinatura.ibge) continue;
      if (!/^https:\/\/[^\s]+\.(gov|jus|leg|mp|def)\.br(\/|$)/.test(contrato.fonteUrl)) {
        ignorados++;
        continue;
      }
      const chave = `${assinatura.id}:${contrato.contratoId}`;
      if (chaves.has(chave)) { ignorados++; continue; }
      chaves.add(chave);
      fila.push({
        chave,
        assinaturaId: assinatura.id,
        contratoId: contrato.contratoId,
        ibge: contrato.ibge,
        titulo: `Contrato novo em ${assinatura.municipio}`,
        corpo:
          `${contrato.orgao}: ${contrato.objeto}` +
          (contrato.valor === null ? " (valor não informado na fonte)" : ""),
        fonteUrl: contrato.fonteUrl,
        criadoEm: agoraIso,
        status: "pendente-local",
        enviadoEm: null,
      });
      novos++;
    }
  }
  return { fila, novos, ignorados };
}

/** Não existe envio externo. Qualquer tentativa é recusada em código. */
export function tentarEnvioExterno(_aviso: AvisoLocal, canal: string): Resultado<never> {
  return {
    ok: false,
    erro: `envio externo por "${canal}" recusado: alertas são locais; canal externo exige decisão e infraestrutura próprias`,
  };
}

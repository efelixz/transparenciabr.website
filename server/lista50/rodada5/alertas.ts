/**
 * Lista 50, Rodada 5, item 45 — Alertas opt-in sem envio externo:
 * fila local persistível e deduplicada.
 *
 * Reaproveita o domínio da Lista 4 (server/lista4/rodada4/alertasContrato.ts:
 * opt-in explícito, canal diferente de "local" recusado, dedupe por
 * assinatura+contrato, descadastro não reativa em silêncio). A lacuna
 * nomeada lá era a persistência no aparelho; aqui entra a camada que
 * faltava: serialização versionada para localStorage/IndexedDB e
 * restauração defensiva — estado adulterado no aparelho (canal externo,
 * aviso "enviado", chave duplicada) é recusado/descartado na leitura,
 * nunca vira envio. Continua não existindo nenhum envio externo.
 */
import {
  enfileirarAvisos,
  tentarEnvioExterno,
  type AssinaturaAlerta,
  type AvisoLocal,
  type ContratoNovo,
  type Resultado,
} from "../../lista4/rodada4/alertasContrato";

export { tentarEnvioExterno };
export type { AssinaturaAlerta, AvisoLocal, ContratoNovo };

export const VERSAO_FILA_LOCAL = 1;
export const CHAVE_ARMAZENAMENTO_LOCAL = "transparenciabr.alertas-locais.v1";

export type EstadoAlertasLocais = {
  versao: typeof VERSAO_FILA_LOCAL;
  assinaturas: AssinaturaAlerta[];
  fila: AvisoLocal[];
};

export const ESTADO_VAZIO: EstadoAlertasLocais = {
  versao: VERSAO_FILA_LOCAL,
  assinaturas: [],
  fila: [],
};

/** Enfileira contratos novos nas assinaturas ativas; dedupe é do domínio. */
export function atualizarFilaLocal(
  estado: EstadoAlertasLocais,
  contratos: ContratoNovo[],
  agoraIso: string,
): { estado: EstadoAlertasLocais; novos: number; ignorados: number } {
  const { fila, novos, ignorados } = enfileirarAvisos(
    estado.assinaturas,
    contratos,
    estado.fila,
    agoraIso,
  );
  return { estado: { ...estado, fila }, novos, ignorados };
}

export function marcarAvisoLido(
  estado: EstadoAlertasLocais,
  chave: string,
): EstadoAlertasLocais {
  return {
    ...estado,
    fila: estado.fila.map((a) =>
      a.chave === chave ? { ...a, status: "lido-local" as const } : a,
    ),
  };
}

export function pendentesLocais(estado: EstadoAlertasLocais): AvisoLocal[] {
  return estado.fila.filter((a) => a.status === "pendente-local");
}

export function serializarEstadoLocal(estado: EstadoAlertasLocais): string {
  return JSON.stringify(estado);
}

function assinaturaValida(a: unknown): a is AssinaturaAlerta {
  if (!a || typeof a !== "object") return false;
  const s = a as Record<string, unknown>;
  return (
    typeof s.id === "string" &&
    typeof s.ibge === "string" &&
    /^\d{7}$/.test(s.ibge) &&
    s.canal === "local" && // canal externo gravado no aparelho é recusado
    (s.status === "ativa" || s.status === "cancelada") &&
    !!s.consentimento &&
    typeof s.consentimento === "object" &&
    (s.consentimento as Record<string, unknown>).explicito === true
  );
}

function avisoValido(a: unknown): a is AvisoLocal {
  if (!a || typeof a !== "object") return false;
  const v = a as Record<string, unknown>;
  return (
    typeof v.chave === "string" &&
    typeof v.assinaturaId === "string" &&
    typeof v.contratoId === "string" &&
    v.enviadoEm === null && // aviso "enviado" não existe neste sistema
    (v.status === "pendente-local" || v.status === "lido-local")
  );
}

/**
 * Restaura o estado do aparelho. JSON inválido/versão desconhecida volta
 * vazio (nunca quebra a página); itens adulterados são descartados e
 * chaves duplicadas colapsam na primeira ocorrência.
 */
export function restaurarEstadoLocal(json: string | null | undefined): {
  estado: EstadoAlertasLocais;
  descartados: number;
} {
  if (!json) return { estado: ESTADO_VAZIO, descartados: 0 };
  let bruto: unknown;
  try {
    bruto = JSON.parse(json);
  } catch {
    return { estado: ESTADO_VAZIO, descartados: 0 };
  }
  if (!bruto || typeof bruto !== "object") return { estado: ESTADO_VAZIO, descartados: 0 };
  const obj = bruto as Record<string, unknown>;
  if (obj.versao !== VERSAO_FILA_LOCAL) return { estado: ESTADO_VAZIO, descartados: 0 };
  let descartados = 0;
  const assinaturas: AssinaturaAlerta[] = [];
  for (const a of Array.isArray(obj.assinaturas) ? obj.assinaturas : []) {
    if (assinaturaValida(a)) assinaturas.push(a);
    else descartados += 1;
  }
  const fila: AvisoLocal[] = [];
  const chaves = new Set<string>();
  for (const a of Array.isArray(obj.fila) ? obj.fila : []) {
    if (!avisoValido(a) || chaves.has(a.chave)) {
      descartados += 1;
      continue;
    }
    chaves.add(a.chave);
    fila.push(a);
  }
  return { estado: { versao: VERSAO_FILA_LOCAL, assinaturas, fila }, descartados };
}

/** Recusa explícita, para a UI nunca prometer canal que não existe. */
export function canalExternoDisponivel(): Resultado<never> {
  return {
    ok: false,
    erro: "nenhum canal externo (e-mail/push/WhatsApp) existe: alertas são locais, no aparelho, sem envio",
  };
}

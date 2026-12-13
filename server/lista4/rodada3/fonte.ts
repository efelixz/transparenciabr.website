/**
 * Lista 4 · Rodada 3 (itens 11–15, "cidade viva") — base comum.
 * Reusa a validação de fonte oficial já existente (server/rodada3/fonte.ts):
 * fato só com órgão nomeado + URL https em domínio oficial + data de coleta.
 * Lacuna é explícita: ausência de dado nunca vira zero.
 */
export { dataIsoValida, parseNumeroBr, problemasDaFonte, textoLimpo, urlOficial } from "../../rodada3/fonte";
export type { FonteOficial, Lacuna } from "../../rodada3/fonte";
import { problemasDaFonte, type FonteOficial, type Lacuna } from "../../rodada3/fonte";

export interface MunicipioRef {
  /** Código IBGE de 7 dígitos. */
  codigoIbge: string;
  nome: string;
  uf: string;
}

export const ibgeValido = (v: unknown): v is string => typeof v === "string" && /^\d{7}$/.test(v);
export const anoValido = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 2000 && v <= 2100;

export function problemasDoMunicipio(m: Partial<MunicipioRef> | null | undefined): string[] {
  if (!m) return ["município ausente"];
  const p: string[] = [];
  if (!ibgeValido(m.codigoIbge)) p.push("código IBGE do município deve ter 7 dígitos");
  if (!m.nome?.trim()) p.push("município sem nome");
  if (!/^[A-Z]{2}$/.test(m.uf ?? "")) p.push("município sem UF válida");
  return p;
}

export const lacunaSemDado = (motivo: string): Lacuna => ({ status: "sem-dado", motivo });
export const lacunaNaoCalculado = (motivo: string): Lacuna => ({ status: "nao-calculado", motivo });

/** Indicador oficial genérico: sem ano/unidade/definição/fonte ele é recusado. */
export interface IndicadorOficial {
  indicadorId: string;
  nome: string;
  municipio: MunicipioRef;
  ano: number | null;
  valor: number | null;
  unidade: string;
  definicao: string;
  fonte: FonteOficial | null;
}

export interface DefinicaoCatalogo {
  id: string;
  nome: string;
  unidade: string;
  definicao: string;
  orgao: string;
  /** Faixa fisicamente possível; fora dela o valor é descartado, não exibido. */
  faixa: [number, number];
  /** Só orienta a leitura ("menor é melhor"); nunca vira nota nem ranking. */
  menorMelhor?: boolean;
}

export function problemasDoIndicador(
  i: Partial<IndicadorOficial> | null | undefined,
  catalogo?: DefinicaoCatalogo,
): string[] {
  if (!i) return ["indicador ausente"];
  const p: string[] = [...problemasDoMunicipio(i.municipio)];
  if (!i.indicadorId?.trim()) p.push("indicador sem id");
  if (!i.nome?.trim()) p.push("indicador sem nome");
  if (!anoValido(i.ano)) p.push("indicador sem ano válido — recusado (ano é obrigatório)");
  if (i.valor === null || i.valor === undefined || !Number.isFinite(i.valor))
    p.push("indicador sem valor numérico — lacuna, não zero");
  if (!i.unidade?.trim()) p.push("indicador sem unidade — recusado");
  if (!i.definicao?.trim()) p.push("indicador sem definição — recusado");
  p.push(...problemasDaFonte(i.fonte));
  if (catalogo) {
    if (i.indicadorId !== catalogo.id) p.push(`indicador fora do catálogo esperado (${catalogo.id})`);
    if (i.unidade && i.unidade !== catalogo.unidade)
      p.push(`unidade divergente do catálogo para ${catalogo.id} ("${i.unidade}" × "${catalogo.unidade}")`);
    if (i.definicao && i.definicao !== catalogo.definicao)
      p.push(`definição divergente do catálogo para ${catalogo.id} — conferir o dicionário oficial antes de publicar`);
    if (typeof i.valor === "number" && Number.isFinite(i.valor)) {
      const [min, max] = catalogo.faixa;
      if (i.valor < min || i.valor > max)
        p.push(`valor fora da faixa possível (${min}–${max}) para ${catalogo.id} — descartado, não convertido em zero`);
    }
  }
  return p;
}

export type ComparacaoIndicador =
  | {
      comparavel: true;
      indicadorId: string;
      ano: number;
      unidade: string;
      definicao: string;
      a: { municipio: MunicipioRef; valor: number };
      b: { municipio: MunicipioRef; valor: number };
      diferenca: number;
      /** null quando a base (b) é zero — percentual não é inventado. */
      diferencaPercentualSobreB: number | null;
      formula: string;
    }
  | { comparavel: false; motivos: string[] };

/** Comparação só mesmo indicador + mesmo ano + mesma unidade + mesma definição. */
export function compararIndicadoresCidade(a: IndicadorOficial, b: IndicadorOficial): ComparacaoIndicador {
  const motivos: string[] = [];
  if (a.indicadorId !== b.indicadorId) motivos.push(`indicadores diferentes (${a.indicadorId} × ${b.indicadorId})`);
  if (a.ano !== b.ano) motivos.push(`anos diferentes (${a.ano ?? "sem ano"} × ${b.ano ?? "sem ano"})`);
  if (a.unidade !== b.unidade) motivos.push(`unidades diferentes ("${a.unidade}" × "${b.unidade}")`);
  if (a.definicao !== b.definicao) motivos.push("definições diferentes do indicador");
  if (problemasDoIndicador(a).length) motivos.push("indicador A não passou na validação (ano/unidade/definição/fonte)");
  if (problemasDoIndicador(b).length) motivos.push("indicador B não passou na validação (ano/unidade/definição/fonte)");
  if (motivos.length) return { comparavel: false, motivos };
  const va = a.valor as number;
  const vb = b.valor as number;
  return {
    comparavel: true,
    indicadorId: a.indicadorId,
    ano: a.ano as number,
    unidade: a.unidade,
    definicao: a.definicao,
    a: { municipio: a.municipio, valor: va },
    b: { municipio: b.municipio, valor: vb },
    diferenca: va - vb,
    diferencaPercentualSobreB: vb !== 0 ? ((va - vb) / Math.abs(vb)) * 100 : null,
    formula: "diferença = valor(A) − valor(B); percentual sobre B = 100 × diferença ÷ |valor(B)| (sem percentual se B = 0).",
  };
}

/**
 * Item 8 — Quem financia quem (rede doador → candidato).
 *
 * Só relação DOCUMENTADA em prestação de contas ao TSE: cada aresta exige
 * doador (nome + tipo PF/PJ), candidato, valor, ano e fonte oficial válida.
 * Documento de doador (CPF/CNPJ) NUNCA é exposto: campos extras são
 * descartados, nome que parece documento rejeita a aresta, e a chave do nó
 * é nome normalizado + tipo (ou hash truncado fornecido pelo coletor, que
 * nunca é o documento). PF e PJ são resumidos separadamente.
 * Relação de financiamento não é acusação — aviso viaja no resultado.
 */
import { arred2, fonteOficialValida, lacuna, normalizarNome, pareceDocumento,
         problemasDaFonte, textoLimpo, type FonteOficial, type Lacuna } from "./fonte";

export type TipoDoador = "PF" | "PJ";

export type DoacaoEntrada = {
  doadorNome: string;
  doadorTipo: TipoDoador;
  /** Hash truncado opcional do coletor (8–16 hex) p/ distinguir homônimos. Nunca o documento. */
  doadorChaveHash?: string;
  candidatoNome: string;
  candidatoId?: string;
  valor: number;
  ano: number;
  fonte?: FonteOficial;
  // Qualquer campo de documento que venha no registro é ignorado/descartado.
  [extra: string]: unknown;
};

export type ArestaFinanciamento = {
  doadorChave: string; doadorNome: string; doadorTipo: TipoDoador;
  candidatoNome: string; candidatoId: string | null;
  valor: number; ano: number; fonte: FonteOficial;
};

export type ResumoNo = { chave: string; nome: string; total: number; arestas: number; anos: number[] };

export type ResultadoQuemFinancia = {
  status: "ok" | "sem-dado";
  aviso: string;
  arestas: ArestaFinanciamento[];
  doadoresPF: ResumoNo[];
  doadoresPJ: ResumoNo[];
  candidatos: ResumoNo[];
  totais: { PF: number; PJ: number; geral: number; arestas: number };
  rejeitadas: { quantidade: number; motivos: string[] };
  lacuna: Lacuna | null;
};

export const AVISO_FINANCIAMENTO =
  "Relação documentada em prestação de contas ao TSE não é acusação: doar e receber doação declarada é ato legal e público. Esta rede não prova contrapartida, favor nem irregularidade — mostra só quem declarou financiar quem, quanto e em que ano.";

const HASH_OK = /^[0-9a-f]{8,16}$/i;

function validarDoacao(d: DoacaoEntrada): string[] {
  const p: string[] = [];
  const doador = textoLimpo(d.doadorNome), candidato = textoLimpo(d.candidatoNome);
  if (!doador) p.push("doador sem nome");
  else if (pareceDocumento(doador)) p.push("nome do doador parece documento (CPF/CNPJ) — aresta recusada, documento nunca é exibido");
  if (d.doadorTipo !== "PF" && d.doadorTipo !== "PJ") p.push("tipo do doador deve ser PF ou PJ");
  if (d.doadorChaveHash !== undefined && !HASH_OK.test(d.doadorChaveHash))
    p.push("hash de chave do doador inválido (esperado 8–16 caracteres hexadecimais truncados)");
  if (!candidato) p.push("candidato sem nome");
  if (!Number.isFinite(d.valor) || d.valor <= 0) p.push("valor deve ser positivo");
  if (!Number.isInteger(d.ano) || d.ano < 1988 || d.ano > 2100) p.push("ano inválido");
  if (!fonteOficialValida(d.fonte))
    p.push(`sem fonte oficial de prestação de contas (${problemasDaFonte(d.fonte).join("; ")})`);
  return p;
}

function resumir(arestas: ArestaFinanciamento[], chave: (a: ArestaFinanciamento) => string,
                 nome: (a: ArestaFinanciamento) => string): ResumoNo[] {
  const mapa = new Map<string, ResumoNo>();
  for (const a of arestas) {
    const k = chave(a);
    const atual = mapa.get(k) ?? { chave: k, nome: nome(a), total: 0, arestas: 0, anos: [] };
    atual.total = arred2(atual.total + a.valor);
    atual.arestas += 1;
    if (!atual.anos.includes(a.ano)) atual.anos.push(a.ano);
    mapa.set(k, atual);
  }
  return [...mapa.values()]
    .map((r) => ({ ...r, anos: r.anos.sort((x, y) => x - y) }))
    .sort((a, b) => b.total - a.total);
}

export function montarRedeFinanciamento(
  doacoes: DoacaoEntrada[],
  opcoes: { candidatoId?: string; ano?: number } = {},
): ResultadoQuemFinancia {
  const filtradas = (doacoes ?? []).filter((d) =>
    (opcoes.candidatoId === undefined || d.candidatoId === opcoes.candidatoId) &&
    (opcoes.ano === undefined || d.ano === opcoes.ano));

  const arestas: ArestaFinanciamento[] = [];
  const motivos = new Set<string>();
  let rejeitadas = 0;
  for (const d of filtradas) {
    const problemas = validarDoacao(d);
    if (problemas.length) { rejeitadas += 1; problemas.forEach((p) => motivos.add(p)); continue; }
    const doadorNome = textoLimpo(d.doadorNome) as string;
    arestas.push({
      doadorChave: d.doadorChaveHash
        ? `${d.doadorTipo}:${d.doadorChaveHash.toLowerCase()}`
        : `${d.doadorTipo}:${normalizarNome(doadorNome)}`,
      doadorNome, doadorTipo: d.doadorTipo,
      candidatoNome: textoLimpo(d.candidatoNome) as string,
      candidatoId: textoLimpo(d.candidatoId),
      valor: arred2(d.valor), ano: d.ano, fonte: d.fonte as FonteOficial,
    });
  }
  arestas.sort((a, b) => b.valor - a.valor);

  const pf = arestas.filter((a) => a.doadorTipo === "PF");
  const pj = arestas.filter((a) => a.doadorTipo === "PJ");
  const soma = (xs: ArestaFinanciamento[]) => arred2(xs.reduce((s, a) => s + a.valor, 0));

  return {
    status: arestas.length ? "ok" : "sem-dado",
    aviso: AVISO_FINANCIAMENTO,
    arestas,
    doadoresPF: resumir(pf, (a) => a.doadorChave, (a) => a.doadorNome),
    doadoresPJ: resumir(pj, (a) => a.doadorChave, (a) => a.doadorNome),
    candidatos: resumir(arestas, (a) => a.candidatoId ?? normalizarNome(a.candidatoNome),
                         (a) => a.candidatoNome),
    totais: { PF: soma(pf), PJ: soma(pj), geral: soma(arestas), arestas: arestas.length },
    rejeitadas: { quantidade: rejeitadas, motivos: [...motivos] },
    lacuna: arestas.length ? null : lacuna(
      "Nenhuma doação documentada em prestação de contas ao TSE carregada para este recorte — lacuna de cobertura, não prova de que não houve financiamento."),
  };
}

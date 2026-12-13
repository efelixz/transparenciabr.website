/**
 * Item 4 — Empresa que mais recebe da sua cidade: ranking PNCP por
 * município/ano, com metodologia visível. Empate compartilha a posição
 * (1, 1, 3) e é sinalizado. Município/ano sem dado = lacuna, nunca ranking
 * zerado. CNPJ é só chave interna de agrupamento; não vai para a saída.
 */
import {
  arred2, chaveEmpresa, fonteOficialValida, normalizarNome,
  problemasDoDocumentoEmpresa, valorDocumentadoValido,
  type FonteOficial, type Lacuna,
} from "./fonte";

export type RegistroContratoCidade = {
  idPncp?: string | null;
  municipioNome: string;
  uf: string;
  /** Ano de assinatura do contrato (período do ranking). */
  anoAssinatura: number;
  empresaNome: string;
  empresaDocumento?: string | null; // CNPJ, chave interna
  /** Valor do contrato; null = lacuna (fora da soma, contado à parte). */
  valor: number | null;
  fonte: FonteOficial;
};

export type LinhaRanking = {
  posicao: number;
  empate: boolean;
  empresaNome: string;
  totalContratos: number;
  quantidadeContratos: number;
  fontes: FonteOficial[];
};

export type RankingCidade = {
  status: "ok" | "sem-dado" | "nao-calculado";
  municipioNome: string;
  uf: string;
  ano: number;
  ranking: LinhaRanking[];
  metodologia: string;
  contratosConsiderados: number;
  contratosSemValor: number;
  duplicadosIgnorados: number;
  descartadosInvalidos: number;
  lacunas: Lacuna[];
  nota: string;
};

export function rankingEmpresasCidade(
  registros: RegistroContratoCidade[],
  consulta: { municipioNome: string; uf: string; ano: number; limite?: number },
): RankingCidade {
  const limite = consulta.limite ?? 10;
  if (!Number.isInteger(consulta.ano) || consulta.ano < 2000 || consulta.ano > 2100)
    throw new Error("ano fora de 2000–2100");
  if (!Number.isInteger(limite) || limite < 1 || limite > 100)
    throw new Error("limite fora de 1–100");
  const uf = consulta.uf.toUpperCase();
  const metodologia =
    `Soma do valor dos contratos oficiais (PNCP) assinados em ${consulta.ano} por órgãos de ` +
    `${consulta.municipioNome}/${uf}, agrupados por empresa (CNPJ quando consta, senão nome normalizado). ` +
    `Contrato sem valor documentado fica fora da soma e é contado à parte; mesmo identificador PNCP repetido conta uma vez. ` +
    `Empate no total compartilha a posição. Valor contratado não é valor pago nem entregue.`;
  const nota =
    "Ranking sobre os contratos oficiais coletados nesta base; cobertura incompleta do PNCP/município " +
    "pode mudar a ordem. Ausência de contrato aqui não prova que a empresa não recebeu do município.";

  let descartados = 0, duplicados = 0, semValor = 0;
  const vistos = new Set<string>();
  const doRecorte: RegistroContratoCidade[] = [];
  for (const r of registros) {
    const valido = !!r.municipioNome?.trim() && /^[A-Z]{2}$/.test(r.uf ?? "") &&
      Number.isInteger(r.anoAssinatura) && !!r.empresaNome?.trim() &&
      problemasDoDocumentoEmpresa(r.empresaDocumento).length === 0 &&
      (r.valor === null || valorDocumentadoValido(r.valor)) && fonteOficialValida(r.fonte);
    if (!valido) { descartados++; continue; }
    if (r.uf !== uf || r.anoAssinatura !== consulta.ano ||
        normalizarNome(r.municipioNome) !== normalizarNome(consulta.municipioNome)) continue;
    if (r.idPncp) {
      if (vistos.has(r.idPncp)) { duplicados++; continue; }
      vistos.add(r.idPncp);
    }
    doRecorte.push(r);
  }

  const base = { municipioNome: consulta.municipioNome, uf, ano: consulta.ano,
    metodologia, duplicadosIgnorados: duplicados, descartadosInvalidos: descartados, nota };

  if (!doRecorte.length) {
    return { ...base, status: "sem-dado", ranking: [], contratosConsiderados: 0, contratosSemValor: 0,
      lacunas: [{ status: "sem-dado",
        motivo: `Sem contrato oficial coletado para ${consulta.municipioNome}/${uf} em ${consulta.ano} nesta base. Sem dado, não há ranking — ausência não é total zero para empresa nenhuma.` }] };
  }

  const porEmpresa = new Map<string, { nome: string; total: number; qtd: number; fontes: Map<string, FonteOficial> }>();
  let considerados = 0;
  for (const r of doRecorte) {
    if (r.valor === null) { semValor++; continue; }
    considerados++;
    const chave = chaveEmpresa(r.empresaNome, r.empresaDocumento);
    const atual = porEmpresa.get(chave) ?? { nome: r.empresaNome, total: 0, qtd: 0, fontes: new Map() };
    atual.total = arred2(atual.total + r.valor);
    atual.qtd++;
    atual.fontes.set(r.fonte.url, r.fonte);
    porEmpresa.set(chave, atual);
  }

  const lacunas: Lacuna[] = [];
  if (semValor)
    lacunas.push({ status: "nao-calculado",
      motivo: `${semValor} contrato(s) do recorte sem valor documentado ficaram fora da soma; o ranking é parcial e pode mudar quando o valor constar.` });
  if (descartados)
    lacunas.push({ status: "indisponivel", motivo: `${descartados} registro(s) descartado(s) por fonte/registro inválido.` });

  if (!porEmpresa.size) {
    return { ...base, status: "nao-calculado", ranking: [], contratosConsiderados: 0,
      contratosSemValor: semValor,
      lacunas: [...lacunas, { status: "nao-calculado",
        motivo: `Há contrato(s) de ${consulta.municipioNome}/${uf} em ${consulta.ano}, mas nenhum com valor documentado: ranking não calculado (lacuna, não zero).` }] };
  }

  const ordenado = [...porEmpresa.values()]
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
  const ranking: LinhaRanking[] = [];
  ordenado.forEach((e, i) => {
    const posicao = i > 0 && e.total === ordenado[i - 1].total ? ranking[i - 1].posicao : i + 1;
    const empate = (i > 0 && e.total === ordenado[i - 1].total) ||
      (i < ordenado.length - 1 && e.total === ordenado[i + 1].total);
    ranking.push({ posicao, empate, empresaNome: e.nome, totalContratos: e.total,
      quantidadeContratos: e.qtd, fontes: [...e.fontes.values()] });
  });

  return { ...base, status: "ok", ranking: ranking.slice(0, limite),
    contratosConsiderados: considerados, contratosSemValor: semValor, lacunas };
}

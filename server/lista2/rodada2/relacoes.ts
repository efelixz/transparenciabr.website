/**
 * Lista 2 · Rodada 2 · Item 6 — Rede de relações doador–empresa–contrato–político.
 *
 * Guardas (proximidade não é acusação):
 * - aresta SÓ existe com documento/fonte oficial ou documento público
 *   identificável (tipo, data e URL obrigatórios); notícia sozinha não sustenta;
 * - fundamento "proximidade", "nome parecido" ou "mesmo endereço" é recusado
 *   explicitamente — este módulo NÃO tem função de inferir aresta;
 * - linguagem neutra: descrição com termo acusatório é rejeitada, não editada;
 * - o aviso "relação não é acusação" acompanha toda saída (API e componente);
 * - identificador de pessoa física só como hash (cpf_hash) ou id oficial —
 *   CPF bruto é recusado.
 */
import { dataIsoValida, errosDaFonte, sustentaFatoOficial, type FonteDocumental } from "../../rodada2/fonte";

export const AVISO_RELACAO_NAO_E_ACUSACAO =
  "Uma relação registrada em documento (doação, contrato, vínculo societário) não é acusação de irregularidade. " +
  "Ela mostra apenas que o vínculo consta em uma fonte pública, com data e link para conferência.";

export type TipoNo = "doador" | "empresa" | "contrato" | "politico" | "orgao";

export interface NoRelacao {
  id: string;
  tipo: TipoNo;
  rotulo: string;
  /** Identificador verificado na fonte (nunca casado por nome parecido). */
  identificador?: { tipo: "cnpj" | "cpf_hash" | "id_tse" | "id_pncp" | "slug"; valor: string } | null;
}

export type TipoAresta =
  | "doacao_registrada"
  | "contrato_assinado"
  | "socio_registrado"
  | "representante_legal_registrado"
  | "vinculo_registrado"
  | "candidatura_registrada";

export const ROTULO_ARESTA: Record<TipoAresta, string> = {
  doacao_registrada: "doação registrada",
  contrato_assinado: "contrato assinado",
  socio_registrado: "sócio registrado",
  representante_legal_registrado: "representante legal registrado",
  vinculo_registrado: "vínculo registrado",
  candidatura_registrada: "candidatura registrada",
};

export interface ArestaRelacao {
  id: string;
  deId: string;
  paraId: string;
  tipo: TipoAresta;
  /** Data do fato no documento (AAAA-MM-DD). */
  data: string;
  fonte: FonteDocumental;
  /** Descrição factual e neutra do que o documento registra. */
  descricao: string;
  /** Só "documento" é aceito; os demais valores existem para serem recusados. */
  fundamento: "documento" | "proximidade" | "nome_parecido" | "mesmo_endereco";
}

const TERMOS_ACUSATORIOS = [
  "corrup", "propina", "esquema", "suspeit", "ilegal", "crimin", "lavagem",
  "favorecimento", "fraude", "desvio", "laranja", "caixa dois", "caixa 2",
];

export function errosDaAresta(
  aresta: Partial<ArestaRelacao> | null | undefined,
  nosPorId: Map<string, NoRelacao>,
): string[] {
  if (!aresta) return ["aresta ausente"];
  const erros: string[] = [];
  if (!aresta.id?.trim()) erros.push("id ausente");
  if (!aresta.deId || !nosPorId.has(aresta.deId)) erros.push("nó de origem inexistente nesta rede");
  if (!aresta.paraId || !nosPorId.has(aresta.paraId)) erros.push("nó de destino inexistente nesta rede");
  if (aresta.deId && aresta.deId === aresta.paraId) erros.push("aresta para o próprio nó não é relação");
  if (!aresta.tipo || !(aresta.tipo in ROTULO_ARESTA)) erros.push("tipo de relação ausente ou desconhecido");
  if (!dataIsoValida(aresta.data)) erros.push("data do fato deve ser AAAA-MM-DD válida");
  erros.push(...errosDaFonte(aresta.fonte, "fonte da relação"));
  if (aresta.fonte && !sustentaFatoOficial(aresta.fonte)) {
    erros.push("notícia sozinha não sustenta relação: exige documento oficial ou público identificável");
  }
  if (aresta.fundamento !== "documento") {
    erros.push(
      `fundamento "${aresta.fundamento ?? "ausente"}" recusado: relação só entra com documento; proximidade, nome parecido ou mesmo endereço não geram aresta`,
    );
  }
  const descricao = aresta.descricao?.trim() ?? "";
  if (!descricao) erros.push("descrição factual ausente");
  const minuscula = descricao.toLowerCase();
  const termo = TERMOS_ACUSATORIOS.find((t) => minuscula.includes(t));
  if (termo) erros.push(`descrição contém termo acusatório ("${termo}"): reescrever de forma neutra ou tratar como dossiê com revisão, não como relação`);
  return erros;
}

export function errosDoNo(no: Partial<NoRelacao> | null | undefined): string[] {
  if (!no) return ["nó ausente"];
  const erros: string[] = [];
  if (!no.id?.trim()) erros.push("id ausente");
  if (!no.rotulo?.trim()) erros.push("rótulo ausente");
  if (!no.tipo || !["doador", "empresa", "contrato", "politico", "orgao"].includes(no.tipo)) {
    erros.push("tipo de nó ausente ou desconhecido");
  }
  const ident = no.identificador;
  if (ident && (ident.tipo as string) === "cpf") erros.push("CPF bruto recusado: usar cpf_hash ou id oficial");
  if (ident && !ident.valor?.trim()) erros.push("identificador sem valor");
  return erros;
}

export interface RedeRelacoes {
  aviso: string;
  nos: NoRelacao[];
  arestas: ArestaRelacao[];
  /** Nós sem nenhuma aresta documentada: listados à parte, sem ligação inventada. */
  nosSemRelacaoDocumentada: NoRelacao[];
  rejeitadas: { id: string; motivos: string[] }[];
  /** Equivalente acessível ao grafo: uma frase neutra por aresta, com fonte. */
  listaAcessivel: { arestaId: string; texto: string; fonteNome: string; fonteUrl: string; data: string }[];
  lacuna: string | null;
}

export function montarRede(nos: NoRelacao[], arestas: ArestaRelacao[]): RedeRelacoes {
  const nosValidos = nos.filter((no) => errosDoNo(no).length === 0);
  const nosPorId = new Map(nosValidos.map((no) => [no.id, no]));
  const rejeitadas: RedeRelacoes["rejeitadas"] = [];
  const aceitas: ArestaRelacao[] = [];
  const vistos = new Set<string>();
  for (const aresta of arestas) {
    const motivos = errosDaAresta(aresta, nosPorId);
    const chave = `${aresta.deId}|${aresta.paraId}|${aresta.tipo}|${aresta.data}|${aresta.fonte?.url ?? ""}`;
    if (!motivos.length && vistos.has(chave)) motivos.push("aresta duplicada (mesmo documento já registrado)");
    if (motivos.length) {
      rejeitadas.push({ id: aresta.id ?? "(sem id)", motivos });
    } else {
      vistos.add(chave);
      aceitas.push(aresta);
    }
  }
  const ligados = new Set(aceitas.flatMap((a) => [a.deId, a.paraId]));
  return {
    aviso: AVISO_RELACAO_NAO_E_ACUSACAO,
    nos: nosValidos.filter((no) => ligados.has(no.id)),
    arestas: aceitas,
    nosSemRelacaoDocumentada: nosValidos.filter((no) => !ligados.has(no.id)),
    rejeitadas,
    listaAcessivel: aceitas.map((a) => ({
      arestaId: a.id,
      texto:
        `${nosPorId.get(a.deId)!.rotulo} — ${ROTULO_ARESTA[a.tipo]} em ${a.data} — ${nosPorId.get(a.paraId)!.rotulo}. ` +
        `${a.descricao}`,
      fonteNome: a.fonte.nome,
      fonteUrl: a.fonte.url,
      data: a.data,
    })),
    lacuna: aceitas.length
      ? null
      : "Nenhuma relação com documento nesta base. Ausência de aresta significa ausência de documento coletado, não prova de que não exista vínculo.",
  };
}

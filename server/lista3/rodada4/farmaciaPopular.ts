/**
 * Lista 3, item 17 — Farmácia Popular.
 *
 * Unidades credenciadas e medicamentos do programa só entram com fonte
 * oficial (Ministério da Saúde/gov.br, via server/rodada3/fonte.ts).
 * Nenhuma unidade/medicamento é semeado aqui.
 *
 * Estoque é o ponto crítico: disponibilidade SÓ aparece com dado datado
 * (`apuradoEm`) e fonte oficial. Sem apuração coletada, a resposta é
 * lacuna explícita — este módulo NUNCA promete que há remédio na unidade.
 * Apuração antiga é rotulada desatualizada, não apresentada como atual.
 * Unidade não coletada para a cidade ≠ "não existe unidade na cidade".
 */
import type { RequestHandler } from "express";
import {
  dataIsoValida,
  diasEntre,
  parseDataBr,
  parseNumeroBr,
  problemasDaFonte,
  textoLimpo,
  type FonteOficial,
  type Lacuna,
} from "../../rodada3/fonte";
import { hojeIso, linhasCsv } from "./csv";

/** Acima disso, apuração de estoque é rotulada desatualizada. */
export const ESTOQUE_DESATUALIZADO_DIAS = 7;

export type UnidadeFarmaciaPopular = {
  id: string;
  nome: string;
  codigoIbge: string;
  municipioNome: string;
  uf: string;
  /** Endereço como publicado oficialmente; ausente = não coletado. */
  enderecoPublicado?: string;
  bairro?: string;
  fonte: FonteOficial;
};

export type MedicamentoPrograma = {
  id: string;
  /** Princípio ativo/nome genérico como consta na lista oficial. */
  nome: string;
  apresentacao?: string;
  /** Condição/uso conforme a lista oficial (texto da fonte, sem interpretar). */
  condicaoNaFonte?: string;
  /** Vigência na lista oficial, quando a fonte declara. */
  vigenteDesde?: string;
  vigenteAte?: string;
  fonte: FonteOficial;
};

export type ApuracaoEstoque = {
  unidadeId: string;
  medicamentoId: string;
  /** Quantidade apurada, só quando a fonte publica número. */
  quantidade?: number;
  /** Disponibilidade apurada, só quando a fonte declara. */
  disponivel?: boolean;
  /** Data da apuração na fonte (ISO) — obrigatória, é o que autoriza exibir. */
  apuradoEm: string;
  fonte: FonteOficial;
};

export function validarUnidade(u: UnidadeFarmaciaPopular): string[] {
  const p = problemasDaFonte(u.fonte);
  if (!u.id?.trim()) p.push("unidade sem id");
  if (!u.nome?.trim()) p.push("unidade sem nome");
  if (!/^\d{7}$/.test(u.codigoIbge ?? "")) p.push("código IBGE deve ter 7 dígitos");
  if (!u.municipioNome?.trim()) p.push("unidade sem nome do município");
  if (!/^[A-Z]{2}$/.test(u.uf ?? "")) p.push("UF inválida");
  return p;
}

export function validarMedicamento(m: MedicamentoPrograma): string[] {
  const p = problemasDaFonte(m.fonte);
  if (!m.id?.trim()) p.push("medicamento sem id");
  if (!m.nome?.trim()) p.push("medicamento sem nome");
  if (m.vigenteDesde !== undefined && !dataIsoValida(m.vigenteDesde)) p.push("vigência inicial inválida");
  if (m.vigenteAte !== undefined && !dataIsoValida(m.vigenteAte)) p.push("vigência final inválida");
  if (m.vigenteDesde && m.vigenteAte && m.vigenteDesde > m.vigenteAte) {
    p.push("vigência do medicamento com início depois do fim");
  }
  return p;
}

export function validarEstoque(e: ApuracaoEstoque): string[] {
  const p = problemasDaFonte(e.fonte);
  if (!e.unidadeId?.trim()) p.push("estoque sem unidade");
  if (!e.medicamentoId?.trim()) p.push("estoque sem medicamento");
  if (!dataIsoValida(e.apuradoEm)) {
    p.push("estoque sem data de apuração ISO válida — sem data, disponibilidade não é exibida");
  }
  if (e.quantidade === undefined && e.disponivel === undefined) {
    p.push("estoque sem quantidade nem disponibilidade declarada na fonte");
  }
  if (e.quantidade !== undefined && (!Number.isFinite(e.quantidade) || e.quantidade < 0)) {
    p.push("quantidade de estoque inválida");
  }
  if (e.disponivel !== undefined && typeof e.disponivel !== "boolean") {
    p.push("disponibilidade deve ser booleana declarada na fonte");
  }
  return p;
}

export type EstoqueExibido = ApuracaoEstoque & {
  medicamentoNome: string;
  /** Idade da apuração em dias na data de referência. */
  apuradoHaDias: number;
  desatualizado: boolean;
  aviso: string;
};

export type FarmaciaPopularCidade = {
  recorte: { codigoIbge?: string; uf?: string };
  unidades: UnidadeFarmaciaPopular[];
  medicamentos: MedicamentoPrograma[];
  /** Apurações datadas por unidade; unidade sem apuração não aparece aqui. */
  estoquePorUnidade: Record<string, EstoqueExibido[]>;
  lacunas: Lacuna[];
  descartadosInvalidos: number;
  referenciaEm: string;
  nota: string;
};

export type DadosFarmaciaPopular = {
  unidades: UnidadeFarmaciaPopular[];
  medicamentos: MedicamentoPrograma[];
  estoques: ApuracaoEstoque[];
};

export function montarFarmaciaPopular(
  dados: DadosFarmaciaPopular,
  filtro: { codigoIbge?: string; uf?: string } = {},
  hoje: string = hojeIso(),
): FarmaciaPopularCidade {
  const unidadesValidas = dados.unidades.filter((u) => validarUnidade(u).length === 0);
  const medicamentosValidos = dados.medicamentos.filter((m) => validarMedicamento(m).length === 0);
  const estoquesValidos = dados.estoques.filter((e) => validarEstoque(e).length === 0);
  const descartadosInvalidos =
    dados.unidades.length - unidadesValidas.length +
    (dados.medicamentos.length - medicamentosValidos.length) +
    (dados.estoques.length - estoquesValidos.length);

  const unidades = unidadesValidas
    .filter(
      (u) =>
        (!filtro.codigoIbge || u.codigoIbge === filtro.codigoIbge) &&
        (!filtro.uf || u.uf === filtro.uf.toUpperCase()),
    )
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const idsUnidades = new Set(unidades.map((u) => u.id));
  const medicamentoPorId = new Map(medicamentosValidos.map((m) => [m.id, m]));

  const estoquePorUnidade: Record<string, EstoqueExibido[]> = {};
  for (const e of estoquesValidos) {
    if (!idsUnidades.has(e.unidadeId)) continue;
    const medicamento = medicamentoPorId.get(e.medicamentoId);
    if (!medicamento) continue; // estoque de medicamento fora da lista coletada não é exibido
    const idade = diasEntre(e.apuradoEm, hoje) ?? 0;
    const desatualizado = idade > ESTOQUE_DESATUALIZADO_DIAS;
    const exibido: EstoqueExibido = {
      ...e,
      medicamentoNome: medicamento.nome,
      apuradoHaDias: idade,
      desatualizado,
      aviso: desatualizado
        ? "Apuração antiga: não use como garantia de disponibilidade atual. Confirme na unidade antes de ir."
        : "Disponibilidade apurada na data indicada; pode ter mudado desde então. Confirme na unidade antes de ir.",
    };
    estoquePorUnidade[e.unidadeId] = [...(estoquePorUnidade[e.unidadeId] ?? []), exibido];
  }

  const lacunas: Lacuna[] = [];
  if (unidades.length === 0) {
    lacunas.push({
      status: "sem-dado",
      motivo:
        "Nenhuma unidade credenciada de fonte oficial foi coletada para este recorte ainda. Isso não significa que não exista unidade do Farmácia Popular na cidade.",
    });
  }
  if (medicamentosValidos.length === 0) {
    lacunas.push({
      status: "sem-dado",
      motivo: "A lista oficial de medicamentos do programa ainda não foi coletada aqui.",
    });
  }
  const unidadesSemEstoque = unidades.filter((u) => !estoquePorUnidade[u.id]?.length);
  if (unidadesSemEstoque.length > 0) {
    lacunas.push({
      status: "sem-dado",
      motivo: `Sem apuração de estoque datada e com fonte para ${unidadesSemEstoque.length} unidade(s) deste recorte: a disponibilidade de medicamentos nelas é desconhecida aqui — nunca presumida.`,
    });
  }

  return {
    recorte: filtro,
    unidades,
    medicamentos: medicamentosValidos.sort((a, b) => a.nome.localeCompare(b.nome)),
    estoquePorUnidade,
    lacunas,
    descartadosInvalidos,
    referenciaEm: hoje,
    nota: "Este site não promete disponibilidade de medicamento. Estoque só aparece com data de apuração e fonte oficial; na dúvida, confirme na unidade com receita e documento, conforme as regras do programa na fonte oficial.",
  };
}

/** CSV de unidades: id; nome; ibge; municipio; uf; endereco; bairro. */
export function parseUnidadesCsv(
  csv: string,
  fonte: FonteOficial,
): { unidades: UnidadeFarmaciaPopular[]; rejeitados: number } {
  const unidades: UnidadeFarmaciaPopular[] = [];
  let rejeitados = 0;
  for (const linha of linhasCsv(csv)) {
    const unidade: UnidadeFarmaciaPopular = {
      id: (linha.id ?? "").trim(),
      nome: textoLimpo(linha.nome) ?? "",
      codigoIbge: (linha.ibge ?? linha.codigo_ibge ?? "").trim(),
      municipioNome: textoLimpo(linha.municipio) ?? "",
      uf: (linha.uf ?? "").trim().toUpperCase(),
      ...(textoLimpo(linha.endereco) ? { enderecoPublicado: textoLimpo(linha.endereco)! } : {}),
      ...(textoLimpo(linha.bairro) ? { bairro: textoLimpo(linha.bairro)! } : {}),
      fonte,
    };
    if (validarUnidade(unidade).length === 0) unidades.push(unidade);
    else rejeitados += 1;
  }
  return { unidades, rejeitados };
}

/** CSV de medicamentos: id; nome; apresentacao; condicao; vigente_desde; vigente_ate. */
export function parseMedicamentosCsv(
  csv: string,
  fonte: FonteOficial,
): { medicamentos: MedicamentoPrograma[]; rejeitados: number } {
  const medicamentos: MedicamentoPrograma[] = [];
  let rejeitados = 0;
  for (const linha of linhasCsv(csv)) {
    const medicamento: MedicamentoPrograma = {
      id: (linha.id ?? "").trim(),
      nome: textoLimpo(linha.nome) ?? "",
      ...(textoLimpo(linha.apresentacao) ? { apresentacao: textoLimpo(linha.apresentacao)! } : {}),
      ...(textoLimpo(linha.condicao) ? { condicaoNaFonte: textoLimpo(linha.condicao)! } : {}),
      ...(linha.vigente_desde ? { vigenteDesde: parseDataBr(linha.vigente_desde) ?? "invalida" } : {}),
      ...(linha.vigente_ate ? { vigenteAte: parseDataBr(linha.vigente_ate) ?? "invalida" } : {}),
      fonte,
    };
    if (validarMedicamento(medicamento).length === 0) medicamentos.push(medicamento);
    else rejeitados += 1;
  }
  return { medicamentos, rejeitados };
}

/**
 * CSV de estoque: unidade_id; medicamento_id; quantidade; disponivel
 * (sim/nao); apurado_em. Sem apurado_em válido a linha é rejeitada —
 * disponibilidade sem data nunca entra.
 */
export function parseEstoqueCsv(
  csv: string,
  fonte: FonteOficial,
): { estoques: ApuracaoEstoque[]; rejeitados: number } {
  const estoques: ApuracaoEstoque[] = [];
  let rejeitados = 0;
  for (const linha of linhasCsv(csv)) {
    const quantidade = linha.quantidade ? parseNumeroBr(linha.quantidade) : null;
    const disponivelBruto = (linha.disponivel ?? "").toLowerCase();
    const estoque: ApuracaoEstoque = {
      unidadeId: (linha.unidade_id ?? "").trim(),
      medicamentoId: (linha.medicamento_id ?? "").trim(),
      ...(quantidade !== null ? { quantidade } : {}),
      ...(disponivelBruto === "sim" ? { disponivel: true } : disponivelBruto === "nao" || disponivelBruto === "não" ? { disponivel: false } : {}),
      apuradoEm: parseDataBr(linha.apurado_em) ?? "",
      fonte,
    };
    if (validarEstoque(estoque).length === 0) estoques.push(estoque);
    else rejeitados += 1;
  }
  return { estoques, rejeitados };
}

export function createFarmaciaPopularHandler(
  carregar: () => DadosFarmaciaPopular | Promise<DadosFarmaciaPopular>,
  hoje: () => string = () => hojeIso(),
): RequestHandler {
  return async (req, res, next) => {
    try {
      res.json(
        montarFarmaciaPopular(
          await carregar(),
          {
            codigoIbge: typeof req.query.ibge === "string" ? req.query.ibge : undefined,
            uf: typeof req.query.uf === "string" ? req.query.uf : undefined,
          },
          hoje(),
        ),
      );
    } catch (error) {
      next(error);
    }
  };
}

import type { RreoRow } from "../../fiscal/siconfi";
import { normalizarTexto, type Envelope } from "./tipos";

/**
 * Item 3 — Para onde vai seu imposto: despesa por FUNÇÃO de governo
 * (classificação funcional, Portaria MOG nº 42/1999) a partir do RREO
 * Anexo 02 do SICONFI/Tesouro Nacional, reusando o cliente existente
 * (server/fiscal/siconfi.ts: fetchRreo/buildRreoUrl com annex "RREO-Anexo 02").
 *
 * Fórmula exibida ao cidadão: de cada R$ 100 de despesa da coluna escolhida,
 * R$ X foram para a função F, onde X = 100 × valor(F) ÷ valor(total).
 * O total vem da linha de total do próprio anexo — NUNCA da soma das linhas
 * (função e subfunção coexistem e somar duplicaria). Sem linha de total ou
 * sem linhas de função: lacuna, sem percentual inventado.
 */
export const FUNCOES_GOVERNO = [
  "Legislativa", "Judiciária", "Essencial à Justiça", "Administração",
  "Defesa Nacional", "Segurança Pública", "Relações Exteriores",
  "Assistência Social", "Previdência Social", "Saúde", "Trabalho",
  "Educação", "Cultura", "Direitos da Cidadania", "Urbanismo",
  "Habitação", "Saneamento", "Gestão Ambiental", "Ciência e Tecnologia",
  "Agricultura", "Organização Agrária", "Indústria", "Comércio e Serviços",
  "Comunicações", "Energia", "Transporte", "Desporto e Lazer",
  "Encargos Especiais", "Reserva de Contingência",
] as const;

const FUNCOES_NORM = new Map(FUNCOES_GOVERNO.map((f) => [normalizarTexto(f), f]));

export interface FuncaoValor {
  funcao: string;
  valorCents: number;
  /** R$ de cada R$ 100; null quando o total não é positivo. */
  por100Reais: number | null;
  percentual: number | null;
}

export interface ImpostoDados {
  ano: number | null;
  ente: string | null;
  coluna: string;
  totalCents: number | null;
  formula: string;
  funcoes: FuncaoValor[];
}

export const FORMULA_POR_100 =
  "De cada R$ 100: 100 × (despesa da função na coluna) ÷ (despesa total na mesma coluna do RREO Anexo 02).";

export function resumirImpostoPorFuncao(
  linhas: RreoRow[],
  opcoes: { coluna: string; ente?: string | null; fonteUrl?: string | null },
): Envelope<ImpostoDados> {
  const lacunas: string[] = [];
  const daColuna = linhas.filter((l) => l.coluna === opcoes.coluna);
  const ano = daColuna[0]?.exercicio ?? linhas[0]?.exercicio ?? null;

  const linhaTotal = daColuna.find((l) => /total/i.test(l.conta) && l.valor !== null);
  const totalCents = linhaTotal ? Math.round(linhaTotal.valor! * 100) : null;
  if (totalCents === null)
    lacunas.push("Linha de total do RREO Anexo 02 ausente na coluna pedida; percentuais não são calculados (somar as linhas duplicaria função+subfunção).");

  const porFuncao = new Map<string, number>();
  let semValor = 0;
  for (const linha of daColuna) {
    const funcao = FUNCOES_NORM.get(normalizarTexto(linha.conta));
    if (!funcao) continue; // subfunções e demais linhas ficam fora
    if (linha.valor === null) { semValor++; continue; }
    // Se o anexo repetir a função (ex.: intra-orçamentária separada), soma só
    // linhas da MESMA função e declara isso na limitação.
    porFuncao.set(funcao, (porFuncao.get(funcao) ?? 0) + Math.round(linha.valor * 100));
  }
  if (semValor) lacunas.push(`${semValor} função(ões) sem valor na coluna; exibidas como lacuna, não como R$ 0.`);
  if (!porFuncao.size)
    lacunas.push("Nenhuma linha de função de governo encontrada no RREO Anexo 02 para a coluna pedida; verifique exercício/bimestre/ente.");

  const funcoes: FuncaoValor[] = [...porFuncao.entries()]
    .map(([funcao, valorCents]) => {
      const percentual =
        totalCents !== null && totalCents > 0 ? (valorCents / totalCents) * 100 : null;
      return { funcao, valorCents, percentual, por100Reais: percentual };
    })
    .sort((a, b) => b.valorCents - a.valorCents);

  return {
    status: funcoes.length && totalCents !== null && !lacunas.length ? "ok"
      : funcoes.length ? "parcial" : "lacuna",
    fonte: "Tesouro Nacional — SICONFI, RREO Anexo 02 (despesa por função/subfunção), dados declarados pelo ente",
    fonteUrl: opcoes.fonteUrl ?? "https://apidatalake.tesouro.gov.br/docs/siconfi/",
    periodo: ano ? `Exercício de ${ano}, coluna "${opcoes.coluna}"` : null,
    limitacoes: [
      "É a despesa do ente na coluna escolhida (ex.: liquidada até o bimestre), não 'o seu imposto' individual: receitas de todas as fontes financiam o orçamento.",
      "Dados declarados pelo próprio ente ao SICONFI; podem divergir de publicações locais e sofrer retificação.",
      "Linhas repetidas da mesma função no anexo são somadas entre si; subfunções não entram.",
    ],
    lacunas,
    dados: {
      ano, ente: opcoes.ente ?? null, coluna: opcoes.coluna,
      totalCents, formula: FORMULA_POR_100, funcoes,
    },
  };
}

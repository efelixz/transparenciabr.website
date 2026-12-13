import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Trava de acentuação dos textos visíveis ao cidadão.
 *
 * Prints do Jefferson mostraram títulos como "Doacoes", "Licitacoes",
 * "Votacoes", "Historico", "Analise de noticias e escandalos", "Camara" e
 * "Nao informada". Esta varredura lê as strings de UI (frases entre aspas,
 * títulos/rótulos e texto JSX) e reprova palavra portuguesa sem o acento
 * devido. Identificadores, rotas, enums, domínios, className e sinônimos
 * internos de busca (normalizados sem acento de propósito) ficam fora.
 */

const SEM_ACENTO = [
  "doacoes", "licitacoes", "votacoes", "votacao", "historico", "historica",
  "analise", "escandalo", "escandalos", "camara", "nao", "patrimonio",
  "politico", "politica", "politicos", "politicas", "presenca", "plenario",
  "filiacao", "partidaria", "investigacao", "investigacoes", "conexao",
  "conexoes", "noticia", "noticias", "orgao", "orgaos", "situacao", "numero",
  "dossie", "dossies", "informacao", "informacoes", "eleicao", "eleicoes",
  "orcamento", "saude", "educacao", "seguranca", "transparencia", "cidadao",
  "cidadaos", "regiao", "regioes", "salario", "salarios", "remuneracao",
  "declaracao", "instituicao", "instituicoes", "comissao", "comissoes",
  "sessao", "sessoes", "decisao", "decisoes", "prisao", "condenacao",
  "denuncia", "denuncias", "relatorio", "relatorios", "disponivel",
  "disponiveis", "integracao", "tambem", "apos", "atraves", "entao", "alem",
  "porem", "voce", "area", "areas", "serie", "inicio", "servico", "servicos",
  "exercicio", "beneficio", "beneficios", "periodo", "periodos", "ultimo",
  "ultima", "proximo", "proxima", "unico", "unica", "publico", "publica",
  "publicos", "publicas", "economico", "economica", "economicas", "juridico",
  "juridica", "juridicos", "tecnico", "tecnica", "evidencia", "evidencias",
  "sequencia", "inferencia", "automatica", "automatico", "confianca", "acao",
  "acoes", "gestao", "referencia", "referencias", "atuacao", "visivel",
  "possivel", "explicacao", "jornalisticas", "secao", "consolidacao",
  "materializacao", "societaria", "ocupacoes", "ocorrencias", "verificacao",
  "movimentacoes", "relacao", "avaliacao", "ruido", "opiniao", "titulo",
  "materia", "materias", "conexao", "rastreavel", "privilegios",
];

const PADRAO = new RegExp(`(?<![\\p{L}])(${SEM_ACENTO.join("|")})(?![\\p{L}])`, "giu");

function arquivos(dir: string, extensoes: string[]): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    const completo = path.join(dir, nome);
    if (statSync(completo).isDirectory()) {
      if (nome === "ui") continue; // primitivos shadcn, sem texto do cidadão
      saida.push(...arquivos(completo, extensoes));
    } else if (extensoes.some((ext) => nome.endsWith(ext)) && !nome.includes(".spec.")) {
      saida.push(completo);
    }
  }
  return saida;
}

function limpar(texto: string): string {
  return texto
    .replace(/\$\{[^{}]*\}/g, " ") // interpolações são identificadores
    .replace(/\$\{.*$/s, " ") // interpolação aninhada: resto é código
    .replace(/\/\S*/g, " ") // rotas e caminhos
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\b[\w-]+\.(leg|gov|jus|com|org|net)\.br\b/g, " ")
    .replace(/\b[\w-]+\.(com|org|net|br)\b/g, " ")
    // "publica" como verbo: "a fonte publica o subsídio", "nada publica sem revisão"
    .replace(/\bpublica\s+(o|a|os|as|um|uma|sem|que|lista|aquela|aquele)\b/gi, " ")
    .replace(/\bpost\s+publica\b/gi, " ")
    .replace(/\b(fonte|nada|inss|coaf|senado|câmara|governo|portal|site|órgão)\s+publica\b/gi, " ");
}

function candidatos(linha: string): string[] {
  const saida: string[] = [];
  for (const m of linha.matchAll(/"([^"\\]{2,})"|'([^'\\]{2,})'|`([^`\\]{2,})`/g)) {
    const texto = m[1] ?? m[2] ?? m[3] ?? "";
    const antes = linha.slice(0, m.index);
    // Pareamento de aspas através de código gera "strings" falsas
    // (ex.: useState(""); const [x...] ou { path: "/", titulo: "..." }).
    const pareceCodigo =
      /^[\s,}\])]/.test(texto) ||
      /\b(const|let|var|return|useState|useEffect)\b|=>|;|\w+:\s*$/.test(texto);
    if (texto.trim().includes(" ") && !pareceCodigo) saida.push(texto);
    else if (/(title|label|placeholder|aria-label|alt|heading|resumo|descricao|question|explanation)\s*[:=]\s*$/.test(antes)) {
      saida.push(texto);
    }
  }
  for (const m of linha.matchAll(/>([^<>{}]{3,})</g)) {
    // Texto JSX de verdade não tem sintaxe de código; "> ... <" em código
    // (comparações, generics, fechamento de expressão) fica fora.
    if (/[=();\[\]]/.test(m[1])) continue;
    saida.push(m[1]);
  }
  return saida;
}

const LINHA_INTERNA =
  /startsWith|includes\(|===|!==|normalize|import |from "|fetch\(|localStorage|sessionStorage|console\.|className|case |type \w+ =|interface /;

function varrer(arquivo: string): string[] {
  const achados: string[] = [];
  const linhas = readFileSync(arquivo, "utf8").split("\n");
  let emSinonimos = false;
  linhas.forEach((linha, indice) => {
    if (/THEME_SYNONYMS/.test(linha)) emSinonimos = true;
    if (emSinonimos) {
      if (/^\s*(\];|\};)/.test(linha)) emSinonimos = false;
      return; // sinônimos de busca são normalizados sem acento de propósito
    }
    if (LINHA_INTERNA.test(linha)) return;
    for (const candidato of candidatos(linha)) {
      const texto = limpar(candidato);
      // className do Tailwind e afins: só minúsculas com hífens/dois-pontos
      if (/^[a-z0-9\-_:/. ]+$/.test(texto.trim()) && /(flex|grid|text-|bg-|border|rounded|px-|py-|mt-|mb-|min-h|items-|justify-|font-|hover:|focus|space-|gap-|max-w|uppercase|tracking|leading|opacity|transition|shadow|overflow|cursor|block|hidden|relative|absolute|col-span|sm:|md:|lg:|xl:)/.test(texto)) {
        continue;
      }
      for (const hit of texto.matchAll(PADRAO)) {
        achados.push(
          `${path.relative(process.cwd(), arquivo)}:${indice + 1} "${hit[0]}" em: ${candidato.trim().slice(0, 120)}`,
        );
      }
    }
  });
  return achados;
}

describe("acentuação dos textos visíveis ao cidadão", () => {
  it("nenhuma string de UI com palavra portuguesa sem acento", () => {
    const alvos = [
      ...arquivos(path.resolve(process.cwd(), "client"), [".tsx"]),
      ...arquivos(path.resolve(process.cwd(), "shared"), [".ts"]),
      // Síntese que vira resumo/rótulo do perfil e respostas da API de casos:
      path.resolve(process.cwd(), "server/postgres/politicianDetailSynthesis.ts"),
      path.resolve(process.cwd(), "server/postgres/coreFieldConsolidation.ts"),
      path.resolve(process.cwd(), "server/routes/scandals.ts"),
      path.resolve(process.cwd(), "server/routes/scandalMonitoring.ts"),
      path.resolve(process.cwd(), "server/explore/exploreSearchService.ts"),
    ];
    const achados = alvos.flatMap(varrer);
    expect(achados, achados.join("\n")).toEqual([]);
  });
});

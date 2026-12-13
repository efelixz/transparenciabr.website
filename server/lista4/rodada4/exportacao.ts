/**
 * Lista 4, Rodada 4, item 18 — Exportar qualquer ficha em CSV e PDF.
 *
 * CSV seguro: RFC 4180 (aspas, CRLF), anti-injeção de fórmula (célula que
 * começa com = + - @ | % ou tab/CR ganha prefixo "'"), coluna sensível
 * recusa o export inteiro. PDF sem dependência nova: HTML imprimível local
 * (o navegador salva como PDF) — nenhuma lib foi adicionada.
 * Rodapé com fonte + data de coleta é obrigatório nos dois formatos;
 * export sem fonte oficial identificada é RECUSADO, não sai "sem fonte".
 */
import { problemasDaFonte, type FonteOficial } from "../../rodada3/fonte";

export type FichaExportavel = {
  titulo: string;
  colunas: string[];
  linhas: Array<Array<string | number | null>>;
  fonte: FonteOficial;
  /** Rótulo de estimativa quando algum número é estimado; ausente = fato da fonte. */
  rotuloEstimativa?: string;
};

export class ExportacaoRecusada extends Error {}

const COLUNAS_SENSIVEIS =
  /(^|_)(cpf|cnpj_pessoal|rg|documento|email|e_mail|senha|password|token|segredo|secret|hash|api_key|private|salt|telefone|celular|endereco|endereco_residencial|data_nascimento|nascimento|nome_mae|chave_pix)($|_)/i;

function validar(ficha: FichaExportavel): void {
  const problemas = problemasDaFonte(ficha.fonte);
  if (problemas.length > 0) {
    throw new ExportacaoRecusada(`export sem fonte oficial recusado: ${problemas.join("; ")}`);
  }
  if (!ficha.titulo?.trim()) throw new ExportacaoRecusada("export sem título recusado");
  if (!ficha.colunas?.length) throw new ExportacaoRecusada("export sem colunas recusado");
  for (const coluna of ficha.colunas) {
    const normalizada = coluna.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "_");
    if (COLUNAS_SENSIVEIS.test(normalizada)) {
      throw new ExportacaoRecusada(`coluna sensível "${coluna}" não pode ser exportada`);
    }
  }
  for (const linha of ficha.linhas) {
    if (linha.length !== ficha.colunas.length) {
      throw new ExportacaoRecusada("linha com número de células diferente das colunas");
    }
  }
}

/** Anti-injeção de fórmula de planilha (Excel/Sheets/LibreOffice). */
export function celulaSegura(valor: string | number | null): string {
  if (valor === null) return ""; // lacuna vazia no CSV; rodapé explica que vazio ≠ zero
  if (typeof valor === "number") return Number.isFinite(valor) ? String(valor) : "";
  const texto = valor.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "***.***.***-**");
  // = + - @ | % no início (mesmo após espaços/tabs/quebra) viram fórmula.
  if (/^[\s\uFEFF]*[=+\-@|%]/.test(texto)) return `'${texto}`;
  return texto;
}

function csvCampo(texto: string): string {
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function gerarCsv(ficha: FichaExportavel): string {
  validar(ficha);
  const linhas: string[] = [];
  linhas.push(ficha.colunas.map((c) => csvCampo(celulaSegura(c))).join(","));
  for (const linha of ficha.linhas) {
    linhas.push(linha.map((c) => csvCampo(celulaSegura(c))).join(","));
  }
  // Rodapé obrigatório: fonte + data de coleta viajam com o arquivo.
  linhas.push("");
  linhas.push(csvCampo(`Fonte: ${ficha.fonte.nome} — ${ficha.fonte.url}`));
  linhas.push(csvCampo(`Data de coleta: ${ficha.fonte.coletadoEm}`));
  if (ficha.fonte.atualizadoNaFonteEm) {
    linhas.push(csvCampo(`Atualização declarada na fonte: ${ficha.fonte.atualizadoNaFonteEm}`));
  }
  if (ficha.rotuloEstimativa) linhas.push(csvCampo(`Estimativa: ${ficha.rotuloEstimativa}`));
  linhas.push(csvCampo("Célula vazia significa sem dado na fonte (lacuna), nunca zero."));
  linhas.push(csvCampo(`Exportado de TransparênciaBR — ${ficha.titulo}`));
  return linhas.join("\r\n") + "\r\n";
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/**
 * HTML imprimível (Salvar como PDF no navegador). Sem script, sem recurso
 * externo: o arquivo é autossuficiente e o rodapé repete em cada página
 * impressa via tfoot/@media print.
 */
export function gerarHtmlImprimivel(ficha: FichaExportavel): string {
  validar(ficha);
  const cab = ficha.colunas.map((c) => `<th scope="col">${escaparHtml(c)}</th>`).join("");
  const corpo = ficha.linhas
    .map(
      (linha) =>
        `<tr>${linha
          .map((c) => `<td>${c === null ? '<span aria-label="sem dado na fonte">—</span>' : escaparHtml(String(c))}</td>`)
          .join("")}</tr>`,
    )
    .join("\n");
  const rodape =
    `Fonte: ${escaparHtml(ficha.fonte.nome)} — ${escaparHtml(ficha.fonte.url)} · ` +
    `Data de coleta: ${escaparHtml(ficha.fonte.coletadoEm)}` +
    (ficha.rotuloEstimativa ? ` · Estimativa: ${escaparHtml(ficha.rotuloEstimativa)}` : "") +
    " · Célula vazia/— significa sem dado na fonte (lacuna), nunca zero.";
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<title>${escaparHtml(ficha.titulo)} — TransparênciaBR</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 2rem; color: #111; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #999; padding: 0.4rem 0.6rem; text-align: left; }
  footer { margin-top: 1rem; font-size: 0.85rem; color: #333; }
  @media print { body { margin: 1cm; } tfoot { display: table-footer-group; } }
</style>
</head>
<body>
<main>
<h1>${escaparHtml(ficha.titulo)}</h1>
<table>
<thead><tr>${cab}</tr></thead>
<tbody>
${corpo}
</tbody>
<tfoot><tr><td colspan="${ficha.colunas.length}">${rodape}</td></tr></tfoot>
</table>
<footer>${rodape}</footer>
</main>
</body>
</html>
`;
}

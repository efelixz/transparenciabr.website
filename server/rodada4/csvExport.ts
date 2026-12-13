/**
 * Item 19 — Export CSV seguro.
 *
 * - Escape RFC 4180 (aspas duplicadas, campo entre aspas quando necessário).
 * - Anti CSV/formula injection: célula começando com = + - @ (ou tab/CR antes)
 *   recebe prefixo `'` para não executar como fórmula em planilha.
 * - Nunca vaza documento/hash sensível: colunas cujo nome casa com padrões
 *   sensíveis (cpf, documento, hash, senha, token, segredo...) são removidas
 *   mesmo se quem chama incluí-las por engano, e valores que parecem CPF
 *   são mascarados.
 * - Cabeçalho de citação opcional como linhas de comentário? NÃO: comentário
 *   quebra parser. A citação de fonte vai em coluna `fonte`/`fonte_url` de
 *   cada linha (quem chama fornece) e no header HTTP/documentação da API.
 */

const SENSITIVE_COLUMN =
  /(cpf|cnpj|documento|doc_|_doc|(^|_)rg($|_)|email|e_mail|telefone|celular|endereco|data_nascimento|nascimento|nome_mae|hash|senha|password|token|secret|segredo|api[_-]?key|private|salt|chave_pix)/i;
const CPF_LIKE = /^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/;
const CPF_FORMATTED = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;

export function isSensitiveColumn(name: string): boolean {
  return SENSITIVE_COLUMN.test(name);
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (CPF_LIKE.test(text.trim())) text = "***.***.***-**";
  // CPF formatado embutido em texto livre também não sai no export.
  text = text.replace(CPF_FORMATTED, "***.***.***-**");
  // Formula injection: neutraliza início perigoso (inclusive após
  // espaços, tabs, quebras de linha ou BOM, que a planilha pode ignorar).
  if (/^[\s\uFEFF]*[=+\-@|%]/.test(text)) text = `'${text}`;
  if (/[",\n\r;]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export interface CsvExportResult {
  csv: string;
  columns: string[];
  /** Colunas removidas por serem sensíveis (para log/auditoria, sem valores). */
  droppedColumns: string[];
  rowCount: number;
}

export function rowsToCsv(
  rows: Record<string, unknown>[],
  requestedColumns?: string[],
): CsvExportResult {
  const discovered = requestedColumns ?? [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const columns = discovered.filter((name) => !isSensitiveColumn(name));
  const droppedColumns = discovered.filter((name) => isSensitiveColumn(name));
  const lines = [columns.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(columns.map((column) => escapeCsvCell(row[column])).join(","));
  }
  // BOM para o Excel abrir UTF-8 (acentos) corretamente; CRLF por RFC 4180.
  return { csv: `\uFEFF${lines.join("\r\n")}\r\n`, columns, droppedColumns, rowCount: rows.length };
}

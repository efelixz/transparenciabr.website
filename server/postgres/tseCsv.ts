/** TSE semicolon-delimited records, including escaped quotes and quoted delimiters. */
export function splitTseCsvLine(line: string) {
  const fields: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { value += '"'; index++; }
      else quoted = !quoted;
    } else if (char === ";" && !quoted) { fields.push(value); value = ""; }
    else value += char;
  }
  fields.push(value);
  return fields;
}

export function parseTseMoney(value: string) {
  const cleaned = value.trim();
  if (!/^-?\d[\d.]*,\d{2}$/.test(cleaned)) return Number.NaN;
  return Number(cleaned.replace(/\./g, "").replace(",", "."));
}

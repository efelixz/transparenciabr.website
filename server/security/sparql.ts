/**
 * Escapa texto para literal de string SPARQL entre aspas duplas.
 * Nome com `"` ou `\` quebrava a consulta ao Wikidata e permitia montar
 * outra query (injeção SPARQL de leitura: foto/dado de outra pessoa).
 */
export function escapeSparqlStringLiteral(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
}

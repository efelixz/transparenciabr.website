/**
 * Escapa curingas de LIKE/ILIKE para a busca ser texto literal.
 * Uso: `WHERE nome ILIKE $1 ESCAPE '\'` com parâmetro `%${escapeLikePattern(q)}%`.
 * Sem isso, q="%" casa tudo e q="a_b" casa "acb" (enumeração/DoS leve e
 * resultado errado), mesmo com query parametrizada.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

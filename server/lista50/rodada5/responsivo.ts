/**
 * Lista 50, Rodada 5, item 48 — Responsivo visual documentado:
 * matriz estática de 7 larguras.
 *
 * Reaproveita a auditoria estática existente
 * (scripts/auditoria-responsiva-estatica.mjs: 320/360/390/768/1024/
 * 1280/1440, padrões de overflow/alvo/fonte/tabela) e acrescenta a
 * consolidação em matriz: por largura, quantos achados mordem ali e
 * quais tipos — o formato que a documentação e a UI consomem sem
 * reimplementar a varredura.
 *
 * LIMITE VISUAL DECLARADO: matriz estática não renderiza. Não mede
 * layout real, conteúdo dinâmico da API nem classe montada por
 * variável. Achado = risco a confirmar na matriz visual
 * (scripts/responsive-check.mjs); ausência de achado NÃO prova
 * ausência de overflow.
 */

export const LARGURAS_MATRIZ = [320, 360, 390, 768, 1024, 1280, 1440] as const;
export type LarguraMatriz = (typeof LARGURAS_MATRIZ)[number];

export const LIMITE_VISUAL_RESPONSIVO =
  "Matriz estática de código, sem renderização: não mede layout real nem conteúdo dinâmico. Confirmar na matriz visual com navegador antes de declarar responsivo verificado.";

export type AchadoResponsivo = {
  tipo: string;
  arquivo: string;
  linha: number;
  detalhe: string;
  /** Larguras da matriz em que o padrão morde; vazio = todas/geral. */
  larguras: number[];
};

export type LinhaMatrizResponsiva = {
  largura: LarguraMatriz;
  achados: number;
  porTipo: Record<string, number>;
  /** "sem-achado-estatico" nunca é "verificado visualmente". */
  estado: "com-achados" | "sem-achado-estatico";
};

export type MatrizResponsiva = {
  larguras: readonly number[];
  arquivosAuditados: number | null;
  totalAchados: number;
  linhas: LinhaMatrizResponsiva[];
  limite: string;
};

export function consolidarMatrizResponsiva(
  achados: readonly AchadoResponsivo[],
  arquivosAuditados: number | null = null,
): MatrizResponsiva {
  const linhas = LARGURAS_MATRIZ.map((largura) => {
    const daLargura = achados.filter(
      (a) => a.larguras.length === 0 || a.larguras.includes(largura),
    );
    const porTipo: Record<string, number> = {};
    for (const a of daLargura) porTipo[a.tipo] = (porTipo[a.tipo] ?? 0) + 1;
    return {
      largura,
      achados: daLargura.length,
      porTipo,
      estado: (daLargura.length > 0
        ? "com-achados"
        : "sem-achado-estatico") as LinhaMatrizResponsiva["estado"],
    };
  });
  return {
    larguras: LARGURAS_MATRIZ,
    arquivosAuditados,
    totalAchados: achados.length,
    linhas,
    limite: LIMITE_VISUAL_RESPONSIVO,
  };
}

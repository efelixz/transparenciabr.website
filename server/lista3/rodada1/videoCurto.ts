import {
  filtrarConteudosAprovados,
  type ConteudoAprovado,
  type ConteudoEntrada,
} from "./conteudo";
import { escaparXml, type Envelope } from "./tipos";

/**
 * Item 3 — Vídeo curto do dia.
 * Roteiro em cenas + card SVG vertical (1080×1920) animado e exportável
 * localmente, gerado só de notícia aprovada. A fonte aparece VISÍVEL na tela
 * (nome + domínio) e no roteiro. Sem título ou sem fonte, recusa em código.
 * Todo texto é escapado (XML/HTML) e o SVG não referencia nada externo
 * (sem script, sem imagem remota); animação respeita prefers-reduced-motion.
 */

export interface CenaVideoCurto {
  ordem: number;
  inicioSegundos: number;
  fimSegundos: number;
  textoNaTela: string;
  narracaoSugerida: string;
}

export interface VideoCurto {
  id: string;
  titulo: string;
  cidade: string | null;
  fonteNome: string;
  fonteUrl: string;
  fonteDominio: string;
  cenas: CenaVideoCurto[];
  /** Estimativa rotulada a partir das cenas; não é vídeo renderizado. */
  duracaoEstimadaSegundos: number;
  svg: string;
}

export interface VideoCurtoDados {
  video: VideoCurto | null;
}

function quebrarLinhas(texto: string, maxCaracteres: number, maxLinhas: number): string[] {
  const palavras = texto.split(/\s+/).filter(Boolean);
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of palavras) {
    if (atual && `${atual} ${palavra}`.length > maxCaracteres) {
      linhas.push(atual);
      atual = palavra;
      if (linhas.length === maxLinhas) break;
    } else {
      atual = atual ? `${atual} ${palavra}` : palavra;
    }
  }
  if (linhas.length < maxLinhas && atual) linhas.push(atual);
  const consumiuTudo = linhas.join(" ").split(/\s+/).length >= palavras.length;
  if (!consumiuTudo && linhas.length)
    linhas[linhas.length - 1] = `${linhas[linhas.length - 1].replace(/…?$/, "")}…`;
  return linhas;
}

export function gerarSvgVideoCurto(conteudo: ConteudoAprovado): string {
  const dominio = new URL(conteudo.fonteUrl).hostname;
  const tituloLinhas = quebrarLinhas(conteudo.titulo, 22, 5);
  const resumoLinhas = quebrarLinhas(conteudo.resumo, 34, 6);
  const tspans = (linhas: string[], x: number, y: number, altura: number) =>
    linhas
      .map(
        (linha, i) =>
          `<tspan x="${x}" y="${y + i * altura}">${escaparXml(linha)}</tspan>`,
      )
      .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920" role="img" aria-labelledby="tituloSvg descSvg">
  <title id="tituloSvg">${escaparXml(conteudo.titulo)}</title>
  <desc id="descSvg">${escaparXml(conteudo.resumo)} Fonte: ${escaparXml(conteudo.fonteNome)} (${escaparXml(dominio)}).</desc>
  <style>
    .cena { animation: surgir 0.8s ease-out both; }
    .cena2 { animation-delay: 0.4s; }
    .cena3 { animation-delay: 0.8s; }
    @keyframes surgir { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: translateY(0); } }
    @media (prefers-reduced-motion: reduce) { .cena { animation: none; } }
  </style>
  <rect width="1080" height="1920" fill="#0f2a1d"/>
  <g class="cena" font-family="Arial, Helvetica, sans-serif" fill="#ffffff">
    <text x="80" y="240" font-size="44" font-weight="bold" fill="#7ee2a8">${escaparXml(conteudo.cidade ? `Notícia aprovada · ${conteudo.cidade}` : "Notícia aprovada")}</text>
    <text font-size="76" font-weight="bold">${tspans(tituloLinhas, 80, 380, 92)}</text>
  </g>
  <g class="cena cena2" font-family="Arial, Helvetica, sans-serif" fill="#e8f5ec">
    <text font-size="46">${tspans(resumoLinhas, 80, 980, 62)}</text>
  </g>
  <g class="cena cena3" font-family="Arial, Helvetica, sans-serif">
    <rect x="60" y="1620" width="960" height="180" rx="24" fill="#ffffff"/>
    <text x="100" y="1700" font-size="40" fill="#0f2a1d">Fonte: ${escaparXml(conteudo.fonteNome)}</text>
    <text x="100" y="1760" font-size="36" fill="#33503f">${escaparXml(dominio)}</text>
  </g>
</svg>
`;
}

/**
 * Monta o vídeo curto a partir de UMA notícia aprovada. Recusa (lacuna) sem
 * título/fonte ou se a entrada não estiver aprovada — nunca completa o que falta.
 */
export function gerarVideoCurto(
  entrada: ConteudoEntrada | null | undefined,
): Envelope<VideoCurtoDados> {
  const lacuna = (motivo: string): Envelope<VideoCurtoDados> => ({
    status: "lacuna",
    fonte: "Notícia aprovada entregue pelo loader (modelo de entrada)",
    fonteUrl: null,
    periodo: null,
    limitacoes: ["Card SVG local; nenhum vídeo é publicado automaticamente."],
    lacunas: [motivo],
    dados: { video: null },
  });
  if (!entrada) return lacuna("Nenhuma notícia aprovada foi entregue pelo loader para o vídeo curto do dia.");
  const filtro = filtrarConteudosAprovados([entrada]);
  const conteudo = filtro.aprovados[0];
  if (!conteudo)
    return lacuna(
      entrada.status !== "aprovado"
        ? "Vídeo curto recusado: a notícia não está aprovada."
        : "Vídeo curto recusado: notícia aprovada sem título, resumo ou fonte (nome + URL https). Fonte visível é obrigatória.",
    );
  const dominio = new URL(conteudo.fonteUrl).hostname;
  const cenas: CenaVideoCurto[] = [
    {
      ordem: 1, inicioSegundos: 0, fimSegundos: 4,
      textoNaTela: conteudo.titulo,
      narracaoSugerida: conteudo.titulo,
    },
    {
      ordem: 2, inicioSegundos: 4, fimSegundos: 24,
      textoNaTela: conteudo.resumo,
      narracaoSugerida: conteudo.resumo,
    },
    {
      ordem: 3, inicioSegundos: 24, fimSegundos: 30,
      textoNaTela: `Fonte: ${conteudo.fonteNome} (${dominio})`,
      narracaoSugerida: `Fonte: ${conteudo.fonteNome}. Link na descrição.`,
    },
  ];
  return {
    status: "ok",
    fonte: conteudo.fonteNome,
    fonteUrl: conteudo.fonteUrl,
    periodo: conteudo.aprovadoEm,
    limitacoes: [
      "Roteiro e card SVG gerados localmente; renderizar/publicar o vídeo é etapa posterior, com aprovação.",
      "Duração é estimativa do roteiro em cenas, não vídeo medido.",
    ],
    lacunas: [],
    dados: {
      video: {
        id: `video-curto-${conteudo.id}`,
        titulo: conteudo.titulo,
        cidade: conteudo.cidade,
        fonteNome: conteudo.fonteNome,
        fonteUrl: conteudo.fonteUrl,
        fonteDominio: dominio,
        cenas,
        duracaoEstimadaSegundos: 30,
        svg: gerarSvgVideoCurto(conteudo),
      },
    },
  };
}

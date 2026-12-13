/**
 * Lista 3 · Rodada 3 · Item 13 — Processo em linguagem simples.
 *
 * Fonte: DataJud/CNJ ou tribunal (domínio .jus.br), via modelo/parser com
 * fetch injetado — nenhum endpoint é afirmado sem confirmação em staging.
 *
 * Guardas:
 * - segredo de justiça (nivelSigilo > 0 ou flag) = lacuna total: nenhum
 *   andamento, parte ou detalhe é exibido;
 * - CPF nunca é exibido (mascarado em qualquer texto); nome de parte só
 *   aparece se marcada como figura pública no exercício da função — caso
 *   contrário, iniciais; e-mail/telefone em texto também são mascarados;
 * - tradução do andamento é por regras (dicionário), rotulada como
 *   interpretação; movimento desconhecido mostra o texto oficial como
 *   publicado, sem inventar significado;
 * - glossário processual local complementa o glossário geral existente
 *   (client/components/lista2/rodada4/glossario.ts — precatório, inquérito,
 *   denúncia etc. já vivem lá e são reutilizados no componente).
 */
import { z } from "zod";
import { urlHttpValida, type FonteDocumental } from "../../rodada2/fonte";

export interface TermoProcessual {
  termo: string;
  definicao: string;
}

export const GLOSSARIO_PROCESSUAL: TermoProcessual[] = [
  { termo: "distribuição", definicao: "O processo foi sorteado/encaminhado para um juiz ou turma cuidar dele." },
  { termo: "conclusos", definicao: "O processo está na mesa do juiz, esperando uma decisão dele." },
  { termo: "intimação", definicao: "Aviso oficial para uma das partes saber de algo e, se for o caso, responder no prazo." },
  { termo: "citação", definicao: "Aviso oficial inicial para a pessoa/empresa processada saber do processo e poder se defender." },
  { termo: "liminar", definicao: "Decisão urgente e provisória, dada antes do fim do processo para evitar um dano imediato." },
  { termo: "tutela de urgência", definicao: "Proteção provisória e urgente pedida ao juiz antes da decisão final." },
  { termo: "sentença", definicao: "Decisão do juiz de primeira instância que encerra aquela etapa do processo." },
  { termo: "acórdão", definicao: "Decisão de um tribunal (vários juízes/desembargadores votando juntos)." },
  { termo: "recurso", definicao: "Pedido para uma instância superior rever uma decisão." },
  { termo: "trânsito em julgado", definicao: "Não cabe mais recurso: a decisão virou definitiva." },
  { termo: "audiência", definicao: "Reunião no fórum (ou por vídeo) com juiz e partes, para ouvir pessoas ou tentar acordo." },
  { termo: "arquivamento", definicao: "O processo foi guardado/encerrado naquela instância." },
  { termo: "precatório", definicao: "Dívida do poder público reconhecida pela Justiça em decisão definitiva, paga em fila própria." },
];

const TRADUCOES: Array<{ padrao: RegExp; simples: string }> = [
  { padrao: /distribui/i, simples: "O processo foi encaminhado para um juiz/turma responsável." },
  { padrao: /conclus/i, simples: "Está com o juiz, esperando uma decisão." },
  { padrao: /intima/i, simples: "Uma das partes foi avisada oficialmente de algo do processo." },
  { padrao: /cita[çc]/i, simples: "A parte processada foi avisada oficialmente para se defender." },
  { padrao: /audi[êe]ncia/i, simples: "Houve ou foi marcada uma audiência (reunião com o juiz e as partes)." },
  { padrao: /senten[çc]a|julgamento/i, simples: "Houve uma decisão que encerra esta etapa (cabe recurso, salvo se já for definitiva)." },
  { padrao: /ac[óo]rd[ãa]o/i, simples: "O tribunal decidiu em conjunto (acórdão)." },
  { padrao: /recurso|apela[çc]/i, simples: "Alguém pediu revisão da decisão a uma instância superior." },
  { padrao: /tr[âa]nsito em julgado/i, simples: "A decisão virou definitiva: não cabe mais recurso." },
  { padrao: /arquiv/i, simples: "O processo foi arquivado nesta instância." },
  { padrao: /liminar|tutela/i, simples: "Houve pedido ou decisão urgente e provisória." },
  { padrao: /juntada|peti[çc][ãa]o/i, simples: "Um documento/pedido novo foi anexado ao processo." },
];

export function mascararTextoPublico(texto: string): string {
  return texto
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "***.***.***-**")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "***@***")
    .replace(/\(?\b\d{2}\)?\s?9?\d{4}-?\d{4}\b/g, "(**) *****-****");
}

function iniciais(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((parte) => `${parte[0].toUpperCase()}.`)
    .join(" ");
}

/** Número CNJ NNNNNNN-DD.AAAA.J.TR.OOOO com dígito verificador (módulo 97). */
export function numeroCnjValido(numero: string): boolean {
  const match = /^(\d{7})-(\d{2})\.(\d{4})\.(\d)\.(\d{2})\.(\d{4})$/.exec(numero.trim());
  if (!match) return false;
  const [, sequencial, dv, ano, justica, tribunal, origem] = match;
  const base = BigInt(`${sequencial}${ano}${justica}${tribunal}${origem}`);
  const esperado = 98n - ((base * 100n) % 97n);
  return esperado === BigInt(dv);
}

const parteSchema = z.object({
  nome: z.string().min(1),
  tipo: z.string().optional(),
  figuraPublicaNoExercicio: z.boolean().optional(),
  // cpf pode vir na fonte, mas nunca é propagado para a saída.
  cpf: z.string().nullable().optional(),
});

const processoSchema = z.object({
  numeroProcesso: z.string().min(1),
  tribunal: z.string().min(1),
  classeNome: z.string().nullable().optional(),
  orgaoJulgadorNome: z.string().nullable().optional(),
  dataAjuizamento: z.string().nullable().optional(),
  nivelSigilo: z.number().int().min(0).default(0),
  segredoJustica: z.boolean().optional(),
  partes: z.array(parteSchema).default([]),
  movimentos: z
    .array(z.object({ nome: z.string().min(1), dataHora: z.string().min(1), complemento: z.string().nullable().optional() }))
    .default([]),
  fonte: z.object({
    nome: z.string().min(1),
    url: z.string().min(1),
    tipo: z.enum(["oficial", "documento_publico", "noticia"]),
    publicadoEm: z.string().nullable().optional(),
    coletadoEm: z.string().min(1),
  }),
});

export interface MovimentoTraduzido {
  dataHora: string;
  textoOficial: string;
  textoSimples: string;
  traduzidoPorRegra: boolean;
}

export function traduzirMovimento(nome: string, complemento?: string | null): Omit<MovimentoTraduzido, "dataHora"> {
  const textoOficial = mascararTextoPublico(complemento ? `${nome} — ${complemento}` : nome);
  const regra = TRADUCOES.find((item) => item.padrao.test(nome));
  return {
    textoOficial,
    textoSimples: regra
      ? regra.simples
      : "Sem tradução cadastrada para este andamento — vale o texto oficial como publicado ao lado.",
    traduzidoPorRegra: Boolean(regra),
  };
}

export function glossarioAplicavel(textos: string[]): TermoProcessual[] {
  const junto = textos.join(" ").toLowerCase();
  return GLOSSARIO_PROCESSUAL.filter((item) => junto.includes(item.termo));
}

/**
 * Converte o registro (formato canônico ou `_source` do DataJud) em resumo
 * público. Segredo de justiça retorna só a lacuna — nada do conteúdo vaza.
 */
export function resumirProcesso(value: unknown) {
  const bruto = (value as { _source?: unknown })?._source ?? value;
  const record = processoSchema.parse(bruto);
  if (!numeroCnjValido(record.numeroProcesso)) {
    throw new Error("Número de processo fora do padrão CNJ (com dígito verificador): registro descartado");
  }
  const host = (() => {
    try {
      return new URL(record.fonte.url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  if (record.fonte.tipo !== "oficial" || !urlHttpValida(record.fonte.url) || !host.endsWith(".jus.br")) {
    throw new Error("Processo sem fonte oficial do Judiciário (.jus.br) não é exibido");
  }
  const fonte: FonteDocumental = { ...record.fonte, publicadoEm: record.fonte.publicadoEm ?? null };
  if (record.nivelSigilo > 0 || record.segredoJustica) {
    return {
      numeroProcesso: record.numeroProcesso,
      tribunal: record.tribunal,
      segredoDeJustica: true as const,
      classeNome: null,
      orgaoJulgadorNome: null,
      dataAjuizamento: null,
      partes: [] as Array<{ rotulo: string; tipo: string | null }>,
      movimentos: [] as MovimentoTraduzido[],
      glossario: [] as TermoProcessual[],
      fonte,
      lacuna:
        "Processo sob segredo de justiça segundo a fonte oficial: andamento e partes não são públicos e não são exibidos aqui.",
      aviso: "Resumo em linguagem simples não é aconselhamento jurídico nem substitui o andamento oficial.",
    };
  }
  const movimentos: MovimentoTraduzido[] = record.movimentos
    .map((movimento) => ({ dataHora: movimento.dataHora, ...traduzirMovimento(movimento.nome, movimento.complemento) }))
    .sort((a, b) => Date.parse(b.dataHora) - Date.parse(a.dataHora));
  return {
    numeroProcesso: record.numeroProcesso,
    tribunal: record.tribunal,
    segredoDeJustica: false as const,
    classeNome: record.classeNome ?? null,
    orgaoJulgadorNome: record.orgaoJulgadorNome ?? null,
    dataAjuizamento: record.dataAjuizamento ?? null,
    partes: record.partes.map((parte) => ({
      rotulo: parte.figuraPublicaNoExercicio ? mascararTextoPublico(parte.nome) : iniciais(parte.nome),
      tipo: parte.tipo ?? null,
    })),
    movimentos,
    glossario: glossarioAplicavel(movimentos.map((m) => m.textoOficial)),
    fonte,
    lacuna: movimentos.length
      ? null
      : "Nenhum andamento público consta nesta coleta da fonte oficial. Ausência aqui não prova que o processo esteja parado.",
    aviso:
      "Tradução automática por regras, ao lado do texto oficial — não é a fonte nem aconselhamento jurídico. Nome de parte particular aparece só com iniciais; CPF nunca é exibido.",
  };
}

/** Loader DataJud/tribunal com fetch/URL injetados (confirmar endpoint em staging). */
export async function carregarProcesso(deps: {
  fetchJson: (url: string) => Promise<unknown>;
  url: string;
}) {
  return resumirProcesso(await deps.fetchJson(deps.url));
}

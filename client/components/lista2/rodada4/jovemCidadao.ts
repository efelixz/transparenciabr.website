/**
 * Lista 2, item 18 — Modo jovem cidadão: trilha de primeiro voto.
 *
 * Conteúdo neutro e em linguagem simples, reutilizando as rotas que o site
 * já tem (/politicos, /votacoes, /verificador, /radar-regional, /contratos,
 * /economia). Nenhum dado específico de eleição (data, prazo, local) é
 * afirmado aqui: isso muda a cada eleição e deve ser conferido no TSE —
 * a trilha diz isso explicitamente em vez de chutar.
 */

export type PassoTrilha = {
  id: string;
  titulo: string;
  /** Explicação curta, linguagem simples. */
  texto: string;
  /** Rota existente do site para praticar o passo (opcional). */
  rota?: { caminho: string; rotulo: string };
  /** Aviso honesto quando algo depende de fonte externa/atualização. */
  aviso?: string;
};

export const TRILHA_PRIMEIRO_VOTO: PassoTrilha[] = [
  {
    id: "quem-pode-votar",
    titulo: "1. Quem pode votar",
    texto:
      "O voto é obrigatório para quem tem de 18 a 70 anos e facultativo (você escolhe se quer) para quem tem 16 ou 17 anos, mais de 70 anos ou não sabe ler e escrever. Para votar, é preciso ter título de eleitor.",
    aviso: "Prazos para tirar ou regularizar o título mudam a cada eleição. Confira sempre no site oficial do TSE.",
  },
  {
    id: "quem-faz-o-que",
    titulo: "2. Quem faz o quê",
    texto:
      "Prefeito e vereadores cuidam da cidade (transporte local, posto de saúde, escola municipal). Governador e deputados estaduais cuidam do estado (polícia, hospitais estaduais, estradas estaduais). Presidente, deputados federais e senadores cuidam do país (impostos federais, leis nacionais, aposentadoria). Saber quem faz o quê ajuda a cobrar a pessoa certa.",
    rota: { caminho: "/radar-regional", rotulo: "Ver sua região no radar" },
  },
  {
    id: "o-que-cada-um-decide",
    titulo: "3. O que cada cargo decide de verdade",
    texto:
      "Quem faz leis (vereador, deputado, senador) propõe e vota regras e o orçamento. Quem executa (prefeito, governador, presidente) administra o dinheiro e os serviços dentro dessas leis. Promessa que depende de outro cargo ou de lei nova merece pergunta: \"como você vai fazer isso?\".",
    rota: { caminho: "/votacoes", rotulo: "Ver como as votações acontecem" },
  },
  {
    id: "conferir-candidato",
    titulo: "4. Como conferir um candidato",
    texto:
      "Procure a ficha da pessoa: cargo atual, partido, o que já votou, quanto gastou de verba pública e o que declarou de bens ao TSE. Compare o que ela diz com o que ela já fez — voto registrado e gasto publicado valem mais que discurso.",
    rota: { caminho: "/politicos", rotulo: "Buscar políticos e fichas" },
  },
  {
    id: "separar-fato",
    titulo: "5. Separar fato, notícia e acusação",
    texto:
      "Notícia não é prova. Investigação não é condenação. Condenação é decisão da Justiça após processo, e ainda pode caber recurso. Ao ler qualquer afirmação, pergunte: qual é a fonte? É documento oficial? Qual é a data? A pessoa respondeu?",
    rota: { caminho: "/verificador", rotulo: "Conferir uma afirmação no verificador" },
  },
  {
    id: "dinheiro-publico",
    titulo: "6. Seguir o dinheiro público",
    texto:
      "O governo compra e contrata com dinheiro de impostos. Contratos, gastos e indicadores econômicos são públicos: dá para conferir quanto custou, quem recebeu e o que foi entregue.",
    rota: { caminho: "/contratos", rotulo: "Ver contratos públicos" },
  },
  {
    id: "dia-da-votacao",
    titulo: "7. No dia da votação",
    texto:
      "Leve um documento oficial com foto. O voto é secreto: ninguém pode exigir que você mostre ou prove em quem votou. Se tiver dúvida na hora, peça ajuda aos mesários — eles não podem opinar sobre candidatos.",
    aviso: "Data, horário e local de votação são definidos pela Justiça Eleitoral a cada eleição. Confira os seus no TSE.",
  },
  {
    id: "depois-da-eleicao",
    titulo: "8. Depois da eleição, continue cobrando",
    texto:
      "Votar é o começo. Acompanhe votações, gastos e promessas de quem foi eleito — inclusive de quem você não escolheu, porque o mandato é para toda a população.",
    rota: { caminho: "/economia", rotulo: "Acompanhar a economia do país" },
  },
];

export function progressoTrilha(concluidos: ReadonlySet<string>): {
  concluidos: number;
  total: number;
  percentual: number;
  completa: boolean;
} {
  const validos = TRILHA_PRIMEIRO_VOTO.filter((passo) => concluidos.has(passo.id)).length;
  const total = TRILHA_PRIMEIRO_VOTO.length;
  return {
    concluidos: validos,
    total,
    percentual: total === 0 ? 0 : Math.round((validos / total) * 100),
    completa: validos === total && total > 0,
  };
}

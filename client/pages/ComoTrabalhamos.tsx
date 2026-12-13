import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "@/components/ui/card";
import { PRESUNCAO_INOCENCIA } from "@/lib/editorial";
import { COMO_TRABALHAMOS_FAQ } from "@shared/seo";

/**
 * Lista 5 · Rodada 3 (item 14) — metodologia em linguagem simples.
 * Contato: nenhum canal novo é inventado aqui. O único canal exibido é o
 * já publicado nos Termos de uso/Privacidade do próprio site (mesma regra
 * da página de correção); telefone e endereço não estão confirmados.
 */
export default function ComoTrabalhamos() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-3xl px-4 pb-16 pt-28 md:px-6">
        <h1 className="text-3xl font-bold md:text-4xl">Como trabalhamos</h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          O TransparênciaBR reúne dados públicos para você acompanhar quem decide, como vota e
          quanto custa. Esta página explica, sem juridiquês, de onde os dados vêm, o que cada
          rótulo significa e o que fazemos quando algo está errado ou faltando.
        </p>

        <Card className="mt-8 border-border/60 p-6">
          <h2 className="text-xl font-semibold">Fontes: fato oficial separado de notícia</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-muted-foreground">
            <li>
              <strong className="text-foreground">Fato</strong> vem de fonte oficial pública —
              Câmara dos Deputados, Senado Federal, TSE, IBGE, Banco Central, PNCP, Portal da
              Transparência, ANP, entre outras — e deve mostrar fonte, data e limitações.
            </li>
            <li>
              <strong className="text-foreground">Notícia de imprensa</strong> é uma camada
              separada e rotulada (“o que a imprensa noticiou”), com veículo, data e link. Ela
              nunca é somada aos valores oficiais nem vira fato por repetição: a mesma história
              copiada em vários sites conta como uma origem só.
            </li>
            <li>
              <strong className="text-foreground">Dado ausente não é zero.</strong> Zero só
              aparece quando a coleta respondeu e o resultado é zero de verdade. Campo vazio
              significa “ainda não coletado”, “a fonte não publica” ou “integração não
              publicada” — a{" "}
              <Link to="/cobertura" className="inline-flex min-h-11 items-center text-primary underline">
                página de cobertura
              </Link>{" "}
              mostra o estado de cada módulo.
            </li>
          </ul>

          <h2 className="mt-6 text-xl font-semibold">Monitoramento não é acusação</h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            Casos passam por estados editoriais distintos: <em>monitoramento</em> (descoberta a
            partir de notícias), <em>dossiê</em> (com documento vinculado), <em>investigação</em>,{" "}
            <em>julgamento</em> e <em>condenação registrada na fonte</em>. {PRESUNCAO_INOCENCIA}
          </p>

          <h2 className="mt-6 text-xl font-semibold">Gate editorial: nada publica sem revisão</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-muted-foreground">
            <li>
              Post do blog nasce rascunho, com resumo automático rotulado como automático, e só
              publica após revisão editorial registrada — revisor identificado e data. Sem
              revisor, nada publica.
            </li>
            <li>
              Dossiê só sai do monitoramento com documento primário, vínculo entre pessoa e
              documento, espaço para contraditório e segunda revisão. Sem isso, continua
              monitoramento.
            </li>
            <li>
              Número só aparece se estiver na fonte coletada e citado. Simulação é rotulada como
              simulação, com premissas visíveis; não é previsão nem dado oficial.
            </li>
            <li>
              O score separa completude da coleta de confirmação dos dados, sem somar as duas
              coisas numa nota só de “integridade”.
            </li>
          </ul>

          <h2 className="mt-6 text-xl font-semibold">Correções</h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            Encontrou dado errado, desatualizado ou sem fonte? A página de{" "}
            <Link to="/correcao" className="inline-flex min-h-11 items-center text-primary underline">
              correção e contestação
            </Link>{" "}
            explica o que enviar (link da página, o que está incorreto e o documento ou fonte
            oficial que comprova). Confirmado o erro, o dado é corrigido e a data de atualização
            do registro muda; se as fontes divergirem, as duas versões e suas datas devem ser
            exibidas.
          </p>

          <h2 className="mt-6 text-xl font-semibold">Contato</h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            O canal de contato publicado é o e-mail que consta nos{" "}
            <Link to="/termos" className="inline-flex min-h-11 items-center text-primary underline">
              Termos de uso
            </Link>
            ; para dados pessoais, vale o canal da{" "}
            <Link to="/privacidade" className="inline-flex min-h-11 items-center text-primary underline">
              Política de Privacidade
            </Link>
            . Lacuna nomeada: não publicamos telefone nem endereço postal porque esses canais não
            estão confirmados no site, e esta página não inventa um canal novo.
          </p>
        </Card>

        <section aria-labelledby="faq-titulo" className="mt-10">
          <h2 id="faq-titulo" className="text-2xl font-bold">Perguntas frequentes</h2>
          <div className="mt-4 space-y-4">
            {COMO_TRABALHAMOS_FAQ.map((item) => (
              <Card key={item.pergunta} className="border-border/60 p-6">
                <h3 className="text-lg font-semibold">{item.pergunta}</h3>
                <p className="mt-2 leading-7 text-muted-foreground">{item.resposta}</p>
              </Card>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

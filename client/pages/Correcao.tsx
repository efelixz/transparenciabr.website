import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { Card } from "@/components/ui/card";
import { PRESUNCAO_INOCENCIA } from "@/lib/editorial";

/**
 * Página de correção/contestação. Não inventa canal novo: o único contato
 * exibido é o já publicado nos Termos de uso do próprio site.
 */
export default function Correcao() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main id="main-content" className="mx-auto max-w-3xl px-4 pb-16 pt-24 md:px-6 md:pt-28">
        <h1 className="text-2xl font-bold sm:text-3xl md:text-4xl">Correção e contestação de dados</h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          Encontrou um dado errado, desatualizado ou sem fonte no TransparênciaBR? Você pode pedir
          correção ou contestar um registro. Enquanto o pedido é analisado, o registro continua
          identificado pelo seu status editorial (monitoramento, investigação, julgamento ou
          condenação registrada na fonte) — monitoramento nunca é acusação.
        </p>
        <p className="mt-3 leading-7 text-muted-foreground">{PRESUNCAO_INOCENCIA}</p>

        <Card className="mt-8 border-border/60 p-4 sm:p-6">
          <h2 className="text-xl font-semibold">O que enviar</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-muted-foreground">
            <li>Link da página do TransparênciaBR onde está o dado;</li>
            <li>Qual informação está incorreta ou incompleta e qual seria a correta;</li>
            <li>Documento ou fonte oficial que comprove a correção (link público, quando houver);</li>
            <li>Se você é a pessoa citada ou a representa, informe isso no pedido.</li>
          </ul>
          <h2 className="mt-6 text-xl font-semibold">Para onde enviar</h2>
          <p className="mt-3 leading-7 text-muted-foreground">
            Use o e-mail de contato publicado nos{" "}
            <Link to="/termos" className="py-1 text-primary underline underline-offset-4">
              Termos de uso
            </Link>
            . Não publicamos telefone nem endereço postal nesta página porque esses canais não
            estão confirmados no site.
          </p>
          <h2 className="mt-6 text-xl font-semibold">O que acontece depois</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-muted-foreground">
            <li>O pedido é conferido contra a fonte oficial indicada;</li>
            <li>Confirmado o erro, o dado é corrigido e a data de atualização do registro muda;</li>
            <li>Se houver divergência entre fontes, as duas versões e suas datas devem ser exibidas;</li>
            <li>Dados pessoais tratados pela plataforma seguem a{" "}
              <Link to="/privacidade" className="py-1 text-primary underline underline-offset-4">
                Política de Privacidade
              </Link>
              , incluindo o direito de correção previsto na LGPD.
            </li>
          </ul>
        </Card>
      </main>
    </div>
  );
}

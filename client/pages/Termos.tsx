import { Link } from "react-router-dom";
import Header from "@/components/Header";

const UPDATED_AT = "05 de abril de 2026";

export default function Termos() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28">
        <section className="mx-auto max-w-3xl px-4 py-12 md:px-6 md:py-16">
          {/* Título */}
          <div className="mb-10">
            <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Documento legal</div>
            <h1 className="mt-3 text-4xl font-bold tracking-tight">Termos de Uso</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Última atualização: <strong className="text-foreground">{UPDATED_AT}</strong>
            </p>
          </div>

          <div className="prose prose-invert max-w-none space-y-8 text-[15px] leading-7 text-foreground/90">

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">1. Aceitação dos Termos</h2>
              <p>
                Ao acessar ou utilizar a plataforma <strong>TRANSPARÊNCIABR</strong> ("Plataforma"), você concorda integralmente com estes Termos de Uso e com nossa{" "}
                <Link to="/privacidade" className="text-primary hover:underline">Política de Privacidade</Link>.
                Se você não concordar com qualquer disposição destes termos, não utilize a Plataforma.
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">2. Descrição do Serviço</h2>
              <p>
                A TRANSPARÊNCIABR é uma plataforma de transparência e controle social que agrega, processa e disponibiliza dados públicos sobre mandatários eletivos, votações legislativas, despesas públicas e escândalos de corrupção documentados, com base exclusiva em fontes oficiais verificáveis (Câmara dos Deputados, Senado Federal, TSE, Portal da Transparência).
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">3. Cadastro e Conta de Usuário</h2>
              <p>Para criar uma conta, o usuário deve:</p>
              <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
                <li>Fornecer informações verdadeiras, completas e atualizadas;</li>
                <li>Ser o titular do CPF informado — cada CPF permite somente um cadastro;</li>
                <li>Ter 16 (dezesseis) anos ou mais;</li>
                <li>Manter a confidencialidade de suas credenciais de acesso.</li>
              </ul>
              <p className="mt-3">
                O usuário é responsável por todas as atividades realizadas em sua conta. Em caso de uso não autorizado, notifique-nos imediatamente pelo e-mail de suporte.
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">4. Uso Permitido</h2>
              <p>Você pode utilizar a Plataforma para:</p>
              <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
                <li>Consultar informações públicas sobre políticos e votações;</li>
                <li>Acompanhar indicadores de transparência e risco;</li>
                <li>Compartilhar dados públicos com atribuição à fonte;</li>
                <li>Fins jornalísticos, acadêmicos e de pesquisa científica.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">5. Condutas Proibidas</h2>
              <p>É expressamente vedado ao usuário:</p>
              <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
                <li>Criar múltiplas contas ou usar CPF de terceiros para se cadastrar;</li>
                <li>Usar a Plataforma para fins ilegais ou que violem direitos de terceiros;</li>
                <li>Tentar obter acesso não autorizado a sistemas, bancos de dados ou contas de outros usuários;</li>
                <li>Realizar scraping automatizado sem autorização expressa por escrito;</li>
                <li>Publicar conteúdo falso, difamatório ou que incite violência ou preconceito;</li>
                <li>Reproduzir ou comercializar os dados da Plataforma sem autorização.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">6. Precisão e Limitação de Responsabilidade</h2>
              <p>
                As informações disponibiliadas na Plataforma provêm de fontes públicas oficiais. Embora nos esforcemos para garantir a precisão e atualidade dos dados, <strong>não garantimos</strong> que estejam livres de erros ou desatualizações. As análises, pontuações e indicadores de risco são ferramentas informativas e <strong>não constituem opinião jurídica, assessoria política ou julgamento definitivo</strong>.
              </p>
              <p className="mt-3">
                A TRANSPARÊNCIABR não se responsabiliza por decisões tomadas com base nas informações disponibilizadas na Plataforma.
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">7. Propriedade Intelectual</h2>
              <p>
                O design, o código-fonte, os algoritmos de pontuação, os logotipos e demais elementos criativos da Plataforma são de propriedade exclusiva da TRANSPARÊNCIABR ou de seus licenciantes. Os dados públicos são fornecidos nos termos da Lei de Acesso à Informação (Lei nº 12.527/2011).
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">8. Encerramento de Conta</h2>
              <p>
                Você pode solicitar o encerramento da sua conta a qualquer momento entrando em contato pelo e-mail de suporte. Reservamo-nos o direito de suspender ou encerrar contas que violem estes Termos, sem aviso prévio.
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">9. Alterações nestes Termos</h2>
              <p>
                Podemos atualizar estes Termos periodicamente. A data de última atualização será sempre exibida no topo deste documento. O uso continuado da Plataforma após as alterações constitui aceitação dos novos termos.
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">10. Legislação Aplicável</h2>
              <p>
                Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o foro da comarca de São Paulo/SP para dirimir quaisquer controvérsias decorrentes deste instrumento.
              </p>
            </section>

            <div className="mt-10 rounded-xl border border-border/50 bg-secondary/20 p-5 text-sm text-muted-foreground">
              Dúvidas? Entre em contato: <a href="mailto:contato@transparenciabr.com.br" className="text-primary hover:underline">contato@transparenciabr.com.br</a>
            </div>
          </div>

          <div className="mt-10 flex gap-4">
            <Link to="/privacidade" className="text-sm text-primary hover:underline">Ver Política de Privacidade →</Link>
            <Link to="/criar-conta" className="text-sm text-muted-foreground hover:text-foreground">Voltar ao Cadastro</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/30 bg-secondary/20 py-8 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <p>© {new Date().getFullYear()} TRANSPARÊNCIABR — O PODER DO CONTROLE SOCIAL.</p>
        </div>
      </footer>
    </div>
  );
}

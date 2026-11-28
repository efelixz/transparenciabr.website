import { Link } from "react-router-dom";
import Header from "@/components/Header";

const UPDATED_AT = "05 de abril de 2026";

export default function Privacidade() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="pt-24 md:pt-28">
        <section className="mx-auto max-w-3xl px-4 py-12 md:px-6 md:py-16">
          {/* Título */}
          <div className="mb-10">
            <div className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Documento legal</div>
            <h1 className="mt-3 text-4xl font-bold tracking-tight">Política de Privacidade</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Última atualização: <strong className="text-foreground">{UPDATED_AT}</strong>
            </p>
          </div>

          <div className="prose prose-invert max-w-none space-y-8 text-[15px] leading-7 text-foreground/90">

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">1. Sobre esta Política</h2>
              <p>
                Esta Política de Privacidade descreve como a <strong>TRANSPARÊNCIABR</strong> coleta, utiliza, armazena e protege os dados pessoais dos usuários da Plataforma, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">2. Dados que Coletamos</h2>
              <div className="space-y-4">
                <div>
                  <h3 className="mb-2 font-semibold text-foreground">2.1 Dados fornecidos pelo usuário no cadastro</h3>
                  <ul className="list-inside list-disc space-y-1 text-muted-foreground">
                    <li>Nome completo;</li>
                    <li>CPF (Cadastro de Pessoas Físicas);</li>
                    <li>Endereço de e-mail;</li>
                    <li>Data de nascimento;</li>
                    <li>Cidade e Estado de residência;</li>
                    <li>Senha (armazenada somente em formato hash criptografado — nunca em texto puro).</li>
                  </ul>
                </div>
                <div>
                  <h3 className="mb-2 font-semibold text-foreground">2.2 Dados coletados automaticamente</h3>
                  <ul className="list-inside list-disc space-y-1 text-muted-foreground">
                    <li>Endereço IP e dados de geolocalização aproximada;</li>
                    <li>Tipo e versão do navegador e sistema operacional;</li>
                    <li>Páginas visitadas e tempo de permanência;</li>
                    <li>Interações com a Plataforma (buscas, filtros, visualizações de perfil).</li>
                  </ul>
                </div>
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">3. Finalidade do Tratamento dos Dados</h2>
              <p>Tratamos seus dados pessoais para as seguintes finalidades:</p>
              <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
                <li><strong className="text-foreground">Autenticação e segurança:</strong> criar e gerenciar sua conta, prevenir fraudes e garantir que cada CPF corresponda a somente um cadastro;</li>
                <li><strong className="text-foreground">Personalização:</strong> exibir alertas, favoritos e conteúdos relevantes com base no seu perfil e localização;</li>
                <li><strong className="text-foreground">Comunicação:</strong> enviar confirmações de conta, notificações de alerta e avisos operacionais;</li>
                <li><strong className="text-foreground">Melhoria da Plataforma:</strong> analisar o uso agregado e anônimo para aprimorar funcionalidades;</li>
                <li><strong className="text-foreground">Cumprimento legal:</strong> atender obrigações legais e regulatórias aplicáveis.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">4. Base Legal para o Tratamento</h2>
              <p>O tratamento dos seus dados é realizado com base nas seguintes hipóteses previstas na LGPD (Art. 7º):</p>
              <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
                <li><strong className="text-foreground">Consentimento</strong> (Art. 7º, I): coletado no momento do cadastro, podendo ser revogado a qualquer momento;</li>
                <li><strong className="text-foreground">Execução de contrato</strong> (Art. 7º, V): para fornecer os serviços da Plataforma;</li>
                <li><strong className="text-foreground">Legítimo interesse</strong> (Art. 7º, IX): para segurança, prevenção de fraudes e melhoria do serviço;</li>
                <li><strong className="text-foreground">Cumprimento de obrigação legal</strong> (Art. 7º, II): quando exigido por autoridade competente.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">5. Compartilhamento de Dados</h2>
              <p>
                <strong>Não vendemos nem alugamos seus dados pessoais.</strong> Podemos compartilhar informações com terceiros apenas nas seguintes situações:
              </p>
              <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
                <li>Prestadores de serviço essenciais (hospedagem, envio de e-mails, autenticação OAuth com Google/Facebook), sob contratos de confidencialidade;</li>
                <li>Autoridades públicas, quando exigido por determinação judicial ou legal;</li>
                <li>Em caso de fusão, aquisição ou reestruturação societária, com aviso prévio aos usuários.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">6. Sobre o CPF</h2>
              <p>
                O CPF é coletado exclusivamente para <strong>verificação de unicidade de cadastro</strong> — garantindo que cada pessoa física mantenha somente uma conta na Plataforma. O CPF é pseudonimizado por hash criptográfico com segredo do servidor, nunca é exibido a outros usuários e não é utilizado para fins de pontuação de crédito ou qualquer análise financeira.
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">7. Segurança dos Dados</h2>
              <p>
                Adotamos medidas técnicas e administrativas para proteger seus dados contra acesso não autorizado, alteração, divulgação ou destruição, incluindo:
              </p>
              <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
                <li>Criptografia de dados sensíveis em repouso e em trânsito (HTTPS/TLS);</li>
                <li>Armazenamento de senhas em hash resistente a ataques de força bruta (scrypt);</li>
                <li>Controles de acesso baseados em função (RBAC);</li>
                <li>Auditorias periódicas de segurança.</li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">8. Retenção dos Dados</h2>
              <p>
                Seus dados pessoais são mantidos enquanto sua conta estiver ativa. Após o encerramento da conta, excluímos seus dados no prazo de 90 (noventa) dias, exceto quando sua retenção for exigida por obrigação legal.
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">9. Seus Direitos como Titular (LGPD)</h2>
              <p>Nos termos da LGPD, você tem direito a:</p>
              <ul className="mt-3 list-inside list-disc space-y-2 text-muted-foreground">
                <li><strong className="text-foreground">Confirmação e acesso</strong> — saber se tratamos seus dados e acessá-los;</li>
                <li><strong className="text-foreground">Correção</strong> — atualizar dados incompletos, inexatos ou desatualizados;</li>
                <li><strong className="text-foreground">Portabilidade</strong> — receber seus dados em formato estruturado e legível;</li>
                <li><strong className="text-foreground">Eliminação</strong> — solicitar a exclusão dos dados tratados com base em consentimento;</li>
                <li><strong className="text-foreground">Revogação do consentimento</strong> — a qualquer momento, sem prejuízo da licitude do tratamento anterior;</li>
                <li><strong className="text-foreground">Oposição</strong> — opor-se ao tratamento realizado com base em legítimo interesse.</li>
              </ul>
              <p className="mt-3">
                Para exercer seus direitos, entre em contato: <a href="mailto:privacidade@transparenciabr.com.br" className="text-primary hover:underline">privacidade@transparenciabr.com.br</a>
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">10. Cookies e Tecnologias Semelhantes</h2>
              <p>
                Utilizamos cookies estritamente necessários para funcionamento da sessão autenticada, além de cookies analíticos (anonimizados) para compreender o uso da Plataforma. Você pode desativar cookies analíticos nas configurações do seu navegador, sem prejuízo do uso das funcionalidades essenciais.
              </p>
            </section>

            <section>
              <h2 className="mb-3 text-xl font-semibold text-foreground">11. Alterações nesta Política</h2>
              <p>
                Esta Política pode ser atualizada periodicamente. Notificaremos os usuários por e-mail em caso de alterações relevantes. A data de última atualização é sempre exibida no topo deste documento.
              </p>
            </section>

            <div className="mt-10 rounded-xl border border-border/50 bg-secondary/20 p-5 text-sm text-muted-foreground">
              <strong className="text-foreground">Encarregado de Dados (DPO):</strong><br />
              <a href="mailto:privacidade@transparenciabr.com.br" className="text-primary hover:underline">privacidade@transparenciabr.com.br</a>
            </div>
          </div>

          <div className="mt-10 flex gap-4">
            <Link to="/termos" className="text-sm text-primary hover:underline">Ver Termos de Uso →</Link>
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

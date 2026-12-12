import type { CuratedScandalDossier } from "@shared/api";
import { PRESUNCAO_INOCENCIA_DOSSIE } from "../dossier/curatedDossierModel";

/**
 * Semente local de curadoria — NÃO está em produção e NÃO é servida por
 * /api/scandals. Nenhum dossiê aqui é "confirmado": todos aguardam revisão
 * dupla e o fechamento das lacunas listadas em cada registro.
 * Ver docs/DOSSIES_BANCO_MASTER_INSS.md (fontes, método e gaps).
 *
 * Coleta das fontes: 2026-12-12. Documento com `primario: false` é
 * repercussão/defesa via imprensa: serve para contraditório e para marcar
 * o que falta obter na fonte oficial, nunca para sustentar vínculo sozinho.
 */

const COLETA = "2026-12-12";
const CHECKLIST_PENDENTE = {
  autor: null,
  autorData: null,
  revisor: null,
  revisorData: null,
  itens: {
    documentoPrimarioConferido: false,
    vinculoPessoaDocumentoConferido: false,
    statusPorPessoaConferido: false,
    contraditorioRegistrado: false,
    presuncaoInocenciaVisivel: false,
    rotulosSemAcusacaoIndevida: false,
  },
};

export const CURATED_SCANDAL_DOSSIERS: CuratedScandalDossier[] = [
  {
    id: "banco-master-compliance-zero",
    titulo: "Banco Master / Operação Compliance Zero",
    tema: "banco master",
    reviewStatus: "aguardando_revisao_dupla",
    publicavelComoDossie: false,
    presuncaoInocencia: PRESUNCAO_INOCENCIA_DOSSIE,
    resumoDocumentado:
      "Em 18/11/2025 o Banco Central decretou a liquidação extrajudicial do " +
      "Banco Master S.A. (Ato do Presidente nº 1.369, DOU de 19/11/2025) e a PF " +
      "deflagrou a Operação Compliance Zero, iniciada em 2024 após requisição " +
      "do MPF, apurando, segundo a PF/MJSP, carteiras de crédito sem lastro " +
      "vendidas ao BRB. No STF (PET 15.556), prisão preventiva de Daniel " +
      "Vorcaro e outros investigados foi decretada em 04/03/2026 e mantida " +
      "pela 2ª Turma em 20/03/2026. Prisão preventiva e investigação não são " +
      "condenação; até esta curadoria não foi localizada denúncia da PGR " +
      "aceita nem julgamento. Indiciamento de 15 pessoas em out/2026 e a " +
      "devolução da relatoria a André Mendonça em 10/12/2026 constam só via " +
      "imprensa nesta semente — íntegras oficiais pendentes.",
    documentos: [
      {
        id: "master-dou-ato-1369",
        titulo: "Ato do Presidente do Banco Central nº 1.369, de 18/11/2025 — liquidação extrajudicial do Banco Master S.A. (DOU 19/11/2025, p. 278)",
        orgao: "Banco Central do Brasil / Diário Oficial da União",
        tipo: "ato_administrativo",
        data: "2025-11-18",
        url: "https://pesquisa.in.gov.br/imprensa/servlet/INPDFViewer?captchafield=firstAccess&data=19/11/2025&jornal=515&pagina=278",
        dataColeta: COLETA,
        sustenta:
          "Liquidação extrajudicial do Banco Master S.A. e, na mesma página, " +
          "RAET do Banco Master Múltiplo (Ato 1.370) e liquidações do Master " +
          "de Investimento (1.371) e da Master Corretora (1.373); liquidante nomeado.",
        naoProva: "Não prova crime de nenhuma pessoa; é ato administrativo de resolução bancária.",
        primario: true,
      },
      {
        id: "master-fgc-comunicado",
        titulo: "FGC — Comunicado ao mercado: pagamento de garantias da liquidação do Banco Master e outras instituições",
        orgao: "Fundo Garantidor de Créditos (FGC)",
        tipo: "comunicado_mercado",
        data: "2025-11-18",
        url: "https://www.fgc.org.br/documents/55449/55491/18112025_Release+Liquida%C3%A7%C3%A3o+Banco+Master.pdf/e115bbd9-4e43-f1bf-bc43-2bad18e28259?version=1.0&t=1764713474920&download=true",
        dataColeta: COLETA,
        sustenta:
          "Atos BC 1.369/1.371/1.372/1.373 publicados em 18/11/2025; estimativa " +
          "do FGC de 1,6 milhão de credores elegíveis e ~R$ 41 bilhões em garantias.",
        naoProva: "Estimativa do FGC na data; não é valor final de prejuízo nem prova de fraude.",
        primario: true,
      },
      {
        id: "master-mjsp-4a-fase",
        titulo: "MJSP/PF — Operação Compliance Zero, 4ª fase (com retrospectiva das fases 1–3)",
        orgao: "Ministério da Justiça e Segurança Pública / Polícia Federal",
        tipo: "nota_oficial",
        data: "2026-04-16",
        url: "https://www.gov.br/mj/pt-br/assuntos/noticias/operacao-compliance-zero-avanca-e-mira-corrupcao-no-alto-escalao-do-sistema-financeiro",
        dataColeta: COLETA,
        sustenta:
          "Investigação iniciada em 2024 após requisição do MPF; hipótese da PF " +
          "de carteiras sem lastro vendidas ao BRB; 1ª fase (nov/2025) com 25 " +
          "buscas, 7 prisões, bloqueio de R$ 1,3 bi e afastamento do então " +
          "presidente do BRB, Paulo Henrique Costa; 2ª fase (jan/2026) 42 buscas " +
          "e ~R$ 6 bi bloqueados; 3ª fase (mar/2026) 4 prisões e afastamento de " +
          "2 servidores do BC; 4ª fase com bloqueio de até R$ 22 bi.",
        naoProva: "Hipóteses e medidas cautelares da investigação; não é denúncia aceita nem condenação.",
        primario: true,
      },
      {
        id: "master-stf-prisao-2026-03-04",
        titulo: "STF — Ministro André Mendonça determina prisão preventiva de Daniel Vorcaro e outros investigados (PET 15.556)",
        orgao: "Supremo Tribunal Federal",
        tipo: "decisao_judicial",
        data: "2026-03-04",
        url: "https://noticias.stf.jus.br/postsnoticias/stf-atende-a-pedido-da-pf-e-determina-prisao-de-daniel-vorcaro-e-outros-investigados-por-supostas-fraudes-no-banco-master",
        dataColeta: COLETA,
        sustenta:
          "Prisão preventiva de Daniel Vorcaro, Fabiano Zettel e Marilson " +
          "Roseno da Silva (entre outros) por risco de interferência; cautelares " +
          "e afastamento de Paulo Sérgio Neves de Souza e Belinne Santana (BC).",
        naoProva: "Prisão preventiva é cautelar, não antecipação de pena nem condenação.",
        primario: true,
      },
      {
        id: "master-stf-2turma-2026-03-20",
        titulo: "STF — 2ª Turma mantém prisão de Daniel Vorcaro e outros investigados no caso Master (PET 15.556)",
        orgao: "Supremo Tribunal Federal",
        tipo: "decisao_judicial",
        data: "2026-03-20",
        url: "https://noticias.stf.jus.br/postsnoticias/2a-turma-do-stf-mantem-prisao-de-daniel-vorcaro-e-de-outros-investigados-no-caso-master/",
        dataColeta: COLETA,
        sustenta: "Referendo unânime, na 2ª Turma, da prisão preventiva decretada em 04/03/2026.",
        naoProva: "Manutenção de cautelar; mérito não julgado.",
        primario: true,
      },
      {
        id: "master-imprensa-indiciamento-2026-10",
        titulo: "Imprensa — PF teria indiciado Vorcaro e outras 14 pessoas no inquérito Master/BRB (28/10/2026)",
        orgao: "Imprensa (nota/relatório da PF não localizado nesta curadoria)",
        tipo: "outro_oficial",
        data: "2026-10-28",
        url: "https://candeia.app.br/noticias/sagas/45e738b4-8f32-48ee-8ceb-6af91833966e?pagina=1&frente=c9d7bde7-99f2-482f-8a3f-4ee45c4ebf51",
        dataColeta: COLETA,
        sustenta: "Apenas que a imprensa noticiou indiciamentos; serve como pista de curadoria.",
        naoProva: "Não sustenta status de indiciado sem a nota/relatório oficial da PF.",
        primario: false,
      },
    ],
    pessoas: [
      {
        nome: "Daniel Vorcaro",
        tipo: "pessoa",
        papelDocumentado: "Ex-controlador do Banco Master; investigado na Compliance Zero, prisão preventiva decretada pelo STF em 04/03/2026 e mantida pela 2ª Turma.",
        status: "investigado",
        statusData: "2026-03-04",
        documentIds: ["master-stf-prisao-2026-03-04", "master-stf-2turma-2026-03-20"],
        observacao: "Indiciamento noticiado em out/2026 aguarda documento oficial; sem denúncia/julgamento localizados nesta curadoria.",
      },
      {
        nome: "Fabiano Zettel",
        tipo: "pessoa",
        papelDocumentado: "Investigado; prisão preventiva decretada pelo STF em 04/03/2026.",
        status: "investigado",
        statusData: "2026-03-04",
        documentIds: ["master-stf-prisao-2026-03-04"],
      },
      {
        nome: "Marilson Roseno da Silva",
        tipo: "pessoa",
        papelDocumentado: "Policial federal aposentado; investigado, prisão preventiva decretada pelo STF em 04/03/2026.",
        status: "investigado",
        statusData: "2026-03-04",
        documentIds: ["master-stf-prisao-2026-03-04"],
      },
      {
        nome: "Paulo Sérgio Neves de Souza",
        tipo: "pessoa",
        papelDocumentado: "Servidor do Banco Central; cautelares e afastamento determinados pelo STF em 04/03/2026.",
        status: "investigado",
        statusData: "2026-03-04",
        documentIds: ["master-stf-prisao-2026-03-04"],
      },
      {
        nome: "Belinne Santana",
        tipo: "pessoa",
        papelDocumentado: "Servidor do Banco Central (grafia do STF); cautelares e afastamento determinados em 04/03/2026.",
        status: "investigado",
        statusData: "2026-03-04",
        documentIds: ["master-stf-prisao-2026-03-04"],
      },
      {
        nome: "Paulo Henrique Costa",
        tipo: "pessoa",
        papelDocumentado: "Então presidente do BRB; afastado na 1ª fase da operação (nov/2025), segundo MJSP/PF.",
        status: "investigado",
        statusData: "2025-11-18",
        documentIds: ["master-mjsp-4a-fase"],
        observacao: "Prisão em abr/2026 consta só via imprensa nesta semente; obter decisão/nota oficial.",
      },
      {
        nome: "Banco Master S.A.",
        tipo: "empresa",
        papelDocumentado: "Instituição em liquidação extrajudicial decretada pelo Banco Central em 18/11/2025.",
        status: "nao_informado",
        statusData: "2025-11-18",
        documentIds: ["master-dou-ato-1369", "master-fgc-comunicado"],
      },
      {
        nome: "Banco de Brasília (BRB)",
        tipo: "empresa",
        papelDocumentado: "Instituição que, segundo a PF/MJSP, comprou carteiras de crédito do Master sob investigação; tentativa de aquisição do Master não se consumou.",
        status: "citado",
        documentIds: ["master-mjsp-4a-fase"],
        observacao: "BRB se declarou instituição afetada/potencialmente lesada (via imprensa); não rotular como acusada sem documento.",
      },
    ],
    linhaDoTempo: [
      { data: "2025-11-18", titulo: "Liquidação extrajudicial do Banco Master e 1ª fase da Compliance Zero", descricao: "BC decreta a liquidação (Ato 1.369); PF cumpre 25 buscas e 7 prisões, com bloqueio de R$ 1,3 bi e afastamento do presidente do BRB, segundo MJSP/PF.", documentId: "master-dou-ato-1369" },
      { data: "2026-03-04", titulo: "STF decreta prisão preventiva de Vorcaro e outros investigados", descricao: "Decisão do relator André Mendonça na PET 15.556, a pedido da PF. Cautelar, sem julgamento de mérito.", documentId: "master-stf-prisao-2026-03-04" },
      { data: "2026-03-20", titulo: "2ª Turma do STF mantém as prisões preventivas", descricao: "Referendo unânime da decisão de 04/03/2026.", documentId: "master-stf-2turma-2026-03-20" },
      { data: "2026-04-16", titulo: "4ª fase da Compliance Zero", descricao: "MJSP/PF: 2 prisões preventivas, 7 buscas e bloqueio de até R$ 22 bi, com foco em corrupção de gestores e lavagem.", documentId: "master-mjsp-4a-fase" },
      { data: "2026-10-28", titulo: "Indiciamentos noticiados pela imprensa — documento oficial pendente", descricao: "Imprensa noticiou indiciamento de 15 pessoas no inquérito Master/BRB. Sem nota/relatório da PF nesta curadoria, o status das pessoas não foi promovido a indiciado.", documentId: "master-imprensa-indiciamento-2026-10" },
    ],
    contraditorio: [
      {
        referenteA: "Daniel Vorcaro",
        tipo: "resposta_defesa",
        texto: "Defesa nega fraude, contesta fundamentos e duração da prisão preventiva, afirma que ele nunca respondeu a processo criminal e pede respeito à presunção de inocência (notas/entrevista reproduzidas pela imprensa em nov/2026).",
        data: "2026-11-30",
        fonteUrl: "https://conjur.com.br/2026-nov-30/daniel-vorcaro-nao-cometeu-fraude-e-master-quitara-dividas-diz-advogado/",
        viaImprensa: true,
      },
      {
        referenteA: "Banco de Brasília (BRB)",
        tipo: "nota_oficial_do_citado",
        texto: "BRB afirmou considerar-se instituição afetada e potencialmente lesada pelas operações investigadas e que adota medidas de preservação de direitos (nota reproduzida pela imprensa).",
        data: "2026-11-01",
        fonteUrl: "https://ipamtimbiras.ma.gov.br/noticia/0c3603ce33e663c85ffb2c00e41f01e8",
        viaImprensa: true,
      },
      { referenteA: "Fabiano Zettel", tipo: "sem_resposta_registrada", texto: "Contraditório ainda não levantado nesta curadoria; procurar defesa antes de publicar.", data: COLETA },
      { referenteA: "Marilson Roseno da Silva", tipo: "sem_resposta_registrada", texto: "Contraditório ainda não levantado nesta curadoria; procurar defesa antes de publicar.", data: COLETA },
      { referenteA: "Paulo Sérgio Neves de Souza", tipo: "sem_resposta_registrada", texto: "Contraditório ainda não levantado nesta curadoria; procurar defesa/BC antes de publicar.", data: COLETA },
      { referenteA: "Belinne Santana", tipo: "sem_resposta_registrada", texto: "Contraditório ainda não levantado nesta curadoria; procurar defesa/BC antes de publicar.", data: COLETA },
      { referenteA: "Paulo Henrique Costa", tipo: "sem_resposta_registrada", texto: "Contraditório ainda não levantado nesta curadoria; procurar defesa/BRB antes de publicar.", data: COLETA },
    ],
    lacunas: [
      "Nota oficial da PF da 1ª fase (18/11/2025) e das fases 5+ não localizada nesta coleta; retrospectiva do MJSP cobre até a 4ª fase.",
      "Indeferimento pelo BC da aquisição do Master pelo BRB (03/09/2025) só via imprensa/comunicado do BRB não obtido; fora da linha do tempo até obter documento.",
      "Indiciamento de 15 pessoas (out/2026) e devolução da relatoria a André Mendonça (10/12/2026, PET 16.704/15.556) só via imprensa; obter nota da PF e decisão do STF.",
      "Ministro/autoridade citados em manchetes e mensagens vazadas NÃO entram como envolvidos sem documento primário que sustente vínculo e status.",
      "Contraditório de Zettel, Marilson, servidores do BC e Paulo Henrique Costa não levantado.",
      "Revisão dupla pendente (quem é o segundo revisor — decisão de Jefferson).",
    ],
    revisao: CHECKLIST_PENDENTE,
    ultimaCuradoria: COLETA,
  },
  {
    id: "inss-sem-desconto",
    titulo: "INSS — descontos associativos não autorizados / Operação Sem Desconto",
    tema: "inss",
    reviewStatus: "aguardando_revisao_dupla",
    publicavelComoDossie: false,
    presuncaoInocencia: PRESUNCAO_INOCENCIA_DOSSIE,
    resumoDocumentado:
      "PF e CGU deflagraram a Operação Sem Desconto em 23/04/2025: segundo a " +
      "PF, entidades cobraram valor estimado de R$ 6,3 bilhões em mensalidades " +
      "associativas entre 2019 e 2024 (parte sem autorização, segundo a " +
      "investigação); auditoria da CGU ouviu 1.273 beneficiários e 97,6% " +
      "disseram não ter autorizado o desconto. O INSS suspendeu os ACTs em " +
      "25/04/2025 e o STF homologou em 03/07/2025 acordo de ressarcimento " +
      "administrativo. Em nov/2025 o STF decretou prisão preventiva do " +
      "ex-presidente do INSS Alessandro Stefanutto e outros investigados. A " +
      "CPMI do INSS encerrou em 28/03/2026 sem relatório final aprovado " +
      "(19x12, via imprensa). A primeira denúncia da PGR (20 pessoas, " +
      "04/12/2026) consta só via imprensa nesta semente — íntegra pendente; " +
      "denúncia não é condenação e ainda depende de recebimento pelo STF.",
    documentos: [
      {
        id: "inss-pf-sem-desconto-2025-04-23",
        titulo: "PF/CGU — Operação Sem Desconto: descontos irregulares em benefícios do INSS",
        orgao: "Polícia Federal / Controladoria-Geral da União",
        tipo: "nota_oficial",
        data: "2025-04-23",
        url: "https://www.gov.br/pf/pt-br/assuntos/noticias/2025/04/pf-e-cgu-investigam-descontos-irregulares-em-beneficios-do-inss",
        dataColeta: COLETA,
        sustenta:
          "211 buscas, 6 prisões temporárias, sequestro de bens >R$ 1 bi, 6 " +
          "servidores afastados; estimativa PF de R$ 6,3 bi cobrados por " +
          "entidades entre 2019 e 2024; crimes sob investigação listados.",
        naoProva: "Estimativa e hipótese investigativa; não prova culpa de pessoa específica.",
        primario: true,
      },
      {
        id: "inss-cgu-relatorio-2025-04-23",
        titulo: "CGU — Relatório indica que 97,6% dos aposentados/pensionistas entrevistados não autorizaram descontos",
        orgao: "Controladoria-Geral da União",
        tipo: "relatorio_auditoria",
        data: "2025-04-23",
        url: "https://www.gov.br/cgu/pt-br/assuntos/noticias/2025/04/relatorio-da-cgu-indica-que-97-6-de-aposentados-e-pensionistas-do-inss-entrevistados-nao-autorizaram-descontos-de-associacoes-na-folha-de-pagamento",
        dataColeta: COLETA,
        sustenta:
          "Auditoria CGU: 1.273 beneficiários entrevistados (17/04–04/07/2024), " +
          "1.242 (97,6%) sem autorização do desconto; recomendações ao INSS.",
        naoProva: "Amostra de auditoria; não é o total de vítimas nem imputação individual.",
        primario: true,
      },
      {
        id: "inss-acts-suspensos-2025-04-25",
        titulo: "INSS — Acordos de cooperação suspensos e descontos serão devolvidos",
        orgao: "Instituto Nacional do Seguro Social",
        tipo: "nota_oficial",
        data: "2025-04-25",
        url: "https://www.gov.br/inss/pt-br/noticias/noticias/acordos-de-cooperacao-sao-suspensos-e-descontos-serao-devolvidos",
        dataColeta: COLETA,
        sustenta: "Suspensão de todos os ACTs vigentes e devolução do desconto de abril/2025 na folha seguinte.",
        naoProva: "Medida administrativa; não define responsabilidade penal.",
        primario: true,
      },
      {
        id: "inss-stf-acordo-2025-07-03",
        titulo: "INSS/AGU — STF homologa acordo para ressarcimento de aposentados e pensionistas",
        orgao: "INSS / Advocacia-Geral da União (homologação STF)",
        tipo: "acordo_homologado",
        data: "2025-07-03",
        url: "https://www.gov.br/inss/pt-br/stf-homologa-acordo-para-ressarcimento-de-aposentados-e-pensionistas-do-inss",
        dataColeta: COLETA,
        sustenta:
          "Acordo interinstitucional (AGU, INSS, Previdência, DPU, MPF, CFOAB) " +
          "homologado pelo STF para ressarcir descontos indevidos de mar/2020 a mar/2025.",
        naoProva: "Ressarcimento administrativo não é condenação de nenhuma pessoa/entidade.",
        primario: true,
      },
      {
        id: "inss-stf-prisao-2025-11-13",
        titulo: "STF — Prisão preventiva de investigados por fraudes contra aposentados do INSS (PET 14.716 e PET 14.788)",
        orgao: "Supremo Tribunal Federal",
        tipo: "decisao_judicial",
        data: "2025-11-13",
        url: "https://noticias.stf.jus.br/postsnoticias/a-pedido-da-pf-stf-determina-prisao-preventiva-de-investigados-por-fraudes-contra-aposentados-do-inss/",
        dataColeta: COLETA,
        sustenta:
          "Prisão preventiva de Alessandro Stefanutto e outras 9 pessoas; " +
          "Antônio Carlos Camilo Antunes e Carlos Roberto Ferreira Lopes " +
          "(Conafer) entre os alvos; tornozeleira para José Carlos de Oliveira; " +
          "monitoramento de Euclydes Petterson rejeitado; segundo a PF, Conafer " +
          "recebeu >R$ 708 milhões do INSS.",
        naoProva: "Cautelares em investigação; data da decisão conforme cobertura da operação — conferir íntegra PET 14.716/14.788.",
        primario: true,
      },
      {
        id: "inss-agu-ressarcimento-2026",
        titulo: "AGU — Acordo de devolução de descontos do INSS: >5 milhões de adesões e R$ 3,67 bilhões devolvidos",
        orgao: "Advocacia-Geral da União",
        tipo: "nota_oficial",
        data: "2026-12-03",
        url: "https://www.gov.br/agu/pt-br/comunicacao/noticias/acordo-mediado-pela-agu-para-devolucao-de-descontos-do-inss-vence-premio-innovare",
        dataColeta: COLETA,
        sustenta: "Balanço AGU do ressarcimento administrativo (adesões e valor devolvido até a publicação).",
        naoProva: "Não mede prejuízo total nem responsabilidade individual; data exata conferir na página.",
        primario: true,
      },
      {
        id: "inss-imprensa-denuncia-pgr-2026-12-04",
        titulo: "Imprensa — PGR apresenta primeira denúncia da Sem Desconto contra 20 pessoas (04/12/2026)",
        orgao: "Imprensa (íntegra da denúncia da PGR não localizada nesta curadoria)",
        tipo: "outro_oficial",
        data: "2026-12-04",
        url: "https://timesbrasil.com.br/brasil/pgr-denuncia-ex-presidente-do-inss-ex-ministro-e-outros-18-suspeitos-por-desvio-de-mais-de-r-735-milhoes-de-aposentados/",
        dataColeta: COLETA,
        sustenta: "Apenas que a imprensa noticiou a denúncia e as defesas; pista de curadoria e contraditório.",
        naoProva: "Não substitui a peça da PGR; status denunciado aguarda documento primário.",
        primario: false,
      },
      {
        id: "inss-imprensa-cpmi-encerramento-2026-03-28",
        titulo: "Imprensa/Agência Câmara reproduzida — CPMI do INSS encerra sem relatório final aprovado (19x12)",
        orgao: "Imprensa (página oficial da CPMI no Senado localizada, sem o ato de encerramento nesta coleta)",
        tipo: "documento_parlamentar",
        data: "2026-03-28",
        url: "https://sudesteempauta.com.br/tag/cpmi/",
        dataColeta: COLETA,
        sustenta: "Encerramento noticiado da CPMI instalada em 20/08/2025, sem relatório final aprovado.",
        naoProva: "Relatório rejeitado não é conclusão oficial da CPMI; pedidos de indiciamento dele não viram status de ninguém.",
        primario: false,
      },
    ],
    pessoas: [
      {
        nome: "Alessandro Stefanutto",
        tipo: "pessoa",
        papelDocumentado: "Ex-presidente do INSS; prisão preventiva decretada pelo STF em nov/2025; denunciado pela PGR em 04/12/2026 segundo a imprensa (íntegra pendente).",
        status: "denunciado",
        statusData: "2026-12-04",
        documentIds: ["inss-stf-prisao-2025-11-13"],
        observacao: "Gate bloqueia: falta a peça da denúncia (documento primário tipo denuncia).",
      },
      {
        nome: "Antônio Carlos Camilo Antunes",
        tipo: "pessoa",
        papelDocumentado: "Apontado pelo STF/PF como operador financeiro e um dos líderes do grupo investigado; já preso preventivamente por outros fatos em nov/2025.",
        status: "investigado",
        statusData: "2025-11-13",
        documentIds: ["inss-stf-prisao-2025-11-13"],
        observacao: "Indiciamentos e não inclusão na 1ª denúncia constam só via imprensa nesta semente.",
      },
      {
        nome: "Carlos Roberto Ferreira Lopes",
        tipo: "pessoa",
        papelDocumentado: "Presidente da Conafer; alvo de prisão preventiva no STF em nov/2025; denunciado em 04/12/2026 segundo a imprensa.",
        status: "denunciado",
        statusData: "2026-12-04",
        documentIds: ["inss-stf-prisao-2025-11-13"],
        observacao: "Gate bloqueia: falta a peça da denúncia.",
      },
      {
        nome: "José Carlos de Oliveira",
        tipo: "pessoa",
        papelDocumentado: "Ex-presidente do INSS e ex-ministro do Trabalho e Previdência; tornozeleira determinada pelo STF em nov/2025; denunciado segundo a imprensa.",
        status: "denunciado",
        statusData: "2026-12-04",
        documentIds: ["inss-stf-prisao-2025-11-13"],
        observacao: "Gate bloqueia: falta a peça da denúncia. Grafia do nome varia (Oliveira) entre fontes.",
      },
      {
        nome: "Euclydes Pettersen",
        tipo: "pessoa",
        papelDocumentado: "Deputado federal; STF rejeitou monitoramento eletrônico em nov/2025 (grafia Petterson no STF); denunciado segundo a imprensa.",
        status: "denunciado",
        statusData: "2026-12-04",
        documentIds: ["inss-stf-prisao-2025-11-13"],
        observacao: "Gate bloqueia: falta a peça da denúncia; confirmar grafia oficial do nome.",
      },
      {
        nome: "Conafer",
        tipo: "empresa",
        papelDocumentado: "Confederação com ACT com o INSS; segundo a PF citada pelo STF, recebeu >R$ 708 milhões do INSS no período investigado.",
        status: "investigado",
        statusData: "2025-11-13",
        documentIds: ["inss-stf-prisao-2025-11-13"],
      },
    ],
    linhaDoTempo: [
      { data: "2025-04-23", titulo: "Operação Sem Desconto (PF/CGU)", descricao: "211 buscas, 6 prisões temporárias e afastamento de 6 servidores; CGU divulga auditoria com 97,6% de não autorização entre entrevistados.", documentId: "inss-pf-sem-desconto-2025-04-23" },
      { data: "2025-04-25", titulo: "INSS suspende ACTs", descricao: "Todos os acordos de cooperação vigentes suspensos e devolução do desconto de abril anunciada.", documentId: "inss-acts-suspensos-2025-04-25" },
      { data: "2025-07-03", titulo: "STF homologa acordo de ressarcimento", descricao: "Acordo AGU/INSS/MPF/DPU/CFOAB para devolução administrativa dos descontos de mar/2020 a mar/2025.", documentId: "inss-stf-acordo-2025-07-03" },
      { data: "2025-11-13", titulo: "STF decreta prisões preventivas, incluindo ex-presidente do INSS", descricao: "Cautelares na PET 14.716/14.788; prisão preventiva não é condenação.", documentId: "inss-stf-prisao-2025-11-13" },
      { data: "2026-03-28", titulo: "CPMI do INSS encerra sem relatório final aprovado (via imprensa)", descricao: "Relatório do relator rejeitado por 19x12 segundo cobertura reproduzindo a Agência Câmara; ato oficial pendente nesta curadoria.", documentId: "inss-imprensa-cpmi-encerramento-2026-03-28" },
      { data: "2026-12-04", titulo: "Primeira denúncia da PGR noticiada (20 pessoas) — íntegra pendente", descricao: "Denúncia é acusação formal ainda dependente de recebimento pelo STF; ninguém foi condenado.", documentId: "inss-imprensa-denuncia-pgr-2026-12-04" },
    ],
    contraditorio: [
      {
        referenteA: "Alessandro Stefanutto",
        tipo: "resposta_defesa",
        texto: "Defesa afirma que provará a inocência, que o único ato funcional atribuído é parecer jurídico de 2017 (como procurador, antes do período investigado) e que a denúncia não descreve ato dele como presidente em favor da Conafer (nota reproduzida pela imprensa).",
        data: "2026-12-04",
        fonteUrl: "https://timesbrasil.com.br/brasil/pgr-denuncia-ex-presidente-do-inss-ex-ministro-e-outros-18-suspeitos-por-desvio-de-mais-de-r-735-milhoes-de-aposentados/",
        viaImprensa: true,
      },
      {
        referenteA: "Euclydes Pettersen",
        tipo: "resposta_defesa",
        texto: "Parlamentar afirmou em nota ser inocente e não ter contribuído para nenhuma fraude (via imprensa).",
        data: "2026-12-04",
        fonteUrl: "https://www.webradiojm.com.br/noticias/pgr-apresenta-primeira-denuncia-contra-20-acusados-de-participarem-do-esquema-de-descontos-ilegais-no-inss",
        viaImprensa: true,
      },
      { referenteA: "Antônio Carlos Camilo Antunes", tipo: "sem_resposta_registrada", texto: "Contraditório ainda não levantado nesta curadoria; procurar defesa antes de publicar.", data: COLETA },
      { referenteA: "Carlos Roberto Ferreira Lopes", tipo: "sem_resposta_registrada", texto: "Contraditório ainda não levantado nesta curadoria; procurar defesa/Conafer antes de publicar.", data: COLETA },
      { referenteA: "José Carlos de Oliveira", tipo: "sem_resposta_registrada", texto: "Contraditório ainda não levantado nesta curadoria; procurar defesa antes de publicar.", data: COLETA },
      { referenteA: "Conafer", tipo: "sem_resposta_registrada", texto: "Posição oficial da entidade ainda não levantada nesta curadoria.", data: COLETA },
    ],
    lacunas: [
      "Íntegra da denúncia da PGR de 04/12/2026 (20 denunciados) não localizada em fonte oficial nesta coleta; sem ela, status denunciado não passa no gate.",
      "Relatórios finais/indiciamentos da PF (Conafer jul/2026, Contag ago/2026, via imprensa) sem documento oficial nesta semente.",
      "Ato oficial de instalação/encerramento da CPMI e destino do material (MPF/STF) a confirmar na página da comissão no Senado.",
      "Separar, por entidade, desconto indevido reconhecido administrativamente (ressarcimento) de fraude penal imputada a pessoas.",
      "Contraditório de Antunes, Lopes, José Carlos de Oliveira e Conafer não levantado.",
      "Revisão dupla pendente (quem é o segundo revisor — decisão de Jefferson).",
    ],
    revisao: CHECKLIST_PENDENTE,
    ultimaCuradoria: COLETA,
  },
  {
    id: "mensalao-ap470-historico",
    titulo: "Mensalão — Ação Penal 470 (histórico)",
    tema: "mensalao",
    reviewStatus: "historico_em_curadoria",
    publicavelComoDossie: false,
    presuncaoInocencia: PRESUNCAO_INOCENCIA_DOSSIE,
    resumoDocumentado:
      "Julgamento da AP 470 no STF concluído em 17/12/2012 após 53 sessões " +
      "plenárias, com condenações e absolvições por réu e por imputação. " +
      "Registro histórico: status final é por pessoa (condenação, absolvição, " +
      "prescrição/extinção e alterações em embargos infringentes em 2014), " +
      "nunca um rótulo único para o caso inteiro. Tabela por pessoa ainda " +
      "não curada nesta semente.",
    documentos: [
      {
        id: "mensalao-stf-conclusao-2012",
        titulo: "STF — Conclusão do julgamento da AP 470 após 53 sessões plenárias",
        orgao: "Supremo Tribunal Federal",
        tipo: "nota_oficial",
        data: "2012-12-17",
        url: "https://noticias.stf.jus.br/postsnoticias/stf-conclui-julgamento-da-ap-470-apos-53-sessoes-plenarias/",
        dataColeta: COLETA,
        sustenta: "Encerramento do julgamento da AP 470 em 17/12/2012.",
        naoProva: "Não lista, nesta nota, o resultado por réu/imputação; exige acórdão e decisões posteriores.",
        primario: true,
      },
      {
        id: "mensalao-stf-cronologia-ap470",
        titulo: "STF — Cronologia da tramitação da AP 470 (INQ 2.245 → AP 470)",
        orgao: "Supremo Tribunal Federal",
        tipo: "nota_oficial",
        data: "2012-08-02",
        url: "https://noticias.stf.jus.br/postsnoticias/ap-470-confira-a-cronologia-da-tramitacao-do-processo/",
        dataColeta: COLETA,
        sustenta: "Marcos processuais: INQ 2.245 (2005), instauração da AP 470 (12/11/2007) e início do julgamento (02/08/2012).",
        naoProva: "Cronologia processual; não substitui o acórdão por réu.",
        primario: true,
      },
    ],
    pessoas: [
      {
        nome: "José Dirceu",
        tipo: "pessoa",
        papelDocumentado: "Réu na AP 470; resultado por imputação a vincular ao acórdão e aos embargos de 2014 antes de publicar status final.",
        status: "condenado",
        documentIds: ["mensalao-stf-conclusao-2012"],
        observacao: "Exemplar do gate: nota oficial não basta para status condenado; falta decisão judicial/acórdão vinculado por pessoa.",
      },
    ],
    linhaDoTempo: [
      { data: "2007-11-12", titulo: "Instauração da Ação Penal 470", descricao: "INQ 2.245 convertido em AP 470 após publicação do acórdão de recebimento da denúncia.", documentId: "mensalao-stf-cronologia-ap470" },
      { data: "2012-12-17", titulo: "STF conclui julgamento da AP 470", descricao: "53 sessões plenárias; condenações e absolvições variam por réu e imputação.", documentId: "mensalao-stf-conclusao-2012" },
    ],
    contraditorio: [
      { referenteA: "José Dirceu", tipo: "sem_resposta_registrada", texto: "Defesa histórica não levantada nesta curadoria; registrar posição da defesa e alterações de 2014 antes de publicar.", data: COLETA },
    ],
    lacunas: [
      "Acórdão da AP 470 (íntegra STF) e embargos infringentes de 2014 a vincular por réu/imputação.",
      "Tabela completa por pessoa (condenado/absolvido/prescrito/extinto) não curada; não publicar lista parcial como se fosse o caso inteiro.",
      "Revisão dupla pendente.",
    ],
    revisao: CHECKLIST_PENDENTE,
    ultimaCuradoria: COLETA,
  },
  {
    id: "lava-jato-petrolao-historico",
    titulo: "Lava Jato / Petrolão (histórico)",
    tema: "lava jato",
    reviewStatus: "historico_em_curadoria",
    publicavelComoDossie: false,
    presuncaoInocencia: PRESUNCAO_INOCENCIA_DOSSIE,
    resumoDocumentado:
      "Não é um caso único: são centenas de processos com resultados " +
      "distintos — condenações mantidas, absolvições, arquivamentos, " +
      "prescrições e anulações. Exemplo documentado nesta semente: em " +
      "08/03/2021 o STF declarou a incompetência da 13ª Vara Federal de " +
      "Curitiba nas ações contra Luiz Inácio Lula da Silva, anulando as " +
      "condenações nelas proferidas; o Plenário confirmou em 14/04/2021 " +
      "(8x3). Acusação anulada não pode ser reapresentada como fato. " +
      "Qualquer dossiê exige status final por pessoa e por processo.",
    documentos: [
      {
        id: "lava-stf-anulacao-lula-2021-03-08",
        titulo: "STF — Fachin anula condenações de Lula e manda ações penais para a Justiça Federal do DF (HC 193.726)",
        orgao: "Supremo Tribunal Federal",
        tipo: "decisao_judicial",
        data: "2021-03-08",
        url: "https://portal.stf.jus.br/noticias/verNoticiaDetalhe.asp?idConteudo=461870",
        dataColeta: COLETA,
        sustenta:
          "Incompetência da 13ª Vara de Curitiba nas 4 ações listadas e " +
          "anulação das decisões/condenações nelas proferidas, por falta de " +
          "relação direta com desvios da Petrobras.",
        naoProva: "Não julga mérito nem apaga outros processos da Lava Jato com resultados distintos.",
        primario: true,
      },
      {
        id: "lava-stf-plenario-2021-04-14",
        titulo: "STF — Plenário confirma anulação das ações penais contra Lula (HC 193.726, 8x3)",
        orgao: "Supremo Tribunal Federal",
        tipo: "decisao_judicial",
        data: "2021-04-14",
        url: "https://portal.stf.jus.br/noticias/verNoticiaDetalhe.asp?idConteudo=464261",
        dataColeta: COLETA,
        sustenta: "Confirmação plenária, por 8 votos a 3, da decisão de incompetência/anulação.",
        naoProva: "Escopo restrito às ações do HC 193.726.",
        primario: true,
      },
    ],
    pessoas: [
      {
        nome: "Luiz Inácio Lula da Silva",
        tipo: "pessoa",
        papelDocumentado: "Condenações nas ações do HC 193.726 anuladas pelo STF por incompetência do juízo de Curitiba (2021).",
        status: "anulado",
        statusData: "2021-03-08",
        documentIds: ["lava-stf-anulacao-lula-2021-03-08", "lava-stf-plenario-2021-04-14"],
        observacao: "Status restrito a essas ações; não resume todos os processos ligados à Lava Jato.",
      },
    ],
    linhaDoTempo: [
      { data: "2021-03-08", titulo: "STF anula condenações de Lula nas ações de Curitiba", descricao: "Incompetência da 13ª Vara Federal de Curitiba declarada no HC 193.726.", documentId: "lava-stf-anulacao-lula-2021-03-08" },
      { data: "2021-04-14", titulo: "Plenário do STF confirma a anulação (8x3)", descricao: "Rejeição do recurso da PGR contra a decisão do relator.", documentId: "lava-stf-plenario-2021-04-14" },
    ],
    contraditorio: [
      { referenteA: "Luiz Inácio Lula da Silva", tipo: "sem_resposta_registrada", texto: "Posição da defesa/MPF no HC não resumida nesta curadoria; registrar antes de publicar.", data: COLETA },
    ],
    lacunas: [
      "Balanço oficial MPF/PF da operação e tabela por pessoa/processo (mantido/anulado/absolvido/arquivado/prescrito) não curados.",
      "Não publicar como dossiê único sem separar frentes (Petrobras, Rio, desdobramentos) e foros.",
      "Revisão dupla pendente.",
    ],
    revisao: CHECKLIST_PENDENTE,
    ultimaCuradoria: COLETA,
  },
];

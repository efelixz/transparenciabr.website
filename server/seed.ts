import { openDb } from "./db";

async function seed() {
  const db = openDb();
  db.exec(`
    DELETE FROM indicadores_economicos;
    INSERT INTO indicadores_economicos (
      label, icone, atual, ano, cinco, variacao, grafico, explicacao, impacto, previsao, previsao_detalhada, alerta, fonte_nome, fonte_link, fonte_calculo, fonte_tratamento, detalhe, atualizado_em
    ) VALUES
      (
        'IPCA', '📊', '4,62%', '5,2%', '7,8%', '-0,8%', '[7.8,7.2,6.5,5.8,5.2,4.9,4.7,4.62]',
        'O IPCA é o índice oficial de inflação do Brasil, medindo a variação de preços para o consumidor.',
        'Inflação controlada mantém o poder de compra da população.',
        '4,0%',
        'O IPCA deve se manter próximo da meta, mas pode sofrer pressão de alimentos e combustíveis. Acompanhe possíveis reajustes em tarifas públicas e variações cambiais.',
        null,
        'IBGE', 'https://www.ibge.gov.br/', 'Índice Nacional de Preços ao Consumidor Amplo, calculado mensalmente pelo IBGE.', 'Média ponderada dos preços de uma cesta de produtos e serviços.',
        'O IPCA é referência para reajustes de contratos, salários e metas do Banco Central.',
        datetime('now', 'localtime')
      ),
      (
        'PIB', '📊', 'R$ 2,9T', 'R$ 2,6T', 'R$ 2,1T', '+11%', '[2.1,2.3,2.4,2.5,2.6,2.7,2.8,2.9]',
        'PIB em alta indica crescimento econômico.',
        'PIB maior pode gerar mais empregos e renda.',
        '+2,5%',
        'O PIB brasileiro deve apresentar crescimento moderado nos próximos meses, impulsionado principalmente pelo setor de serviços e investimentos em infraestrutura.',
        null,
        'IBGE, Banco Central', 'https://www.ibge.gov.br/', 'Soma de todos os bens e serviços finais produzidos no país em determinado período.', 'Dados oficiais, ajustados sazonalmente.',
        'O PIB é um dos principais indicadores de atividade econômica.',
        datetime('now', 'localtime')
      ),
      (
        'SELIC', '💰', '13,75%', '9,25%', '6,5%', '+4,5%', '[6.5,6.5,6.5,9.25,13.75]',
        'A taxa SELIC é a taxa básica de juros da economia brasileira, definida pelo Banco Central.',
        'A SELIC influencia todas as demais taxas de juros do país, como empréstimos, financiamentos e investimentos.',
        '12,5%',
        'A expectativa é de redução gradual da SELIC conforme a inflação se estabilize.',
        null,
        'Banco Central', 'https://www.bcb.gov.br/', 'Meta definida pelo Comitê de Política Monetária (COPOM).', 'Divulgada após reuniões do COPOM.',
        'A SELIC é referência para investimentos em renda fixa e crédito.',
        datetime('now', 'localtime')
      ),
      (
        'Câmbio', '💱', 'R$ 5,10', 'R$ 5,25', 'R$ 3,90', '-2,9%', '[3.9,4.2,4.8,5.25,5.10]',
        'O câmbio representa o valor do real frente ao dólar americano.',
        'Variações cambiais afetam importações, exportações e inflação.',
        'R$ 5,20',
        'O dólar pode oscilar conforme cenário internacional, política monetária dos EUA e fluxo de capitais.',
        null,
        'Banco Central', 'https://www.bcb.gov.br/', 'Cotação diária do dólar comercial.', 'Média ponderada das operações de câmbio.',
        'O câmbio impacta preços de combustíveis, eletrônicos e viagens.',
        datetime('now', 'localtime')
      ),
      (
        'Desemprego', '📉', '7,6%', '8,3%', '12,0%', '-0,7%', '[12.0,11.5,10.2,8.3,7.6]',
        'A taxa de desemprego mede a proporção de pessoas desocupadas na força de trabalho.',
        'Desemprego em queda indica melhora no mercado de trabalho.',
        '7,2%',
        'A tendência é de estabilidade, mas pode variar conforme o ritmo de crescimento econômico.',
        null,
        'IBGE', 'https://www.ibge.gov.br/', 'Pesquisa Nacional por Amostra de Domicílios Contínua (PNAD Contínua).', 'Levantamento trimestral.',
        'O desemprego afeta renda, consumo e políticas públicas.',
        datetime('now', 'localtime')
      );
  `);
  db.close();
}

seed();

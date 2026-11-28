# Revisão dos detalhes dos perfis

## Implementado

- Auditoria expansível de 33 áreas, com URL por campo/item, coleta, estado cadastrado, regras de interpretação e lacunas explícitas.
- Fontes do registro não são tratadas como verificação de todas as afirmações; fontes planejadas e tentativas sem resultado não contam como documentação.
- Divergências de valores por tópico são sinalizadas. Links aceitam apenas HTTP(S) sem credenciais.
- Retirada a nota pessoal de confiabilidade/legitimidade do cabeçalho público; a contagem documental não é um indicador moral, de risco ou de verdade.
- Ideologia individual não é deduzida da filiação. Classificação antiga não é reutilizada pela síntese.
- Idade recalculada pela data de nascimento válida, com referência ao calendário de São Paulo. Datas impossíveis rejeitadas; idade antiga não prevalece.
- CPF parcialmente exibido; a nova importação biográfica armazena somente o identificador mascarado.
- Resumo público derivado de campos cadastrais identificáveis, com limite explícito; relatórios automatizados não são evidência independente.
- Patrimônio declarado preserva eleição e link de origem; não é patrimônio atual nem comprovação de enriquecimento ilícito.
- Retirada a rede que transformava órgãos citados em processos em relações de influência.
- Referências dos itens disponíveis nos detalhes das seções, fora do botão de prévia.
- Votos e registros judiciais distinguem erro de consulta e ausência de registros. Cancelamento evita misturar respostas de perfis anteriores.
- Notícias com endereço válido, ordenadas por data disponível e limitadas a dez; cobertura e atualidade não são presumidas.
- Correção de largura móvel; auditoria recolhida por padrão para não empurrar todo o perfil.

## Atualização real executada

Comando `pnpm db:pg:import:camara-biographies`: 513 fichas individuais da Câmara consultadas, 513 atualizações, nenhuma falha. A identidade é conferida pelo ID retornado pela fonte; não há associação por semelhança de nome. Campos incluem nascimento, naturalidade, UF de nascimento e CPF mascarado, quando retornados. Cada valor registra URL e coleta. Isso não atualiza automaticamente Senado, TSE ou assembleias.

## Cobertura por área

| Área | Contrato de evidência e limite |
|---|---|
| Fontes e confiabilidade | Auditoria documental; sem nota pessoal validada |
| Naturalidade, nascimento, idade, UF natal | Importação individual da Câmara e rastreabilidade; outras fontes mantêm lacunas |
| Estado | UF de origem do cadastro, distinta de residência e nascimento |
| CPF | Parcial; identificador não é prova autônoma de vínculo |
| Ideologia | Não aferida individualmente sem metodologia auditada |
| Sumário de IA | Síntese cadastral; não adiciona fatos ou acusações |
| Patrimônio TSE | Ano eleitoral e declaração original; cobertura importada parcial |
| Histórico, cargos e filiação | Separar candidatura, eleição e exercício; datas ausentes não presumidas |
| Presença | Sem percentual sem sessões elegíveis, período e justificativas |
| Desempenho eleitoral | Ano, cargo, turno, território e situação oficial necessários |
| Agendas econômicas | Exige proposta/voto/declaração específica |
| Votos e comportamento | Registros individuais, fonte, data e escolha; cobertura não integral |
| Influência e conexões | Grafo suspenso até haver relações documentais explícitas |
| Empresas e familiares | Identidade, vínculo, período e documento; sem homonímia/sobrenome como prova |
| Doações | Receitas eleitorais separadas de patrimônio pessoal |
| Contratos e licitações | Registro público separado da evidência de vínculo com a pessoa |
| Trabalho | Função, organização, período e origem; cadastro não é carreira completa |
| Movimentações suspeitas | Exigem autoridade, evidência e estágio; sem inferência por volume |
| Processos e investigações | Identidade e relação documental revisada; investigação não equivale a condenação |
| Verba e benefícios | Base normativa, período e despesa; autorização não presume irregularidade |
| Empresa de fachada | Não existe detector validado nesta etapa; sinais indiretos exigem revisão |
| Notícias | Até dez referências; datas ausentes não permitem confirmar atualidade |

## Pendências concretas

A revisão não tornou todos os blocos completos. Integrações de presença por sessão, despesas por documento, histórico completo de filiação, carreira, relações familiares e societárias e avaliação de agendas ainda dependem de coletores específicos e evidência de identidade. A importação judicial depende da chave DataJud e referências de vínculo previamente revisadas. Não foram produzidos diagnósticos de honestidade, influência, empresa de fachada ou movimentação ilícita.

## Verificação

73 testes, TypeScript e build passaram antes do último ajuste exclusivamente visual; build repetido após o ajuste. Testes novos cobrem datas inválidas, aniversário no fuso local, CPF parcial, identidade da Câmara, divergências e exclusão de placeholders da contagem. Conferência de perfil real em desktop e tela de 390 px, sem rolagem lateral após a correção.

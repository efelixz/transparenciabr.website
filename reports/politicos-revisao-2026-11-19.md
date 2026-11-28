# Revisão da página Políticos

- Removida a ampliação silenciosa do filtro de cargos em exercício em buscas vazias e erros.
- Filtro de exercício associado a `elected_offices_current.is_active`, sem presumir mandato a partir de candidatura.
- Removida a nota de risco apresentada como confiabilidade e a ideologia inferida da listagem.
- Resultados identificados como registros de fontes, sem equivaler o total a pessoas únicas.
- Ordenação no servidor por nome/cargo e paginação direta por LIMIT/OFFSET. A deduplicação heurística durante a varredura produzia páginas finais vazias e totais incompatíveis.
- Preservados filtros no endereço; alteração de critério volta à primeira página.
- Cancelamento de consultas antigas, limite de espera, erro explícito e nova tentativa.
- Retiradas pré-cargas automáticas de oito perfis/fotos e da próxima página.
- Fotos sem URL cadastrada usam iniciais; falha de imagem não repete a mesma URL.

## Verificação

API local: página 5.000 com 12 itens, total de 71.753 registros, resposta HTTP 200 em aproximadamente 0,29 s. O tempo é uma medição local, não uma garantia de produção.

Navegador: filtro SP + cargos em exercício; mudança de página; origem TSE sem correspondência manteve o filtro; origem Câmara e abertura de perfil verificadas. Tela de 390 px sem transbordamento horizontal.

Cobertura de fontes e datas de atualização do cadastro continuam parciais. A revisão desta etapa cobre a listagem; não revalida todas as informações de todos os perfis individuais.

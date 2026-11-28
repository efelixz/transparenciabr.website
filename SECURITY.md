# Política de segurança

## Comunicação de vulnerabilidades

Não publique credenciais, tokens ou detalhes exploráveis em issues públicas. Envie um relato privado aos mantenedores do repositório com:

- descrição do problema;
- impacto provável;
- passos para reprodução;
- versão ou commit afetado;
- evidência mínima necessária;
- sugestão de correção, se houver.

Até que exista um canal privado configurado no GitHub, use uma issue marcada como confidencial apenas se o repositório oferecer esse recurso; caso contrário, solicite contato privado aos mantenedores antes de incluir detalhes sensíveis.

## Segredos

- Nunca versione `.env`.
- Use `.env.example` somente com placeholders.
- Rotacione imediatamente qualquer chave exposta.
- Não inclua CPF, tokens, senhas ou payloads privados em fixtures e relatórios.

## Validação antes de publicar

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm audit --prod --audit-level high
```

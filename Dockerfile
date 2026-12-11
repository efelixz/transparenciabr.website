FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/server/postgres/schema.sql ./server/postgres/schema.sql
COPY --from=build --chown=node:node /app/server/agents/reference-registry.json ./server/agents/reference-registry.json
COPY --from=build --chown=node:node /app/server/data ./server/data
RUN chown -R node:node /app
USER node
EXPOSE 3000
CMD ["node", "dist/server/node-build.mjs"]

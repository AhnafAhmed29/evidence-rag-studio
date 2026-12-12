FROM node:26.15.0-bookworm-slim AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json

FROM manifests AS build
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build:web && rm -rf apps/web/.next/cache

FROM manifests AS runtime-dependencies
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:26.15.0-bookworm-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app/apps/web
COPY --from=runtime-dependencies /app/node_modules /app/node_modules
COPY --from=manifests /app/apps/web/package.json ./
COPY --from=build /app/apps/web/server.mjs /app/apps/web/next.config.mjs ./
COPY --from=build /app/apps/web/lib/proxy-env.mjs ./lib/proxy-env.mjs
COPY --from=build /app/apps/web/public ./public
COPY --from=build --chown=node:node /app/apps/web/.next ./.next
USER node
EXPOSE 3000
CMD ["node", "server.mjs", "--hostname", "0.0.0.0"]

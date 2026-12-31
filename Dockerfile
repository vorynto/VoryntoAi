# Build from the repository root:
#   docker build --target web -t vorynto-web .
#   docker build --target worker -t vorynto-worker .
# No secrets are needed at build time. Configuration is read when the container starts.
FROM node:22-alpine AS base
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/poster/package.json packages/poster/

FROM base AS build
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_STANDALONE=1
RUN pnpm install --frozen-lockfile --filter @vorynto/web...
COPY packages/poster packages/poster
COPY apps/web apps/web
RUN pnpm --filter @vorynto/web build

FROM node:22-alpine AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "apps/web/server.js"]

# Makes posters and videos. Runs TypeScript directly, so there is no build step.
# Keep this stage last: Vercel builds the last one for its daemon (apps/web/vercel.json).
FROM base AS worker
ENV NODE_ENV=production
# Videos are made with ffmpeg.
RUN apk add --no-cache ffmpeg
RUN pnpm install --frozen-lockfile --prod --filter @vorynto/worker...
COPY packages/poster packages/poster
COPY apps/worker apps/worker
USER node
WORKDIR /repo/apps/worker
CMD ["node", "--disable-warning=ExperimentalWarning", "src/main.ts"]

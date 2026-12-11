# syntax=docker/dockerfile:1
FROM oven/bun:1.4.5 AS builder
WORKDIR /app

COPY . .
# Only the server's workspace graph: the Expo app's dependencies stay out of this image.
RUN --mount=type=cache,target=/root/.bun/install/cache \
  bun install --frozen-lockfile --ignore-scripts --filter server --filter @jin/db
RUN bunx varlock codegen --path apps/server && bunx varlock codegen --path packages/db
RUN cd packages/db && bunx prisma generate

ENV NODE_ENV=production
RUN cd apps/server && bun run build

FROM oven/bun:1.4.5 AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app /app

EXPOSE 3000
WORKDIR /app/apps/server
USER bun
CMD ["bun", "dist/index.mjs"]

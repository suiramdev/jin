# syntax=docker/dockerfile:1
# Expo's CLI and Metro run on Node 24; bun installs and runs the scripts.
FROM node:24-bookworm-slim AS builder
COPY --from=oven/bun:1.4.5 /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx
WORKDIR /app

COPY . .
RUN --mount=type=cache,target=/root/.bun/install/cache \
  bun install --frozen-lockfile --ignore-scripts --filter app --filter jin
RUN bunx varlock codegen --path apps/app

# EXPO_PUBLIC_* values are inlined into the bundle at build time.
ARG EXPO_PUBLIC_SERVER_URL
ARG EXPO_PUBLIC_POWERSYNC_URL
ENV NODE_ENV=production \
  EXPO_PUBLIC_SERVER_URL=$EXPO_PUBLIC_SERVER_URL \
  EXPO_PUBLIC_POWERSYNC_URL=$EXPO_PUBLIC_POWERSYNC_URL
# The reference build downloads the pinned CC-CEDICT release and writes the reference database, and
# the store build the PowerSync and reference workers, into apps/app/public.
RUN cd packages/reference && bun run build
RUN cd packages/store && bun run build
RUN cd apps/app && bun run build

FROM nginx:1.29-alpine AS runner
COPY apps/app/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/app/dist /usr/share/nginx/html
EXPOSE 80

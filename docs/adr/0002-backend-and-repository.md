# 0002. Backend and repository: the Better-T-Stack baseline

- Status: Proposed
- Date: 2026-12-11
- Issue: #1
- Depends on: 0001

## Context

The backend is optional (ADR 0003): when someone hosts it, it provides accounts, sync between devices and cloud AI. It has to run in Docker next to Postgres. The starting point is [this Better-T-Stack config](https://better-t-stack.dev/new?api=orpc&db=postgres&dbs=docker&wd=docker&sd=docker&add=evlog,lefthook,mcp,oxlint,skills,tauri,turborepo,ultracite&name=jin). With its defaults filled in, it expands to:

```sh
bun create better-t-stack@latest jin --frontend tanstack-router --backend hono --runtime bun \
  --api orpc --auth better-auth --payments none --database postgres --orm drizzle \
  --db-setup docker --web-deploy docker --server-deploy docker --package-manager bun \
  --addons evlog lefthook mcp oxlint skills tauri turborepo ultracite --examples none
```

[suiramdev/freenary](https://github.com/suiramdev/freenary) is the closest existing project: Bun, Turborepo, oRPC, better-auth, Postgres in Docker, Ultracite, lefthook. It uses Elysia, Prisma and TanStack Start. [suiramdev/janela](https://github.com/suiramdev/janela) adds two things worth copying: a layering gate that enforces the package graph, and a split where pure domain types are shared by both sides.

## Decision

Keep the config as given, with these changes:

| Piece | Choice | Why |
| --- | --- | --- |
| Client | Expo (React Native, Expo Router): `--frontend native-bare` | ADR 0001. It replaces `tanstack-router`, and the `tauri` addon is dropped. The UI is Expo UI, styled from one token module with no Tailwind (ADR 0005). |
| Generator differences | `--web-deploy none`, with our own Dockerfile for the web build | Better-T-Stack rejects `--web-deploy docker` without a web frontend, and Expo is not one in its terms. The `native-bare` template puts the app in `apps/native`, which we rename `apps/app`, and sets `web.output: "static"`, which we change to `"single"` (ADR 0001). |
| Server | Hono on Bun | Default in the config. It is small and runs anywhere. We do not need Elysia, which freenary uses. |
| API | oRPC, with a contract package shared by the client and the server | Typed end to end, with OpenAPI for free, as in freenary. |
| Auth | better-auth: Sign in with Apple and email OTP | On iOS, `@better-auth/expo` (which the Better-T-Stack template already wires up) stores the session in `expo-secure-store` and sends it with each request. The app scheme (`jin://`) goes in better-auth `trustedOrigins`. The web build, served on the API's domain, uses cookies, and its origin goes in CORS and `trustedOrigins`. Apple sign-in on iOS passes the native ID token to better-auth. Email OTP avoids needing deep links for magic links. The `jwt` plugin publishes the JWKS that the PowerSync service checks (ADR 0003). |
| ORM | Prisma, on the server only | Changed from Drizzle on 2026-12-11, Marius's call. Prisma is also what freenary and janela use. Prisma has no PowerSync driver and does not target client-side SQLite, so the client queries SQLite with PowerSync's own typed schema (generated from `packages/sync`) and plain SQL. Drizzle was first chosen to be the query builder on both sides through `@powersync/drizzle-driver` (beta). |
| Database | Postgres 18 in Docker | Holds accounts and the server copy of each learner's data, which PowerSync replicates from. PowerSync's bucket storage lives in the same instance, in its own database. Later server features (lesson sharing, leagues) are relational. |
| Deploy | Docker images for `web` (the Expo web export, as static files) and `server`, compose with `postgres` → `migrate` → `server` + `powersync` → `web` | The same shape as freenary, plus the sync service. Schema changes are expand then contract, and the server accepts the previous client schema (ADR 0003, Migrations). |
| Tooling | Turborepo, Ultracite (Oxlint + Oxfmt), lefthook, evlog, plus the `mcp` and `skills` addons for coding agents | As in the config. Lint rules and the no-comments rule (`oxslop`) are copied from freenary. |
| Effect | Yes, at the seams only | The same rule as janela and freenary: `Schema` at untrusted boundaries (uploads, persisted JSON, config, AI output), tagged errors for closed failure sets. Not in React render paths and not as the app runtime. |

### oRPC is not the data path for practice

The client reads and writes its local database, never the API, for anything a learner does in practice. oRPC carries only what needs a server: the sync upload (`sync.upload`; downloads come from the PowerSync service), account management, cloud AI jobs (extraction, generation, TTS) and file uploads for import. A dead or absent server never blocks an exercise.

### Repository layout (proposal, not scaffolded)

```text
apps/app            the one client: Expo app for iOS and the web (Expo Router), plus its Expo modules
apps/server         Hono: /api/auth (better-auth), /rpc (oRPC), healthcheck
packages/core       domain: items, skills, item states, FSRS (ts-fsrs), i+1 check, segmentation. Pure, no I/O.
packages/sync       field list and codecs per schema version, HLC clock, merge rules. Used by both sides.
packages/store      client database: PowerSync schema generated from packages/sync, typed SQL queries, per-account files
packages/db         server database: Prisma schema, migrations
packages/api        oRPC contract (shared) and routers (server only)
packages/auth       better-auth setup
packages/ai         AI ports and adapters (ADR 0004)
packages/reference  build pipeline for dictionary, conversion, stroke and TOCFL data
packages/ui         design tokens, jin's components wrapping Expo UI, and exercise surfaces
packages/env        env schemas, as in freenary
packages/config     shared tsconfig
```

The client and server packages meet only at `core`, `sync` and the `api` contract. The client never imports `db`, `auth` or server routers. The server never imports `store` or `ui`. A layering check, in the style of janela's `scripts/layers.ts`, enforces this in `bun run check`. Inside `apps/app`, code follows Feature-Sliced Design, checked with Steiger, as in both reference repos.

## Consequences

- Most of the setup comes from one generator command and freenary's config files, so there is little to invent.
- One field list in `packages/sync` generates the client schema. A test checks the Prisma schema against it, names and logical types both, so they cannot drift apart unnoticed.
- `packages/core` runs on the client, so domain rules (FSRS, the known-word check) are never server-only. The server reuses them where it needs them, for example to validate generated sentences.
- iOS sessions go through `@better-auth/expo` and SecureStore, not the browser's cookie jar, so sign-out and account switching must clear them explicitly.

## Reopen if

- We need live push to clients (live sync, streamed AI output) beyond what oRPC event iterators over SSE can provide.
- We decide to host one central server for every user. That changes the operations and cost assumptions in this record, though not the stack.

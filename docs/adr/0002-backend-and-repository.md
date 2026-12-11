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
| Client | TanStack Router SPA + Capacitor | ADR 0001. The `tauri` addon is dropped. |
| Server | Hono on Bun | Default in the config. It is small and runs anywhere. We do not need Elysia, which freenary uses. |
| API | oRPC, with a contract package shared by the client and the server | Typed end to end, with OpenAPI for free, as in freenary. |
| Auth | better-auth: Sign in with Apple and email OTP | The iOS app runs at `capacitor://localhost`, so cookies to the API would be cross-site. The app uses bearer tokens (better-auth `bearer` plugin) kept in the Keychain. The web app on the same domain can use cookies. Apple sign-in on iOS passes the native ID token to better-auth. Email OTP avoids needing deep links for magic links. |
| ORM | Drizzle | It is the only one of the two that also runs **in the client** against SQLite (`sqlite-proxy` driver over native or WASM SQLite, ADR 0003). Prisma, used in freenary and janela, does not target a browser-side SQLite. One ORM on both sides. |
| Database | Postgres 18 in Docker | Holds accounts, the sync log and server copies of user data. Later server features (lesson sharing, leagues) are relational. |
| Deploy | Docker images for `web` (static files) and `server`, compose with `postgres` → `migrate` → `server` → `web` | The same shape as freenary. |
| Tooling | Turborepo, Ultracite (Oxlint + Oxfmt), lefthook, evlog, plus the `mcp` and `skills` addons for coding agents | As in the config. Lint rules and the no-comments rule (`oxslop`) are copied from freenary. |

### oRPC is not the data path for practice

The client reads and writes its local database, never the API, for anything a learner does in practice. oRPC carries only what needs a server: sync (`sync.push`, `sync.pull`), account management, cloud AI jobs (extraction, generation, TTS) and file uploads for import. A dead or absent server never blocks an exercise.

### Repository layout (proposal, not scaffolded)

```text
apps/web            the one client: React SPA, Capacitor config, ios/ project
apps/server         Hono: /api/auth (better-auth), /rpc (oRPC), healthcheck
packages/core       domain: items, skills, item states, FSRS (ts-fsrs), i+1 check, segmentation. Pure, no I/O.
packages/sync       sync protocol schemas, HLC clock, merge rules. Used by both sides.
packages/store      client database: Drizzle SQLite schema, migrations, native and WASM adapters
packages/db         server database: Drizzle Postgres schema, migrations
packages/api        oRPC contract (shared) and routers (server only)
packages/auth       better-auth setup
packages/ai         AI ports and adapters (ADR 0004)
packages/reference  build pipeline for dictionary, conversion, stroke and TOCFL data
packages/ui         shared React components
packages/env        env schemas, as in freenary
packages/config     shared tsconfig
```

The client and server packages meet only at `core`, `sync` and the `api` contract. The client never imports `db`, `auth` or server routers. The server never imports `store` or `ui`. A layering check, in the style of janela's `scripts/layers.ts`, enforces this in `bun run check`. Inside `apps/web`, code follows Feature-Sliced Design, checked with Steiger, as in both reference repos.

## Consequences

- Most of the setup comes from one generator command and freenary's config files, so there is little to invent.
- Two Drizzle schemas (SQLite and Postgres) describe the same entities. A test checks that they have the same columns, so they cannot drift apart unnoticed.
- `packages/core` runs on the client, so domain rules (FSRS, the known-word check) are never server-only. The server reuses them where it needs them, for example to validate generated sentences.
- Bearer tokens on iOS mean we handle token storage and refresh ourselves, instead of relying on the browser's cookie jar.

## Reopen if

- We need live push to clients (live sync, streamed AI output) beyond what oRPC event iterators over SSE can provide.
- We decide to host one central server for every user. That changes the operations and cost assumptions in this record, though not the stack.

# Development

## Requirements

- Bun 1.4.5 and Node 24 (React Native 0.88 refuses Node 25).
- Docker, with `docker compose`. On a Mac using Kiri, put `~/.kiri/bin` on your `PATH`.
- For the iOS app: Xcode with an iOS 17+ simulator. Without it, `bun run dev` runs the web app only and says so.

## Run everything

```bash
bun install
bun run dev
```

`bun run dev` starts Postgres and the PowerSync service in Docker, applies the migrations, then runs on the host:

| What | Where |
| --- | --- |
| Server: Hono, `/api/auth` (better-auth), `/rpc` (oRPC), `/api-reference` | http://localhost:3000 |
| Web app (Expo, served by Metro) | http://localhost:8081 |
| iOS simulator app (`expo run:ios`, same Metro server) | the booted simulator |
| PowerSync service | http://localhost:8090 |
| Postgres | localhost:5432, user `postgres`, password `password`, database `jin` |

Other entry points: `bun run dev:web` (no simulator), `bun run dev:server` (backend only), `bun run services:down`.

The first `bun run dev` with Xcode builds the iOS dev client, which takes a few minutes. Expo Go cannot run the app: op-sqlite is a native module.

Development values live in `apps/server/.env.development` and `apps/app/.env.development`. The schemas are the `.env.schema` files next to them (varlock). `EXPO_PUBLIC_*` values are inlined into the bundle, so restart Metro with `--clear` after changing one.

## Run it in Docker

```bash
BETTER_AUTH_SECRET=<32+ characters> bun run docker:up
```

This builds and runs `postgres`, `migrate`, `server`, `powersync` and `web` (the Expo web export, served by nginx on http://localhost:8082).

## Checks

```bash
bun run check          # Ultracite: Oxlint + Oxfmt, with oxslop's no-comments rule
bun run check-types    # tsc in every workspace, plus scripts/
bun run test           # unit tests (bun test)
bun run --cwd packages/store test:e2e   # two devices syncing through the running backend (Node 24)
```

Lefthook runs Oxlint and Oxfmt on staged files before each commit, and the typecheck before each push. CI runs the same checks and the end-to-end sync test.

## How sync is wired

The sample table is `notes`. Its fields are defined once, in `packages/sync`. Tests check the Postgres schema (`packages/db`), the client schema (`packages/store`), the sync stream (`docker/powersync/sync-config.yaml`) and the `powersync` publication against that list.

- Writes go to the device's SQLite through PowerSync. Offline, they wait in its upload queue.
- The queue uploads to `sync.upload` (oRPC), which applies a batch in one transaction under a per-user advisory lock. Deletes are soft.
- PowerSync replicates Postgres and streams each learner's rows back down. It checks a short-lived JWT that better-auth's `jwt` plugin issues, against `/api/auth/jwks`.

To add a synced table: add it to `packages/sync`, the Drizzle schemas in `packages/db` and `packages/store`, the sync config, and the publication (in a migration). The tests fail until all five agree.

## Reference data

Reference data is read-only SQLite behind the `ReferenceDb` port (`packages/store/src/reference`). No data ships yet; the scaffold opens an empty database and checks that SQLite has FTS5.

- iOS: op-sqlite. FTS5 is enabled by `"op-sqlite": { "fts5": true }` in the root `package.json`, which is the file op-sqlite's podspec finds from `node_modules`. `openReferenceDb()` checks `PRAGMA compile_options` and throws if FTS5 is missing. A test checks the podspec reads that file.
- Web: the official SQLite WASM build on `opfs-sahpool`, in a worker built to `apps/app/public/reference/`. The worker takes a Web Lock before it opens the pool, so the lock and the OPFS handles are released together. Other tabs send queries over a BroadcastChannel, with request ids, a timeout and resends, so a query in flight during a handover reaches the next owner.

## Differences from the generator

The scaffold started from Better-T-Stack 3.49.4 with the command in [ADR 0002](adr/0002-backend-and-repository.md), `--frontend native-bare`, no `tauri` addon and `--web-deploy none`. Then:

- `apps/native` is `apps/app`, and `web.output` is `"single"`.
- Drizzle is 0.45, not the generator's 1.0 release candidate, because `@powersync/drizzle-driver` needs `drizzle-orm` below 1.0 (ADR 0002). The better-auth schema is regenerated for it.
- `packages/api` is contract-first: the client imports only `@jin/api/contract`; the routers stay on the server.
- Packages typecheck with `tsc --noEmit` instead of project references: the declaration build failed on better-auth's inferred types.
- The web image is our own (`apps/app/Dockerfile`), since the generator has no web deploy for Expo.
- Postgres runs with `wal_level=logical` and a `powersync_storage` database, and compose adds the PowerSync service.
- The sign-in screen uses email and password from the template. Sign in with Apple and email OTP (ADR 0002) come with #4.
- `packages/env` is not added: varlock (from the generator) already validates and types each app's env.
- The lint config adds `oxslop` from freenary, without its `strict` option (see `oxlint.config.ts`).
- The Expo SDK is the generator's, 58.

Not in this scaffold, though the ADRs plan them: the Workbox service worker (ADR 0001), the HLC and per-field merge (ADR 0003, needed once a table has more than one editable field), all-in-one mode, the layering check, and Feature-Sliced Design with Steiger. Skia is installed but not loaded; on the web it needs CanvasKit, which the handwriting screen will load.

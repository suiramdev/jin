# Development

## Requirements

- Bun 1.4.5 and Node 24 (React Native 0.88 refuses Node 25).
- Docker, with `docker compose`. On a Mac using Kiri, put `~/.kiri/bin` on your `PATH`.
- For the iOS app: Xcode with an iOS 17+ simulator runtime. Without one, `bun run dev` runs the web app only and says so.

## Run everything

```bash
bun install
bun run dev
```

`bun run dev` starts Postgres in Docker, applies the migrations (`prisma migrate deploy`), starts the PowerSync service, then runs on the host:

| What | Where |
| --- | --- |
| Server: Hono, `/api/auth` (better-auth), `/rpc` (oRPC), `/api-reference` | http://localhost:3000 |
| Web app (Expo, served by Metro) | http://localhost:8081 |
| iOS simulator app (`expo run:ios`, same Metro server) | the booted simulator |
| PowerSync service | http://localhost:8090 |
| Postgres | localhost:5432, user `postgres`, password `jin-dev-only`, database `jin` |

Docker publishes Postgres and PowerSync on 127.0.0.1 only.

To move a port, set its variable in the shell before `bun run dev`, and the URLs that point at it:

| Port | Variable | Also change |
| --- | --- | --- |
| Server | `PORT` | `BETTER_AUTH_URL` (`apps/server/.env.development`), `PS_JWKS_URI` (compose), `EXPO_PUBLIC_SERVER_URL` (`apps/app/.env.development`) |
| PowerSync | `POWERSYNC_PORT` | `EXPO_PUBLIC_POWERSYNC_URL` (`apps/app/.env.development`) |
| Postgres | `POSTGRES_PORT` | nothing: `DATABASE_URL` reads it |

Metro's port is fixed at 8081: Turbo does not pass a port through to Expo.

The app's `dev` script runs `expo run:ios` when `xcrun simctl` lists an available iPhone. When there is none, or the iOS build fails, it runs the web app alone (`expo start --web`). The first iOS run builds the dev client, which takes several minutes. Expo Go cannot run the app: op-sqlite is a native module.

`bun run start` runs the backend and the web app, without iOS. `docker compose down` stops the services.

Development values live in `apps/server/.env.development` and `apps/app/.env.development`. The schemas are the `.env.schema` files next to them (varlock). `EXPO_PUBLIC_*` values are inlined into the bundle, so restart Metro with `--clear` after changing one.

## The database

The Postgres schema is Prisma's, in `packages/db/prisma/schema/`: `auth.prisma` for better-auth, one file per synced table (`words.prisma`, `imports.prisma`, `settings.prisma`, `aliases.prisma`, `reviews.prisma`, and `notes.prisma` for the scaffold's sample). The generated client goes to `packages/db/prisma/generated` (not committed); `bun install` generates it.

```bash
cd packages/db
bunx prisma migrate dev --name <change>   # write a migration from a schema change
bunx prisma studio
```

CI fails when the migrations and the schema disagree: it replays the migrations into an empty shadow database and diffs the result against the schema. To run the same check locally (the shadow database must be new each time, since Prisma's reset leaves the `powersync` publication behind):

```bash
docker compose exec -T postgres dropdb -U postgres --if-exists jin_shadow
docker compose exec -T postgres createdb -U postgres jin_shadow
cd packages/db
SHADOW_DATABASE_URL=postgresql://postgres:jin-dev-only@localhost:${POSTGRES_PORT:-5432}/jin_shadow \
  bunx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema --exit-code
```

Exit code 2 means they differ: run `prisma migrate dev` and commit the migration.

After adding a better-auth plugin, regenerate its models from `apps/server` with `bunx varlock run -- bunx auth@1.7.30 generate --config src/services.ts --output ../../packages/db/prisma/schema/auth.prisma`.

## Run it in Docker

```bash
BETTER_AUTH_SECRET=<32+ characters> POSTGRES_PASSWORD=<password> PS_JWKS_URI=http://server:3000/api/auth/jwks \
  docker compose --profile app up -d --build --wait
```

This builds and runs `postgres`, `migrate`, `server`, `powersync` and `web` (the Expo web export with its service worker, served by nginx on http://localhost:8082).

## Checks

```bash
bun run lint        # Ultracite: Oxlint + Oxfmt, with oxslop, landmines and Systomic
bun run format      # fixes what lint can fix
bun run typecheck   # tsc in every workspace and at the root
bun run test        # root contract tests, then every workspace's unit tests (bun test)
```

The end-to-end sync test needs the backend running (`bun run start`) and Node 24:

```bash
cd packages/store && node --import tsx --test e2e/*.e2e.test.ts
```

It signs up learners against the real server and runs two devices on PowerSync's Node SDK (node:sqlite) with the app's own connector and schema. It waits on PowerSync's status events and live queries, never on a fixed delay.

Lefthook runs Oxlint and Oxfmt on staged files before each commit, and the typecheck before each push. CI runs the same checks, the migration drift check (see [The database](#the-database)) and the end-to-end sync test.

### Lint rules

Every rule of three plugins is on, as an error, with no per-file overrides, disable comments or ignored rules:

- [oxslop](https://github.com/Romariin/oxslop) with `strict: true`.
- [landmines](https://github.com/interfere-inc/landmines), all groups. Its `no-comments` keeps `WARNING:` and `SAFETY:` comments, so a type assertion can carry the `SAFETY:` reason oxslop asks for.
- [Systomic](https://systomic.dev), its rules and its suggestions. The app has no CSS files, so its Stylelint half is not installed.

Only generated files are not linted: varlock's `env.ts` files, the Prisma client, and the worker files the builds copy into `apps/app/public`.

What this means in practice:

- Package scripts use standard names (`dev`, `start`, `build`, `test`, `typecheck`, `typegen`, `deploy`, `lint`, `format`) and call a tool, never a script file. There are no `scripts/` folders. A package that owns a job exposes it as a `bin` (`packages/reference`'s `jin-reference`), linked through the root `package.json`.
- No barrel files: packages list explicit entry points in `exports` (`@jin/store/words`, `@jin/ui/button`, …).
- A package's tests read only that package. Checks across the repository are root `*.contract.test.ts` files.
- Tests wait on signals (a promise, an event), never on a sleep or a polling loop.
- Comments are TSDoc on exported API, `SAFETY:` on type assertions, and `WARNING:` for real footguns. Rationale goes in the pull request.
- Dates are Temporal (`temporal-polyfill`).

## How sync is wired

The synced tables are `words` (the vocabulary bank), `imports` (import history), `settings` (one row per learner), `aliases` (written by the server), `reviews` (the review log) and the scaffold's sample `notes`. Their fields are defined once, in `packages/sync` (`@jin/sync/tables`). The client schema (`packages/store`) is generated from that list, along with a local-only variant for the all-in-one mode (#3). Tests check the Prisma schema (`packages/db`), the sync streams (`docker/powersync/sync-config.yaml`) and the `powersync` publication against it.

- Writes go to the device's SQLite through PowerSync, with the helpers in `@jin/store/write` (or `@jin/store/words`). Offline, they wait in its upload queue.
- Each write carries a hybrid logical clock (`@jin/sync/hlc`) in PowerSync's `_metadata`. The helper picks an HLC later than every version the row holds, so a device whose clock runs behind still writes after what it has seen. The row's `versions` column holds the HLC of the last write to each field.
- The queue uploads to `sync.upload` (oRPC), which applies a batch in one transaction under a per-user advisory lock. `packages/api/src/apply.ts` holds the merge rules of ADR 0003, and `@jin/sync/identity` says which rows are one record:
  - Last writer wins per field, by HLC: edits to different fields on two devices both survive. Replaying a write changes nothing.
  - Deletes are soft and win: a later write to a deleted row is dropped.
  - `reviews` is append-only (`isAppendOnly` in `@jin/sync/merge`): a review is inserted once and never changed or deleted, so reviews from several devices merge by union. It has no `versions` or tombstone. A patch or delete is rejected, and a second put with the same id changes nothing.
  - Two live words with the same `natural_key` (characters and reading, normalised by `wordKey` in `@jin/core/word`, so `cháng` and `chang2` match) are one word. The lower UUIDv7 survives with both rows' fields merged by HLC; the other becomes a tombstone and an `aliases` row. Writes to a merged id reach the survivor. A learner's second `settings` row merges the same way.
  - Writes queued before schema version 2 carry no HLC, and an HLC more than 5 minutes ahead of the server's clock is not trusted: the server stamps those writes after every version the row holds.
- `applied` counts the writes that changed a row.
- The upload accepts only the fields in `clientWritable` (`packages/sync`). Its validators are typed against that list, so a new client field fails the typecheck until `packages/api/src/upload.ts` validates it. Every synced field is in exactly one of `clientWritable` and `serverOwned`, which a test in `packages/sync` checks. The client keeps its own copy of the server-owned `versions` and `natural_key` until the server's arrives.
- The app waits up to 15 s for the account's database to open. If the open fails, PowerSync logs an error or it times out (private browsing, a full disk), it shows Try again and Sign out. A database that opens later still lets the learner in. PowerSync cannot close a database before it opens, so on the web `openDatabase` creates the database worker itself: Try again, or signing out, terminates a hung open's worker before a new one starts.
- PowerSync replicates Postgres and streams each learner's rows back down. It checks a short-lived JWT that better-auth's `jwt` plugin issues, against `/api/auth/jwks`.

To add a synced table: add it to `packages/sync` (with its `versions` column, or `appendOnly: true` for a log such as `reviews`), add its model to `packages/db/prisma/schema`, write the migration, add it to the sync config and to the publication (`ALTER PUBLICATION powersync ADD TABLE`, in a migration), and add its validators to `packages/api/src/upload.ts`. If two of its rows can be the same record, give it an identity in `@jin/sync/identity`. The tests fail until they agree.

## Spaced repetition

Each word has three skills, meaning, sound and writing, and each (word, skill) item has its own FSRS card (ts-fsrs, FSRS-7, default parameters, no fuzz). Cards are not stored: `@jin/core/fsrs` replays an item's reviews in time order, ties broken by id, so every device holding the same log derives the same card. `@jin/core/practice` derives the rest at a given time: word and skill states (new, learning, known when stable for 21 days or more), due items with the most overdue first, rusty words, recall probability, and today's totals in the learner's time zone. `@jin/store/reviews` logs answers (`logReview`) and reads all of it (`readPractice`), resolving merged word ids through `aliases`.

## Reference data

Reference data is read-only SQLite behind the `ReferenceDb` port (`packages/store/src/reference`). The dictionary is the first data in it.

### The build

`packages/reference` builds `reference.db` from CC-CEDICT. Its `build` runs the package's `jin-reference` CLI, which:

1. Reads CC-CEDICT from a dated Internet Archive copy of MDBG's export (MDBG's own URL always serves the latest) and checks its SHA-256, both pinned in `packages/reference/src/source.ts`. The download is cached in `packages/reference/.cache`.
2. Keeps one entry per characters and reading (長 cháng, 長 zhǎng). A gloss that is exactly `Taiwan pr. [...]` makes that the entry's reading, and CC-CEDICT's own the mainland one (垃圾 lèsè, mainland lājī), as `docs/product.md` asks. A capitalised line for a proper noun merges into the lower-case one. `CL:` glosses become classifiers.
3. Writes the database with the SQLite WASM build the web app reads it with, in a fixed order, so the same source gives the same bytes on any machine. It prints the entry count, the size and the SHA-256, and writes `reference.json` (version and hash) and a gzipped copy.
4. Copies the three files to `apps/app/public/reference/`.

To update CC-CEDICT, pick a newer Internet Archive snapshot of the MDBG URL and change the URL and hash in `source.ts`. CI builds the database twice and fails if the bytes differ.

Tables: `entry` (Traditional, Simplified, numbered pinyin, mainland reading, meanings and classifiers as JSON, and a popularity count: how many other headwords contain the word, a stand-in for frequency data), indexed on both scripts; `reading` (a toneless key such as `dianhua` and the tone-marked reading, for both readings of an entry); `meaning`, an FTS5 index over the English meanings (Porter stemming); `meta` (source, hash, date, licence).

### Searching

`searchDictionary(db, input)` (`@jin/store/reference/search`) takes what the learner typed:

- Characters, Traditional or Simplified, match as a prefix.
- Pinyin with tone marks, tone numbers or none: `dian` finds 點, 電 and 店; `diàn` and `dian4` only the fourth tone; `dianhua4` marks the last syllable; `v` and `ü` read as `u`.
- English, through FTS5. Latin input is tried as pinyin and as English.

Results come exact first (the characters or reading, then a meaning that is exactly the input, "to eat" counting for "eat"), then words that start with the input, then other English matches; the more common first within each. Entry ids change between builds: store characters and reading, never an id.

### On the device

- iOS: op-sqlite. The `expo-asset` plugin in `app.json` puts `reference.db` in the app bundle, and `openReferenceDb()` opens it there, read-only, so an app update always brings its own data. Build the reference data (`bun run build` in `packages/reference`, or `bun run dev`, which builds dependencies first) before `expo prebuild` or an iOS build: the plugin fails when the file is missing. FTS5 is enabled by `"op-sqlite": { "fts5": true }` in the root `package.json`, which is the file op-sqlite's podspec finds from `node_modules`. `openReferenceDb()` checks `PRAGMA compile_options` and throws if FTS5 is missing. A root contract test checks the podspec reads that file.
- Web: the official SQLite WASM build on `opfs-sahpool`, in a worker that `packages/store`'s `build` writes to `apps/app/public/reference/`. On each start the owning worker reads `reference.json`; when its version is not in OPFS yet, it downloads `reference.db` (`fetch` checks it against the manifest's `integrity` hash), imports it (`importDb`) and deletes older versions. Offline, or when the download fails, it opens the version it has; a failed download is tried again after a minute. nginx serves the gzipped copy. The worker takes a Web Lock before it opens the pool, so the lock and the OPFS handles are released together. If it cannot open the pool, it lets the lock go and queues for it again. Other tabs send queries over a BroadcastChannel, with request ids, a timeout and resends, so a query in flight during a handover reaches the next owner.

### Licence

CC-CEDICT is © MDBG and its contributors, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). `reference.db` is adapted from it (readings reordered, entries merged, classifiers split) and is shared under the same licence; its `meta` table records the source and the changes. The app credits CC-CEDICT next to the dictionary. Keep that credit, with the licence link, wherever dictionary data is shown.

## The web app offline

`apps/app`'s `build` exports the web app, then Workbox injects a precache manifest into `web/service-worker.ts` (ADR 0001):

- Precached: `index.html`, the JS bundles, and the PowerSync and SQLite workers and WASM files. The app boots offline after its first visit.
- `canvaskit.wasm` is not precached. The worker fetches it into its own cache after it activates, for the handwriting screen.
- Reference data is not precached: it is imported into OPFS (ADR 0003), and its manifest is read from the network so it always names the file the server has.
- Updates: a new worker installs in the background and waits. The app shows "Update ready"; it switches when the learner accepts, or on the next launch. nginx serves `service-worker.js` with `Cache-Control: no-cache`.

The worker is registered in production builds only, not under Metro.

## Differences from the generator

The scaffold started from Better-T-Stack 3.49.4 with the command in [ADR 0002](adr/0002-backend-and-repository.md), `--frontend native-bare`, `--orm prisma`, no `tauri` addon and `--web-deploy none`. Then:

- `apps/native` is `apps/app`, and `web.output` is `"single"`.
- The Prisma layout is the generator's (`prisma.config.ts`, a multi-file schema, the `prisma-client` generator with the pg driver adapter), with snake_case column names. The client does not use an ORM: PowerSync has no Prisma driver, so it queries SQLite with PowerSync's own typed schema.
- `packages/api` is contract-first: the client imports only `@jin/api/contract`; the routers stay on the server.
- Packages typecheck with `tsc --noEmit` instead of project references: the declaration build failed on better-auth's inferred types.
- The web image is our own (`apps/app/Dockerfile`), since the generator has no web deploy for Expo.
- Postgres runs with `wal_level=logical` and a `powersync_storage` database, and compose adds the PowerSync service.
- The sign-in screen uses email and password from the template. Sign in with Apple and email OTP (ADR 0002) come with #4.
- `packages/env` is not added: varlock (from the generator) already validates and types each app's env.
- The lint config adds oxslop, landmines and Systomic (see above).
- The Babel plugin and Metro config are ES modules (`babel.config.json`, `metro.config.mjs`); Node 24 loads ESM through `require()`.
- The issue-triage bot moved from `scripts/triage` to `packages/triage`.
- The Expo SDK is the generator's, 58.

Not in this scaffold, though the ADRs plan them: all-in-one mode (the local-only schema exists, the mode does not), the layering check, and Feature-Sliced Design with Steiger. Skia is installed but not loaded; on the web, the service worker already caches CanvasKit for the handwriting screen.

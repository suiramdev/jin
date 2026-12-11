# 0003. Local-first data, sync, and the all-in-one mode

- Status: Proposed
- Date: 2026-12-11
- Issues: #1, #2, #3
- Depends on: 0001, 0002

## Context

Principle 5 says: works offline and without a server, and sync is an option. So:

- Every exercise, review and edit works with no network.
- With a backend configured, a learner's devices converge on the same data.
- With no backend at all (all-in-one mode), the app is complete on its own.

The usual pattern for Postgres plus oRPC is "the server is the truth, and the client caches it". That pattern fails all three. Here the device is the truth, and Postgres is where devices meet.

Some facts about the data make the problem easier:

- **One person writes.** There is one learner per account and a few devices. There is no co-editing in the MVP: lesson sharing (v2) makes a copy.
- **The busiest data is append-only.** A review is an event: item, skill, grade, time. Reviews from two devices never conflict, so they merge by union.
- **Schedules are derived.** FSRS state per (item, skill), item states, streak and progress can all be recomputed from the content and the review log.

## Data classes

| Class | Examples | Where it lives | Synced? |
| --- | --- | --- | --- |
| Reference data | CC-CEDICT, CFDICT, OpenCC tables, stroke data, TOCFL lists | Versioned read-only SQLite files, built in CI with indexes and FTS5 tables, bundled in the iOS app or downloaded once on the web | No. A new version replaces the file. |
| User content | Lessons, items (words, sentences, patterns), aliases, settings (including time zone) | Client SQLite | Yes. Records merge per field. |
| Review log | One row per answer | Client SQLite | Yes. Rows are only inserted and merge by union. |
| Derived state | FSRS cards, item states, streak, progress | Client SQLite, as a cache | No. Recomputed from the two classes above. |
| Generated material | i+1 sentences, TTS audio | Client SQLite and files | Sentences yes, as content. Audio no: it is a local cache. |
| Imports and recordings | Photos, PDFs, pronunciation takes | Client files | Imports are uploaded only when a cloud job needs them. Recordings never leave the device. |

The streak and "today" are computed in the learner's time zone setting, which syncs, not in each device's clock.

## Options for sync

| Option | Verdict |
| --- | --- |
| **Zero** (Rocicorp) | Rejected. "Zero does not support offline writes" ([docs](https://zero.rocicorp.dev/docs/connection#offline)), which breaks "all practice offline". |
| **Replicache** | Rejected. [Archived](https://github.com/rocicorp/replicache); Zero replaces it. |
| **ElectricSQL** | Rejected. It syncs reads only: writes and conflict rules stay ours, and it is one more service to host. |
| **CR-SQLite** | Rejected. No release since v0.16.3 (2024-01). |
| **LiveStore** | Event-sourced SQLite fits the review log well. Rejected: it owns the whole client data layer and its own sync protocol, and Postgres would become an event store behind a custom sync provider. |
| **CRDTs** (Automerge, Yjs, Loro) | Rejected. They are built for documents and shared text, which we do not have, and we would lose SQL queries over the learner's base. |
| **Our own sync over oRPC** | Viable, but bigger than it looks. The client store, two SQLite adapters, tab ownership, an HLC outbox, paged pull, commit-ordered server cursors, tombstones, merging, client migrations and convergence tests come to roughly 3,000–4,000 lines with tests: weeks of solo work, plus maintenance. Kept as the fallback (below). |
| **PowerSync** | **Chosen.** See below. |

### Why PowerSync

PowerSync replicates Postgres into SQLite on each client through its sync service, and queues local writes for upload through our own backend. Against the custom design, it removes most of the list above:

- **Client store, on every target:** `@powersync/web` (wa-sqlite on OPFS, several tabs sharing one database through a shared worker), `@powersync/react-native` (2.4.x, GA; it uses `op-sqlite`, so it needs an Expo dev build, not Expo Go). PowerSync lists React Native **Web** support as beta, pairing the React Native SDK with the web SDK ([demo](https://github.com/powersync-ja/powersync-js/tree/main/demos/react-native-web-supabase-todolist)). It also has Capacitor (beta) and Tauri (alpha) SDKs. Queries go through `@powersync/drizzle-driver` (beta), so Drizzle stays the query builder (ADR 0002). Source: [powersync-js packages](https://github.com/powersync-ja/powersync-js/tree/main/packages).
- **Ordering:** the service reads Postgres logical replication, which comes in commit order. The problem of a sequence number assigned before a late commit, which a hand-written `pull(sinceSeq)` has, does not arise.
- **Client migrations mostly go away:** synced rows are stored as JSON, and the client schema is applied as views over them. Adding a table or column needs no client SQL migration (see Migrations).
- **All-in-one mode is a documented pattern:** [local-only tables](https://docs.powersync.com/client-sdks/advanced/local-only-usage) that never fill the upload queue, copied into synced tables at sign-in.
- **Hosting stays one stack:** the self-hosted Open Edition of the [service](https://github.com/powersync-ja/powersync-service) is Apache-2.0 and free (hardened images and early security patches are Enterprise-only, so we pin versions and watch releases), ships as a Docker image, and can keep its bucket storage in Postgres (`module-postgres-storage`). It is one more container in the compose file, not one more database.

What stays ours: the upload handler that writes to Postgres, the merge rules in it, the sync stream definitions, and the JWT that the service checks (better-auth's `jwt` plugin publishes the JWKS). That is about 1,000–1,500 lines with tests.

## Decision

### Client store

- **SQLite on every client through PowerSync**, with Drizzle as the query builder. Every write goes through PowerSync's write transactions. We never open our own transactions on the SQLite connection.
- iOS (and later Android): native SQLite through `@powersync/react-native`. This database holds the learner's whole history.
- Web (the Expo web build): `@powersync/web`, chosen through a `.web.ts` platform file. It defaults to IndexedDB, so we set the OPFS VFS explicitly (`OPFSCoopSyncVFS`), which needs no COOP/COEP headers. The app calls `navigator.storage.persist()`.

### Reference data

The PowerSync database cannot open arbitrary files, so reference data has its own read-only reader behind a `ReferenceDb` port.

- **iOS:** `op-sqlite`, which PowerSync already pulls in, opening the bundled files read-only, with `fts5` enabled in its build config. That avoids shipping a second SQLite build.
- **Web:** the official SQLite WASM build (`@sqlite.org/sqlite-wasm`, which includes FTS5) on the `opfs-sahpool` VFS, in a worker. On first run, or when the version changes, the file is downloaded and imported into OPFS (`importDb`). That VFS needs no COOP/COEP headers, but it can be open in only one tab at a time. So one tab owns the reference database: the first to take a Web Lock opens it in its worker. Other tabs send queries over a `BroadcastChannel` and get rows back. When the owner tab closes, its lock is released, and the next tab waiting on the lock takes over. Reference queries are small read-only lookups, so the extra hop costs little. We do not use `expo-sqlite` on the web: it needs COOP/COEP and its web build has no FTS.
- **Search:** lookups by characters and by pinyin use plain indexes. Searching meanings ("find the word for *apple*") uses FTS5 tables built in CI.
- IDs are UUIDv7, generated on the client.
- **One database file per account**, plus one for all-in-one use. Signing in to another account opens another file. Nothing moves between accounts without the learner saying so.

### Sync model

- **Down:** sync streams send the learner their own rows, filtered by user id. Soft-deleted rows are filtered out, so clients drop them.
- **Up:** the upload queue sends batches to `sync.upload`, an oRPC procedure. The handler applies a batch in one Postgres transaction, holding a per-user advisory lock (`pg_advisory_xact_lock`) so that merge checks for one learner never race. Uploads are idempotent: a row id or review id seen before is not applied twice.
- Every synced table has `trackMetadata` on. Each write carries `{ hlc, schemaVersion }` in `_metadata`. `hlc` is a hybrid logical clock, so devices with wrong wall clocks still order correctly.
- The server keeps a per-field HLC map next to each row (a `jsonb` column), so it can compare each incoming field with the last one written.

### Conflict handling

| Case | Rule |
| --- | --- |
| Same field edited on two devices | Last writer wins per **field**, by HLC. Fixing the pinyin on one device and the meaning on another keeps both edits. |
| Reviews of the same item on two devices | Both are kept (`insert … on conflict do nothing`). Review rows are never updated or moved. The merged log is replayed to recompute FSRS state; ts-fsrs can reschedule from a review history. |
| Delete on one device, edit on another | Deletes are row-level and win. The server never purges a deleted row while the account exists, so a late edit from a device that was offline for months finds the tombstone and is dropped. Restoring is an explicit "restore" action, never a side effect of an edit. Deleting a lesson soft-deletes its items. Their reviews stay as history. |
| Same word added on two devices | The handler checks the natural key (lesson, kind, normalised characters) under the per-user lock. The row with the lowest UUIDv7 survives. The other becomes an `alias(fromId → survivorId)` row, which syncs to every device. Reads and FSRS replay resolve item ids through aliases, so reviews never move. The server decides alone, so all devices agree. |
| Same lesson on two devices (typically from all-in-one data meeting an account) | Same mechanism. The natural key is the normalised title plus the lesson's source (the textbook or teacher), so "Lesson 3" from two different books stays apart. |

### Migrations

- **Server:** Drizzle migrations for Postgres run in the `migrate` container (ADR 0002). Schema changes are **expand, then contract**:
  1. Add the new column or table, nullable or with a default, and add it to the sync streams. Deploy the server.
  2. Ship clients that read and write it.
  3. Remove the old field only once the minimum supported client version is past it.
- **Supported clients:** the server accepts uploads from the current schema version and the one before (N and N−1). It decodes each write with the codec for the `schemaVersion` in its `_metadata`, so writes that an older app version queued are upgraded on arrival. The codecs live in `packages/sync`, defined once. The App Store lags the web, so a web deploy must never cut off the iOS build that is live. A client older than N−1 keeps working offline, pauses sync and asks to update.
- **Client:** synced and local-only tables need no SQL migrations, because PowerSync's client schema is views over JSON. Derived tables are caches, rebuilt when their shape changes. Reference data files are replaced, not migrated. One field list in `packages/sync` (name, logical type, codec) generates the client schema, and a test checks the Postgres Drizzle schema against it, so names and types cannot drift.
- **Without PowerSync**, the gap would be real. On Expo, `drizzle-orm/expo-sqlite` ships a bundled migrator (`useMigrations`), and `expo-sqlite` runs on the web with WASM, but the web build then needs COOP/COEP headers. Drizzle's generic `sqlite-proxy` migrator reads files with `node:fs`, which a browser does not have, so we would bundle the SQL ourselves there.

### All-in-one mode

All-in-one is not a separate build. It is the same app with no server URL set, so sync and auth are off.

- **Runs on:** the all-in-one database, made of local-only tables only, so no upload queue grows. Also `packages/core` in the app process, and the reference data files. There is no server process anywhere.
- **AI:** on-device adapters, or the learner's own API key (ADR 0004). Without either, the cloud-only features (photo extraction, generation) fall back to manual entry.
- **Web all-in-one:** the static build with its service worker (ADR 0001), served from any static host, with data in OPFS.
- **Backup:** with no server copy, the app offers export and import of the database file. On the web, where browser storage can be cleared, it reminds the learner to use it.
- **Moving to a backend:** after sign-in, the app asks whether to add this device's data to the account. If yes, it reads the all-in-one database and writes the rows in one write transaction on the account's database, which queues them for upload. If the account already has data, the natural-key merge above handles duplicate lessons and items.
- **Leaving a backend:** signing out keeps the account's database on the device, and the app reopens the all-in-one database.

### Fallback: our own sync

If PowerSync fails us (the beta SDKs, the service, or its model), we build the custom design, with these fixes from review:

- Serialise pushes per user with an advisory lock, and take the cursor from a per-user counter row inside that transaction, so pulls never skip a commit.
- Keep tombstones forever on the server. Clients whose cursor is older than the compaction horizon do a full resync.
- Bundle migrations into the client.

The conflict rules above stay the same.

## Consequences

- Sync costs us about 1,000–1,500 lines and one extra container, not a sync engine.
- We depend on PowerSync. The React Native and web SDKs are GA. React Native Web support and the Drizzle driver are beta, so the web is the riskier target. The data stays in our Postgres and in plain SQLite on the device, and the fallback above is the way out.
- The backend needs a JWT and JWKS endpoint for the sync service, as well as the session handling for the app (ADR 0002).
- Postgres stays the system of record for accounts and the place devices meet. It is never on the practice path.
- Server-side features see a copy that is only as fresh as the learner's last sync.
- Web all-in-one data is only as durable as the browser's storage. Export is the safety net.

## Reopen if

- A feature needs several people writing the same data, such as shared lessons that stay live after sharing.
- Running `@powersync/web` inside the Expo web build proves fragile.
- PowerSync's license or hosting changes.

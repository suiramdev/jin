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
- **The busiest data is append-only.** A review is an event: item, skill, grade, time. Two devices' reviews never conflict. They merge by union.
- **Schedules are derived.** FSRS state per (item, skill), item states, streak and progress can all be recomputed from the content and the review log.

## Data classes

| Class | Examples | Where it lives | Synced? |
| --- | --- | --- | --- |
| Reference data | CC-CEDICT, CFDICT, OpenCC tables, stroke data, TOCFL lists | Versioned read-only SQLite files, built in CI, downloaded once (bundled in the iOS app) | No. Fetched by version. |
| User content | Lessons, items (words, sentences, patterns), settings | Client SQLite | Yes: records with per-field last-writer-wins |
| Review log | One row per answer | Client SQLite | Yes: append-only, merged by union |
| Derived state | FSRS cards, item states, streak, progress | Client SQLite, as a cache | No. Recomputed from the two classes above. |
| Generated material | i+1 sentences, TTS audio | Client SQLite and files | Sentences yes, as content. Audio no: it is a local cache. |
| Imports and recordings | Photos, PDFs, pronunciation takes | Client files | Imports are uploaded only when a cloud job needs them. Recordings never leave the device. |

## Options for sync

| Option | Verdict |
| --- | --- |
| **Zero** (Rocicorp) | Rejected. Writes are rejected while offline ([mono#4949](https://github.com/rocicorp/mono/pull/4949)), which breaks "all practice offline". |
| **ElectricSQL** | Rejected. It syncs reads only: writes still go through our own API, so we would build the write path and conflict rules anyway. It is also one more service to host. |
| **PowerSync** | Viable, and the closest off-the-shelf fit (Postgres to client SQLite, with an offline upload queue). Rejected for now: it is one more service with its own storage next to Postgres, writes still go through our API, and it would make jin's sync model its sync rules. |
| **LiveStore** | Event-sourced SQLite fits the review log well. Rejected: it owns the whole client data layer and its own sync protocol, and Postgres would become an event store behind a custom sync provider. That is a lot of lock-in for a small app. |
| **CRDTs** (Automerge, Yjs, Loro) | Rejected. They are built for documents and shared text, which we do not have. We would lose SQL queries over the learner's base, which the i+1 check and exercise picking need. |
| **Our own sync over oRPC** | **Chosen.** One writer, small volumes, and a conflict-free review log keep it small. |

## Decision

### Client store

- **SQLite on every client, through Drizzle** (ADR 0002) behind a `LocalDb` port:
  - iOS: native SQLite via `@capacitor-community/sqlite`. It is not WebView storage, which the OS or WebKit may evict, and this database holds the learner's whole history.
  - Web: the official SQLite WASM build on OPFS, in a Worker. One tab owns the database, chosen with the Web Locks API, and other tabs talk to it. The app calls `navigator.storage.persist()`.
- Reactive queries in the UI read SQLite directly, through a thin TanStack Query layer invalidated by table writes.
- IDs are UUIDv7, generated on the client.

### Sync model

- Every synced write runs in one local transaction that updates the table **and** appends a change to an `outbox`. A change looks like `{ id, entity, entityId, field, value, hlc, deviceId }`. `hlc` is a hybrid logical clock, so devices with wrong wall clocks still order correctly.
- **Push:** `sync.push(changes[])` over oRPC. The server applies each change if its `hlc` is newer than the stored one for that field, gives it a server sequence number, and is idempotent by change `id`.
- **Pull:** `sync.pull(sinceSeq)` returns changes after the client's cursor, in pages. The client applies them with the same rule.
- Sync runs when the app comes to the foreground, a few seconds after local writes, and on a timer while open. It does not run live: one person rarely uses two devices at the same second. oRPC event iterators can add live sync later.
- The server keeps the change log plus a materialised copy of each entity in Postgres (`packages/db`), scoped by user, so server features (AI generation) can query it.
- Both sides carry a protocol version. A client on an older schema stops syncing and asks to update. It never writes data it cannot read.

### Conflict handling

| Case | Rule |
| --- | --- |
| Same field edited on two devices | Last writer wins per **field**, by HLC. Fixing the pinyin on one device and the meaning on another keeps both edits. |
| Reviews of the same item on two devices | Both are kept. The merged log is replayed to recompute that item's FSRS state (ts-fsrs can reschedule from a review history). |
| Delete on one device, edit on another | A delete is a tombstone field (`deletedAt`) under the same rule, so the later action wins. Children of a deleted lesson are hidden, not destroyed, until the tombstone is older than the retention window. |
| Same word added offline on two devices | Two rows exist after sync. A local dedupe pass merges items with the same natural key (lesson + characters) and moves their reviews onto the surviving row. |

### All-in-one mode

All-in-one is not a separate build. It is the same app with no server URL set, so sync and auth are off.

- **Runs on:** the client's SQLite, `packages/core` in the app process, and reference data from the iOS bundle or a static file host. There is no server process anywhere.
- **AI:** on-device adapters, or the learner's own API key called straight from the client. Without either, the cloud-only features (photo extraction, generation) fall back to manual entry. See ADR 0004.
- **Web all-in-one:** the static build served from any static host, with data in OPFS.
- **Backup:** with no server copy, the app offers a database export and import, and reminds the learner to use it on the web, where browser storage can be cleared.
- **Moving to a backend:** signing in turns sync on, and the first push uploads everything. If the account already has data from another device, the merge rules above combine them, because the review logs union and the records merge per field.
- **Leaving a backend:** signing out keeps the local copy, and the app keeps working in all-in-one mode.

## Consequences

- We own a few hundred lines of sync code and its tests: HLC, the outbox, push and pull, merging, the dedupe pass. Property tests that replay random multi-device histories should show that devices converge.
- Postgres stays the system of record for accounts and the place devices meet, but it is never on the practice path.
- Server-side features see a copy that is only as fresh as the learner's last sync.
- Two Drizzle schemas and two sets of migrations: SQLite on the client, Postgres on the server (ADR 0002).
- Web all-in-one data is only as durable as the browser's storage. Export is the safety net.

## Reopen if

- A feature needs several people writing the same data, such as shared lessons that stay live after sharing.
- We need partial sync, because a learner's base grows too big to hold on the device.
- The sync code grows well past its budget. PowerSync is then the first option to look at again.

# Architecture decision records

Each record states one decision, the options it beat, and what it costs. Read them in order: each one builds on the one before it.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-client-platform.md) | One Expo (React Native) app for iOS and the web; not Tauri mobile, not Capacitor | Proposed |
| [0002](0002-backend-and-repository.md) | Better-T-Stack baseline: Bun, Hono, oRPC, better-auth, Drizzle, Postgres, Turborepo | Proposed |
| [0003](0003-local-first-sync.md) | SQLite on the device, synced with PowerSync (our own sync as fallback), all-in-one mode is "sync off" | Proposed |
| [0004](0004-ai-placement.md) | AI behind ports, on-device or cloud per feature; the on-device path for the pronunciation spike | Proposed |
| [0005](0005-ui-kit.md) | Expo Router for navigation, Expo UI (SwiftUI / Jetpack Compose) inside screens, React Native views and Skia for exercises, no Tailwind, iOS 17+ | Proposed |

Source: [issue #1](https://github.com/suiramdev/jin/issues/1), constraints from [`product.md`](../product.md). Research was done on 2026-12-11. Version numbers, issue states and counts are as of that date.

## Format

Each record has a status, a date, the context, the options considered, the decision and its consequences, plus what would make us reopen it. Statuses are Proposed, Accepted, or Superseded by NNNN. A record is never edited after it is Accepted. A new record replaces it.

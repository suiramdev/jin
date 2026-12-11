# AGENTS.md

jin is a Mandarin learning app built around the learner's own course. The product is described in [docs/product.md](docs/product.md) and the architecture in [docs/adr/](docs/adr/README.md). The code is a Bun + Turborepo monorepo: `apps/app` (Expo, iOS and web), `apps/server` (Hono, oRPC, better-auth) and `packages/*`.

## Where to look

| Task | Read first |
| --- | --- |
| Understand the product, its scope and milestones | [docs/product.md](docs/product.md) |
| Run the app, add a synced table, how sync and reference data work | [docs/development.md](docs/development.md) |
| Issues, labels, triage | [.github/triage/issue-tracker.md](.github/triage/issue-tracker.md), [.github/triage/triage-labels.md](.github/triage/triage-labels.md), [.github/triage/triage.md](.github/triage/triage.md) |

## Commands you will use

```bash
bun install
bun run dev                 # Postgres + PowerSync in Docker, server, web app, iOS simulator app
bun run lint                # Ultracite (Oxlint + Oxfmt) with oxslop, landmines and Systomic
bun run format
bun run typecheck
bun run test
cd packages/store && node --import tsx --test e2e/*.e2e.test.ts   # needs `bun run start` and Node 24
bun packages/triage/src/main.ts issue <number> --dry-run   # needs GITHUB_REPOSITORY, GITHUB_TOKEN, SUBQ_API_KEY; writes nothing
```

## Rules that are easy to miss

| Rule | Enforced by |
| --- | --- |
| Pull requests target `main`. | Judgment. |
| The area labels follow the feature map in `docs/product.md`: change both in the same pull request. | Judgment; `packages/triage/src/plan/plan.test.ts` checks the label set. |
| Pin GitHub Actions to a commit SHA, with the tag in a comment. | Judgment. |
| The client never imports `@jin/db`, `@jin/auth` or server routers; it imports `@jin/api/contract` only. | Judgment (ADR 0002). |
| A synced table is defined in `packages/sync`, the Prisma schema in `packages/db`, the sync config and the publication; `packages/store` generates its client schema. | `packages/db/prisma/schema/synced.test.ts`, `sync.contract.test.ts`. |
| App code imports UI from `@jin/ui/*` entry points, never `@expo/ui` directly. Packages have no barrel files. | Judgment (ADR 0005); `oxslop`. |
| No comments except TSDoc on exported API, `SAFETY:` on type assertions and `WARNING:`. | `oxslop/no-comments`, `landmines/no-comments`. |
| Every lint rule stays on: no disable comments, overrides or ignored rules. Package scripts use standard names and call tools, not script files. | `bun run lint` (landmines). |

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
bun run check               # Ultracite (Oxlint + Oxfmt)
bun run check-types
bun run test
bun run --cwd packages/store test:e2e   # needs the backend running and Node 24
bun scripts/triage/main.ts issue <number> --dry-run   # needs GITHUB_REPOSITORY, GITHUB_TOKEN, SUBQ_API_KEY; writes nothing
```

## Rules that are easy to miss

| Rule | Enforced by |
| --- | --- |
| Pull requests target `main`. | Judgment. |
| The area labels follow the feature map in `docs/product.md`: change both in the same pull request. | Judgment; `scripts/triage/plan.test.ts` checks the label set. |
| Pin GitHub Actions to a commit SHA, with the tag in a comment. | Judgment. |
| The client never imports `@jin/db`, `@jin/auth` or server routers; it imports `@jin/api/contract` only. | Judgment (ADR 0002). |
| A synced table is defined in `packages/sync`, `packages/db`, `packages/store`, the sync config and the publication. | `packages/*/src/**/*.test.ts`. |
| App code imports UI from `@jin/ui`, never `@expo/ui` directly. | Judgment (ADR 0005). |
| No comments except JSDoc and `SAFETY:`. | `oxslop/no-comments`. |

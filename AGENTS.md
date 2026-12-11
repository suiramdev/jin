# AGENTS.md

jin is a Mandarin learning app built around the learner's own course. There is no app code yet: the product is described in [docs/product.md](docs/product.md), and the repository holds the issue triage tooling.

## Where to look

| Task | Read first |
| --- | --- |
| Understand the product, its scope and milestones | [docs/product.md](docs/product.md) |
| Issues, labels, triage | [.github/triage/issue-tracker.md](.github/triage/issue-tracker.md), [.github/triage/triage-labels.md](.github/triage/triage-labels.md), [.github/triage/triage.md](.github/triage/triage.md) |

## Commands you will use

```bash
bun install
bun run check-types
bun test scripts
bun scripts/triage/main.ts issue <number> --dry-run   # needs GITHUB_REPOSITORY, GITHUB_TOKEN, SUBQ_API_KEY; writes nothing
```

## Rules that are easy to miss

| Rule | Enforced by |
| --- | --- |
| Pull requests target `main`. | Judgment. |
| The area labels follow the feature map in `docs/product.md`: change both in the same pull request. | Judgment; `scripts/triage/plan.test.ts` checks the label set. |
| Pin GitHub Actions to a commit SHA, with the tag in a comment. | Judgment. |

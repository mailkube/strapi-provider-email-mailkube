# Engineering Standards: SOLID · DRY · KISS · Coverage · Docs

These are **enforced by CI**: a PR that violates them cannot merge. This file gives the exact
thresholds and how to satisfy each gate locally *before* pushing.

## The gates

| Gate | Rule | Enforced by |
|---|---|---|
| **Coverage** | ≥ 90% lines, branches, functions and statements | vitest v8 `coverage.thresholds` (the `test` CI job) |
| **DRY** | ≤ 1% duplicated code | `jscpd` at `minTokens: 50` (the `dry` CI job) |
| **KISS** | cyclomatic ≤ 10 + cognitive complexity | eslint `complexity` + `sonarjs` (the `test` CI job) |
| **Documentation** | every exported symbol has JSDoc | eslint `jsdoc/require-jsdoc` (publicOnly) |
| **SOLID** | see below, approximated by lint + review | `@typescript-eslint` type-checked + `sonarjs` + PR checklist |
| **Strict typing** | no `tsc --strict` errors, `test/types` included | `tsc --noEmit` (the `test` and `floor` CI jobs) |
| **Formatting** | prettier-clean | `prettier --check .` (the `test` CI job) |

Coverage is held at 90% on all four metrics, the same floor the mailkube SDKs hold to. vitest's v8
provider measures them natively.

This package runs on Node only, the one runtime Strapi runs on, so it carries none of the SDK's
Workers, Deno or Bun gates, and Node built-ins are allowed in `src/`.

## Run the gates locally

```bash
npm run lint            # eslint: complexity (KISS), jsdoc (docs), type-checked SOLID smells
npm run format:check    # prettier formatting
npm run typecheck       # tsc --noEmit, strict, test/types included
npm test                # vitest + the 90% coverage gate
npx --yes jscpd@4 --config .jscpd.json .   # duplication (DRY) gate
./scripts/check-rule-index.sh              # every .rules/*.md indexed in AGENTS.md
```

The integration suite (`integration` and `integration-floor` in CI) boots a real Strapi 5 with the
packed provider and a mock Mailkube API, and takes minutes and about 2,000 packages:

```bash
npm pack && mv strapi-provider-email-mailkube-*.tgz pkg.tgz
cd test/integration/app
npm ci && npm install --no-save ../../../pkg.tgz
node --test --test-reporter=tap "test/*.test.mjs" | tee /tmp/tap.txt
node scripts/check-tap.mjs <cases> < /tmp/tap.txt   # <cases>: the count in .github/workflows/ci.yml
```

`pre-commit run --all-files` runs the prettier + eslint + jscpd + commitlint hooks in one shot.

## SOLID, concretely (paradigm-neutral guidance)

SOLID is not a single lint rule; keep these in mind and confirm them in the PR checklist:

- **S**ingle responsibility: a function or module does one thing; if you need "and" to describe it,
  split it.
- **O**pen/closed: extend through new functions, rows or strategies, not by editing stable call
  sites. A new SDK send field is one key in `MailkubeMessageOptions`; a new refusal is one row.
- **L**iskov: subtypes honour their base's contract (types, thrown errors, invariants).
  `init`'s result satisfies Strapi's provider shape, checked in `test/types/` and inside a real Strapi
  by the integration suite.
- **I**nterface segregation: small, focused `interface`s and `type`s; the pure modules take the
  narrow values they read, never the client. Unused parameters are a smell.
- **D**ependency inversion: depend on a type at I/O and network boundaries, and inject it. The SDK
  client is built in one place and reached through its `fetch` seam in every test.

## Requesting a waiver

If a threshold is genuinely wrong for a specific line, add a **scoped, commented** ignore
(e.g. `// eslint-disable-next-line complexity -- parser dispatch, intentionally flat`) and call it
out in the PR. Blanket relaxations (lowering the coverage thresholds, disabling a rule globally)
require maintainer sign-off.

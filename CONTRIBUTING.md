# Contributing to strapi-provider-email-mailkube

Thanks for helping improve **strapi-provider-email-mailkube**, the [Mailkube](https://mailkube.com)
email provider for Strapi 5. Contributions of all kinds are welcome: bug reports, fixes, docs, and
features.

By contributing you agree that your contributions are licensed under the project's
[MIT License](LICENSE) (inbound = outbound). **No CLA and no sign-off are required.**
Please also read our [Code of Conduct](CODE_OF_CONDUCT.md).

## Development setup

Requires Node.js 22.12+, the floor this package publishes in `engines.node`. The pinned dev
toolchain is in `.nvmrc` (`nvm use` picks it up); CI reads that same file, so matching it locally
is the closest you get to reproducing a CI run.

```bash
git clone https://github.com/mailkube/strapi-provider-email-mailkube
cd strapi-provider-email-mailkube

npm install
pre-commit install                            # prettier + eslint + jscpd hooks
pre-commit install --hook-type commit-msg     # Conventional Commits hook
```

## Quality gates

Every change must pass the same checks CI runs (see
[.rules/SOLID_DRY_KISS.md](.rules/SOLID_DRY_KISS.md)):

```bash
npm run lint            # eslint: complexity (KISS) + jsdoc (docs) + type-checked SOLID smells
npm run format:check    # prettier formatting
npm run typecheck       # tsc --noEmit, strict, test/types included
npm test                # vitest + the 90% coverage gate
npx --yes jscpd@4 --config .jscpd.json .   # duplication (DRY) gate, blocks at > 1%
./scripts/check-rule-index.sh              # every .rules/*.md indexed in AGENTS.md
```

The integration suite boots a real Strapi 5 with the packed provider and a mock Mailkube API
(`test/integration/app`); [.rules/SOLID_DRY_KISS.md](.rules/SOLID_DRY_KISS.md) has its commands.

`pre-commit run --all-files` runs the format, lint and jscpd hooks in one shot.

Unit tests drive the real SDK over a stub `fetch`. Nothing sends real mail and no API key is
needed. Each change starts with a test that fails for the reason the change addresses.

This package ships no `examples/` directory: every snippet in `README.md` and `docs/` has a test in
`test/provider.test.ts` instead.

## Commit & PR conventions

This project follows **[Conventional Commits](https://www.conventionalcommits.org/)**. A CI check
enforces the **PR title** (PRs are **squash-merged** using it), and it drives releases: only
`feat:`, `fix:`, and `perf:` cut a new version. See [.rules/RELEASE.md](.rules/RELEASE.md).

Suggested scopes: `config`, `payload`, `provider`, `errors`, `ci`, `deps`, `docs`.

```text
feat(payload): map the reply-to header
fix(errors): keep the request id on a timeout
docs: document the refused fields
```

## Reporting bugs / requesting features

Open an issue using the templates. For **security vulnerabilities**, do not open a public issue:
follow [SECURITY.md](SECURITY.md) instead.

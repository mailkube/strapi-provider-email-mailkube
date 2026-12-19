# The Strapi realization

Load this alongside `.rules/INTEGRATION_CONTRACT.md` when touching the provider, the payload
mapping, the options, the error translation or the integration harness.

`INTEGRATION_CONTRACT.md` says what every mailkube framework integration does. This file says how
those rules land in Strapi 5, and records the three places this package deviates.

## What belongs where

| File | Owns |
|---|---|
| `src/config.ts` | **the one config module**: the five picked keys of `providerOptions` to `new Mailkube(...)`, unset options omitted, the User-Agent suffix |
| `src/addresses.ts` | an address in any of Strapi's three forms to the string the API parses back |
| `src/attachments.ts` | one attachment to an SDK `Attachment` |
| `src/headers.ts` | the caller's headers, then `references`, `inReplyTo` and `priority` as headers, one record, lowercase names |
| `src/refusals.ts` | `assertSendable(options)`: the shape check of every input and the refusals, before any request |
| `src/payload.ts` | **the one payload module**: Strapi's send options and the provider settings to `SendEmailParams` |
| `src/errors.ts` | `MailkubeProviderError` and the SDK-error-to-Strapi translation |
| `src/provider.ts` | `init`: builds one client, returns `send` and `verify`. The adapter, and the only file that holds the client |

Nothing else may build a client or map a message. The pure modules take and return plain values.
Strapi is never imported: its provider contract is a plain object, and no Strapi type is needed.

## The extension point is `init`

Strapi's email plugin resolves the configured `provider` name in `createProvider`
(`@strapi/email`, `dist/server/bootstrap.js`): it lowercases the name, tries
`@strapi/provider-email-<name>`, and falls back to `require()` of the name itself from inside
`@strapi/email`. Then it calls `provider.init(providerOptions, settings)` once at bootstrap and keeps
the result as `strapi.plugin("email").provider`.

- The package must be installed in the application's `node_modules`, its CommonJS export must carry
  `init`, and its name must be lowercase.
- `init` reads `providerOptions` and `settings` and returns `{ send, verify }`. A throw from `init`
  rejects Strapi's `load()` with the provider's message, so a missing API key fails at startup.
- `send(options)` receives what the caller passed, unchanged: `service("email").send(options)`
  forwards it, and `sendTemplatedEmail()` compiles `subject`, `text` and `html` first. Over
  `POST /api/email` the body is the caller's JSON, and nothing validates it before the provider.
- `verify()` backs the admin panel's verify action and `supportsVerify` on `GET /email/settings`.
  `getCapabilities()` and `isIdle()` describe SMTP transports and pools: not implemented.

## Defaults

`from` is `options.from`, else `settings.defaultFrom`; `replyTo` is `options.replyTo`, else
`settings.defaultReplyTo`. `undefined`, `null` and `""` count as unset for every optional field,
because Users & Permissions sends `from: undefined` and `replyTo: ""` by default.

## Shape checks and refusals

A refusal rejects with a permanent `MailkubeProviderError` (`statusCode` 400) naming the key, before
any request: a send never differs silently from what was asked. The key check is an own-key
allowlist, so `constructor`, `toString` and a JSON `__proto__` key are refused as unknown.

Refused: `list` (set `List-Unsubscribe` in `headers`), `envelope`, `icalEvent`, `dsn`, attachments by
`path` or `href`, `cid` and `contentDisposition`, and every top-level key outside the mapping,
including a third-party plugin's own keys. Mailkube's own options travel under the `mailkube` key.

## The error contract

Strapi has no email error hierarchy. Its `send` and `test` controllers turn an error whose
`statusCode` is 400 into an `ApplicationError` that carries the provider's message to the admin
panel, and any other error into a generic HTTP 500. So `MailkubeProviderError` carries
`statusCode: 400` when the error is permanent, and leaves it unset when a retry may succeed.
`permanent`, `errorName`, `retryAfter` and `requestId` are the checks for application code, with the
SDK error as `cause`. `instanceof` is not one: the ESM and CommonJS builds each define the class.
`POST /email/verify` answers 400 on every failure whatever the error carries. No retries:
`mailkube.idempotencyKey` makes the application's retry safe.

## The integration harness

`test/integration/app` is a minimal Strapi 5 project in plain JavaScript with its own `package.json`
and lockfile. Its tests (`test/*.test.mjs`) run under `node --test` inside the app directory, boot
Strapi with `createStrapi({ appDir, distDir: appDir }).load()`, and send through the packed
tarball installed with `npm install --no-save`, so Strapi resolves the provider through
`createProvider`'s fallback as in a user's project. A mock Mailkube API (`node:http`, `127.0.0.1`,
ephemeral port) records every request; the real SDK sends real HTTP requests to it.

- The gate reads the TAP summary, never the exit code alone: `scripts/check-tap.mjs` fails unless
  `# fail 0` and `# pass` reaches the case count, so a missing file cannot pass by running nothing.
- `integration` runs the harness's lockfile on every Node CI runs. `integration-floor` pins the
  whole `@strapi/*` family at the peer floor with `scripts/pin-floor.mjs`, because pinning only
  `@strapi/strapi` leaves a mixed tree in which Strapi's error middleware compares
  `ApplicationError` against the wrong class. `scripts/check-floor.mjs` fails unless every
  `@strapi/*` at major 5 reads the floor and exactly one `@strapi/utils` exists.
- `better-sqlite3` is held at `^12.11.1`: `13.x` crashes on Node 22.12.0 before Strapi is involved.
  Dependabot ignores its major until a `13.x` runs there.
- Each test process uses a fresh SQLite file under `os.tmpdir()`, removed at teardown. Strapi's
  secrets are fixed dummy values set by the harness.
- The suite never contacts the real API and uses no real key.

## Deviations from the shared contract

Each is deliberate, and each is the kind of thing that gets "fixed" by someone who has not read
this file.

1. **No webhook entry point** (`INTEGRATION_CONTRACT.md`, Webhooks). A Strapi provider has no
   route of its own, so a project receives delivery events in a custom route with the SDK's
   `verify()`.
2. **The integration tests boot a real Strapi** with a temporary SQLite file
   (`INTEGRATION_CONTRACT.md`, Tests, "must not require a real host application, a database"). Every
   mailkube twin runs inside the platform it extends. The unit suite keeps the contract.
3. **The error type is Strapi's contract, not a class.** What Strapi reads is `statusCode === 400`;
   the provider's error carries that field.

## Tests

Unit tests drive the **real SDK** over a stub `fetch` (`test/helpers.ts`), never a fake of the SDK:
a fake would keep passing after the SDK renamed a parameter this package passes. No live sending, no
real key, no network beyond the registry during installs.

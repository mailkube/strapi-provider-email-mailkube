# strapi-provider-email-mailkube

[![CI](https://github.com/mailkube/strapi-provider-email-mailkube/actions/workflows/ci.yml/badge.svg)](https://github.com/mailkube/strapi-provider-email-mailkube/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/strapi-provider-email-mailkube)](https://www.npmjs.com/package/strapi-provider-email-mailkube)
[![Node](https://img.shields.io/node/v/strapi-provider-email-mailkube)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Code of Conduct](https://img.shields.io/badge/Contributor%20Covenant-2.1-purple.svg)](CODE_OF_CONDUCT.md)

The official [Mailkube](https://mailkube.com) email provider for Strapi 5. Every email Strapi sends,
from the password reset to your own `send()` calls, goes out through the Mailkube API by way of the
official SDK, [`@mailkube/mailkube-node`](https://github.com/mailkube/mailkube-node).

## Install

```bash
npm install strapi-provider-email-mailkube
```

## Configure

Set `MAILKUBE_API_KEY`, then name the provider in `config/plugins.js`:

```js
module.exports = ({ env }) => ({
  email: {
    config: {
      provider: "strapi-provider-email-mailkube",
      providerOptions: {
        apiKey: env("MAILKUBE_API_KEY"),
      },
      settings: {
        defaultFrom: "Acme <hello@yourdomain.com>",
        defaultReplyTo: "support@yourdomain.com",
      },
    },
  },
});
```

Put `defaultFrom` on a domain verified in Mailkube. Strapi uses it for every email that sets no
`from`, including the ones Strapi writes itself.

## Send

```js
await strapi.plugin("email").service("email").send({
  to: "customer@example.com",
  subject: "Your order shipped",
  html: "<p>It is on its way.</p>",
});
```

The call resolves once the API has accepted the message, with the SDK's `Email`: its `id`, its
`messageId` and `idempotentReplayed`. The same message works over the Content API as
`POST /api/email`, and from the admin panel's test email.

## What carries over

`from`, `to`, `cc`, `bcc`, `replyTo`, `subject`, `text` and `html`, attachments given as `content`,
custom `headers`, `inReplyTo`, `references` and `priority`. Anything else is refused with the key
named, before a request is made: a send never differs from what you asked for.
[docs/message-mapping.md](docs/message-mapping.md) has every field.

Two refusals catch people first. An attachment takes `content`, never a `path` or an `href`,
because `POST /api/email` passes the caller's JSON to the provider and a path would read a file off
your server. Inline images (`cid`) are refused too: the API's attachments carry no content id.

## Mailkube features on a message

Tags, topics, templates, scheduling and idempotency go under a `mailkube` key:

```js
await strapi.plugin("email").service("email").send({
  to: "customer@example.com",
  subject: "Your order shipped",
  html: "<p>It is on its way.</p>",
  mailkube: {
    tags: [{ name: "kind", value: "shipping" }],
    idempotencyKey: "order-1234-shipped",
  },
});
```

Sent twice with the same `idempotencyKey`, the message goes out once, and the second answer has
`idempotentReplayed` set. [docs/mailkube-features.md](docs/mailkube-features.md) covers each option.

## Check your key

The provider has a `verify()`, so Strapi's email settings page offers connection verification. It
makes one `GET /api-keys/me`, the same check a send makes, and counts as a use of the key. Your own
code can call it too:

```js
await strapi.plugin("email").provider.verify(); // resolves, or rejects
```

## Errors

A failed send rejects with a `MailkubeProviderError`. Strapi reads one field of it: an error with
`statusCode` 400 shows the provider's message in the admin panel, and any other becomes a generic
HTTP 500. So a permanent error carries `statusCode` 400 and a transient one leaves it unset.
`permanent` says whether sending the same message again can succeed: a 429, a 5xx or a concurrent
request with the same idempotency key are transient. An API refusal also carries `errorName` (such
as `from_domain_not_allowed`) and `requestId`, and a 429 its `retryAfter` in seconds. Nothing is
retried for you. Check `err.permanent`, not `instanceof`. [docs/errors.md](docs/errors.md) has the
table.

## Requirements

Node.js 22.12 or later and Strapi 5.61.0 or later (`@strapi/strapi ^5.61.0`, an optional peer
dependency).

## Documentation

The [Mailkube docs](https://docs.mailkube.com/sdks/strapi) cover setup from the Mailkube side. The
pages below live in this repository.

- [How it works](docs/how-it-works.md): the path of one message, and the module map.
- [Configuration](docs/configuration.md): options, environment variables, settings, `verify`.
- [Message mapping](docs/message-mapping.md): every field, and what becomes of it.
- [Mailkube features](docs/mailkube-features.md): tags, topics, templates, scheduling, idempotency.
- [Errors](docs/errors.md): the error's fields, `permanent`, retrying safely.
- [Troubleshooting](docs/troubleshooting.md): the API errors you are likely to meet first.

## Delivery events

Bounces, complaints, opens and clicks reach you as webhooks. Verify them with the SDK's `verify()`,
described in the
[`@mailkube/mailkube-node` README](https://github.com/mailkube/mailkube-node#verify-webhooks).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development setup and the gates every change must
pass, and [`.rules/STRAPI_INTEGRATION.md`](.rules/STRAPI_INTEGRATION.md) before changing how a
field is mapped. Security issues: see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © 2026 Mail Tactic Corporation

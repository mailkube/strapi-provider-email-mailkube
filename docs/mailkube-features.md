# Mailkube features

Options only Mailkube has go under the message's `mailkube` key. An unknown name under it is
refused.

| Option | Meaning |
| --- | --- |
| `tags` | A list of `{ name, value }` forwarded to Mailkube |
| `topic` | The mailing-list topic slug the send is attributed to |
| `templateId`, `templateVersion`, `variables` | Send a stored template (`templateVersion` is a number or `latest`), filled with `variables` |
| `scheduledAt` | Send later: an ISO string over the Content API, or a `Date` |
| `batchId` | A label grouping scheduled sends; only valid with `scheduledAt` |
| `idempotencyKey` | Make a retry safe: the message goes out once |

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

## Idempotency

The key travels as the `Idempotency-Key` header. A repeat with the same key returns the first
answer, with `idempotentReplayed` set, and sends nothing.

```mermaid
sequenceDiagram
    participant App as Your code
    participant P as Provider
    participant API as Mailkube API

    App->>P: send(message, key order-1234-shipped)
    P->>API: POST /emails with Idempotency-Key
    API-->>P: 200, id em_1
    P-->>App: Email, idempotentReplayed false
    App->>P: send(the same message, same key)
    P->>API: POST /emails with Idempotency-Key
    API-->>P: 200, id em_1, replayed
    P-->>App: Email, idempotentReplayed true
```

A concurrent request with the same key is answered 409 `concurrent_idempotent_requests`, which the
provider reports as transient: retry it.

## Over the Content API

`POST /api/email` takes the same body as JSON, with `mailkube` as an object. Send `scheduledAt` as
an ISO 8601 string.

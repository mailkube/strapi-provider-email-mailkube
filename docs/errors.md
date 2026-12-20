# Errors

A failed `send()` or `verify()` rejects with a `MailkubeProviderError`.

| Field | Meaning |
| --- | --- |
| `message` | What Strapi shows, with the API's reason, its error name and the request id |
| `permanent` | `true` when sending the same message again gets the same answer |
| `statusCode` | 400 when permanent, unset when a retry may succeed. This is Strapi's contract, not the API's HTTP status |
| `errorName` | The API's error name, such as `from_domain_not_allowed` |
| `retryAfter` | On a 429, the seconds to wait |
| `requestId` | The API's request id, for support |
| `cause` | The SDK error it was translated from |

Strapi has no email error type. Its `send` and `test` routes read one field: an error with
`statusCode` 400 shows the provider's message in the admin panel, and any other becomes a generic
HTTP 500. Check `err.permanent` and `err.errorName` in your own code,
never `instanceof`: the ESM and CommonJS builds each define the class.

```mermaid
flowchart TD
    E["the send failed"] --> R{"refused before any request?"}
    R -- yes --> P1["permanent, statusCode 400"]
    R -- no --> A{"the API answered?"}
    A -- no --> N["Mailkube could not be reached: transient"]
    A -- yes --> T{"429, 5xx, or concurrent idempotent request?"}
    T -- yes --> TR["Mailkube could not send the message: transient"]
    T -- no --> PE["Mailkube refused the message: permanent, statusCode 400"]
```

| What happened | `permanent` | `statusCode` |
| --- | --- | --- |
| A refused field, or a value the SDK cannot send | `true` | 400 |
| 403 `invalid_api_key` | `true` | 400 |
| Any other 4xx, such as 422 `from_domain_not_allowed` | `true` | 400 |
| 409 `concurrent_idempotent_requests` | `false` | unset |
| 429 `rate_limit_exceeded`, with `retryAfter` | `false` | unset |
| 5xx | `false` | unset |
| The network failed or the request timed out | `false` | unset |

A transient error shows as HTTP 500 from `POST /api/email`. Nothing is retried for you: retry
when `permanent` is `false`, wait `retryAfter` seconds on a 429, and send an `idempotencyKey` so a
retry cannot send twice. The verify route answers 400 on every failure, whatever the error carries.

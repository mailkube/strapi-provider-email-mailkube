# Troubleshooting

## Check the key first

Run the connection verification on Strapi's email settings page. A bad key fails there, with the
API's reason, instead of on an email someone was waiting for.

```mermaid
sequenceDiagram
    participant Admin as Admin panel
    participant P as Provider
    participant API as Mailkube API

    Admin->>P: POST /email/verify
    P->>API: GET /api-keys/me
    alt the key can send
        API-->>P: 200 with the key's domain and organization
        P-->>Admin: success
    else the key is refused
        API-->>P: 403 invalid_api_key
        P-->>Admin: HTTP 400, Connection verification failed
    end
```

## `invalid_api_key`

The key is wrong, revoked, or belongs to an organization or domain that cannot send yet. Check
which key the process reads: a `providerOptions.apiKey` wins over `MAILKUBE_API_KEY`.

## `from_domain_not_allowed`

The `from` address is not on the domain the key was created for. Each key sends from one domain, so
set `defaultFrom` on it.

## `missing_required_field`

`from`, `to` or `subject` is missing, and the API's message names which. A message with no `from`
and no `defaultFrom` lands here.

## `max_recipients_exceeded`

More than 50 addresses in `to`. Split the send, or move recipients who need not see each other to
`bcc`.

## `body_content_rejected` or `link_reputation_blocked`

The body scan refused the message: it links to more than 20 domains, or to a blocklisted one.
Retrying the same message gives the same answer.

## A key is refused with `not supported`

The message names the key and what to use instead.
[message-mapping.md](message-mapping.md#refused) lists them all.

## HTTP 500 from `POST /api/email`

The error is transient: a 429, a 5xx, a timeout or a network failure. Strapi turns any error that
is not a 400 into a generic 500. Check the server log for the provider's message, which carries the
API's reason and request id, and retry.

## The boot fails naming `MAILKUBE_API_KEY`

No key reached the provider. Set the variable, or `providerOptions.apiKey`, before Strapi starts.

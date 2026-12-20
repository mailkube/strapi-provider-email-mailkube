# How it works

One `send()` makes one HTTPS request. Strapi's email plugin loads the provider once at boot, and
calls it for every email after that.

```mermaid
sequenceDiagram
    participant Caller as Strapi caller
    participant Plugin as Strapi email plugin
    participant P as Provider
    participant SDK as mailkube-node
    participant API as Mailkube API

    Caller->>Plugin: send(options)
    Plugin->>Plugin: apply defaults from settings
    Plugin->>P: send(options)
    P->>P: check every field, refuse what Mailkube cannot send
    P->>P: map to SendEmailParams
    P->>SDK: emails.send(params)
    SDK->>API: POST /emails
    API-->>SDK: 200 with id and message_id
    SDK-->>P: Email
    P-->>Plugin: Email
    Plugin-->>Caller: Email
```

The check runs before any request. `POST /api/email` hands the caller's JSON to the provider
unchanged, so every field is validated here: a malformed value, an unknown key or a file path is
refused with the key named, and nothing is sent.

The provider holds no state between sends. `init` builds one SDK client from the options, and each
`send` reads only its own arguments, so concurrent sends never see each other's fields.

## Module map

| File | Job |
| --- | --- |
| `src/provider.ts` | `init`: build the client, return `send` and `verify`, translate errors |
| `src/config.ts` | provider options to the SDK client, with the `User-Agent` suffix |
| `src/refusals.ts` | the shape check, and the fields Mailkube cannot honour |
| `src/payload.ts` | the checked message and the settings to `SendEmailParams` |
| `src/addresses.ts` | `{ name, address }` to `"Name" <address>` |
| `src/attachments.ts` | one attachment to the SDK's `Attachment` |
| `src/headers.ts` | `headers`, `references`, `inReplyTo` and `priority`, merged by lowercase name |
| `src/errors.ts` | `MailkubeProviderError`, and SDK errors to Strapi's contract |
| `src/unset.ts` | what counts as a field left unset |

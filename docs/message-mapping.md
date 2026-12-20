# Message mapping

The provider maps the options of Strapi's `send()` to one `POST /emails`.

```mermaid
flowchart TD
    M["send(options)"] --> O{"an object?"}
    O -- no --> R1["refused"]
    O -- yes --> K{"every key one the provider maps?"}
    K -- no --> R2["refused, naming the key"]
    K -- yes --> V{"every value the right shape?"}
    V -- no --> R3["refused, naming the key"]
    V -- yes --> D["defaults fill from and replyTo"]
    D --> S["one POST /emails"]
```

A refusal is permanent, carries `statusCode` 400 and names the key and what to do instead. Nothing
is sent.

## Mapped

| Option | Becomes |
| --- | --- |
| `from`, `to`, `cc`, `bcc`, `replyTo` | The same fields, as a string, a list of strings, or `{ name, address }` (`email` is accepted for `address`) |
| `subject`, `text`, `html` | The same fields |
| `attachments` | `{ filename, content, contentType }`, with `content` a string or bytes |
| `headers` | Custom headers, one string value per name, names lowercased |
| `inReplyTo`, `references` | The `in-reply-to` and `references` headers; a list of references is joined with spaces |
| `priority` | `high` and `low` set `X-Priority`, `X-MSMail-Priority` and `Importance`; `normal` sets nothing |
| `mailkube` | The SDK's send options, see [Mailkube features](mailkube-features.md) |

A field left `undefined`, `null` or `""` counts as unset and is left out, so the API names a
missing `from`, `to` or `subject` itself.

## Defaults

A message without `from` takes `settings.defaultFrom`, and one without `replyTo` takes
`settings.defaultReplyTo`. A message that sets its own wins.

## Refused

| Key | Why, and what to do |
| --- | --- |
| `attachments[].path` | The provider reads no file; pass the bytes in `content` |
| `attachments[].href` | The provider fetches no URL; pass the bytes in `content` |
| `attachments[].cid` | The API has no content id, so inline images are not supported |
| `list`, `envelope`, `icalEvent`, `dsn` | Not supported by the API; the message says what to use |
| `tags`, `topic`, `templateId` at the top level | Move them under `mailkube` |
| any other unknown key | Not mapped, so not silently dropped |

The path and href refusals matter most. `POST /api/email` passes the caller's JSON to the provider,
and an attachment `path` would turn a request body into a read of your server's files.

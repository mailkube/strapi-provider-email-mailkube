# Configuration

The provider reads two blocks of the email plugin's config: `providerOptions` and `settings`.

```mermaid
sequenceDiagram
    participant Strapi
    participant Plugin as Strapi email plugin
    participant P as Provider
    participant SDK as mailkube-node

    Strapi->>Plugin: boot, read config/plugins.js
    Plugin->>P: init(providerOptions, settings)
    P->>SDK: new Mailkube(options)
    alt a key is set
        SDK-->>P: client
        P-->>Plugin: send, verify
    else no key
        SDK-->>P: throws, naming MAILKUBE_API_KEY
        P-->>Plugin: the error
        Plugin-->>Strapi: boot fails
    end
```

## Provider options

| Option | Default | Meaning |
| --- | --- | --- |
| `apiKey` | `MAILKUBE_API_KEY` | The API key |
| `baseUrl` | `https://api.mailkube.com/mta/v1/` | The API base URL |
| `timeoutMs` | 30000 | Per request, in milliseconds |
| `fetch` | the runtime's `fetch` | A replacement `fetch`, for a proxy or a test |
| `logger` | none | The SDK's logger |

An option you leave out, or set to `undefined`, takes its default. The provider adds its own name
and version to the SDK's `User-Agent`, so support can tell which package sent a message.

```mermaid
flowchart TD
    A["init runs at boot"] --> B{"providerOptions.apiKey set?"}
    B -- yes --> K["that key is used"]
    B -- no --> E{"MAILKUBE_API_KEY set?"}
    E -- yes --> K
    E -- no --> F["init throws, and Strapi does not start"]
```

An `apiKey` option wins over the environment variable. A missing key stops the boot with an error
that names `MAILKUBE_API_KEY`, so a misconfigured deploy fails at start instead of on the first
email.

## Settings

| Setting | Meaning |
| --- | --- |
| `defaultFrom` | The sender of every email that sets no `from`, Strapi's own included |
| `defaultReplyTo` | The reply-to of every email that sets none |

Put `defaultFrom` on a domain verified in Mailkube. Each key sends from one domain.

## Verify

The provider has a `verify()`, so Strapi's email settings page offers connection verification. It
makes one `GET /api-keys/me`, which counts as a use of the key. The route answers HTTP 400 on every
failure, with the API's reason in the message.

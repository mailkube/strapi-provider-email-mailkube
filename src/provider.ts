/**
 * The Strapi adapter: `init` builds one client and returns what Strapi's email plugin calls.
 *
 * Strapi's `createProvider` (`@strapi/email`) resolves the configured name, calls
 * `init(providerOptions, settings)` once at bootstrap and keeps the result as
 * `strapi.plugin("email").provider`. This is the only file that holds the client, and the only one
 * that knows Strapi exists; it orchestrates and maps nothing. Strapi is never imported: its
 * provider contract is a plain object.
 */
import type { Email, SendEmailParams } from "@mailkube/mailkube-node";

import { createClient, type MailkubeProviderOptions } from "./config.js";
import { toProviderError } from "./errors.js";
import {
  toSendParams,
  type MailkubeProviderSettings,
  type MailkubeSendOptions,
} from "./payload.js";
import { assertSendable } from "./refusals.js";

/** What `init` returns: the members of Strapi's provider contract this package implements. */
export interface MailkubeEmailProvider {
  /**
   * Send one message through Mailkube.
   * @param options - What the caller passed to Strapi's `send()`.
   * @returns Mailkube's acknowledgement: the message id and whether it is scheduled or replayed.
   * @throws {MailkubeProviderError} A permanent refusal or API error (`statusCode` 400), or a
   *   transient one (no `statusCode`) that a retry may clear.
   */
  send(options: MailkubeSendOptions): Promise<Email>;
  /**
   * Check that the API key can send: one `GET api-keys/me`, which counts as a use of the key.
   * Strapi's admin panel calls it from Settings, Email, and shows `supportsVerify` because it exists.
   * @throws {MailkubeProviderError} When the key is refused or the API cannot be reached.
   */
  verify(): Promise<void>;
}

/**
 * Create the provider Strapi's email plugin uses.
 * @param providerOptions - The plugin's `providerOptions`: `apiKey`, `baseUrl`, `timeoutMs`,
 *   `fetch` and `logger` are read, and the environment fills what is unset.
 * @param settings - The plugin's `settings`: `defaultFrom` and `defaultReplyTo`.
 * @returns The provider.
 * @throws {MailkubeError} When no API key is set, so Strapi fails at startup and not at the first
 *   password reset.
 */
export function init(
  providerOptions: MailkubeProviderOptions = {},
  settings: MailkubeProviderSettings = {},
): MailkubeEmailProvider {
  const client = createClient(providerOptions);
  return {
    async send(options) {
      try {
        assertSendable(options);
        // The one cast: from, to and subject may be unset here, and the API names a missing one
        // with `missing_required_field` (test/types/provider.ts pins this).
        const params = toSendParams(options, settings) as SendEmailParams;
        return await client.emails.send(params);
      } catch (error) {
        throw toProviderError(error);
      }
    },
    async verify() {
      try {
        await client.credential.info();
      } catch (error) {
        throw toProviderError(error);
      }
    },
  };
}

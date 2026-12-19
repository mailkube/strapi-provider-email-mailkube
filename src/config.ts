/**
 * The one config module: provider options to the SDK client.
 *
 * Nothing else builds a client. An unset option is omitted rather than passed as `undefined`, so
 * the SDK's own environment fallbacks (`MAILKUBE_API_KEY`, `MAILKUBE_BASE_URL`) and validation
 * apply unchanged; this package re-validates nothing the SDK validates.
 */
import { Mailkube, type ClientOptions } from "@mailkube/mailkube-node";

import { version } from "./version.js";

/** The options this provider passes through to the SDK. */
const OPTION_KEYS = ["apiKey", "baseUrl", "timeoutMs", "fetch", "logger"] as const;

/**
 * `providerOptions` of the `email` plugin's config: the SDK client's own options, with the SDK's
 * documentation.
 *
 * Two accounts are two Strapi applications. The User-Agent suffix is the provider's own and cannot
 * be set, and any other key in `providerOptions` is ignored.
 */
export type MailkubeProviderOptions = Pick<ClientOptions, (typeof OPTION_KEYS)[number]>;

/**
 * Build the SDK client a provider sends through.
 * @param options - The provider options.
 * @returns The client.
 * @throws {MailkubeError} When no API key is set, from the option or `MAILKUBE_API_KEY`.
 */
export function createClient(options: MailkubeProviderOptions = {}): Mailkube {
  const set = OPTION_KEYS.filter((key) => options[key] !== undefined).map((key) => [
    key,
    options[key],
  ]);
  return new Mailkube({
    ...(Object.fromEntries(set) as MailkubeProviderOptions),
    userAgentSuffix: `strapi-provider-email-mailkube/${version}`,
  });
}

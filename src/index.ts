/**
 * strapi-provider-email-mailkube
 *
 * The public surface. Named exports only, so the API is explicit and tree-shakeable.
 *
 * Strapi loads this package with `require()` and calls `init` (`createProvider` in
 * `@strapi/email`); the CommonJS build carries it on `module.exports`.
 */
export { init } from "./provider.js";
export type { MailkubeEmailProvider } from "./provider.js";
export { MailkubeProviderError } from "./errors.js";
export type { MailkubeProviderOptions } from "./config.js";
export type {
  EmailAddress,
  MailkubeAttachment,
  MailkubeMessageOptions,
  MailkubeProviderSettings,
  MailkubeSendOptions,
} from "./payload.js";
export { version } from "./version.js";

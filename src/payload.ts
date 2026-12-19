/**
 * The one payload module: Strapi's send options and the provider settings to the SDK's send
 * parameters.
 *
 * Nothing else maps a message. A field that is not set (`undefined`, `null` or `""`) is left out, so
 * the API names a missing `from`, `to` or `subject` itself instead of this package guessing.
 */
import type { SendEmailParams } from "@mailkube/mailkube-node";

import { formatAddress, formatRecipients, type EmailAddress } from "./addresses.js";
import { toAttachment, type MailkubeAttachment } from "./attachments.js";
import { toHeaders, type HeaderOptions } from "./headers.js";
import { isUnset, omitUndefined } from "./unset.js";

export type { EmailAddress } from "./addresses.js";
export type { MailkubeAttachment } from "./attachments.js";

/** The `settings` of the `email` plugin's config that this provider reads. */
export interface MailkubeProviderSettings {
  /** The sender used when a message sets none. Put an address on a domain verified in Mailkube. */
  defaultFrom?: string;
  /** The reply-to used when a message sets none. */
  defaultReplyTo?: string;
}

/** The options of `strapi.plugin("email").service("email").send()` that Mailkube sends. */
export interface MailkubeSendOptions extends HeaderOptions {
  from?: EmailAddress;
  to: EmailAddress | EmailAddress[];
  cc?: EmailAddress | EmailAddress[];
  bcc?: EmailAddress | EmailAddress[];
  replyTo?: EmailAddress | EmailAddress[];
  subject?: string;
  text?: string;
  html?: string;
  attachments?: MailkubeAttachment[];
}

/**
 * Keep a value only when it is set.
 * @param value - A string field.
 * @returns The value, or `undefined` when it is unset.
 */
function setOrUndefined(value: string | null | undefined): string | undefined {
  return isUnset(value) ? undefined : value;
}

/**
 * Map a message to the SDK's send parameters.
 *
 * Unset keys are absent from the result. The result is `Partial` because `from`, `to` and `subject`
 * may be unset here and are required by the SDK's type: the single cast is at the SDK call, where
 * the API answers a missing one with `missing_required_field`.
 * @param options - What the caller passed to Strapi's `send()`, already checked.
 * @param settings - The plugin's `settings`.
 * @returns The send parameters.
 */
export function toSendParams(
  options: MailkubeSendOptions,
  settings: MailkubeProviderSettings,
): Partial<SendEmailParams> {
  const candidate: Partial<SendEmailParams> = {
    from: isUnset(options.from)
      ? setOrUndefined(settings.defaultFrom)
      : formatAddress(options.from),
    to: formatRecipients(options.to),
    cc: formatRecipients(options.cc),
    bcc: formatRecipients(options.bcc),
    replyTo: formatRecipients(options.replyTo) ?? setOrUndefined(settings.defaultReplyTo),
    subject: setOrUndefined(options.subject),
    text: setOrUndefined(options.text),
    html: setOrUndefined(options.html),
    headers: toHeaders(options),
    attachments: options.attachments?.length ? options.attachments.map(toAttachment) : undefined,
  };
  return omitUndefined(candidate);
}

/**
 * One Strapi attachment to an SDK `Attachment`.
 *
 * The provider reads no file and fetches no URL: an attachment carries its content, as a base64
 * string, a `Buffer` or a `Uint8Array`. The SDK encodes bytes as base64 itself, and reads a string
 * as base64 already (`src/refusals.ts` refuses `path` and `href`).
 */
import type { Attachment } from "@mailkube/mailkube-node";

import { isUnset } from "./unset.js";

/** An attachment as the provider accepts it. */
export interface MailkubeAttachment {
  /** The file name the recipient sees. */
  filename: string;
  /** The content: a base64 string, or the bytes. */
  content: string | Uint8Array;
  /** The MIME type, left to the API when unset. */
  contentType?: string;
}

/**
 * Map one attachment.
 * @param entry - The attachment.
 * @returns The SDK attachment.
 */
export function toAttachment(entry: MailkubeAttachment): Attachment {
  return {
    filename: entry.filename,
    content: entry.content,
    ...(isUnset(entry.contentType) ? {} : { contentType: entry.contentType }),
  };
}

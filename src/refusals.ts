/**
 * The shape check of everything the provider reads, and the refusals.
 *
 * `POST /api/email` hands the caller's JSON to the provider unchanged and nothing validates it
 * first, so every field is checked here, before any request. A refusal is permanent, names the key
 * and says what to do instead: a send never differs silently from what was asked.
 *
 * Keys are matched against own-key allowlists (a `Map` over `Object.keys`), so `constructor`,
 * `toString` and a JSON `__proto__` key are refused as unknown and never accepted through the
 * prototype.
 */
import { refusal } from "./errors.js";
import type { MailkubeSendOptions } from "./payload.js";
import { isUnset } from "./unset.js";

/** A plain object, whatever realm made it. */
type PlainObject = Record<string, unknown>;

/** One field's check: throws a refusal when the value is malformed. */
type Check = (value: unknown, key: string) => void;

const PRIORITIES = new Set(["high", "normal", "low"]);

const MAILKUBE_STRING_KEYS = [
  "idempotencyKey",
  "topic",
  "templateId",
  "templateVersion",
  "batchId",
];

/** Why a key that looks mappable is refused instead. */
const REFUSED_KEYS = new Map<string, string>([
  ["list", "not supported; set List-Unsubscribe and List-Unsubscribe-Post in `headers` instead"],
  ["envelope", "not supported; the envelope is derived from to, cc and bcc"],
  ["icalEvent", "not supported; send the .ics file as an attachment"],
  [
    "dsn",
    "not supported (an SMTP extension); Mailkube's delivery webhooks report a bounce or a delay",
  ],
  ["templateId", "not a top-level option; use `mailkube.templateId`"],
  ["topic", "not a top-level option; use `mailkube.topic`"],
  ["tags", "not a top-level option; use `mailkube.tags`"],
]);

/** Why an attachment key is refused. */
const REFUSED_ATTACHMENT_KEYS = new Map<string, string>([
  [
    "path",
    "the provider reads no file; pass the bytes in `content` (a request body must not turn into a local file read)",
  ],
  [
    "href",
    "the provider fetches no URL; pass the bytes in `content` (a request body must not turn into a request to an internal host)",
  ],
  ["cid", "inline images are not supported; the API has no content id"],
  ["contentDisposition", "not supported; the API has no content disposition"],
]);

/**
 * Whether a value is a plain object.
 * @param value - Anything.
 * @returns True for `{}`-like objects, false for arrays, null, dates, buffers and primitives.
 */
function isPlainObject(value: unknown): value is PlainObject {
  return Object.prototype.toString.call(value) === "[object Object]";
}

/**
 * Throw a refusal unless the condition holds.
 * @param condition - What must be true.
 * @param key - The option's path.
 * @param reason - Why it is refused.
 */
function ensure(condition: boolean, key: string, reason: string): asserts condition {
  if (!condition) {
    throw refusal(key, reason);
  }
}

/**
 * Check that a value is one address: a string, `{ name?, address }` or `{ name?, email }`.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkAddress(value: unknown, key: string): void {
  const reason = "must be an address: a string, { name?, address } or { name?, email }";
  if (typeof value === "string") {
    return;
  }
  ensure(isPlainObject(value), key, reason);
  const address = "address" in value ? value.address : value.email;
  ensure(typeof address === "string", key, reason);
  ensure(
    value.name === undefined || value.name === null || typeof value.name === "string",
    key,
    reason,
  );
}

/**
 * Check a list of addresses, or one.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkRecipients(value: unknown, key: string): void {
  if (Array.isArray(value)) {
    value.forEach((entry: unknown, index) => {
      checkAddress(entry, `${key}[${String(index)}]`);
    });
    return;
  }
  checkAddress(value, key);
}

/**
 * Check that a value is a string.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkString(value: unknown, key: string): void {
  ensure(typeof value === "string", key, "must be a string");
}

/**
 * Check a string or a list of strings.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkStrings(value: unknown, key: string): void {
  const reason = "must be a string or a list of strings";
  if (Array.isArray(value)) {
    ensure(
      value.every((entry) => typeof entry === "string"),
      key,
      reason,
    );
    return;
  }
  ensure(typeof value === "string", key, reason);
}

/**
 * Check the priority.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkPriority(value: unknown, key: string): void {
  ensure(typeof value === "string" && PRIORITIES.has(value), key, "must be high, normal or low");
}

/**
 * Check an object whose every value is a string.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkStringRecord(value: unknown, key: string): void {
  ensure(
    isPlainObject(value) && Object.values(value).every((entry) => typeof entry === "string"),
    key,
    "must be an object of string values",
  );
}

/**
 * Check one attachment's content.
 * @param value - The value.
 * @param key - The attachment's path.
 */
function checkContent(value: unknown, key: string): void {
  ensure(
    !(isPlainObject(value) && value.type === "Buffer"),
    key,
    "the JSON form of a Buffer is not accepted; pass a Buffer, a Uint8Array or a base64 string",
  );
  ensure(
    typeof value === "string" || value instanceof Uint8Array,
    key,
    "must be a base64 string, a Buffer or a Uint8Array",
  );
}

/**
 * Check one attachment.
 * @param value - The attachment.
 * @param key - Its path, such as `attachments[0]`.
 */
function checkAttachment(value: unknown, key: string): void {
  ensure(isPlainObject(value), key, "must be an object");
  for (const name of Object.keys(value)) {
    const reason = REFUSED_ATTACHMENT_KEYS.get(name);
    if (reason) {
      throw refusal(`${key}.${name}`, reason);
    }
    ensure(
      ["filename", "content", "contentType"].includes(name),
      `${key}.${name}`,
      "not supported",
    );
  }
  checkString(value.filename, `${key}.filename`);
  checkContent(value.content, `${key}.content`);
  if (!isUnset(value.contentType)) {
    checkString(value.contentType, `${key}.contentType`);
  }
}

/**
 * Check the list of attachments.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkAttachments(value: unknown, key: string): void {
  ensure(Array.isArray(value), key, "must be a list");
  value.forEach((entry: unknown, index) => {
    checkAttachment(entry, `${key}[${String(index)}]`);
  });
}

/**
 * Check the tags: a list of `{ name, value }` with string members.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkTags(value: unknown, key: string): void {
  ensure(Array.isArray(value), key, "must be a list of { name, value }");
  value.forEach((tag: unknown, index) => {
    ensure(
      isPlainObject(tag) && typeof tag.name === "string" && typeof tag.value === "string",
      `${key}[${String(index)}]`,
      "must be { name, value }, both strings",
    );
  });
}

/**
 * Check `scheduledAt`: a string, or a Date.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkScheduledAt(value: unknown, key: string): void {
  ensure(typeof value === "string" || value instanceof Date, key, "must be a string or a Date");
}

/** The checks of the keys under `mailkube`. */
const MAILKUBE_CHECKS = new Map<string, Check>([
  ...MAILKUBE_STRING_KEYS.map((name): [string, Check] => [name, checkString]),
  ["tags", checkTags],
  ["variables", checkStringRecord],
  ["scheduledAt", checkScheduledAt],
]);

/**
 * Check the `mailkube` object: own keys from the allowlist, each of its shape.
 * @param value - The value.
 * @param key - The option's path.
 */
function checkMailkube(value: unknown, key: string): void {
  ensure(isPlainObject(value), key, "must be an object");
  for (const name of Object.keys(value)) {
    const check = MAILKUBE_CHECKS.get(name);
    ensure(check !== undefined, `${key}.${name}`, "not a Mailkube option");
    if (!isUnset(value[name])) {
      check(value[name], `${key}.${name}`);
    }
  }
}

/** The checks of the top-level keys that map. `null` and `""` count as unset except where noted. */
const FIELD_CHECKS = new Map<string, Check>([
  ["from", checkAddress],
  ["to", checkRecipients],
  ["cc", checkRecipients],
  ["bcc", checkRecipients],
  ["replyTo", checkRecipients],
  ["subject", checkString],
  ["text", checkString],
  ["html", checkString],
  ["inReplyTo", checkString],
  ["references", checkStrings],
  ["priority", checkPriority],
  ["headers", checkStringRecord],
  ["attachments", checkAttachments],
]);

/**
 * Check what a caller passed to Strapi's `send()`.
 * @param options - The options, as received.
 * @throws {MailkubeProviderError} A permanent refusal naming the key, before any request.
 */
export function assertSendable(options: unknown): asserts options is MailkubeSendOptions {
  ensure(isPlainObject(options), "options", "must be an object");
  for (const key of Object.keys(options)) {
    const value = options[key];
    if (key === "mailkube") {
      if (value !== undefined) {
        checkMailkube(value, key);
      }
      continue;
    }
    const check = FIELD_CHECKS.get(key);
    ensure(
      check !== undefined,
      key,
      REFUSED_KEYS.get(key) ?? "not supported; the provider sends only the fields it maps",
    );
    if (!isUnset(value)) {
      check(value, key);
    }
  }
}
